// Gaji Sebelum Aplikasi (PAY-041, keputusan owner 2026-12-04).
//
// Gaji yang dibayar di luar aplikasi pada tahun pajak yang sama (mis. "Gaji Desember 2026" yang dibayar
// 1 Januari 2027 = masa Januari 2027) dicatat sebagai ringkasan per masa pajak, mengikuti baris A1.
// Dipakai HANYA untuk PPh 21 (masa yang sama bila ada slip aplikasi, masa terakhir) & bukti potong A1:
// tidak dibayar ulang, tidak dijurnal ke Accurate.
//
// Masa yang sudah ada slip aplikasinya (keputusan owner 2026-12-04, pilihan A): boleh diisi HANYA untuk
// pembayaran terpisah di luar aplikasi (mis. THR) dan wajib dikonfirmasi (separatePayment). PPh slip
// aplikasi masa itu dihitung dari total: TER(total) × total − PPh yang sudah dipotong di luar aplikasi.
const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const { wibDateStr } = require("../../utils/date");
const { sortImportErrors } = require("../../common/utils/importRows");
const { parseImportPriorIncomeRows } = require("./payrollPriorIncome.validation");
const repo = require("./payrollPriorIncome.repository");

// PPh 21 di aplikasi berlaku untuk gaji yang dibayar mulai 1 Januari 2027 (PAY-037)
const MIN_TAX_PERIOD = "2027-01";
const AMOUNT_FIELDS = ["salary", "otherAllowance", "insurancePremium", "bonus", "pensionContribution", "pph21Withheld"];
const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

const monthLabel = (yearMonth) => {
  const [y, m] = yearMonth.split("-");
  return `${MONTHS[Number(m) - 1]} ${y}`;
};

// Nama slip = bulan kerja (COM-017): bulan tanggal mulai periode
const slipLabel = (slip) => {
  const start = slip.periodStart ? new Date(slip.periodStart) : null;
  return start && !Number.isNaN(start.getTime()) ? `Gaji ${monthLabel(start.toISOString().slice(0, 7))}` : "slip gaji";
};

const key = (employeeId, taxPeriod) => `${employeeId}|${taxPeriod}`;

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

const sameMasaMessage = (taxPeriod, slips) =>
  `Masa ${monthLabel(taxPeriod)} sudah ada slip gaji di aplikasi (${slips.map(slipLabel).join(", ")}). `
  + "Isi di sini HANYA pembayaran terpisah yang dibayar di luar aplikasi (mis. THR) dan centang \"Pembayaran terpisah\" — gaji yang sama jangan diisi dua kali.";

/** Langkah agar PPh 21 slip aplikasi di masa yang sama memakai angka terbaru */
const slipWarnings = (taxPeriod, slips = []) => slips.map((s) => {
  const label = slipLabel(s);
  if (s.status === "DRAFT") return `Klik Hitung Ulang di slip ${label} agar PPh 21 masa ${monthLabel(taxPeriod)} dihitung dari total.`;
  if (s.status === "PENDING_APPROVAL") return `Kembalikan slip ${label} ke Draft lalu Hitung Ulang agar PPh 21 masa ${monthLabel(taxPeriod)} dihitung dari total.`;
  return `Slip ${label} sudah disetujui — selisih PPh 21 masa ${monthLabel(taxPeriod)} dibetulkan otomatis di PPh 21 tahunan (masa terakhir).`;
});

/**
 * Cek setiap pasangan karyawan + masa:
 *   conflicts — tidak boleh disimpan: data sudah ada, atau PPh 21 tahunan tahun itu sudah disetujui
 *   appSlips  — slip aplikasi di masa yang sama (boleh hanya untuk pembayaran terpisah)
 */
const checkPairs = async (pairs, { checkExisting = true } = {}) => {
  const conflicts = new Map();
  const appSlips  = new Map();
  const years = [...new Map(pairs.map((p) => [key(p.employeeId, p.taxPeriod.slice(0, 4)), { employeeId: p.employeeId, year: p.taxPeriod.slice(0, 4) }])).values()];
  const [payrolls, finals, existing] = await Promise.all([
    repo.findPayrollsInPeriods(pairs),
    repo.findApprovedFinalPayrolls(years),
    checkExisting ? repo.findExistingPairs(pairs) : Promise.resolve([]),
  ]);
  for (const p of payrolls ?? []) {
    const k = key(p.employeeId, p.taxPeriod);
    appSlips.set(k, [...(appSlips.get(k) ?? []), p]);
  }
  for (const e of existing ?? []) conflicts.set(key(e.employeeId, e.taxPeriod), `Masa ${monthLabel(e.taxPeriod)} karyawan ini sudah diisi — ubah data yang ada`);
  for (const f of finals ?? []) {
    for (const p of pairs.filter((x) => x.employeeId === f.employeeId && x.taxPeriod.startsWith(f.taxPeriod.slice(0, 5)))) {
      conflicts.set(key(p.employeeId, p.taxPeriod), `PPh 21 tahunan ${f.taxPeriod.slice(0, 4)} karyawan ini sudah disetujui — kembalikan slip masa terakhir ke Draft dulu`);
    }
  }
  return { conflicts, appSlips };
};

