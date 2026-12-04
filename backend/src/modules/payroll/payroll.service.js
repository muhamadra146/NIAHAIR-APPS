const { StatusCodes } = require("http-status-codes");
const { Prisma }      = require("@prisma/client");
const AppError        = require("../../common/errors/AppError");
const { paginate, paginationMeta } = require("../../utils/pagination");
const { resolveOrderBy } = require("../../utils/sort");
const { wibDateStr, wibDayEnd } = require("../../utils/date");
const { buildWorkPeriod, DEFAULT_PAY_DAY, isWorkPeriod } = require("../../utils/payPeriod");
const { computeMealAllowance, computeTransportAllowance, computeProration, computeRangeProration, rangeProrationLabel, computeAlphaDays, countUnscheduledDays, isOutsideEmployment, computeEmployerBpjs, bpjsBaseOf, employerBpjsFields, PRESENT_STATUSES } = require("./payroll.calc");
const { computePayrollTax, isTaxable, taxPeriodOf, TAX_ITEM_CATEGORIES, priorIncomeAsSlip } = require("./payroll.tax");
const repo            = require("./payroll.repository");
const notification = require("../notification/notification.service");
const { createSyncJob, retrySync } = require("../syncQueue/syncQueue.service");

const ORDER_MAP = {
  periodStart:    { periodStart: "asc" },
  "-periodStart": { periodStart: "desc" },
  createdAt:      { createdAt: "asc" },
  "-createdAt":   { createdAt: "desc" },
  status:         { status: "asc" },
  "-status":      { status: "desc" },
};
const prisma          = require("../../config/prisma");

// ── Money helper ──────────────────────────────────────────────────────────────
const D = (v) => new Prisma.Decimal(String(v ?? 0));

// ── Period helpers ────────────────────────────────────────────────────────────
const toDateOnly = (d) => {
  const date = new Date(d);
  date.setUTCHours(0, 0, 0, 0);
  return date;
};

// Tanggal YYYY-MM-DD harus ada di kalender (2026-02-30 ditolak, tidak digeser ke 2 Maret)
const parseCalendarDate = (value, label) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value));
  const date = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
  if (!date || date.toISOString().slice(0, 10) !== String(value)) {
    throw new AppError(`${label} tidak valid (format TTTT-BB-HH dan harus tanggal yang ada)`, StatusCodes.BAD_REQUEST);
  }
  return date;
};

// Build [periodStart, periodEnd] from YYYY-MM string → full calendar month
const buildPeriod = (yearMonth) => {
  const [y, m] = yearMonth.split("-").map(Number);
  const periodStart = toDateOnly(new Date(Date.UTC(y, m - 1, 1)));
  const periodEnd   = toDateOnly(new Date(Date.UTC(y, m, 0)));   // last day of month
  return { periodStart, periodEnd };
};

// Periode gaji dari payDay: lihat utils/payPeriod (dipakai juga oleh Komisi Saya)

