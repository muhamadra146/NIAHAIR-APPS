const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const repo     = require("./salary.repository");
const { parseImportSalaryRows } = require("./salary.validation");
const { sortImportErrors } = require("../../common/utils/importRows");

const getByEmployee = async (employeeId) => {
  return repo.findByEmployee(employeeId);
};

const getActive = async (employeeId) => {
  const setting = await repo.findActiveByEmployee(employeeId);
  if (!setting) throw new AppError("Setting gaji aktif tidak ditemukan", StatusCodes.NOT_FOUND);
  return setting;
};

const getById = async (id) => {
  const setting = await repo.findById(id);
  if (!setting) throw new AppError("Setting gaji tidak ditemukan", StatusCodes.NOT_FOUND);
  return setting;
};

// Tanggal berakhir tidak boleh sebelum tanggal berlaku
const assertDateOrder = (effectiveDate, endDate) => {
  if (!endDate) return;
  const start = new Date(effectiveDate);
  const end   = new Date(endDate);
  if (Number.isNaN(start.getTime())) throw new AppError("Tanggal berlaku tidak valid", StatusCodes.BAD_REQUEST);
  if (Number.isNaN(end.getTime()))   throw new AppError("Tanggal berakhir tidak valid", StatusCodes.BAD_REQUEST);
  if (end < start) {
    throw new AppError("Tanggal berakhir tidak boleh sebelum tanggal berlaku", StatusCodes.BAD_REQUEST);
  }
};

// Data simpan setting gaji; isian kosong memakai nilai bawaan (dipakai form & impor Excel)
const toSettingData = (body) => ({
    employeeId:                  body.employeeId,
    baseSalary:                  body.baseSalary,
    mealAllowancePerDay:         body.mealAllowancePerDay         ?? 0,
    tunjangan:                   body.tunjangan                   ?? 0,
    transportAllowance:          body.transportAllowance          ?? 0,
    overtimeRatePerHour:         body.overtimeRatePerHour         ?? 0,
    holidayRatePerDay:           body.holidayRatePerDay           ?? 0,
    lateDeductionPerMinute:      body.lateDeductionPerMinute      ?? 0,
    lateDeductionBracket1:       body.lateDeductionBracket1       ?? 25000,
    lateDeductionBracket2:       body.lateDeductionBracket2       ?? 50000,
    lateDeductionBracket3:       body.lateDeductionBracket3       ?? 75000,
    absentDeductionPerDay:       body.absentDeductionPerDay       ?? 0,
    earlyLeaveDeductionPerMinute: body.earlyLeaveDeductionPerMinute ?? 0,
    bpjsJhtPercent:              body.bpjsJhtPercent              ?? 2,
    bpjsJhtEmployerPercent:      body.bpjsJhtEmployerPercent      ?? 3.7,
    bpjsJpPercent:               body.bpjsJpPercent               ?? 1,
    bpjsJpEmployerPercent:       body.bpjsJpEmployerPercent       ?? 2,
    bpjsKesehatanEmployeePercent: body.bpjsKesehatanEmployeePercent ?? 1,
    bpjsKesehatanEmployerPercent: body.bpjsKesehatanEmployerPercent ?? 4,
    bpjsJkkEmployerPercent:      body.bpjsJkkEmployerPercent      ?? 0,
    bpjsJkmEmployerPercent:      body.bpjsJkmEmployerPercent      ?? 0,
    bpjsJkpEmployerPercent:      body.bpjsJkpEmployerPercent      ?? 0,
    bpjsBaseSalary:              body.bpjsBaseSalary              ?? null,
    effectiveDate:              new Date(body.effectiveDate),
    endDate:                     body.endDate ? new Date(body.endDate) : null,
    isActive:                    body.isActive ?? true,
    notes:                       body.notes ?? null,
});

const createSetting = async (body) => {
  assertDateOrder(body.effectiveDate, body.endDate);
  const setting = await repo.create(toSettingData(body));

  // Deactivate all other active settings for this employee
  if (setting.isActive) {
    await repo.deactivatePrevious(body.employeeId, setting.id);
  }

  return setting;
};

