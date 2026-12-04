const { object, string, pipe, email, optional, nullable, boolean, minLength, maxLength, array, number, integer, minValue, maxValue, trim, toLowerCase, toUpperCase, check, regex, transform, picklist, record, unknown, union } = require("valibot");
const { wibDateStr } = require("../../utils/date");
const { parseImportRows } = require("../../common/utils/importRows");
const { PHONE_REGEX, PHONE_MESSAGE, cleanPhone, isRealDate } = require("../customer/customer.fields");

/** string kosong → null (kolom dikosongkan, B4) */
const emptyToNull = transform((v) => (v === "" ? null : v));

// Email disimpan huruf kecil tanpa spasi — tidak ada akun ganda karena beda huruf besar/kecil.
// "" / null = kosongkan (ditolak di service bila karyawan punya akun login)
const EMAIL = optional(nullable(pipe(
  string(),
  trim(),
  toLowerCase(),
  maxLength(100, "Email maksimal 100 karakter"),
  emptyToNull,
  nullable(pipe(string(), email("Format email tidak valid"))),
)));

/** Teks opsional: di-trim, "" = kosongkan */
const optionalText = (max, label) => optional(nullable(pipe(
  string(),
  trim(),
  maxLength(max, `${label} maksimal ${max} karakter`),
  emptyToNull,
)));

// No. HP: aturan sama dengan pelanggan (CRM-005) — pemisah dibuang, 08xx / 628xx
const PHONE = optional(nullable(pipe(
  string(),
  transform(cleanPhone),
  check((v) => v === "" || PHONE_REGEX.test(v), PHONE_MESSAGE),
  emptyToNull,
)));

// NIK KTP: tepat 16 digit bila diisi
const NIK = optional(nullable(pipe(
  string(),
  trim(),
  check((v) => v === "" || /^\d{16}$/.test(v), "NIK KTP harus 16 digit angka"),
  emptyToNull,
)));

/** Tanggal opsional: harus tanggal kalender yang ada (2026-02-31 ditolak); "" = kosongkan */
const dateField = (label, { notFuture = false } = {}) => optional(nullable(pipe(
  string(),
  trim(),
  check((v) => v === "" || isRealDate(v), `${label} tidak valid`),
  check((v) => !notFuture || v === "" || v.slice(0, 10) <= wibDateStr(), `${label} tidak boleh di masa depan`),
  emptyToNull,
)));

const NAME = (requiredMsg) => pipe(
  string(requiredMsg),
  trim(),
  minLength(1, requiredMsg),
  maxLength(100, "Nama maksimal 100 karakter"),
);

// Kode karyawan disimpan huruf besar (EMP-001)
const EMPLOYEE_CODE = optional(pipe(
  string(),
  trim(),
  toUpperCase(),
  maxLength(30, "Kode karyawan maksimal 30 karakter"),
  regex(/^[A-Z0-9@._-]*$/, "Kode karyawan hanya boleh huruf, angka, titik, garis bawah, dan tanda hubung"),
));

const PAY_DAY = optional(nullable(pipe(
  number("Tanggal gajian harus angka"),
  integer("Tanggal gajian harus bilangan bulat"),
  minValue(1, "Tanggal gajian harus antara 1 dan 31"),
  maxValue(31, "Tanggal gajian harus antara 1 dan 31"),
)));

// PPh 21 (PAY-037): status PTKP per 1 Januari; null = belum diisi (payroll tidak bisa disetujui)
const PTKP_STATUS = optional(nullable(picklist(
  ["TK0", "TK1", "TK2", "TK3", "K0", "K1", "K2", "K3"],
  "Status PTKP tidak valid",
)));
const TAX_EMPLOYMENT_TYPE = optional(picklist(["PERMANENT", "NON_PERMANENT"], "Jenis pegawai tidak valid"));

const COMMON = {
  employeeCode:      EMPLOYEE_CODE,
  phone:             PHONE,
  email:             EMAIL,
  hireDate:          dateField("Tanggal masuk"),
  birthDate:         dateField("Tanggal lahir", { notFuture: true }),
  address:           optionalText(500, "Alamat"),
  emergencyContact:  optionalText(150, "Kontak darurat"),
  nikKtp:            NIK,
  resignDate:        dateField("Tanggal resign"),
  commissionEnabled: optional(boolean()),
  homeBranchId:      optional(nullable(string())),
  payDay:            PAY_DAY,
  divisionId:        optional(nullable(string())),
  isDivisionManager: optional(boolean()),
  ptkpStatus:        PTKP_STATUS,
  taxEmploymentType: TAX_EMPLOYMENT_TYPE,
};

const createEmployeeSchema = object({
  name:   NAME("Nama wajib diisi"),
  roleId: pipe(string("Role wajib dipilih"), minLength(1, "Role wajib dipilih")),
  ...COMMON,
});

const updateEmployeeSchema = object({
  name:     optional(NAME("Nama tidak boleh kosong")),
  roleId:   optional(string()),
  ...COMMON,
  isActive: optional(boolean()),
});

const updateEmployeeBranchesSchema = object({
  branchIds: array(pipe(string(), minLength(1, "Cabang wajib dipilih"))),
});

// ── Impor dari Excel (EMP-037, keputusan owner 2026-12-04) ───────────────────
// Frontend membaca file Excel lalu mengirim baris apa adanya (teks); nama jabatan/cabang/divisi
// dicocokkan ke data di service. Label = judul kolom di template agar pesan mudah dicari.