// ── Generate payroll items from raw data ──────────────────────────────────────
// Home Service tidak dihitung di payroll: dibayar lewat komisi kategori HS
// (job Home Service + tarif bawaan per jumlah staf), lihat COM-013 & COM-016.
const buildItems = (salarySetting, schedules, attendances, commissions, activeLoans, unusedLeavePayouts = [], approvedLatePermissions = [], holidays = [], omsetBonusTiers = [], branchOmset = 0, periodStart = null, periodEnd = null, employment = null) => {
  const s = salarySetting;
  // Tanggal masuk / resign karyawan (PAY-001: masuk/keluar di tengah periode)
  const hireDate   = employment?.hireDate   ?? null;
  const resignDate = employment?.resignDate ?? null;
  const hasPeriod  = Boolean(periodStart && periodEnd);

  // Holiday date set for O(1) lookup
  const holidaySet = new Set(
    holidays.map((h) => new Date(h.date).toISOString().split("T")[0])
  );

  // Working days = schedules that are WORKING (not OFF)
  const workingSchedules = schedules.filter((sc) => sc.status === "WORKING");
  const workingDays      = workingSchedules.length;

  // Kerja hari libur (PAY-018) = libur nasional yang DIJADWALKAN kerja oleh manager (permintaan masuk)
  // DAN benar-benar dihadiri. Datang sendiri saat jadwal OFF tidak dibayar.
  const presentDateSet = new Set(
    attendances.filter((a) => PRESENT_STATUSES.includes(a.status)).map((a) => new Date(a.workDate).toISOString().split("T")[0])
  );
  const scheduledWorkDates = new Set(
    workingSchedules
      .filter((sc) => !(sc.shift && !sc.shift.startTime)) // shift "Day Off" tanpa jam = libur
      .map((sc) => new Date(sc.workDate).toISOString().split("T")[0])
  );
  const holidayWorkingDays = [...presentDateSet].filter((d) => holidaySet.has(d) && scheduledWorkDates.has(d)).length;

  // Present days = attendance with actual check-in (PRESENT/LATE/EARLY_LEAVE/HALF_DAY)
  const presentDays = attendances.filter((a) => PRESENT_STATUSES.includes(a.status)).length;
  // Potongan Absen (PAY-019): hanya alpha — hari kerja tanpa absensi hadir; OFF, libur nasional,
  // Cuti/Izin/Sakit dan hari di luar masa kerja tidak dihitung
  const absentDays  = hasPeriod
    ? computeAlphaDays({ periodStart, periodEnd, schedules, attendances, holidays, hireDate, resignDate })
    : Math.max(workingDays - presentDays, 0);

  // Gaji pokok proporsional bila masuk/keluar di tengah periode (PAY-001).
  // Mode Rentang Tanggal (periode bukan satu periode gaji penuh): hari kalender ÷ hari bulan kalender,
  // per bagian bulan (keputusan user 2026-10-18). Mode Per Bulan tidak berubah.
  const isRange   = hasPeriod && !isWorkPeriod(periodStart, periodEnd);
  const proration = !hasPeriod
    ? { prorated: false }
    : isRange
      ? computeRangeProration({ periodStart, periodEnd, hireDate, resignDate })
      : computeProration({ periodStart, periodEnd, schedules, hireDate, resignDate });
  const baseSalaryAmount = proration.prorated ? D(s.baseSalary).mul(proration.factor) : D(s.baseSalary);
  const tunjanganAmount  = proration.prorated ? D(s.tunjangan ?? 0).mul(proration.factor) : D(s.tunjangan ?? 0);

  // Sum minutes
  const totalOvertimeMinutes   = attendances.reduce((acc, a) => acc + (a.overtimeMinutes   ?? 0), 0);

  // Bracket-based late deduction — per occurrence
  const latePerm = new Set(
    approvedLatePermissions.map((p) => new Date(p.date).toISOString().split("T")[0])
  );
  const lateDeductionTotal = attendances.reduce((acc, a) => {
    const mins = a.lateMinutes ?? 0;
    if (mins <= 0) return acc;
    const dateKey = new Date(a.workDate).toISOString().split("T")[0];
    if (latePerm.has(dateKey)) return acc;
    if (mins <= 30) return acc + Number(s.lateDeductionBracket1 ?? 0);
    if (mins <= 60) return acc + Number(s.lateDeductionBracket2 ?? 0);
    return acc + Number(s.lateDeductionBracket3 ?? 0);
  }, 0);

  // Transport (PAY-018): pembagi = hari periode − hari OFF; tiap hari tidak hadir dipotong tarif harian
  const transport = hasPeriod
    ? computeTransportAllowance({ monthlyAmount: s.transportAllowance, periodStart, periodEnd, schedules, attendances, holidays, hireDate, resignDate, rangeFactor: isRange ? proration.factor : null })
    : { amount: D(s.transportAllowance), absentDays: 0, divisor: 0, dailyRate: D(0) };
  const transportAmount = transport.amount;

  // Uang makan (PAY-018): per hari masuk; setengah bila pulang sebelum batas setengah hari
  const meal = computeMealAllowance({ ratePerDay: s.mealAllowancePerDay, attendances, schedules });

  // Commissions total
  const totalCommission = commissions.reduce((acc, c) => acc + Number(c.commissionAmount), 0);

  // Overtime (regular)
  const overtimeAmount = D(totalOvertimeMinutes).mul(D(s.overtimeRatePerHour)).div(D(60));

  // Holiday rate per day
  const holidayWorkAmount = D(holidayWorkingDays).mul(D(s.holidayRatePerDay ?? 0));

  // Iuran BPJS karyawan dari Dasar Upah BPJS bila diisi, selain itu gaji pokok penuh (PAY-039)
  const bpjsBase      = D(bpjsBaseOf(s) ?? 0);
  const bpjsJht       = bpjsBase.mul(D(s.bpjsJhtPercent)).div(D(100));
  const bpjsJp        = bpjsBase.mul(D(s.bpjsJpPercent)).div(D(100));

  // BPJS Kesehatan: calculated but only added to items if percent is set (configurable for future)
  const kesehatanPct  = Number(s.bpjsKesehatanEmployeePercent ?? 0);
  const bpjsKesehatan = kesehatanPct > 0
    ? bpjsBase.mul(D(kesehatanPct)).div(D(100))
    : D(0);

  // Kasbon deduction = sum cicilan per loan — gunakan Math.min agar cicilan terakhir
  // tidak melebihi sisa (Bug fix #1: partial last installment)
  const kasbonTotal = activeLoans.reduce(
    (acc, l) => acc + Math.min(Number(l.monthlyDeduction), Number(l.remainingAmount)),
    0
  );

  const items = [];

  const addItem = (type, category, label, amount, quantity = null, rate = null) => {
    const amt = D(amount);
    if (amt.lte(0)) return;
    items.push({ type, category, label, amount: amt, quantity: quantity ? D(quantity) : null, rate: rate ? D(rate) : null, isAuto: true });
  };

  // INCOME
  if (proration.range) {
    // quantity diisi → slip proporsional (BPJS perusahaan tetap dari gaji pokok penuh, computeEmployerBpjs)
    const label = rangeProrationLabel(proration.parts);
    const days  = proration.employedDays;
    addItem("INCOME", "gaji", `Gaji Pokok (${label})`, baseSalaryAmount, days, days > 0 ? baseSalaryAmount.div(D(days)) : null);
  } else if (proration.prorated) {
    addItem("INCOME", "gaji", `Gaji Pokok (${proration.employedWorkDays}/${proration.divisor} hari kerja)`, baseSalaryAmount, proration.employedWorkDays, D(s.baseSalary).div(D(proration.divisor)));
  } else {
    addItem("INCOME", "gaji",            "Gaji Pokok",                      baseSalaryAmount);
  }
  addItem("INCOME", "makan",           meal.halfDays > 0 ? `Uang Makan (${meal.fullDays} penuh, ${meal.halfDays} setengah hari)` : "Uang Makan", meal.amount, meal.units, s.mealAllowancePerDay);
  if (proration.range) {
    const days = proration.employedDays;
    addItem("INCOME", "tunjangan", `Tunjangan (${rangeProrationLabel(proration.parts)})`, tunjanganAmount, days, days > 0 ? tunjanganAmount.div(D(days)) : null);
  } else if (proration.prorated) {
    addItem("INCOME", "tunjangan", `Tunjangan (${proration.employedWorkDays}/${proration.divisor} hari kerja)`, tunjanganAmount, proration.employedWorkDays, D(s.tunjangan ?? 0).div(D(proration.divisor)));
  } else {
    addItem("INCOME", "tunjangan",       "Tunjangan",                       tunjanganAmount);
  }
  addItem("INCOME", "transport",       transport.absentDays > 0 ? `Tunjangan Transport (potong ${transport.absentDays} hari tidak hadir)` : "Tunjangan Transport", transportAmount, transport.divisor ? (transport.employedWorkDays ?? transport.divisor) - transport.absentDays : null, transport.divisor ? transport.dailyRate : null);
  addItem("INCOME", "komisi",          "Komisi",                          totalCommission);
  addItem("INCOME", "lembur",          "Lembur",                          overtimeAmount, totalOvertimeMinutes, D(s.overtimeRatePerHour).div(D(60)));
  addItem("INCOME", "libur_kerja",     "Kerja di Hari Libur",             holidayWorkAmount, holidayWorkingDays, s.holidayRatePerDay ?? 0);

  // Omset bonus — cari tier tertinggi yang dicapai
  if (omsetBonusTiers.length > 0 && branchOmset > 0) {
    // Tiers sudah diurutkan ascending berdasarkan minimumOmset (dari repo)
    // Cari tier tertinggi yang omset aktual >= minimumOmset
    let hitTier = null;
    for (const tier of omsetBonusTiers) {
      if (branchOmset >= Number(tier.minimumOmset)) {
        hitTier = tier;
      }
    }
    if (hitTier) {
      const bonusAmount = D(branchOmset).mul(D(hitTier.percentage)).div(D(100));
      addItem(
        "INCOME",
        "bonus_omset",
        `Bonus Omset (${hitTier.percentage}% × ${new Intl.NumberFormat("id-ID").format(branchOmset)})`,
        bonusAmount,
        null,
        hitTier.percentage,
      );
    }
  }

  // Payout cuti tahunan tidak terpakai (hanya bulan Desember)
  for (const q of unusedLeavePayouts) {
    const unusedDays = q.totalDays - q.usedDays;
    if (unusedDays > 0) {
      const amount = D(unusedDays).mul(D(q.leaveType.unusedDayPayoutRate));
      addItem("INCOME", "payout_cuti", `Payout Cuti Sisa – ${q.leaveType.name}`, amount, unusedDays, q.leaveType.unusedDayPayoutRate);
    }
  }

  // DEDUCTION
  addItem("DEDUCTION", "absen",          "Potongan Alpha",          D(s.absentDeductionPerDay).mul(D(absentDays)), absentDays, s.absentDeductionPerDay);
  addItem("DEDUCTION", "terlambat",      "Potongan Terlambat",      lateDeductionTotal);
  // Pulang cepat tidak dipotong per menit (PAY-019): cukup memengaruhi uang makan (setengah hari, PAY-018)
  addItem("DEDUCTION", "bpjs_jht",       "BPJS JHT",                bpjsJht);
  addItem("DEDUCTION", "bpjs_jp",        "BPJS JP",                 bpjsJp);
  if (!bpjsKesehatan.isZero()) {
    addItem("DEDUCTION", "bpjs_kesehatan", "BPJS Kesehatan",        bpjsKesehatan);
  }
  addItem("DEDUCTION", "kasbon",         "Potongan Kasbon",         kasbonTotal);

  const grossIncome     = items.filter((i) => i.type === "INCOME")    .reduce((a, i) => a.plus(i.amount), D(0));
  const totalDeductions = items.filter((i) => i.type === "DEDUCTION") .reduce((a, i) => a.plus(i.amount), D(0));
  const netSalary       = grossIncome.minus(totalDeductions);

  return {
    items, grossIncome, totalDeductions, netSalary,
    meta: { workingDays, presentDays, absentDays, holidayWorkingDays, transportAbsentDays: transport.absentDays, transportDivisor: transport.divisor, mealUnits: meal.units, prorated: Boolean(proration.prorated) },
  };
};

// ── PPh 21 (PAY-037) ──────────────────────────────────────────────────────────

const NO_TAX_FIELDS = { taxPeriod: null, taxPtkpStatus: null, taxGross: null, taxMethod: null, taxTerRate: null, pph21: D(0) };

/**
 * Tambah item PPh 21 ke hasil buildItems lalu hitung ulang total slip.
 * Slip dengan tanggal gajian < 2027-01-01 tidak dihitung; status PTKP kosong → masa pajak dicatat
 * tanpa PPh (payroll tidak bisa disetujui sampai PTKP diisi dan dihitung ulang).
 */
/** Total slip dari semua item (otomatis + manual) */
const slipTotals = (items) => {
  const grossIncome     = items.filter((i) => i.type === "INCOME")   .reduce((a, i) => a.plus(D(i.amount)), D(0));
  const totalDeductions = items.filter((i) => i.type === "DEDUCTION").reduce((a, i) => a.plus(D(i.amount)), D(0));
  return { grossIncome, totalDeductions, netSalary: grossIncome.minus(totalDeductions) };
};

