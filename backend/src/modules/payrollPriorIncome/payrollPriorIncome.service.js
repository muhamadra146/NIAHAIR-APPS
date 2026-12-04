// Gaji Sebelum Aplikasi (PAY-041, keputusan owner 2026-12-04).
//
// Gaji yang dibayar di luar aplikasi pada tahun pajak yang sama (mis. "Gaji Desember 2026" yang dibayar
// 1 Januari 2027 = masa Januari 2027) dicatat sebagai ringkasan per masa pajak, mengikuti baris A1.
// Dipakai HANYA untuk PPh 21 masa terakhir (hitung ulang setahun) & bukti potong A1:
// tidak dibayar ulang, tidak dijurnal ke Accurate.
const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const { wibDateStr } = require("../../utils/date");
const { sortImportErrors } = require("../../common/utils/importRows");
const { parseImportPriorIncomeRows } = require("./payrollPriorIncome.validation");
const repo = require("./payrollPriorIncome.repository");

// PPh 21 di aplikasi berlaku untuk gaji yang dibayar mulai 1 Januari 2027 (PAY-037)
const MIN_TAX_PERIOD = "2027-01";
const AMOUNT_FIELDS = ["salary", "otherAllowance", "insurancePremium", "bonus", "pensionContribution", "pph21Withheld"];

const monthLabel = (taxPeriod) => {
  const [y, m] = taxPeriod.split("-");
  return `${["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"][Number(m) - 1]} ${y}`;
};

const periodProblem = (taxPeriod) => {
  if (!taxPeriod) return "Masa pajak wajib diisi";
  if (taxPeriod < MIN_TAX_PERIOD) return "Hanya untuk masa pajak mulai Januari 2027 (PPh 21 di aplikasi berlaku untuk gaji yang dibayar mulai 2027)";
  if (taxPeriod > wibDateStr().slice(0, 7)) return "Masa pajak tidak boleh di masa depan";
  return null;
};

/** Bruto pajak masa itu (A1): gaji + tunjangan lainnya + premi BPJS perusahaan + bonus/THR */
const withGross = (row) => ({
  ...row,
  gross: ["salary", "otherAllowance", "insurancePremium", "bonus"].reduce((s, k) => s + Number(row[k] ?? 0), 0),
});

const amountsOf = (body) => Object.fromEntries(AMOUNT_FIELDS.map((k) => [k, body[k] ?? 0]));

/**
 * Cek benturan: masa yang sudah ada slip aplikasinya, data yang sudah ada, dan tahun yang PPh 21 tahunannya
 * sudah disetujui. @returns Map<"employeeId|taxPeriod", pesan>
 */
const findConflicts = async (pairs, { checkExisting = true } = {}) => {
  const conflicts = new Map();
  const key = (e, t) => `${e}|${t}`;
  const years = [...new Map(pairs.map((p) => [key(p.employeeId, p.taxPeriod.slice(0, 4)), { employeeId: p.employeeId, year: p.taxPeriod.slice(0, 4) }])).values()];
  const [payrolls, finals, existing] = await Promise.all([
    repo.findPayrollsInPeriods(pairs),
    repo.findApprovedFinalPayrolls(years),
    checkExisting ? repo.findExistingPairs(pairs) : Promise.resolve([]),
  ]);
  for (const p of payrolls) conflicts.set(key(p.employeeId, p.taxPeriod), `Masa ${monthLabel(p.taxPeriod)} sudah ada slip gaji di aplikasi — tidak perlu diisi di Gaji Sebelum Aplikasi`);
  for (const e of existing) if (!conflicts.has(key(e.employeeId, e.taxPeriod))) conflicts.set(key(e.employeeId, e.taxPeriod), `Masa ${monthLabel(e.taxPeriod)} karyawan ini sudah diisi — ubah data yang ada`);
  for (const f of finals) {
    for (const p of pairs.filter((x) => x.employeeId === f.employeeId && x.taxPeriod.startsWith(f.taxPeriod.slice(0, 5)))) {
      conflicts.set(key(p.employeeId, p.taxPeriod), `PPh 21 tahunan ${f.taxPeriod.slice(0, 4)} karyawan ini sudah disetujui — kembalikan slip masa terakhir ke Draft dulu`);
    }
  }
  return conflicts;
};

