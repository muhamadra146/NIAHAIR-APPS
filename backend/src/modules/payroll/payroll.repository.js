const prisma = require("../../config/prisma");
const { wibDayStart, wibDayEnd } = require("../../utils/date");

const ITEM_INCLUDE = {
  items: {
    orderBy: [{ type: "asc" }, { isAuto: "desc" }, { category: "asc" }],
    // Item manual (PAY-038): nama penambah
    include: { creator: { select: { id: true, email: true, employee: { select: { name: true } } } } },
  },
};

// Daftar payroll & slip "Gaji Saya": tanpa catatan koreksi Finance
const LIST_INCLUDE = {
  employee: {
    select: {
      id: true, name: true, employeeCode: true,
      role: { select: { id: true, code: true, name: true } },
      homeBranch: { select: { id: true, code: true, name: true } },
    },
  },
  branch: { select: { id: true, code: true, name: true } },
  ...ITEM_INCLUDE,
};

// Detail admin: + koreksi komponen otomatis oleh Finance (PAY-040)
const PAYROLL_INCLUDE = {
  ...LIST_INCLUDE,
  overrides: {
    orderBy: { category: "asc" },
    include: { creator: { select: { id: true, email: true, employee: { select: { name: true } } } } },
  },
};

const findAll = ({ skip, take, where, orderBy }) =>
  prisma.payroll.findMany({ skip, take, where, orderBy: orderBy ?? { periodStart: "desc" }, include: LIST_INCLUDE });

const count = (where) => prisma.payroll.count({ where });

const findById = (id) =>
  prisma.payroll.findUnique({ where: { id }, include: PAYROLL_INCLUDE });

const findByEmployeeAndPeriod = (employeeId, periodStart) =>
  prisma.payroll.findUnique({ where: { employeeId_periodStart: { employeeId, periodStart } }, include: PAYROLL_INCLUDE });

// Overlap check: find any payroll for this employee whose date range overlaps [start, end]
const findOverlapping = (employeeId, periodStart, periodEnd, excludeId) =>
  prisma.payroll.findFirst({
    where: {
      employeeId,
      id:          excludeId ? { not: excludeId } : undefined,
      // Tanggal inklusif: berbagi satu hari pun dianggap tumpang tindih
      periodStart: { lte: periodEnd },
      periodEnd:   { gte: periodStart },
    },
  });

const create = (data) =>
  prisma.payroll.create({ data, include: PAYROLL_INCLUDE });

// db: klien prisma atau transaksi (tx) agar bisa dipakai dalam $transaction
const update = (id, data, db = prisma) =>
  db.payroll.update({ where: { id }, data, include: PAYROLL_INCLUDE });

// ── Koreksi komponen otomatis (PAY-040) ───────────────────────────────
const upsertOverride = ({ payrollId, category, amount, autoAmount, reason, createdBy }) =>
  prisma.payrollItemOverride.upsert({
    where:  { payrollId_category: { payrollId, category } },
    create: { payrollId, category, amount, autoAmount, reason, createdBy },
    update: { amount, reason, createdBy },
  });

const deleteOverride = (payrollId, category) =>
  prisma.payrollItemOverride.delete({ where: { payrollId_category: { payrollId, category } } });

const restoreOverride = (o) =>
  prisma.payrollItemOverride.upsert({
    where:  { payrollId_category: { payrollId: o.payrollId, category: o.category } },
    create: { id: o.id, payrollId: o.payrollId, category: o.category, amount: o.amount, autoAmount: o.autoAmount, reason: o.reason, createdBy: o.createdBy, createdAt: o.createdAt },
    update: { amount: o.amount, autoAmount: o.autoAmount, reason: o.reason, createdBy: o.createdBy },
  });

/** Simpan angka otomatis terbaru per komponen yang dikoreksi (ditampilkan "diubah dari …") */
const updateOverrideAutoAmounts = async (payrollId, autoAmounts, db = prisma) => {
  for (const [category, autoAmount] of autoAmounts) {
    await db.payrollItemOverride.update({ where: { payrollId_category: { payrollId, category } }, data: { autoAmount } });
  }
};

// Replaces all auto items for a payroll then re-inserts
const replaceAutoItems = async (payrollId, items, db = prisma) => {
  await db.payrollItem.deleteMany({ where: { payrollId, isAuto: true } });
  if (items.length > 0) {
    await db.payrollItem.createMany({ data: items.map((i) => ({ ...i, payrollId })) });
  }
};