/**
 * @param manualItems item manual yang sudah tersimpan (PAY-038) — ikut bruto pajak & total slip,
 *                    tetapi tidak dikembalikan di `items` (yang disimpan ulang hanya item otomatis)
 */
const applyPayrollTax = async (built, { employeeId, periodEnd, salarySetting, employment, excludeId = null, manualItems = [] }) => {
  const items = built.items.filter((i) => !TAX_ITEM_CATEGORIES.includes(i.category));
  // BPJS perusahaan saat slip dihitung (termasuk JKP) — disimpan di slip bersama kolom pajak (PAY-039)
  const jkpWageCap = await repo.findJkpWageCap();
  const employer   = computeEmployerBpjs({ items, setting: salarySetting, forNewSlip: true, jkpWageCap });
  const bpjsFields = employerBpjsFields(employer);
  if (!isTaxable(periodEnd)) return { ...built, items, ...slipTotals([...items, ...manualItems]), taxFields: { ...NO_TAX_FIELDS, ...bpjsFields } };

  const year       = Number(taxPeriodOf(periodEnd).slice(0, 4));
  const [setting, appSlips, priorIncomes] = await Promise.all([
    repo.findTaxSetting(year),
    repo.findTaxYearPayrolls(employeeId, year, excludeId),
    repo.findPriorIncomes({ employeeId, year }),
  ]);
  // Gaji Sebelum Aplikasi (PAY-041) ikut sebagai slip sebelumnya: bruto, iuran JHT/JP, PPh yang sudah dipotong
  const priorSlips = [...(priorIncomes ?? []).map(priorIncomeAsSlip), ...(appSlips ?? [])];
  if (!setting) throw new AppError(`Tarif PPh 21 tahun ${year} belum diatur`, StatusCodes.UNPROCESSABLE_ENTITY);

  const allItems = [...items, ...manualItems];
  const tax = computePayrollTax({
    items:          allItems,
    employer,
    periodEnd,
    ptkpStatus:     employment?.ptkpStatus ?? null,
    employmentType: employment?.taxEmploymentType ?? "PERMANENT",
    resignDate:     employment?.resignDate ?? null,
    setting,
    priorSlips,
  });

  if (tax.missingPtkp) {
    return { ...built, items, ...slipTotals(allItems), taxFields: { ...NO_TAX_FIELDS, ...bpjsFields, taxPeriod: tax.taxPeriod } };
  }

  if (tax.item) items.push({ ...tax.item, amount: D(tax.item.amount), quantity: null, rate: null, isAuto: true });

  return {
    ...built,
    items,
    ...slipTotals([...items, ...manualItems]),
    taxFields: {
      ...bpjsFields,
      taxPeriod:     tax.taxPeriod,
      taxPtkpStatus: tax.taxPtkpStatus,
      taxGross:      D(tax.taxGross),
      taxMethod:     tax.taxMethod,
      taxTerRate:    tax.taxTerRate == null ? null : D(tax.taxTerRate),
      pph21:         D(tax.pph21),
    },
  };
};

// ── Commission breakdown helper ───────────────────────────────────────────────
const buildCommissionBreakdown = (commissions) =>
  commissions.map((c) => ({
    id:               c.id,
    commissionAmount: Number(c.commissionAmount),
    approvedAt:       c.approvedAt,
    treatmentName:    c.treatmentAssignment?.treatmentItem?.item?.name ?? null,
  }));

// ── Service functions ─────────────────────────────────────────────────────────

const getAll = async ({ page = 1, limit = 20, employeeId, branchId, status, yearMonth, sortBy }) => {
  const { skip, take } = paginate(page, limit);
  const orderBy = resolveOrderBy(sortBy, ORDER_MAP, "-periodStart");
  const where = {};
  if (employeeId) where.employeeId = employeeId;
  if (branchId)   where.branchId   = branchId;
  if (status)     where.status     = status;
  if (yearMonth) {
    const { periodStart, periodEnd } = buildPeriod(yearMonth);
    where.periodStart = { gte: periodStart, lte: periodEnd };
  }
  const [rows, total] = await Promise.all([repo.findAll({ skip, take, where, orderBy }), repo.count(where)]);
  return { data: await withAccurateSync(rows), meta: paginationMeta(total, page, limit) };
};

/**
 * Gaji Sebelum Aplikasi di masa pajak yang sama dengan slip (PAY-041 — pembayaran terpisah, mis. THR
 * di luar aplikasi). PPh 21 slip ini dihitung dari total masa itu.
 */
const findPriorIncomesSameMasa = async (employeeId, taxPeriod) => {
  if (!taxPeriod) return [];
  const rows = (await repo.findPriorIncomes({ employeeId, year: taxPeriod.slice(0, 4) })) ?? [];
  return rows.filter((r) => r.taxPeriod === taxPeriod);
};

const priorIncomeGross = (r) => ["salary", "otherAllowance", "insurancePremium", "bonus"].reduce((s, k) => s + Number(r[k] ?? 0), 0);

const sameMasaWarning = (rows) => {
  if (rows.length === 0) return null;
  const gross = rows.reduce((s, r) => s + priorIncomeGross(r), 0);
  return `Masa pajak slip ini juga punya Gaji Sebelum Aplikasi (bruto Rp ${gross.toLocaleString("id-ID")}). `
    + "PPh 21 dihitung dari total keduanya — pastikan isinya hanya pembayaran terpisah (mis. THR), bukan gaji yang sama, agar tidak dobel.";
};

const getById = async (id) => {
  const payroll = await repo.findById(id);
  if (!payroll) throw new AppError("Payroll tidak ditemukan", StatusCodes.NOT_FOUND);
  const [withSync] = await withAccurateSync([payroll]);
  const sameMasa = await findPriorIncomesSameMasa(payroll.employeeId, payroll.taxPeriod);
  return {
    ...withSync,
    priorIncomesSameMasa: sameMasa.map((r) => ({
      id: r.id, taxPeriod: r.taxPeriod, gross: priorIncomeGross(r), pph21Withheld: Number(r.pph21Withheld ?? 0), notes: r.notes ?? null,
    })),
  };
};

/**
 * Status jurnal Accurate per payroll PAID, dari antrian sync terbaru:
 *   SYNCED  — jurnal sudah ada di Accurate (accurateJournalId)
 *   FAILED  — job gagal (errorMessage ditampilkan, bisa "Coba lagi")
 *   PENDING — menunggu / sedang diproses antrian
 */
const withAccurateSync = async (payrolls) => {
  const paidIds = payrolls.filter((p) => p.status === "PAID" && !p.accurateJournalId).map((p) => p.id);
  const jobs    = paidIds.length > 0 ? ((await repo.findPayrollSyncJobs(paidIds)) ?? []) : [];
  const latest  = new Map();
  for (const j of jobs) if (!latest.has(j.entityId)) latest.set(j.entityId, j);

  return payrolls.map((p) => {
    if (p.status !== "PAID") return p;
    if (p.accurateJournalId) return { ...p, accurateSync: { status: "SYNCED", errorMessage: null, jobId: null } };
    const job = latest.get(p.id);
    const failed = job?.status === "FAILED";
    return {
      ...p,
      accurateSync: {
        status:       failed ? "FAILED" : "PENDING",
        // PENDING setelah percobaan gagal (akan diulang otomatis) tetap menampilkan alasan terakhir
        errorMessage: job?.errorMessage ?? null,
        jobId:        job?.id ?? null,
      },
    };
  });
};

/**
 * "Coba lagi" sinkronisasi jurnal payroll PAID yang gagal: ulang job FAILED terakhir,
 * atau buat job baru bila belum ada. Job yang masih menunggu dibiarkan.
 */