const assertNoConflict = async (employeeId, taxPeriod, options) => {
  const conflicts = await findConflicts([{ employeeId, taxPeriod }], options);
  const msg = conflicts.get(`${employeeId}|${taxPeriod}`);
  if (msg) throw new AppError(msg, StatusCodes.UNPROCESSABLE_ENTITY);
};

const list = async ({ year, employeeId } = {}) => {
  const y = year && /^\d{4}$/.test(String(year)) ? String(year) : wibDateStr().slice(0, 4);
  const rows = (await repo.findAll({ year: y, employeeId })).map(withGross);
  return { year: Number(y), data: rows };
};

const create = async (body, userId) => {
  const problem = periodProblem(body.taxPeriod);
  if (problem) throw new AppError(problem, StatusCodes.UNPROCESSABLE_ENTITY);
  if (!(await repo.findEmployeeById(body.employeeId))) throw new AppError("Karyawan tidak ditemukan", StatusCodes.NOT_FOUND);
  await assertNoConflict(body.employeeId, body.taxPeriod);
  try {
    return withGross(await repo.create({
      employeeId: body.employeeId, taxPeriod: body.taxPeriod, ...amountsOf(body), notes: body.notes ?? null, createdBy: userId ?? null,
    }));
  } catch (err) {
    if (err?.code === "P2002") throw new AppError("Masa ini untuk karyawan tersebut sudah diisi", StatusCodes.CONFLICT);
    throw err;
  }
};

const update = async (id, body) => {
  const existing = await repo.findById(id);
  if (!existing) throw new AppError("Data tidak ditemukan", StatusCodes.NOT_FOUND);
  await assertNoConflict(existing.employeeId, existing.taxPeriod, { checkExisting: false });
  const data = {};
  for (const k of AMOUNT_FIELDS) if (body[k] !== undefined && body[k] !== null) data[k] = body[k];
  if (body.notes !== undefined) data.notes = body.notes;
  return withGross(await repo.update(id, data));
};

const remove = async (id) => {
  const existing = await repo.findById(id);
  if (!existing) throw new AppError("Data tidak ditemukan", StatusCodes.NOT_FOUND);
  await assertNoConflict(existing.employeeId, existing.taxPeriod, { checkExisting: false });
  await repo.remove(id);
};

/** Impor Excel: semua atau tidak sama sekali; kesalahan dilaporkan per baris & kolom */
const importRows = async (rawRows, userId) => {
  const { rows, errors } = parseImportPriorIncomeRows(rawRows);
  const fail = (row, field, message) => errors.push({ row, field, message });

  const employees = new Map((await repo.findEmployeesForImport()).map((e) => [e.employeeCode.toUpperCase(), e]));
  const firstRow  = new Map();
  const ready     = [];
  for (const r of rows) {
    if (/^contoh\b/i.test(r.employeeCode)) { fail(r.row, "Kode Karyawan", "Baris contoh dari template belum dihapus"); continue; }
    const emp = employees.get(r.employeeCode);
    if (!emp) { fail(r.row, "Kode Karyawan", `Karyawan dengan kode ${r.employeeCode} tidak ditemukan`); continue; }
    const problem = periodProblem(r.taxPeriod);
    if (problem) { fail(r.row, "Masa Pajak", problem); continue; }
    const key = `${emp.id}|${r.taxPeriod}`;
    if (firstRow.has(key)) { fail(r.row, "Masa Pajak", `Karyawan & masa yang sama dengan baris ${firstRow.get(key)}`); continue; }
    firstRow.set(key, r.row);
    ready.push({ r, emp });
  }

  const conflicts = await findConflicts(ready.map(({ r, emp }) => ({ employeeId: emp.id, taxPeriod: r.taxPeriod })));
  for (const { r, emp } of ready) {
    const msg = conflicts.get(`${emp.id}|${r.taxPeriod}`);
    if (msg) fail(r.row, "Masa Pajak", `${emp.name}: ${msg}`);
  }

  if (errors.length > 0) {
    throw new AppError(
      `Ada ${errors.length} kesalahan di file. Belum ada data yang disimpan — perbaiki lalu impor ulang.`,
      StatusCodes.UNPROCESSABLE_ENTITY,
      sortImportErrors(errors),
    );
  }

  const count = await repo.createManyForImport(ready.map(({ r, emp }) => ({
    employeeId: emp.id, taxPeriod: r.taxPeriod, ...amountsOf(r), notes: r.notes ?? null, createdBy: userId ?? null,
  })));
  return { count };
};

module.exports = { list, create, update, remove, importRows, MIN_TAX_PERIOD };
