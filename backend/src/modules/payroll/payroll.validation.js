const { object, string, number, integer, minValue, maxValue, pipe, minLength, maxLength, optional, regex, safeParse, picklist, trim } = require("valibot");
const { StatusCodes } = require("http-status-codes");
const AppError        = require("../../common/errors/AppError");

// Tanggal gajian karyawan: bilangan bulat 1–31
const PAY_DAY_MESSAGE = "Tanggal gajian harus bilangan bulat 1–31";
const payDaySchema = pipe(
  number(PAY_DAY_MESSAGE),
  integer(PAY_DAY_MESSAGE),
  minValue(1, PAY_DAY_MESSAGE),
  maxValue(31, PAY_DAY_MESSAGE),
);

const generateSchema = object({
  employeeId:  pipe(string(), minLength(1, "Karyawan wajib dipilih")),
  branchId:    pipe(string(), minLength(1, "Cabang wajib dipilih")),
  yearMonth:   optional(pipe(string(), regex(/^\d{4}-\d{2}$/, "Format harus TTTT-BB"))),
  periodStart: optional(pipe(string(), regex(/^\d{4}-\d{2}-\d{2}$/, "Format harus TTTT-BB-HH"))),
  periodEnd:   optional(pipe(string(), regex(/^\d{4}-\d{2}-\d{2}$/, "Format harus TTTT-BB-HH"))),
  // payDay: tanggal gajian (1-31), digunakan untuk menentukan periode gaji
  payDay:      optional(payDaySchema),
  notes:       optional(string()),
});

const bulkGenerateSchema = object({
  branchId:  pipe(string("Cabang wajib dipilih"), minLength(1, "Cabang wajib dipilih")),
  yearMonth: pipe(string("Bulan gaji wajib diisi"), regex(/^\d{4}-\d{2}$/, "Format bulan gaji harus TTTT-BB")),
  // payDay: filter karyawan berdasarkan tanggal gajian (1-31), opsional
  payDay:    optional(payDaySchema),
  notes:     optional(string()),
});

const updateNotesSchema = object({
  notes: optional(string()),
});

// Item gaji manual (PAY-038) — nominal diketik manual, keterangan wajib
// komisi_sebelum: komisi treatment sebelum aplikasi dipakai (slip transisi, keputusan owner 2026-12-04)
const MANUAL_ITEM_CATEGORIES = ["thr", "bonus_insentif", "rapel", "komisi_sebelum", "koreksi_lebih_bayar", "potongan_lain"];
const manualItemAmount = pipe(
  number("Nominal harus angka"),
  minValue(1, "Nominal harus lebih dari 0"),
  maxValue(10_000_000_000, "Nominal terlalu besar"),
);
const manualItemNotes = pipe(
  string("Keterangan wajib diisi"),
  trim(),
  minLength(3, "Keterangan wajib diisi (minimal 3 karakter)"),
  maxLength(200, "Keterangan maksimal 200 karakter"),
);

const createManualItemSchema = object({
  category: picklist(MANUAL_ITEM_CATEGORIES, "Jenis item tidak valid"),
  amount:   manualItemAmount,
  notes:    manualItemNotes,
});

const updateManualItemSchema = object({
  amount: manualItemAmount,
  notes:  manualItemNotes,
});

/**
 * Validasi body dengan pesan utama = pesan masalah pertama (mis. "Tanggal gajian harus bilangan bulat 1–31"),
 * bukan "Data tidak valid" umum, supaya toast di layar langsung jelas. Detail tetap di `errors`.
 */
const validateBody = (schema) => (req, _res, next) => {
  const result = safeParse(schema, req.body);
  if (result.success) {
    req.body = result.output;
    return next();
  }
  const errors = result.issues.map((issue) => ({
    field:   issue.path?.map((p) => p.key).join(".") ?? "value",
    message: issue.message,
  }));
  return next(new AppError(errors[0]?.message ?? "Data tidak valid", StatusCodes.UNPROCESSABLE_ENTITY, errors));
};

// Koreksi komponen otomatis (PAY-040) — angka akhir boleh 0 (mis. potongan alpha keliru), alasan wajib
const setOverrideSchema = object({
  amount: pipe(
    number("Nominal harus angka"),
    minValue(0, "Nominal tidak boleh negatif"),
    maxValue(10_000_000_000, "Nominal terlalu besar"),
  ),
  reason: pipe(
    string("Alasan wajib diisi"),
    trim(),
    minLength(3, "Alasan wajib diisi (minimal 3 karakter)"),
    maxLength(300, "Alasan maksimal 300 karakter"),
  ),
});

module.exports = {
  generateSchema, bulkGenerateSchema, updateNotesSchema, createManualItemSchema, updateManualItemSchema,
  setOverrideSchema, validateBody, PAY_DAY_MESSAGE, MANUAL_ITEM_CATEGORIES,
};