// Data needed for payroll generation
// payrollId: saat hitung ulang, komisi yang sudah terhubung ke payroll ini tetap ikut
const getGenerationData = async (employeeId, branchId, periodStart, periodEnd, payrollId = null) => {
  // Kolom timestamp (approvedAt, createdAt) difilter dengan batas hari WIB;
  // kolom tanggal-saja (workDate, date, visitDate) tetap pakai periodStart/periodEnd.
  const tsRange = { gte: wibDayStart(periodStart), lte: wibDayEnd(periodEnd) };

  const [salarySetting, schedules, attendances, commissions, activeLoans, approvedLatePermissions, holidays, omsetBonusTiers, branchOmsetAggregate, branchReturnAggregate] = await Promise.all([
    // Active salary setting
    prisma.employeeSalarySettings.findFirst({
      where: { employeeId, isActive: true },
      orderBy: { effectiveDate: "desc" },
    }),

    // Staff schedules in period for this employee
    prisma.staffSchedule.findMany({
      where: {
        employeeId,
        workDate: { gte: periodStart, lte: periodEnd },
      },
      include: {
        shift: { select: { id: true, startTime: true, endTime: true } },
        attendance: true,
      },
    }),

    // Attendance records in period
    prisma.attendance.findMany({
      where: {
        employeeId,
        workDate: { gte: periodStart, lte: periodEnd },
      },
    }),

    // Komisi disetujui yang belum dibayar s/d akhir periode — termasuk sisa periode lalu,
    // asal belum masuk payroll lain (payrollId kosong atau payroll ini sendiri)
    prisma.commission.findMany({
      where: {
        employeeId,
        status:     "APPROVED",
        approvedAt: { lte: tsRange.lte },
        OR: payrollId ? [{ payrollId: null }, { payrollId }] : [{ payrollId: null }],
      },
      select: {
        id:               true,
        commissionAmount: true,
        approvedAt:       true,
        treatmentAssignment: {
          select: {
            treatmentItem: {
              select: { item: { select: { name: true } } },
            },
          },
        },
      },
    }),

    // Kasbon aktif yang sudah mulai dicicil paling lambat akhir periode
    // (kasbon dengan tanggal mulai sesudah periode ikut payroll berikutnya)
    prisma.loan.findMany({
      where: { employeeId, status: "ACTIVE", startDate: { lte: tsRange.lte } },
    }),

    // Approved LATE permissions in period — used to waive late deductions
    prisma.permissionRequest.findMany({
      where: {
        employeeId,
        type:   "LATE",
        status: "APPROVED",
        date:   { gte: periodStart, lte: periodEnd },
      },
      select: { date: true },
    }),

    // Public holidays in period
    prisma.holiday.findMany({
      where: { date: { gte: periodStart, lte: periodEnd } },
      select: { date: true },
    }),

    // Omset bonus tiers for this employee (sorted ascending by minimumOmset)
    prisma.employeeOmsetBonusTier.findMany({
      where:   { employeeId },
      orderBy: { minimumOmset: "asc" },
    }),

    // Branch omset: sum of PAID invoice grandTotal in period
    prisma.invoice.aggregate({
      where: {
        branchId,
        status:    "PAID",
        createdAt: tsRange,
      },
      _sum: { grandTotal: true },
    }),

    // FIN-042 (keputusan owner 2026-12-05, 27h): nilai retur penjualan cabang pada periode
    // (menurut tanggal retur) mengurangi omset
    prisma.salesReturn.aggregate({
      where: {
        branchId,
        status:     "POSTED",
        returnDate: tsRange,
      },
      _sum: { returnAmount: true },
    }),
  ]);

  // Payroll bulan kerja Desember (PAY-001: dinamai dari bulan mulai periode): fetch ANNUAL leave quotas with payout rate > 0
  const isDecember = periodStart.getUTCMonth() === 11;
  const year       = periodStart.getUTCFullYear();
  let unusedLeavePayouts = [];
  if (isDecember) {
    unusedLeavePayouts = await prisma.leaveQuota.findMany({
      where: {
        employeeId,
        year,
        leaveType: { quotaType: "ANNUAL", unusedDayPayoutRate: { gt: 0 } },
      },
      include: {
        leaveType: { select: { id: true, name: true, unusedDayPayoutRate: true } },
      },
    });
  }

  const branchOmset = Number(branchOmsetAggregate._sum?.grandTotal ?? 0)
    - Number(branchReturnAggregate?._sum?.returnAmount ?? 0);

  // Tanggal masuk / resign untuk gaji proporsional (PAY-001); status PTKP & jenis pegawai untuk PPh 21 (PAY-037)
  const employment = await prisma.employee.findUnique({
    where:  { id: employeeId },
    select: { hireDate: true, resignDate: true, ptkpStatus: true, taxEmploymentType: true },
  });

  return { salarySetting, schedules, attendances, commissions, activeLoans, unusedLeavePayouts, approvedLatePermissions, holidays, omsetBonusTiers, branchOmset, employment };
};