const retryAccurateSync = async (id) => {
  const payroll = await repo.findById(id);
  if (!payroll) throw new AppError("Payroll tidak ditemukan", StatusCodes.NOT_FOUND);
  if (payroll.status !== "PAID")
    throw new AppError("Hanya payroll yang sudah dibayar yang dijurnal ke Accurate", StatusCodes.UNPROCESSABLE_ENTITY);
  if (payroll.accurateJournalId)
    throw new AppError("Jurnal payroll ini sudah ada di Accurate", StatusCodes.UNPROCESSABLE_ENTITY);

  const jobs = (await repo.findPayrollSyncJobs([id])) ?? [];
  const job  = jobs[0];
  if (job?.status === "FAILED") await retrySync(job.id);
  else if (!job || job.status === "SUCCESS") await createSyncJob({ entityType: "PAYROLL", entityId: id, direction: "APP_TO_ACCURATE" });
  return getById(id);
};

const DAY_MS = 24 * 60 * 60 * 1000;
const { PAY_DAY_MESSAGE } = require("./payroll.validation");
const isValidPayDay = (v) => /^\d+$/.test(String(v)) && Number(v) >= 1 && Number(v) <= 31;
const wibToday = () => wibDateStr(new Date());
const fmtDay = (d) =>
  new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Periode payroll. Mode bulan memakai BULAN KERJA + tanggal gajian karyawan (utils/payPeriod),
 * sama dengan bulk generate dan Komisi Saya. Mode rentang untuk periode transisi / kasus khusus.
 */
const resolveGeneratePeriod = async ({ employeeId, yearMonth, payDay, periodStart: ps, periodEnd: pe }) => {
  if (payDay != null && payDay !== "" && !isValidPayDay(payDay))
    throw new AppError(PAY_DAY_MESSAGE, StatusCodes.BAD_REQUEST);
  if (yearMonth) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth))
      throw new AppError("Format bulan harus YYYY-MM", StatusCodes.BAD_REQUEST);
    const pd = Number(payDay) || (await repo.findEmployeePayDay(employeeId)) || DEFAULT_PAY_DAY;
    return { ...buildWorkPeriod(pd, yearMonth), payDay: pd, yearMonth };
  }
  if (ps && pe) {
    const periodStart = parseCalendarDate(ps, "Tanggal mulai");
    const periodEnd   = parseCalendarDate(pe, "Tanggal akhir");
    if (periodEnd < periodStart)
      throw new AppError("Tanggal akhir harus setelah tanggal mulai", StatusCodes.BAD_REQUEST);
    return { periodStart, periodEnd, payDate: null, payDay: null, yearMonth: null };
  }
  throw new AppError("Pilih bulan atau rentang tanggal", StatusCodes.BAD_REQUEST);
};

/** Tumpang tindih (error) dan celah dari payroll sebelumnya (peringatan) — lubang tanggal gajian diubah */
const checkPeriodContinuity = async (employeeId, periodStart, periodEnd, excludeId = null) => {
  const overlapping = await repo.findOverlapping(employeeId, periodStart, periodEnd, excludeId);
  const conflict = overlapping
    ? `Sudah ada payroll periode ${fmtDay(overlapping.periodStart)} – ${fmtDay(overlapping.periodEnd)} yang tumpang tindih. ` +
      `Jika tanggal gajian karyawan diubah, buat periode transisi dengan mode "Rentang Tanggal" mulai ${fmtDay(new Date(new Date(overlapping.periodEnd).getTime() + DAY_MS))}.`
    : null;

  const warnings = [];

  // Periode belum selesai → hari yang belum lewat dihitung tidak hadir (transport terpotong)
  if (new Date(periodEnd) >= toDateOnly(wibToday())) {
    warnings.push(
      `Periode belum selesai (berakhir ${fmtDay(periodEnd)}). Hari yang belum dilewati dihitung tidak hadir — ` +
      `hitung ulang payroll setelah periode berakhir.`,
    );
  }

  // Jadwal belum lengkap → hari tanpa jadwal dianggap hari kerja (PAY-018)
  const schedules = await repo.findScheduleDates(employeeId, periodStart, periodEnd);
  const unscheduled = countUnscheduledDays({ periodStart, periodEnd, schedules });
  if (unscheduled > 0) {
    warnings.push(
      `Jadwal belum lengkap: ${unscheduled} hari belum diatur. Hari tanpa jadwal dianggap hari kerja — ` +
      `isi hari libur (OFF) di Jadwal agar potongan transport benar.`,
    );
  }

  const prev = await repo.findPreviousPayroll(employeeId, periodStart);
  if (prev) {
    const expectedStart = new Date(new Date(prev.periodEnd).getTime() + DAY_MS);
    if (new Date(periodStart) > expectedStart) {
      warnings.push(
        `Ada celah ${fmtDay(expectedStart)} – ${fmtDay(new Date(new Date(periodStart).getTime() - DAY_MS))} yang belum masuk payroll mana pun. ` +
        `Buat dulu payroll periode itu, atau gunakan mode "Rentang Tanggal" bila tanggal gajian karyawan diubah.`,
      );
    }
  }
  return { conflict, warnings };
};

/** Pratinjau periode sebelum generate (dialog Generate / Bulk Generate) */
const previewPeriod = async ({ employeeId, yearMonth, payDay, periodStart, periodEnd }) => {
  if (!employeeId && !payDay)
    throw new AppError("Pilih karyawan atau tanggal gajian", StatusCodes.BAD_REQUEST);
  const period = await resolveGeneratePeriod({ employeeId, yearMonth, payDay, periodStart, periodEnd });
  const { conflict, warnings } = employeeId
    ? await checkPeriodContinuity(employeeId, period.periodStart, period.periodEnd)
    : { conflict: null, warnings: [] };
  return { ...period, conflict, warnings };
};

const generate = async ({ employeeId, branchId, yearMonth, payDay, periodStart: ps, periodEnd: pe, notes }, createdBy) => {
  const { periodStart, periodEnd } = await resolveGeneratePeriod({ employeeId, yearMonth, payDay, periodStart: ps, periodEnd: pe });

  const { conflict, warnings } = await checkPeriodContinuity(employeeId, periodStart, periodEnd);
  if (conflict) throw new AppError(conflict, StatusCodes.CONFLICT);

  const { salarySetting, schedules, attendances, commissions, activeLoans, unusedLeavePayouts, approvedLatePermissions, holidays, omsetBonusTiers, branchOmset, employment } =
    await repo.getGenerationData(employeeId, branchId, periodStart, periodEnd);

  // Periode seluruhnya sebelum Tanggal Masuk / sesudah tanggal resign → tidak ada yang dibayar
  if (isOutsideEmployment({ periodStart, periodEnd, hireDate: employment?.hireDate, resignDate: employment?.resignDate }))
    throw new AppError("Periode di luar masa kerja karyawan", StatusCodes.UNPROCESSABLE_ENTITY);

  if (!salarySetting)
    throw new AppError("Pengaturan gaji aktif untuk karyawan ini belum ada. Atur di Settings → Gaji Karyawan.", StatusCodes.BAD_REQUEST);

  const { items, grossIncome, totalDeductions, netSalary, taxFields } = await applyPayrollTax(
    buildItems(salarySetting, schedules, attendances, commissions, activeLoans, unusedLeavePayouts, approvedLatePermissions, holidays, omsetBonusTiers, branchOmset, periodStart, periodEnd, employment),
    { employeeId, periodEnd, salarySetting, employment },
  );

  const payroll = await prisma.$transaction(async (tx) => {
   const created = await tx.payroll.create({
    data: {
      employeeId,
      branchId,
      periodStart,
      periodEnd,
      grossIncome,
      totalDeductions,
      netSalary,
      ...taxFields,
      status:    "DRAFT",
      notes:     notes ?? null,
      createdBy: createdBy ?? null,
      items: { createMany: { data: items } },
    },
    include: {
      employee: { select: { id: true, name: true, employeeCode: true, role: { select: { id: true, code: true, name: true } }, homeBranch: { select: { id: true, code: true, name: true } } } },
      branch:   { select: { id: true, code: true, name: true } },
      items:    { orderBy: [{ type: "asc" }, { category: "asc" }] },
    },
   });
   // Komisi di slip ini dicatat ke payroll ini → saat dibayar, hanya komisi ini yang jadi PAID
   if (commissions.length > 0) {
     const linked = await tx.commission.updateMany({
       where: { id: { in: commissions.map((c) => c.id) }, payrollId: null },
       data:  { payrollId: created.id },
     });
     // Komisi sempat diambil payroll lain (generate bersamaan) → batalkan agar tidak dibayar dua kali
     if (linked.count !== commissions.length) {
       throw new AppError("Sebagian komisi baru saja masuk payroll lain. Silakan generate ulang.", StatusCodes.CONFLICT);
     }
   }
   return created;
  });

  // Gaji Sebelum Aplikasi di masa yang sama (PAY-041) → ingatkan agar tidak dobel
  const sameMasa = sameMasaWarning(await findPriorIncomesSameMasa(employeeId, taxFields.taxPeriod));
  return { ...payroll, commissionBreakdown: buildCommissionBreakdown(commissions), warnings: sameMasa ? [...(warnings ?? []), sameMasa] : warnings };
};

