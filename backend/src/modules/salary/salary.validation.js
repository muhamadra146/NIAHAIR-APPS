const { object, string, number, pipe, minLength, maxLength, optional, nullable, boolean, minValue, maxValue, array, record, unknown, transform, check, trim, toUpperCase, integer } = require("valibot");
const { isRealDate } = require("../customer/customer.fields");
const { parseImportRows, parseNumberCell } = require("../../common/utils/importRows");

// Persen BPJS 0..100
const percent = pipe(number("Persen BPJS harus angka"), minValue(0, "Persen BPJS tidak boleh negatif"), maxValue(100, "Persen BPJS maksimal 100"));

// Nominal rupiah ≥ 0 — pesan memakai nama field agar jelas mana yang salah
const money = (label) => pipe(number(`${label} harus berupa angka`), minValue(0, `${label} tidak boleh negatif`));

const MONEY_FIELDS = {
  mealAllowancePerDay:          "Uang makan per hari",
  tunjangan:                    "Tunjangan",
  transportAllowance:           "Uang transport",
  overtimeRatePerHour:          "Tarif lembur per jam",
  holidayRatePerDay:            "Tarif masuk hari libur",
  lateDeductionPerMinute:       "Potongan terlambat per menit",
  lateDeductionBracket1:        "Potongan terlambat tahap 1",
  lateDeductionBracket2:        "Potongan terlambat tahap 2",
  lateDeductionBracket3:        "Potongan terlambat tahap 3",
  absentDeductionPerDay:        "Potongan absen per hari",
  earlyLeaveDeductionPerMinute: "Potongan pulang cepat per menit",
};
const optionalMoney = Object.fromEntries(
  Object.entries(MONEY_FIELDS).map(([key, label]) => [key, optional(money(label))]),
);

const bpjsFields = {
  bpjsJhtPercent:                optional(percent),
  bpjsJhtEmployerPercent:        optional(percent),
  bpjsJpPercent:                 optional(percent),
  bpjsJpEmployerPercent:         optional(percent),
  bpjsKesehatanEmployeePercent:  optional(percent),
  bpjsKesehatanEmployerPercent:  optional(percent),
  bpjsJkkEmployerPercent:        optional(percent),
  bpjsJkmEmployerPercent:        optional(percent),
  bpjsJkpEmployerPercent:        optional(percent),
  // Dasar Upah BPJS (PAY-039) — null/kosong = gaji pokok penuh
  bpjsBaseSalary: optional(nullable(pipe(
    number("Dasar upah BPJS harus berupa angka"),
    minValue(1, "Dasar upah BPJS harus lebih dari 0 (kosongkan bila sama dengan gaji pokok)"),
  ))),
};

const createSalarySchema = object({
  employeeId:    pipe(string("Karyawan wajib dipilih"), minLength(1, "Karyawan wajib dipilih")),
  baseSalary:    money("Gaji pokok"),
  ...optionalMoney,
  ...bpjsFields,
  effectiveDate: pipe(string("Tanggal berlaku wajib diisi"), minLength(1, "Tanggal berlaku wajib diisi")),
  endDate:       optional(string("Tanggal selesai tidak valid")),
  isActive:      optional(boolean("Status aktif harus ya/tidak")),
  notes:         optional(string("Catatan harus berupa teks")),
});

const updateSalarySchema = object({
  baseSalary:    optional(money("Gaji pokok")),
  ...optionalMoney,
  ...bpjsFields,
  effectiveDate: optional(string("Tanggal berlaku tidak valid")),
  endDate:       optional(string("Tanggal selesai tidak valid")),
  isActive:      optional(boolean("Status aktif harus ya/tidak")),
  notes:         optional(string("Catatan harus berupa teks")),
});

// ── Impor dari Excel (EMP-037, keputusan owner 2026-12-04) ───────────────────
// Kolom = isian form Setting Gaji. Sel kosong = nilai bawaan (sama seperti form).

const IMPORT_MAX_ROWS = 500;

const importSalaryEnvelopeSchema = object({
  rows: pipe(
    array(record(string(), unknown()), "Data impor tidak valid"),
    minLength(1, "File tidak berisi data setting gaji"),
    maxLength(IMPORT_MAX_ROWS, `Maksimal ${IMPORT_MAX_ROWS} baris sekali impor`),
  ),
});

// Sel kosong / kolom tidak ada → null (nilai bawaan), kecuali `required`
const importNumber = (label, { required = false, min = 0, max = null, minMessage } = {}) => optional(pipe(
  unknown(),
  transform(parseNumberCell),
  check((n) => !required || n !== null, `${label} wajib diisi`),
  nullable(pipe(
    number(`${label} harus berupa angka`),
    minValue(min, minMessage ?? `${label} tidak boleh negatif`),
    ...(max === null ? [] : [maxValue(max, `${label} maksimal ${max}`)]),
  )),
), null);