const findByEmployee = ({ skip, take, where }) =>
  prisma.payroll.findMany({
    skip, take, where,
    orderBy: { periodStart: "desc" },
    include: LIST_INCLUDE,
  });

const countByEmployee = (where) => prisma.payroll.count({ where });

const findBpjsData = ({ branchId, periodStart, periodEnd }) =>
  prisma.payroll.findMany({
    where: {
      ...(branchId ? { branchId } : {}),
      periodStart: { gte: periodStart, lte: periodEnd },
      status: { in: ["APPROVED", "PAID"] },
    },
    include: {
      employee: {
        select: {
          id: true, name: true, employeeCode: true,
          role: { select: { name: true } },
          // Setting aktif terbaru (sama dengan generate) — gaji pokok penuh untuk dasar BPJS (PAY-001)
          salarySettings: {
            where:   { isActive: true },
            orderBy: { effectiveDate: "desc" },
            select: {
              baseSalary:                   true,
              bpjsJhtEmployerPercent:       true,
              bpjsJpEmployerPercent:        true,
              bpjsKesehatanEmployerPercent: true,
              bpjsJkkEmployerPercent:       true,
              bpjsJkmEmployerPercent:       true,
            },
            take: 1,
          },
        },
      },
      items: true,
    },
    orderBy: { employee: { name: "asc" } },
  });

// Rekap Penghasilan (bahan PPh 21) — slip disetujui/dibayar dalam rentang, dengan setting BPJS
// perusahaan yang sama dengan Laporan BPJS
const findIncomeRecapData = ({ branchId, periodStart, periodEnd }) =>
  prisma.payroll.findMany({
    where: {
      ...(branchId ? { branchId } : {}),
      periodStart: { gte: periodStart, lte: periodEnd },
      status: { in: ["APPROVED", "PAID"] },
    },
    include: {
      employee: {
        select: {
          id: true, name: true, employeeCode: true, nikKtp: true,
          role: { select: { name: true } },
          salarySettings: {
            where:   { isActive: true },
            orderBy: { effectiveDate: "desc" },
            select: {
              baseSalary:                   true,
              bpjsJhtEmployerPercent:       true,
              bpjsJpEmployerPercent:        true,
              bpjsKesehatanEmployerPercent: true,
              bpjsJkkEmployerPercent:       true,
              bpjsJkmEmployerPercent:       true,
            },
            take: 1,
          },
        },
      },
      items: true,
    },
    orderBy: [{ employee: { name: "asc" } }, { periodStart: "asc" }],
  });

// ── Item gaji manual (PAY-038) ────────────────────────────────────────
const createItem = (data, db = prisma) => db.payrollItem.create({ data });
const updateItem = (id, data, db = prisma) => db.payrollItem.update({ where: { id }, data });
const deleteItem = (id, db = prisma) => db.payrollItem.delete({ where: { id } });

// ── BPJS JKP (PAY-039) ────────────────────────────────────────────────
// Batas upah JKP dari Pengaturan (key bpjs_jkp_wage_cap); null bila belum diisi / tidak valid
const JKP_WAGE_CAP_KEY = "bpjs_jkp_wage_cap";
const findJkpWageCap = async () => {
  const row = await prisma.setting.findUnique({ where: { key: JKP_WAGE_CAP_KEY } });
  const value = Number(row?.value);
  return row && Number.isFinite(value) && value > 0 ? value : null;
};

// ── PPh 21 (PAY-037) ──────────────────────────────────────────────────

// ID TKU pemotong untuk file XML Coretax (Pengaturan → Tarif PPh 21, key pph21_id_tku); null bila belum diisi
const PPH21_ID_TKU_KEY = "pph21_id_tku";
const findPph21IdTku = async () => {
  const row = await prisma.setting.findUnique({ where: { key: PPH21_ID_TKU_KEY } });
  return row && /^\d{22}$/.test(row.value) ? row.value : null;
};

// Tarif tahun pajak: baris dengan tahun terbesar ≤ tahun masa pajak
const findTaxSetting = (year) =>
  prisma.taxSetting.findFirst({ where: { year: { lte: year } }, orderBy: { year: "desc" } });