const IMPORT_MAX_ROWS = 500;

const importEnvelopeSchema = object({
  rows: pipe(
    array(record(string(), unknown()), "Data impor tidak valid"),
    minLength(1, "File tidak berisi data karyawan"),
    maxLength(IMPORT_MAX_ROWS, `Maksimal ${IMPORT_MAX_ROWS} baris sekali impor`),
  ),
});

/** "Ya"/"Tidak" (tanpa beda huruf besar/kecil); kosong = null (pakai nilai bawaan) */
const YES_NO = (label) => optional(nullable(pipe(
  string(),
  trim(),
  toLowerCase(),
  check((v) => ["", "ya", "tidak"].includes(v), `${label} harus "Ya" atau "Tidak"`),
  transform((v) => (v === "" ? null : v === "ya")),
)));

const IMPORT_EMPLOYEE_CODE = optional(nullable(pipe(
  string(),
  trim(),
  toUpperCase(),
  maxLength(30, "Kode karyawan maksimal 30 karakter"),
  regex(/^[A-Z0-9@._-]*$/, "Kode karyawan hanya boleh huruf, angka, titik, garis bawah, dan tanda hubung"),
  emptyToNull,
)));

// "TK/0" atau "tk0" → "TK0"
const IMPORT_PTKP = optional(nullable(pipe(
  string(),
  transform((v) => v.replace(/[\s/]/g, "").toUpperCase()),
  emptyToNull,
  nullable(picklist(["TK0", "TK1", "TK2", "TK3", "K0", "K1", "K2", "K3"], "Status PTKP harus salah satu dari TK0–TK3 atau K0–K3")),
)));

const TAX_TYPE_LABELS = { "tetap": "PERMANENT", "tidak tetap": "NON_PERMANENT" };
const IMPORT_TAX_TYPE = optional(nullable(pipe(
  string(),
  trim(),
  toLowerCase(),
  check((v) => v === "" || v in TAX_TYPE_LABELS, 'Jenis pegawai harus "Tetap" atau "Tidak Tetap"'),
  transform((v) => (v === "" ? null : TAX_TYPE_LABELS[v])),
)));

const IMPORT_PAY_DAY = optional(nullable(pipe(
  union([number(), string()], "Tanggal gajian harus angka 1–31"),
  transform((v) => (typeof v === "string" && v.trim() === "" ? null : Number(v))),
  nullable(pipe(
    number("Tanggal gajian harus angka 1–31"),
    integer("Tanggal gajian harus angka 1–31"),
    minValue(1, "Tanggal gajian harus angka 1–31"),
    maxValue(31, "Tanggal gajian harus angka 1–31"),
  )),
)));

const importEmployeeRowSchema = object({
  row:               pipe(number(), integer(), minValue(1)),
  // Kolom wajib yang tidak ada di file → "" agar pesannya "… wajib diisi"
  name:              optional(NAME("Nama wajib diisi"), ""),
  roleName:          optional(pipe(string("Jabatan wajib diisi"), trim(), minLength(1, "Jabatan wajib diisi"), maxLength(100, "Jabatan maksimal 100 karakter")), ""),
  employeeCode:      IMPORT_EMPLOYEE_CODE,
  homeBranchName:    optionalText(100, "Cabang utama"),
  divisionName:      optionalText(100, "Divisi"),
  isDivisionManager: YES_NO("Manager divisi"),
  phone:             PHONE,
  email:             EMAIL,
  nikKtp:            NIK,
  birthDate:         dateField("Tanggal lahir", { notFuture: true }),
  hireDate:          dateField("Tanggal masuk"),
  address:           optionalText(500, "Alamat"),
  emergencyContact:  optionalText(150, "Kontak darurat"),
  payDay:            IMPORT_PAY_DAY,
  ptkpStatus:        IMPORT_PTKP,
  taxEmploymentType: IMPORT_TAX_TYPE,
  commissionEnabled: YES_NO("Dapat komisi"),
});

/** Judul kolom di template Excel untuk setiap field (dipakai di pesan kesalahan) */
const IMPORT_EMPLOYEE_LABELS = {
  name: "Nama", roleName: "Jabatan", employeeCode: "Kode Karyawan", homeBranchName: "Cabang Utama",
  divisionName: "Divisi", isDivisionManager: "Manager Divisi", phone: "No. HP", email: "Email",
  nikKtp: "NIK KTP", birthDate: "Tanggal Lahir", hireDate: "Tanggal Masuk", address: "Alamat",
  emergencyContact: "Kontak Darurat", payDay: "Tanggal Gajian", ptkpStatus: "Status PTKP",
  taxEmploymentType: "Jenis Pegawai", commissionEnabled: "Dapat Komisi",
};

/**
 * Periksa format setiap baris. Hasil: baris yang lolos (sudah dirapikan) + daftar kesalahan
 * { row, field, message } — row = nomor baris di Excel.
 */
const parseImportEmployeeRows = (rawRows) => parseImportRows(rawRows, importEmployeeRowSchema, IMPORT_EMPLOYEE_LABELS);

module.exports = {
  createEmployeeSchema, updateEmployeeSchema, updateEmployeeBranchesSchema,
  importEnvelopeSchema, parseImportEmployeeRows, IMPORT_EMPLOYEE_LABELS, IMPORT_MAX_ROWS,
};