const recalculate = async (id, userId) => {
  const existing = await repo.findById(id);
  if (!existing) throw new AppError("Payroll tidak ditemukan", StatusCodes.NOT_FOUND);
  if (existing.status !== "DRAFT")
    throw new AppError("Hanya payroll DRAFT yang bisa dihitung ulang", StatusCodes.BAD_REQUEST);

  const { salarySetting, schedules, attendances, commissions, activeLoans, unusedLeavePayouts, approvedLatePermissions, holidays, omsetBonusTiers, branchOmset, employment } =
    await repo.getGenerationData(existing.employeeId, existing.branchId, existing.periodStart, existing.periodEnd, id);

  if (isOutsideEmployment({ periodStart: existing.periodStart, periodEnd: existing.periodEnd, hireDate: employment?.hireDate, resignDate: employment?.resignDate }))
    throw new AppError("Periode di luar masa kerja karyawan", StatusCodes.UNPROCESSABLE_ENTITY);

  if (!salarySetting)
    throw new AppError("Pengaturan gaji aktif untuk karyawan ini belum ada", StatusCodes.BAD_REQUEST);

  // Koreksi Finance (PAY-040) diterapkan pada hasil hitung otomatis, SEBELUM PPh 21 & total dihitung
  const { built, autoAmounts } = applyOverrides(
    buildItems(salarySetting, schedules, attendances, commissions, activeLoans, unusedLeavePayouts, approvedLatePermissions, holidays, omsetBonusTiers, branchOmset, existing.periodStart, existing.periodEnd, employment),
    existing.overrides ?? [],
  );
  const { items, grossIncome, totalDeductions, netSalary, taxFields } = await applyPayrollTax(
    built,
    {
      employeeId: existing.employeeId, periodEnd: existing.periodEnd, salarySetting, employment, excludeId: id,
      // Item manual (PAY-038) tetap ada saat dihitung ulang dan ikut total & PPh 21
      manualItems: (existing.items ?? []).filter((i) => !i.isAuto),
    },
  );

  const commissionIds = commissions.map((c) => c.id);
  // Item, komisi terhubung, dan total disimpan dalam satu transaksi agar selalu konsisten
  const updated = await prisma.$transaction(async (tx) => {
    await repo.replaceAutoItems(id, items, tx);
    await repo.updateOverrideAutoAmounts(id, autoAmounts, tx);
    // Lepas komisi yang tidak lagi memenuhi syarat, lalu hubungkan set terbaru
    await tx.commission.updateMany({
      where: { payrollId: id, status: "APPROVED", id: { notIn: commissionIds } },
      data:  { payrollId: null },
    });
    const linked = await tx.commission.updateMany({
      where: { id: { in: commissionIds }, OR: [{ payrollId: null }, { payrollId: id }] },
      data:  { payrollId: id },
    });
    if (linked.count !== commissionIds.length) {
      throw new AppError("Sebagian komisi baru saja masuk payroll lain. Silakan hitung ulang.", StatusCodes.CONFLICT);
    }
    return repo.update(id, {
      grossIncome,
      totalDeductions,
      netSalary,
      ...taxFields,
      lastRecalculatedBy: userId ?? null,
      lastRecalculatedAt: new Date(),
    }, tx);
  });

  return { ...updated, commissionBreakdown: buildCommissionBreakdown(commissions) };
};

// ── Item gaji manual (PAY-038) ────────────────────────────────────────────────
// Nominal diketik manual; tiap perubahan menghitung ulang payroll (total & PPh 21).

const MANUAL_ITEM_TYPES = {
  thr:                 { type: "INCOME",    label: "THR" },
  bonus_insentif:      { type: "INCOME",    label: "Bonus / Insentif" },
  rapel:               { type: "INCOME",    label: "Rapel / Kekurangan Gaji" },
  // Slip transisi (keputusan owner 2026-12-04): komisi treatment yang dikerjakan SEBELUM aplikasi dipakai —
  // hanya angka uang di slip (faktur & stoknya sudah tercatat cara lama di Accurate)
  komisi_sebelum:      { type: "INCOME",    label: "Komisi sebelum aplikasi" },
  koreksi_lebih_bayar: { type: "DEDUCTION", label: "Koreksi Kelebihan Bayar" },
  potongan_lain:       { type: "DEDUCTION", label: "Potongan Lainnya" },
};

const findDraftForManualItem = async (id) => {
  const payroll = await repo.findById(id);
  if (!payroll) throw new AppError("Payroll tidak ditemukan", StatusCodes.NOT_FOUND);
  if (payroll.status !== "DRAFT") {
    throw new AppError("Item manual hanya bisa diubah saat payroll Draft. Kembalikan ke Draft terlebih dahulu.", StatusCodes.UNPROCESSABLE_ENTITY);
  }
  return payroll;
};

const findManualItem = (payroll, itemId) => {
  const item = payroll.items.find((i) => i.id === itemId);
  if (!item) throw new AppError("Item tidak ditemukan di payroll ini", StatusCodes.NOT_FOUND);
  if (item.isAuto) throw new AppError("Item otomatis tidak bisa diubah manual — ubah data sumbernya lalu hitung ulang", StatusCodes.UNPROCESSABLE_ENTITY);
  return item;
};

/** Jalankan perubahan item lalu hitung ulang; bila hitung ulang gagal, perubahan item dibatalkan */
const withRecalculate = async (id, userId, change, undo) => {
  const changed = await change();
  try {
    return await recalculate(id, userId);
  } catch (err) {
    await undo(changed);
    throw err;
  }
};

const addManualItem = async (id, { category, amount, notes }, userId) => {
  await findDraftForManualItem(id);
  const def = MANUAL_ITEM_TYPES[category];
  if (!def) throw new AppError("Jenis item tidak valid", StatusCodes.BAD_REQUEST);
  return withRecalculate(
    id, userId,
    () => repo.createItem({
      payrollId: id, type: def.type, category, label: def.label,
      amount: D(amount), isAuto: false, notes, createdBy: userId ?? null,
    }),
    (created) => repo.deleteItem(created.id),
  );
};

const updateManualItem = async (id, itemId, { amount, notes }, userId) => {
  const item = findManualItem(await findDraftForManualItem(id), itemId);
  return withRecalculate(
    id, userId,
    () => repo.updateItem(itemId, { amount: D(amount), notes }),
    () => repo.updateItem(itemId, { amount: item.amount, notes: item.notes }),
  );
};

const deleteManualItem = async (id, itemId, userId) => {
  const item = findManualItem(await findDraftForManualItem(id), itemId);
  return withRecalculate(
    id, userId,
    () => repo.deleteItem(itemId),
    () => repo.createItem({
      id: item.id, payrollId: id, type: item.type, category: item.category, label: item.label,
      amount: item.amount, isAuto: false, notes: item.notes, createdBy: item.createdBy ?? null, createdAt: item.createdAt,
    }),
  );
};

// ── Koreksi komponen otomatis (PAY-040, keputusan owner 2026-12-04) ───────────
// Finance boleh mengganti angka komponen yang BERGANTUNG ABSENSI pada slip Draft (mis. slip transisi saat
// aplikasi mulai dipakai di tengah periode). Gaji pokok & tunjangan tetap dari Setting Gaji (dasar BPJS),
// komisi lewat item "Komisi sebelum aplikasi", BPJS & PPh 21 selalu dihitung ulang otomatis.

