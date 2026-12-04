// Gaji Sebelum Aplikasi (PAY-041, keputusan owner 2026-12-04).
// Ringkasan gaji yang dibayar di luar aplikasi per karyawan per masa pajak, mengikuti baris A1.
const { object, string, number, boolean, pipe, optional, nullable, unknown, transform, check, trim, toUpperCase, minLength, maxLength, minValue, integer, array, record } = require("valibot");
const { parseImportRows, parseNumberCell } = require("../../common/utils/importRows");

const IMPORT_MAX_ROWS = 1000;

/** "2027-01", "2027-01-31" (sel tanggal Excel), "01/2027", "1/2027" → "2027-01" */
const normalizeTaxPeriod = (v) => {
  const s = String(v ?? "").trim();
  let m = /^(\d{4})-(\d{1,2})(?:-\d{1,2})?$/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}`;
  m = /^(\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return `${m[2]}-${m[1].padStart(2, "0")}`;
  return s;
};

const TAX_PERIOD = optional(pipe(
  string("Masa pajak wajib diisi"),
  trim(),
  minLength(1, "Masa pajak wajib diisi"),
  transform(normalizeTaxPeriod),
  check((v) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v), "Masa pajak harus seperti 2027-01 (tahun-bulan gaji dibayar)"),
), "");

// Angka rupiah ≥ 0; kosong = 0. Terima angka atau teks Excel ("Rp 4.500.000").
const amount = (label) => optional(pipe(
  unknown(),
  transform(parseNumberCell),
  transform((n) => (n === null ? 0 : n)),
  pipe(number(`${label} harus berupa angka`), minValue(0, `${label} tidak boleh negatif`)),
), null);

const AMOUNTS = {
  salary:              amount("Gaji"),
  otherAllowance:      amount("Tunjangan lainnya"),
  insurancePremium:    amount("Premi BPJS perusahaan"),
  bonus:               amount("Bonus / THR"),
  pensionContribution: amount("Iuran JHT + JP"),
  pph21Withheld:       amount("PPh 21 dipotong"),
};

const NOTES = optional(nullable(pipe(string(), trim(), maxLength(200, "Catatan maksimal 200 karakter"), transform((v) => (v === "" ? null : v)))));

const createPriorIncomeSchema = object({
  employeeId: pipe(string("Karyawan wajib dipilih"), minLength(1, "Karyawan wajib dipilih")),
  taxPeriod:  TAX_PERIOD,
  ...AMOUNTS,
  notes:      NOTES,
  // Konfirmasi: masa ini sudah ada slip aplikasi dan yang diisi adalah pembayaran TERPISAH (mis. THR) — keputusan owner 2026-12-04
  separatePayment: optional(boolean("Pembayaran terpisah harus ya/tidak"), false),
});

const updatePriorIncomeSchema = object({ ...AMOUNTS, notes: NOTES });

const importPriorIncomeEnvelopeSchema = object({
  rows: pipe(
    array(record(string(), unknown()), "Data impor tidak valid"),
    minLength(1, "File tidak berisi data"),
    maxLength(IMPORT_MAX_ROWS, `Maksimal ${IMPORT_MAX_ROWS} baris sekali impor`),
  ),
});

const importRowSchema = object({
  row:          pipe(number(), integer(), minValue(1)),
  employeeCode: optional(pipe(string("Kode karyawan wajib diisi"), trim(), toUpperCase(), minLength(1, "Kode karyawan wajib diisi")), ""),
  taxPeriod:    TAX_PERIOD,
  ...AMOUNTS,
  notes:        NOTES,
});

/** Judul kolom template Excel (sama dengan pesan kesalahan) */
const IMPORT_LABELS = {
  employeeCode: "Kode Karyawan", taxPeriod: "Masa Pajak", salary: "Gaji", otherAllowance: "Tunjangan Lainnya",
  insurancePremium: "Premi BPJS Perusahaan", bonus: "Bonus / THR", pensionContribution: "Iuran JHT + JP",
  pph21Withheld: "PPh 21 Dipotong", notes: "Catatan",
};

const parseImportPriorIncomeRows = (rawRows) => parseImportRows(rawRows, importRowSchema, IMPORT_LABELS);

module.exports = {
  createPriorIncomeSchema, updatePriorIncomeSchema, importPriorIncomeEnvelopeSchema,
  parseImportPriorIncomeRows, normalizeTaxPeriod, IMPORT_LABELS,
};