const updateSetting = async (id, body) => {
  const existing = await repo.findById(id);
  if (!existing) throw new AppError("Setting gaji tidak ditemukan", StatusCodes.NOT_FOUND);

  // Nilai efektif = kiriman digabung dengan data tersimpan
  assertDateOrder(
    body.effectiveDate ?? existing.effectiveDate,
    body.endDate !== undefined ? body.endDate : existing.endDate,
  );

  const data = {};
  const fields = [
    "baseSalary", "mealAllowancePerDay", "tunjangan", "transportAllowance",
    "overtimeRatePerHour", "holidayRatePerDay", "lateDeductionPerMinute",
    "lateDeductionBracket1", "lateDeductionBracket2", "lateDeductionBracket3",
    "absentDeductionPerDay", "earlyLeaveDeductionPerMinute",
    "bpjsJhtPercent", "bpjsJhtEmployerPercent",
    "bpjsJpPercent",  "bpjsJpEmployerPercent",
    "bpjsKesehatanEmployeePercent", "bpjsKesehatanEmployerPercent",
    "bpjsJkkEmployerPercent", "bpjsJkmEmployerPercent", "bpjsJkpEmployerPercent", "bpjsBaseSalary",
    "notes",
  ];
  fields.forEach((f) => { if (body[f] !== undefined) data[f] = body[f]; });

  if (body.effectiveDate !== undefined) data.effectiveDate = new Date(body.effectiveDate);
  if (body.endDate       !== undefined) data.endDate       = body.endDate ? new Date(body.endDate) : null;
  if (body.isActive      !== undefined) data.isActive      = body.isActive;

  const updated = await repo.update(id, data);

  // If activating this setting, deactivate others
  if (data.isActive === true) {
    await repo.deactivatePrevious(existing.employeeId, id);
  }

  return updated;
};

// ── Impor dari Excel (EMP-037, keputusan owner 2026-12-04) ───────────────────
// - Hanya untuk karyawan aktif yang BELUM punya setting gaji aktif (setting lama tidak ditimpa;
//   perubahan gaji tetap lewat halaman karyawan).
// - Semua atau tidak sama sekali: ada satu kesalahan → tidak ada yang disimpan.

const EXAMPLE_CODE_RE = /^contoh\b/i;

const importSettings = async (rawRows) => {
  const { rows, errors } = parseImportSalaryRows(rawRows);
  const fail = (row, field, message) => errors.push({ row, field, message });

  const employees = new Map((await repo.findEmployeesForImport()).map((e) => [e.employeeCode.toUpperCase(), e]));
  const firstRow  = new Map();
  const list = [];

  for (const r of rows) {
    if (EXAMPLE_CODE_RE.test(r.employeeCode)) {
      fail(r.row, "Kode Karyawan", "Baris contoh dari template belum dihapus");
      continue;
    }
    const emp = employees.get(r.employeeCode);
    if (!emp) {
      fail(r.row, "Kode Karyawan", `Karyawan dengan kode ${r.employeeCode} tidak ditemukan`);
      continue;
    }
    if (!emp.isActive) fail(r.row, "Kode Karyawan", `${emp.name} (${emp.employeeCode}) sudah nonaktif`);
    if (emp.salarySettings.length > 0) {
      fail(r.row, "Kode Karyawan", `${emp.name} (${emp.employeeCode}) sudah punya setting gaji aktif — ubah lewat halaman karyawan`);
    }
    const prev = firstRow.get(r.employeeCode);
    if (prev) fail(r.row, "Kode Karyawan", `Kode karyawan sama dengan baris ${prev}`);
    else firstRow.set(r.employeeCode, r.row);

    list.push(toSettingData({ ...r, employeeId: emp.id, isActive: true }));
  }

  if (errors.length > 0) {
    throw new AppError(
      `Ada ${errors.length} kesalahan di file. Belum ada setting gaji yang disimpan — perbaiki lalu impor ulang.`,
      StatusCodes.UNPROCESSABLE_ENTITY,
      sortImportErrors(errors),
    );
  }

  const result = await repo.createManyForImport(list);
  if (result.clash) {
    throw new AppError("Ada setting gaji yang baru saja dibuat untuk salah satu karyawan di file. Tidak ada yang disimpan — silakan impor ulang.", StatusCodes.CONFLICT);
  }
  return { count: result.count };
};

module.exports = { getByEmployee, getActive, getById, createSetting, updateSetting, importSettings };