const OVERRIDABLE_COMPONENTS = {
  makan:       { type: "INCOME",    label: "Uang Makan" },
  transport:   { type: "INCOME",    label: "Tunjangan Transport" },
  lembur:      { type: "INCOME",    label: "Lembur" },
  libur_kerja: { type: "INCOME",    label: "Kerja di Hari Libur" },
  absen:       { type: "DEDUCTION", label: "Potongan Alpha" },
  terlambat:   { type: "DEDUCTION", label: "Potongan Terlambat" },
};

/**
 * Terapkan koreksi Finance ke hasil buildItems. Komponen yang tidak muncul otomatis (angka 0) tetap bisa diisi.
 * @returns {{ built, autoAmounts: Map<category, Decimal> }} autoAmounts = angka otomatis sebelum dikoreksi
 */
function applyOverrides(built, overrides = []) {
  const autoAmounts = new Map();
  if (!overrides.length) return { built, autoAmounts };
  const items = [...built.items];
  for (const o of overrides) {
    const def = OVERRIDABLE_COMPONENTS[o.category];
    if (!def) continue;
    const idx  = items.findIndex((i) => i.isAuto && i.category === o.category);
    const auto = idx >= 0 ? D(items[idx].amount) : D(0);
    autoAmounts.set(o.category, auto);
    // Jumlah × tarif tidak lagi cocok dengan angka koreksi → dikosongkan agar tidak menyesatkan
    // Koreksi menjadi 0 → baris dibuang (jurnal & laporan tanpa baris Rp 0); catatan koreksinya tetap tampil di slip
    const corrected = { type: def.type, category: o.category, amount: D(o.amount), quantity: null, rate: null, isAuto: true };
    if (idx >= 0) {
      if (corrected.amount.gt(0)) items[idx] = { ...items[idx], ...corrected };
      else items.splice(idx, 1);
    } else if (corrected.amount.gt(0)) {
      items.push({ ...corrected, label: def.label });
    }
  }
  return { built: { ...built, items }, autoAmounts };
}

const findDraftForOverride = async (id) => {
  const payroll = await repo.findById(id);
  if (!payroll) throw new AppError("Payroll tidak ditemukan", StatusCodes.NOT_FOUND);
  if (payroll.status !== "DRAFT") {
    throw new AppError("Komponen hanya bisa dikoreksi saat payroll Draft. Kembalikan ke Draft terlebih dahulu.", StatusCodes.UNPROCESSABLE_ENTITY);
  }
  return payroll;
};

const assertOverridable = (category) => {
  if (!OVERRIDABLE_COMPONENTS[category]) {
    throw new AppError(
      "Komponen ini tidak bisa dikoreksi. Yang bisa: uang makan, transport, lembur, kerja hari libur, potongan alpha, potongan terlambat. Gaji pokok/tunjangan lewat Setting Gaji, komisi lewat item manual.",
      StatusCodes.BAD_REQUEST,
    );
  }
};

/** Isi / ganti angka komponen; slip langsung dihitung ulang (PPh 21 & total) */
const setOverride = async (id, category, { amount, reason }, userId) => {
  assertOverridable(category);
  const payroll  = await findDraftForOverride(id);
  const previous = (payroll.overrides ?? []).find((o) => o.category === category);
  const current  = payroll.items.find((i) => i.isAuto && i.category === category);
  return withRecalculate(
    id, userId,
    () => repo.upsertOverride({
      payrollId: id, category, amount: D(amount), reason, createdBy: userId ?? null,
      autoAmount: previous ? D(previous.autoAmount) : D(current?.amount ?? 0),
    }),
    () => (previous ? repo.restoreOverride(previous) : repo.deleteOverride(id, category)),
  );
};

/** Kembalikan komponen ke angka otomatis */
const removeOverride = async (id, category, userId) => {
  assertOverridable(category);
  const payroll  = await findDraftForOverride(id);
  const previous = (payroll.overrides ?? []).find((o) => o.category === category);
  if (!previous) throw new AppError("Komponen ini belum dikoreksi", StatusCodes.NOT_FOUND);
  return withRecalculate(
    id, userId,
    () => repo.deleteOverride(id, category),
    () => repo.restoreOverride(previous),
  );
};

const submitForApproval = async (id, userId) => {
  const existing = await repo.findById(id);
  if (!existing) throw new AppError("Payroll tidak ditemukan", StatusCodes.NOT_FOUND);
  if (existing.status !== "DRAFT")
    throw new AppError("Hanya payroll DRAFT yang bisa diajukan", StatusCodes.BAD_REQUEST);
  const updated = await repo.update(id, { status: "PENDING_APPROVAL", submittedBy: userId ?? null, submittedAt: new Date() });
  // Notifikasi → Owner, Super Admin & Finance (bulan kerja = bulan mulai periode)
  await notification.payrollPending({
    employeeName:      updated?.employee?.name ?? "karyawan",
    periodLabel:       updated?.periodStart
      ? "Gaji " + new Date(updated.periodStart).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" })
      : "",
    submittedByUserId: userId ?? null,
  });
  return updated;
};

/**
 * Kembalikan ke Draft: PENDING_APPROVAL → DRAFT supaya bisa dihitung ulang
 * (mis. gaji bersih minus yang tidak bisa disetujui). Payroll APPROVED / PAID terkunci (PAY-005).
 */
const revertToDraft = async (id) => {
  const existing = await repo.findById(id);
  if (!existing) throw new AppError("Payroll tidak ditemukan", StatusCodes.NOT_FOUND);
  if (existing.status !== "PENDING_APPROVAL")
    throw new AppError("Hanya payroll yang menunggu persetujuan yang bisa dikembalikan ke Draft", StatusCodes.UNPROCESSABLE_ENTITY);
  return repo.update(id, { status: "DRAFT", submittedBy: null, submittedAt: null });
};

const approve = async (id, approvedBy) => {
  const existing = await repo.findById(id);
  if (!existing) throw new AppError("Payroll tidak ditemukan", StatusCodes.NOT_FOUND);
  if (existing.status !== "PENDING_APPROVAL")
    throw new AppError("Payroll tidak sedang menunggu persetujuan", StatusCodes.BAD_REQUEST);
  // Gaji bersih minus boleh dibuat (diberi peringatan), tapi tidak boleh disetujui sampai
  // absen / potongan dicek dan payroll dihitung ulang — keputusan user 2026-10-17
  if (new Prisma.Decimal(existing.netSalary ?? 0).lt(0)) {
    throw new AppError(
      "Gaji bersih minus. Periksa absen dan potongan, lalu hitung ulang payroll sebelum disetujui.",
      StatusCodes.UNPROCESSABLE_ENTITY,
    );
  }
  // PPh 21 (PAY-037): slip kena pajak wajib dihitung dengan status PTKP karyawan
  if (existing.taxPeriod && !existing.taxPtkpStatus) {
    throw new AppError(
      "Status PTKP karyawan belum diisi, sehingga PPh 21 belum dihitung. Lengkapi status PTKP di data karyawan, kembalikan ke Draft, lalu hitung ulang payroll.",
      StatusCodes.UNPROCESSABLE_ENTITY,
    );
  }
  return repo.update(id, { status: "APPROVED", approvedBy, approvedAt: new Date() });
};