const list = async ({ year, employeeId } = {}) => {
  const y = year && /^\d{4}$/.test(String(year)) ? String(year) : wibDateStr().slice(0, 4);
  const rows = await repo.findAll({ year: y, employeeId });
  const pairs = rows.map((r) => ({ employeeId: r.employeeId, taxPeriod: r.taxPeriod }));
  const slips = (pairs.length ? await repo.findPayrollsInPeriods(pairs) : null) ?? [];
  const withSlip = new Set(slips.map((s) => key(s.employeeId, s.taxPeriod)));
  // Baris di masa yang juga punya slip aplikasi = pembayaran terpisah (ditandai di layar)
  return { year: Number(y), data: rows.map((r) => ({ ...withGross(r), appSlipInSameMasa: withSlip.has(key(r.employeeId, r.taxPeriod)) })) };
};

const create = async (body, userId) => {
  const problem = periodProblem(body.taxPeriod);
  if (problem) throw new AppError(problem, StatusCodes.UNPROCESSABLE_ENTITY);
  if (!(await repo.findEmployeeById(body.employeeId))) throw new AppError("Karyawan tidak ditemukan", StatusCodes.NOT_FOUND);

  const { conflicts, appSlips } = await checkPairs([{ employeeId: body.employeeId, taxPeriod: body.taxPeriod }]);
  const k = key(body.employeeId, body.taxPeriod);
  if (conflicts.has(k)) throw new AppError(conflicts.get(k), StatusCodes.UNPROCESSABLE_ENTITY);
  const slips = appSlips.get(k) ?? [];
  if (slips.length > 0 && !body.separatePayment) throw new AppError(sameMasaMessage(body.taxPeriod, slips), StatusCodes.UNPROCESSABLE_ENTITY);

  try {
    const row = await repo.create({
      employeeId: body.employeeId, taxPeriod: body.taxPeriod, ...amountsOf(body), notes: body.notes ?? null, createdBy: userId ?? null,
    });
    return { ...withGross(row), appSlipInSameMasa: slips.length > 0, warnings: slipWarnings(body.taxPeriod, slips) };
  } catch (err) {
    if (err?.code === "P2002") throw new AppError("Masa ini untuk karyawan tersebut sudah diisi", StatusCodes.CONFLICT);
    throw err;
  }
};

/** Ubah / hapus: ditolak bila PPh 21 tahunan sudah disetujui; slip aplikasi di masa yang sama → peringatan */
const checkChangeable = async (existing) => {
  const { conflicts, appSlips } = await checkPairs([{ employeeId: existing.employeeId, taxPeriod: existing.taxPeriod }], { checkExisting: false });
  const k = key(existing.employeeId, existing.taxPeriod);
  if (conflicts.has(k)) throw new AppError(conflicts.get(k), StatusCodes.UNPROCESSABLE_ENTITY);
  return appSlips.get(k) ?? [];
};

const update = async (id, body) => {
  const existing = await repo.findById(id);
  if (!existing) throw new AppError("Data tidak ditemukan", StatusCodes.NOT_FOUND);
  const slips = await checkChangeable(existing);
  const data = {};
  for (const k of AMOUNT_FIELDS) if (body[k] !== undefined && body[k] !== null) data[k] = body[k];
  if (body.notes !== undefined) data.notes = body.notes;
  const row = await repo.update(id, data);
  return { ...withGross(row), appSlipInSameMasa: slips.length > 0, warnings: slipWarnings(existing.taxPeriod, slips) };
};

const remove = async (id) => {
  const existing = await repo.findById(id);
  if (!existing) throw new AppError("Data tidak ditemukan", StatusCodes.NOT_FOUND);
  const slips = await checkChangeable(existing);
  await repo.remove(id);
  return { warnings: slipWarnings(existing.taxPeriod, slips) };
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
    const k = key(emp.id, r.taxPeriod);
    if (firstRow.has(k)) { fail(r.row, "Masa Pajak", `Karyawan & masa yang sama dengan baris ${firstRow.get(k)}`); continue; }
    firstRow.set(k, r.row);
    ready.push({ r, emp });
  }

  const { conflicts, appSlips } = await checkPairs(ready.map(({ r, emp }) => ({ employeeId: emp.id, taxPeriod: r.taxPeriod })));
  for (const { r, emp } of ready) {
    const k = key(emp.id, r.taxPeriod);
    if (conflicts.has(k)) { fail(r.row, "Masa Pajak", `${emp.name}: ${conflicts.get(k)}`); continue; }
    // Pembayaran terpisah di masa yang sudah ada slip aplikasinya wajib dikonfirmasi satu per satu (tombol Tambah)
    if (appSlips.has(k)) {
      fail(r.row, "Masa Pajak", `${emp.name}: Masa ${monthLabel(r.taxPeriod)} sudah ada slip gaji di aplikasi. Bila ini pembayaran terpisah (mis. THR), isi lewat tombol Tambah dan centang "Pembayaran terpisah".`);
    }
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