const importPercent = (label) => importNumber(label, { max: 100 });

const importSalaryRowSchema = object({
  row:           pipe(number(), integer(), minValue(1)),
  // Kolom wajib yang tidak ada di file → "" agar pesannya "… wajib diisi"
  employeeCode:  optional(pipe(string("Kode karyawan wajib diisi"), trim(), toUpperCase(), minLength(1, "Kode karyawan wajib diisi")), ""),
  effectiveDate: optional(pipe(
    string("Tanggal berlaku wajib diisi"),
    trim(),
    minLength(1, "Tanggal berlaku wajib diisi"),
    check((v) => v === "" || isRealDate(v), "Tanggal berlaku tidak valid"),
  ), ""),
  baseSalary:                   importNumber("Gaji pokok", { required: true }),
  mealAllowancePerDay:          importNumber("Uang makan / hari"),
  tunjangan:                    importNumber("Tunjangan / bulan"),
  transportAllowance:           importNumber("Transport / bulan"),
  overtimeRatePerHour:          importNumber("Lembur / jam"),
  holidayRatePerDay:            importNumber("Kerja hari libur / hari"),
  absentDeductionPerDay:        importNumber("Potongan alpha / hari"),
  lateDeductionBracket1:        importNumber("Pot. terlambat 1–30 menit"),
  lateDeductionBracket2:        importNumber("Pot. terlambat 31–60 menit"),
  lateDeductionBracket3:        importNumber("Pot. terlambat 61+ menit"),
  bpjsBaseSalary:               importNumber("Dasar upah BPJS", { min: 1, minMessage: "Dasar upah BPJS harus lebih dari 0 (kosongkan bila sama dengan gaji pokok)" }),
  bpjsJhtPercent:               importPercent("JHT karyawan %"),
  bpjsJhtEmployerPercent:       importPercent("JHT perusahaan %"),
  bpjsJpPercent:                importPercent("JP karyawan %"),
  bpjsJpEmployerPercent:        importPercent("JP perusahaan %"),
  bpjsKesehatanEmployeePercent: importPercent("Kesehatan karyawan %"),
  bpjsKesehatanEmployerPercent: importPercent("Kesehatan perusahaan %"),
  bpjsJkkEmployerPercent:       importPercent("JKK perusahaan %"),
  bpjsJkmEmployerPercent:       importPercent("JKM perusahaan %"),
  bpjsJkpEmployerPercent:       importPercent("JKP perusahaan %"),
  notes: optional(nullable(pipe(string(), trim(), maxLength(500, "Catatan maksimal 500 karakter"), transform((v) => (v === "" ? null : v))))),
});

/** Judul kolom di template Excel (sama dengan label form Setting Gaji) */
const IMPORT_SALARY_LABELS = {
  employeeCode: "Kode Karyawan", effectiveDate: "Tanggal Berlaku", baseSalary: "Gaji Pokok",
  mealAllowancePerDay: "Uang Makan / Hari", tunjangan: "Tunjangan / Bulan", transportAllowance: "Transport / Bulan",
  overtimeRatePerHour: "Lembur / Jam", holidayRatePerDay: "Kerja Hari Libur / Hari", absentDeductionPerDay: "Potongan Alpha / Hari",
  lateDeductionBracket1: "Pot. Terlambat 1–30 menit", lateDeductionBracket2: "Pot. Terlambat 31–60 menit",
  lateDeductionBracket3: "Pot. Terlambat 61+ menit", bpjsBaseSalary: "Dasar Upah BPJS / Bulan",
  bpjsJhtPercent: "JHT Karyawan %", bpjsJhtEmployerPercent: "JHT Perusahaan %",
  bpjsJpPercent: "JP Karyawan %", bpjsJpEmployerPercent: "JP Perusahaan %",
  bpjsKesehatanEmployeePercent: "Kesehatan Karyawan %", bpjsKesehatanEmployerPercent: "Kesehatan Perusahaan %",
  bpjsJkkEmployerPercent: "JKK Perusahaan %", bpjsJkmEmployerPercent: "JKM Perusahaan %", bpjsJkpEmployerPercent: "JKP Perusahaan %",
  notes: "Catatan",
};

const parseImportSalaryRows = (rawRows) => parseImportRows(rawRows, importSalaryRowSchema, IMPORT_SALARY_LABELS);

module.exports = {
  createSalarySchema, updateSalarySchema,
  importSalaryEnvelopeSchema, parseImportSalaryRows, parseNumberCell, IMPORT_SALARY_LABELS,
};