const markAsPaid = async (id, paidBy) => {
  const existing = await repo.findById(id);
  if (!existing) throw new AppError("Payroll tidak ditemukan", StatusCodes.NOT_FOUND);
  if (existing.status !== "APPROVED")
    throw new AppError("Hanya payroll APPROVED yang bisa ditandai dibayar", StatusCodes.BAD_REQUEST);

  // Bug fix #4: kumpulkan loan yang baru PAID_OFF di dalam tx, sync setelah tx

  await prisma.$transaction(async (tx) => {
    const now = new Date();

    await tx.payroll.update({
      where: { id },
      data: { status: "PAID", paidAt: now, paidBy: paidBy ?? null },
    });

    // Tandai PAID tepat komisi yang tercatat di slip ini (bukan menebak dari tanggal)
    await tx.commission.updateMany({
      where: { payrollId: id, status: "APPROVED" },
      data: { status: "PAID", paidAt: now, paidBy: paidBy ?? null },
    });

    // Kasbon: cicil hanya kasbon yang ikut dipotong di slip ini.
    //  · hanya kasbon yang sudah ada saat slip dihitung (generate / hitung ulang terakhir) —
    //    kasbon yang dibuat sesudahnya ikut payroll berikutnya
    //  · total cicilan tidak melebihi nominal "Potongan Kasbon" di slip
    const kasbonTotal = existing.items
      .filter((i) => i.category === "kasbon" && i.type === "DEDUCTION")
      .reduce((a, i) => a.plus(D(i.amount)), D(0));
    if (kasbonTotal.gt(0)) {
      const slipComputedAt = existing.lastRecalculatedAt ?? existing.createdAt;
      const loans = await tx.loan.findMany({
        where: {
          employeeId: existing.employeeId,
          status:     "ACTIVE",
          // sama dengan saat slip dihitung: hanya kasbon yang mulai paling lambat akhir periode
          ...(existing.periodEnd && { startDate: { lte: wibDayEnd(existing.periodEnd) } }),
          ...(slipComputedAt && { createdAt: { lte: new Date(slipComputedAt) } }),
        },
        orderBy: { createdAt: "asc" },
      });
      let left = kasbonTotal;
      for (const loan of loans) {
        if (left.lte(0)) break;
        // Cicilan terakhir tidak melebihi sisa kasbon (Bug fix #1), dan tidak melebihi sisa potongan slip
        const repayAmt = Prisma.Decimal.min(D(loan.monthlyDeduction), D(loan.remainingAmount), left);
        if (repayAmt.lte(0)) continue;
        const alreadyRepaid = await tx.loanRepayment.findFirst({ where: { loanId: loan.id, payrollId: id } });
        if (alreadyRepaid) continue;
        const newRemaining = D(loan.remainingAmount).minus(repayAmt);
        const newStatus    = newRemaining.lte(0) ? "PAID_OFF" : "ACTIVE";
        await tx.loanRepayment.create({
          data: { loanId: loan.id, payrollId: id, amount: repayAmt, paidAt: now },
        });
        await tx.loan.update({ where: { id: loan.id }, data: { remainingAmount: newRemaining, status: newStatus } });
        left = left.minus(repayAmt);
      }
    }
  });

  // Enqueue Accurate sync — Jurnal Umum when payroll is PAID
  await createSyncJob({
    entityType: "PAYROLL",
    entityId:   id,
    direction:  "APP_TO_ACCURATE",
  });

  return repo.findById(id);
};

// PAY-005: payroll APPROVED / PAID terkunci — tidak boleh diubah atau dihapus
const LOCKED_STATUSES = ["APPROVED", "PAID"];
const assertNotLocked = (payroll, action) => {
  if (LOCKED_STATUSES.includes(payroll.status)) {
    throw new AppError(
      `Payroll berstatus ${({ APPROVED: "Disetujui", PAID: "Dibayar" })[payroll.status] ?? payroll.status} terkunci dan tidak dapat ${action}. Gunakan Payroll Adjustment untuk koreksi.`,
      StatusCodes.UNPROCESSABLE_ENTITY,
    );
  }
};

const updateNotes = async (id, notes) => {
  const existing = await repo.findById(id);
  if (!existing) throw new AppError("Payroll tidak ditemukan", StatusCodes.NOT_FOUND);
  assertNotLocked(existing, "diubah");
  return repo.update(id, { notes });
};

// ── Employee self-service ─────────────────────────────────────────────────────

const getMy = async ({ employeeId, page = 1, limit = 20, year }) => {
  if (!employeeId) throw new AppError("Data karyawan untuk user ini tidak ditemukan", StatusCodes.BAD_REQUEST);
  const { skip, take } = paginate(page, limit);
  const where = { employeeId, status: { in: ["APPROVED", "PAID"] } };

  // Optional year filter — match payrolls whose periodStart falls within the year
  if (year) {
    where.periodStart = {
      gte: new Date(Date.UTC(year, 0, 1)),
      lte: new Date(Date.UTC(year, 11, 31)),
    };
  }

  const [rows, total] = await Promise.all([
    repo.findByEmployee({ skip, take, where }),
    repo.countByEmployee(where),
  ]);

  // Batch: komisi semua slip di halaman ini dalam SATU query (lewat payrollId, hindari N+1)
  let data;
  if (rows.length === 0) {
    data = [];
  } else {
    const allCommissions = await prisma.commission.findMany({
      where: { payrollId: { in: rows.map((p) => p.id) } },
      select: {
        id: true, commissionAmount: true, approvedAt: true, payrollId: true,
        treatmentAssignment: {
          select: { treatmentItem: { select: { item: { select: { name: true } } } } },
        },
      },
    });

    data = rows.map((p) => {
      const commissions = allCommissions.filter((c) => c.payrollId === p.id);
      return { ...p, commissionBreakdown: buildCommissionBreakdown(commissions) };
    });
  }

  return { data, meta: paginationMeta(total, page, limit) };
};

// ── BPJS report ───────────────────────────────────────────────────────────────

const getBpjsReport = async ({ branchId, yearMonth }) => {
  if (!yearMonth) throw new AppError("yearMonth is required", StatusCodes.BAD_REQUEST);

  const { periodStart, periodEnd } = buildPeriod(yearMonth);
  const payrolls = await repo.findBpjsData({ branchId, periodStart, periodEnd });

  const getAmt = (items, cat) => Number(items.find((i) => i.category === cat)?.amount ?? 0);

  const rows = payrolls.map((p) => {
    const setting    = p.employee.salarySettings?.[0];
    // BPJS perusahaan simpanan slip (PAY-039); slip lama dari gaji pokok PENUH (PAY-001) — helper yang sama dengan jurnal Accurate
    const employer   = computeEmployerBpjs({ items: p.items, setting, payroll: p });
    const baseSalary = employer.baseSalary;

    const bpjsJht       = getAmt(p.items, "bpjs_jht");
    const bpjsJp        = getAmt(p.items, "bpjs_jp");
    const bpjsKesehatan = getAmt(p.items, "bpjs_kesehatan");

    const bpjsJhtEmployer       = employer.jht;
    const bpjsJpEmployer        = employer.jp;
    const bpjsKesehatanEmployer = employer.kes;
    const bpjsJkkEmployer       = employer.jkk;
    const bpjsJkmEmployer       = employer.jkm;
    const bpjsJkpEmployer       = employer.jkp ?? 0;

    const totalEmployee = bpjsJht + bpjsJp + bpjsKesehatan;
    const totalEmployer = employer.total;

    const { salarySettings: _ss, ...employee } = p.employee;

    return {
      employee,
      periodStart:   p.periodStart,
      periodEnd:     p.periodEnd,
      status:        p.status,
      baseSalary,
      bpjsJht,       bpjsJhtEmployer,
      bpjsJp,        bpjsJpEmployer,
      bpjsKesehatan, bpjsKesehatanEmployer,
      bpjsJkkEmployer, bpjsJkmEmployer, bpjsJkpEmployer,
      totalEmployee,
      totalEmployer,
      totalBpjs: totalEmployee + totalEmployer,
    };
  });

  const sum = (key) => rows.reduce((s, r) => s + r[key], 0);
  const totals = {
    baseSalary:           sum("baseSalary"),
    bpjsJht:              sum("bpjsJht"),
    bpjsJhtEmployer:      sum("bpjsJhtEmployer"),
    bpjsJp:               sum("bpjsJp"),
    bpjsJpEmployer:       sum("bpjsJpEmployer"),
    bpjsKesehatan:        sum("bpjsKesehatan"),
    bpjsKesehatanEmployer: sum("bpjsKesehatanEmployer"),
    bpjsJkkEmployer:      sum("bpjsJkkEmployer"),
    bpjsJkmEmployer:      sum("bpjsJkmEmployer"),
    bpjsJkpEmployer:      sum("bpjsJkpEmployer"),
    totalEmployee:       sum("totalEmployee"),
    totalEmployer:        sum("totalEmployer"),
    totalBpjs:            sum("totalBpjs"),
  };

  return { data: rows, totals, period: { yearMonth, periodStart, periodEnd } };
};