// Slip lain karyawan di tahun pajak yang sama (bahan TER masa sama & hitung ulang tahunan)
const findTaxYearPayrolls = (employeeId, year, excludeId = null) =>
  prisma.payroll.findMany({
    where: {
      employeeId,
      taxPeriod: { startsWith: `${year}-` },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: {
      id: true, taxPeriod: true, taxGross: true, pph21: true,
      items: { where: { category: { in: ["bpjs_jht", "bpjs_jp"] } }, select: { type: true, category: true, amount: true } },
    },
    orderBy: { periodStart: "asc" },
  });

/** Gaji Sebelum Aplikasi (PAY-041) di tahun pajak tertentu — satu karyawan atau beberapa */
const findPriorIncomes = ({ employeeId, employeeIds, year }) =>
  prisma.payrollPriorIncome.findMany({
    where: {
      taxPeriod: { startsWith: `${year}-` },
      ...(employeeId ? { employeeId } : {}),
      ...(employeeIds ? { employeeId: { in: employeeIds } } : {}),
    },
    orderBy: { taxPeriod: "asc" },
  });

// Laporan PPh 21 / e-Bupot (PAY-037) — data karyawan untuk bukti potong
const PPH21_REPORT_INCLUDE = {
  employee: {
    select: {
      id: true, name: true, employeeCode: true, nikKtp: true, ptkpStatus: true, taxEmploymentType: true,
      role: { select: { name: true } },
      salarySettings: {
        where:   { isActive: true },
        orderBy: { effectiveDate: "desc" },
        select: {
          baseSalary: true, bpjsJhtEmployerPercent: true, bpjsJpEmployerPercent: true,
          bpjsKesehatanEmployerPercent: true, bpjsJkkEmployerPercent: true, bpjsJkmEmployerPercent: true,
        },
        take: 1,
      },
    },
  },
  items: { select: { type: true, category: true, amount: true, quantity: true } },
};

// Slip disetujui/dibayar dengan masa pajak tertentu ("YYYY-MM") atau satu tahun ("YYYY-")
const findPph21ReportData = ({ taxPeriodPrefix, branchId }) =>
  prisma.payroll.findMany({
    where: {
      ...(branchId ? { branchId } : {}),
      taxPeriod: { startsWith: taxPeriodPrefix },
      status: { in: ["APPROVED", "PAID"] },
    },
    include: PPH21_REPORT_INCLUDE,
    orderBy: [{ employee: { name: "asc" } }, { periodStart: "asc" }],
  });

const remove = (id) =>
  prisma.$transaction([
    prisma.payrollItem.deleteMany({ where: { payrollId: id } }),
    prisma.payroll.delete({ where: { id } }),
  ]);

// Bulk: fetch employees with payDay set, for bulk generate
const findEmployeesForBulkGenerate = ({ branchId, payDay }) =>
  prisma.employee.findMany({
    where: {
      isActive: true,
      // payDay kosong = semua karyawan aktif (masing-masing pakai tanggal gajiannya sendiri)
      ...(payDay ? { payDay } : {}),
      ...(branchId ? { homeBranchId: branchId } : {}),
    },
    select: { id: true, name: true, employeeCode: true, homeBranchId: true, payDay: true },
  });

// Payroll terakhir karyawan yang berakhir sebelum tanggal tsb (deteksi celah periode)
const findPreviousPayroll = (employeeId, beforeDate) =>
  prisma.payroll.findFirst({
    where:   { employeeId, periodEnd: { lt: beforeDate } },
    orderBy: { periodEnd: "desc" },
    select:  { id: true, periodStart: true, periodEnd: true },
  });

// Tanggal jadwal karyawan dalam periode (cek kelengkapan jadwal sebelum generate)
const findScheduleDates = (employeeId, periodStart, periodEnd) =>
  prisma.staffSchedule.findMany({
    where:  { employeeId, workDate: { gte: periodStart, lte: periodEnd } },
    select: { workDate: true },
  });

// Job sync PAYROLL (Jurnal Accurate) untuk payroll-payroll ini, terbaru dulu
const findPayrollSyncJobs = (payrollIds) =>
  prisma.syncQueue.findMany({
    where:   { entityType: "PAYROLL", entityId: { in: payrollIds } },
    orderBy: { createdAt: "desc" },
    select:  { id: true, entityId: true, status: true, errorMessage: true, attempt: true, maxAttempt: true, updatedAt: true },
  });

const findEmployeePayDay = async (employeeId) =>
  (await prisma.employee.findUnique({ where: { id: employeeId }, select: { payDay: true } }))?.payDay ?? null;

module.exports = {
  findAll, count, findById, findByEmployeeAndPeriod, findOverlapping,
  findPreviousPayroll, findEmployeePayDay, findScheduleDates,
  create, update, replaceAutoItems, getGenerationData,
  findByEmployee, countByEmployee, findBpjsData, findIncomeRecapData, findTaxSetting, findTaxYearPayrolls, findPriorIncomes, findPph21ReportData, remove,
  createItem, updateItem, deleteItem,
  upsertOverride, deleteOverride, restoreOverride, updateOverrideAutoAmounts,
  findEmployeesForBulkGenerate, findPayrollSyncJobs,
  findJkpWageCap, findPph21IdTku,
};