// ── Rekap Penghasilan (PAY-036) ──────────────────────────────────────────────
// Komponen slip apa adanya + bruto pajak & PPh 21 yang tersimpan di slip (PAY-037).
// Item PPh 21 / pengembalian lebih potong tidak dihitung sebagai penghasilan.

// Kategori item INCOME → kolom rekap; kategori lain (mis. item manual) masuk "lainnya"
const INCOME_RECAP_COLUMNS = {
  gaji:        "gaji",
  tunjangan:   "tunjangan",
  transport:   "transport",
  makan:       "makan",
  komisi:      "komisi",
  lembur:      "lembur",
  libur_kerja: "lembur",
  bonus_omset: "bonus",
  payout_cuti: "payoutCuti",
};

const RECAP_AMOUNT_KEYS = [
  "gaji", "tunjangan", "transport", "makan", "komisi", "lembur", "bonus", "payoutCuti", "lainnya",
  "totalIncome", "potonganAbsen", "koreksi",
  "bpjsJht", "bpjsJp", "bpjsKesehatan",
  "bpjsJhtEmployer", "bpjsJpEmployer", "bpjsKesehatanEmployer", "bpjsJkkEmployer", "bpjsJkmEmployer", "bpjsJkpEmployer",
  "taxGross", "pph21",
  "netSalary",
];

const roundRp = (n) => Math.round(n * 100) / 100;

const buildRecapPeriod = ({ yearMonth, year }) => {
  if (yearMonth) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(yearMonth)) throw new AppError("Format bulan harus YYYY-MM", StatusCodes.BAD_REQUEST);
    return { mode: "MONTH", ...buildPeriod(yearMonth) };
  }
  if (year) {
    if (!/^\d{4}$/.test(String(year))) throw new AppError("Format tahun harus YYYY", StatusCodes.BAD_REQUEST);
    const y = Number(year);
    return {
      mode:        "YEAR",
      periodStart: toDateOnly(new Date(Date.UTC(y, 0, 1))),
      periodEnd:   toDateOnly(new Date(Date.UTC(y, 11, 31))),
    };
  }
  throw new AppError("Pilih bulan atau tahun", StatusCodes.BAD_REQUEST);
};

const toRecapRow = (p) => {
  const row = Object.fromEntries(RECAP_AMOUNT_KEYS.map((k) => [k, 0]));

  for (const item of p.items) {
    const amount = Number(item.amount ?? 0);
    if (TAX_ITEM_CATEGORIES.includes(item.category)) continue;
    if (item.type === "DEDUCTION") {
      if (item.category === "absen" || item.category === "terlambat") row.potonganAbsen += amount;
      else if (item.category === "koreksi_lebih_bayar") row.koreksi += amount;
      else if (item.category === "bpjs_jht")       row.bpjsJht       += amount;
      else if (item.category === "bpjs_jp")        row.bpjsJp        += amount;
      else if (item.category === "bpjs_kesehatan") row.bpjsKesehatan += amount;
      continue;
    }
    row[INCOME_RECAP_COLUMNS[item.category] ?? "lainnya"] += amount;
    row.totalIncome += amount;
  }

  // BPJS perusahaan simpanan slip (PAY-039); slip lama dari gaji pokok PENUH — helper yang sama dengan Laporan BPJS & jurnal
  const employer = computeEmployerBpjs({ items: p.items, setting: p.employee.salarySettings?.[0], payroll: p });
  row.bpjsJhtEmployer       = employer.jht;
  row.bpjsJpEmployer        = employer.jp;
  row.bpjsKesehatanEmployer = employer.kes;
  row.bpjsJkkEmployer       = employer.jkk;
  row.bpjsJkmEmployer       = employer.jkm;
  row.bpjsJkpEmployer       = employer.jkp ?? 0;
  row.taxGross              = Number(p.taxGross ?? 0);
  row.pph21                 = Number(p.pph21 ?? 0);
  row.netSalary             = Number(p.netSalary ?? 0);

  const { salarySettings: _ss, ...employee } = p.employee;
  return { employee, slipCount: 1, periodStart: p.periodStart, periodEnd: p.periodEnd, ...row };
};

const getIncomeRecap = async ({ branchId, yearMonth, year }) => {
  const { mode, periodStart, periodEnd } = buildRecapPeriod({ yearMonth, year });
  const payrolls = await repo.findIncomeRecapData({ branchId, periodStart, periodEnd });

  // Satu baris per karyawan: slip-slip dalam periode dijumlahkan (mode tahun, atau payroll rentang)
  const byEmployee = new Map();
  for (const p of payrolls) {
    const row = toRecapRow(p);
    const acc = byEmployee.get(row.employee.id);
    if (!acc) { byEmployee.set(row.employee.id, row); continue; }
    for (const k of RECAP_AMOUNT_KEYS) acc[k] += row[k];
    acc.slipCount += 1;
    if (row.periodStart < acc.periodStart) acc.periodStart = row.periodStart;
    if (row.periodEnd   > acc.periodEnd)   acc.periodEnd   = row.periodEnd;
  }

  const rows = [...byEmployee.values()].map((r) => {
    for (const k of RECAP_AMOUNT_KEYS) r[k] = roundRp(r[k]);
    return r;
  });
  const totals = Object.fromEntries(
    RECAP_AMOUNT_KEYS.map((k) => [k, roundRp(rows.reduce((s, r) => s + r[k], 0))]),
  );

  return {
    data: rows,
    totals,
    period: { mode, yearMonth: yearMonth ?? null, year: year ? Number(year) : null, periodStart, periodEnd },
  };
};

// ── Bulk generate ─────────────────────────────────────────────────────────────

const bulkGenerate = async ({ branchId, payDay, yearMonth, notes }, createdBy) => {
  if (!yearMonth) throw new AppError("Pilih bulan gaji", StatusCodes.BAD_REQUEST);

  const employees = await repo.findEmployeesForBulkGenerate({ branchId, payDay: payDay ? Number(payDay) : undefined });

  const results = [];
  for (const emp of employees) {
    try {
      const payroll = await generate(
        { employeeId: emp.id, branchId: emp.homeBranchId ?? branchId, yearMonth, payDay: emp.payDay ?? undefined, notes },
        createdBy,
      );
      results.push({ employeeId: emp.id, employeeName: emp.name, employeeCode: emp.employeeCode, status: "created", payrollId: payroll.id, warnings: payroll.warnings });
    } catch (err) {
      results.push({ employeeId: emp.id, employeeName: emp.name, employeeCode: emp.employeeCode, status: "error", message: err.message });
    }
  }

  const created = results.filter((r) => r.status === "created").length;
  const errors  = results.filter((r) => r.status === "error").length;

  return { results, summary: { total: employees.length, created, errors } };
};

const deletePayroll = async (id) => {
  const payroll = await repo.findById(id);
  if (!payroll) throw new AppError("Payroll tidak ditemukan", StatusCodes.NOT_FOUND);
  // Hanya DRAFT / PENDING_APPROVAL yang boleh dihapus (PAY-005). PAID sudah dijurnal ke Accurate
  // dan kasbon sudah dicicil — penghapusan tidak membalik jurnal, jadi ditolak.
  assertNotLocked(payroll, "dihapus");

  await prisma.$transaction(async (tx) => {
    // Lepas semua komisi dari payroll ini → bisa diambil payroll berikutnya
    await tx.commission.updateMany({ where: { payrollId: id }, data: { payrollId: null } });
    await tx.payrollItem.deleteMany({ where: { payrollId: id } });
    await tx.payroll.delete({ where: { id } });
  });

  return { deleted: true };
};

module.exports = {
  getAll, getById, generate, previewPeriod, recalculate, submitForApproval, revertToDraft, approve,
  markAsPaid, retryAccurateSync, updateNotes, getMy, getBpjsReport, getIncomeRecap, bulkGenerate, deletePayroll,
  addManualItem, updateManualItem, deleteManualItem, MANUAL_ITEM_TYPES,
  setOverride, removeOverride, applyOverrides, OVERRIDABLE_COMPONENTS,
};
