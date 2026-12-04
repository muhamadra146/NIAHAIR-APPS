// Impor karyawan & setting gaji dari Excel (EMP-037, keputusan owner 2026-12-04).
//
// - Template (contoh Excel) dibuat di browser: lembar isian + 2 baris CONTOH, lembar Petunjuk, dan
//   lembar Daftar berisi pilihan (jabatan, cabang, divisi, …) dari aplikasi untuk dropdown.
// - File yang diunggah dibaca di browser lalu dikirim sebagai baris teks/angka; semua pengecekan isi
//   (jabatan ada, email belum dipakai, dst.) dilakukan server. Di sini hanya hal yang hanya bisa
//   dicek dari file Excel-nya (mis. NIK yang tersimpan sebagai angka sehingga digit terakhir berubah).
import type { CellValue, Workbook, Worksheet } from "exceljs";

// priorIncome = Gaji Sebelum Aplikasi (PAY-041): ringkasan gaji yang dibayar di luar aplikasi per masa pajak
export type ImportKind = "employee" | "salary" | "priorIncome";

export interface ImportRowError {
  row:     number;
  field:   string;
  message: string;
}

type ColumnType = "text" | "date" | "number" | "money" | "percent";

interface ImportColumn {
  key:       string;
  /** Judul kolom — sama persis dengan label pesan kesalahan dari server */
  header:    string;
  type:      ColumnType;
  required?: boolean;
  width?:    number;
  /** Nama daftar pilihan (dropdown) di lembar Daftar */
  list?:     string;
  note?:     string;
}

export const MAX_IMPORT_ROWS = 500;

export const EMPLOYEE_COLUMNS: ImportColumn[] = [
  { key: "name",              header: "Nama",           type: "text", required: true, width: 28 },
  { key: "roleName",          header: "Jabatan",        type: "text", required: true, width: 20, list: "Jabatan", note: "Pilih dari daftar" },
  { key: "employeeCode",      header: "Kode Karyawan",  type: "text", width: 15, note: "Kosongkan agar dibuat otomatis (EMP…)" },
  { key: "homeBranchName",    header: "Cabang Utama",   type: "text", width: 28, list: "Cabang", note: "Pilih dari daftar" },
  { key: "divisionName",      header: "Divisi",         type: "text", width: 18, list: "Divisi", note: "Hanya boleh diisi Owner / Super Admin" },
  { key: "isDivisionManager", header: "Manager Divisi", type: "text", width: 15, list: "Ya/Tidak", note: "Ya / Tidak — hanya Owner / Super Admin; wajib punya divisi & cabang utama" },
  { key: "phone",             header: "No. HP",         type: "text", width: 16, note: "Diawali 08 atau 62" },
  { key: "email",             header: "Email",          type: "text", width: 28, note: "Wajib untuk karyawan yang akan diberi akun login; tidak boleh sama dengan orang lain" },
  { key: "nikKtp",            header: "NIK KTP",        type: "text", width: 20, note: "16 digit angka" },
  { key: "birthDate",         header: "Tanggal Lahir",  type: "date", width: 14, note: "Contoh 17/05/1995" },
  { key: "hireDate",          header: "Tanggal Masuk",  type: "date", width: 14, note: "Contoh 01/12/2026" },
  { key: "address",           header: "Alamat",         type: "text", width: 36 },
  { key: "emergencyContact",  header: "Kontak Darurat", type: "text", width: 26 },
  { key: "payDay",            header: "Tanggal Gajian", type: "number", width: 14, note: "Angka 1–31" },
  { key: "ptkpStatus",        header: "Status PTKP",    type: "text", width: 13, list: "Status PTKP", note: "TK0–TK3 / K0–K3 (status per 1 Januari)" },
  { key: "taxEmploymentType", header: "Jenis Pegawai",  type: "text", width: 15, list: "Jenis Pegawai", note: "Tetap / Tidak Tetap — kosong = Tetap" },
  { key: "commissionEnabled", header: "Dapat Komisi",   type: "text", width: 13, list: "Ya/Tidak", note: "Ya / Tidak — kosong = Ya" },
];

export const SALARY_COLUMNS: ImportColumn[] = [
  { key: "employeeCode",                 header: "Kode Karyawan",              type: "text",  required: true, width: 15, list: "Kode Karyawan", note: "Pilih dari daftar (lembar Daftar berisi kode & nama)" },
  { key: "effectiveDate",                header: "Tanggal Berlaku",            type: "date",  required: true, width: 15, note: "Contoh 01/01/2027" },
  { key: "baseSalary",                   header: "Gaji Pokok",                 type: "money", required: true, width: 14 },
  { key: "mealAllowancePerDay",          header: "Uang Makan / Hari",          type: "money", width: 14, note: "Kosong = 0" },
  { key: "tunjangan",                    header: "Tunjangan / Bulan",          type: "money", width: 14, note: "Kosong = 0" },
  { key: "transportAllowance",           header: "Transport / Bulan",          type: "money", width: 14, note: "Kosong = 0" },
  { key: "overtimeRatePerHour",          header: "Lembur / Jam",               type: "money", width: 13, note: "Kosong = 0" },
  { key: "holidayRatePerDay",            header: "Kerja Hari Libur / Hari",    type: "money", width: 15, note: "Kosong = 0" },
  { key: "absentDeductionPerDay",        header: "Potongan Alpha / Hari",      type: "money", width: 15, note: "Kosong = 0" },
  { key: "lateDeductionBracket1",        header: "Pot. Terlambat 1–30 menit",  type: "money", width: 15, note: "Kosong = 25.000" },
  { key: "lateDeductionBracket2",        header: "Pot. Terlambat 31–60 menit", type: "money", width: 15, note: "Kosong = 50.000" },
  { key: "lateDeductionBracket3",        header: "Pot. Terlambat 61+ menit",   type: "money", width: 15, note: "Kosong = 75.000" },
  { key: "bpjsBaseSalary",               header: "Dasar Upah BPJS / Bulan",    type: "money", width: 15, note: "Kosong = sama dengan gaji pokok" },
  { key: "bpjsJhtPercent",               header: "JHT Karyawan %",             type: "percent", width: 11, note: "Kosong = 2" },
  { key: "bpjsJhtEmployerPercent",       header: "JHT Perusahaan %",           type: "percent", width: 11, note: "Kosong = 3,7" },
  { key: "bpjsJpPercent",                header: "JP Karyawan %",              type: "percent", width: 11, note: "Kosong = 1" },
  { key: "bpjsJpEmployerPercent",        header: "JP Perusahaan %",            type: "percent", width: 11, note: "Kosong = 2" },
  { key: "bpjsKesehatanEmployeePercent", header: "Kesehatan Karyawan %",       type: "percent", width: 11, note: "Kosong = 1" },
  { key: "bpjsKesehatanEmployerPercent", header: "Kesehatan Perusahaan %",     type: "percent", width: 11, note: "Kosong = 4" },
  { key: "bpjsJkkEmployerPercent",       header: "JKK Perusahaan %",           type: "percent", width: 11, note: "Kosong = 0" },
  { key: "bpjsJkmEmployerPercent",       header: "JKM Perusahaan %",           type: "percent", width: 11, note: "Kosong = 0" },
  { key: "bpjsJkpEmployerPercent",       header: "JKP Perusahaan %",           type: "percent", width: 11, note: "Kosong = 0" },
  { key: "notes",                        header: "Catatan",                    type: "text",  width: 30 },
];

// Judul kolom = label pesan kesalahan server (payrollPriorIncome.validation IMPORT_LABELS)
export const PRIOR_INCOME_COLUMNS: ImportColumn[] = [
  { key: "employeeCode",        header: "Kode Karyawan",         type: "text",  required: true, width: 15, list: "Kode Karyawan", note: "Pilih dari daftar (lembar Daftar berisi kode & nama)" },
  { key: "taxPeriod",           header: "Masa Pajak",            type: "text",  required: true, width: 12, note: "Bulan gaji DIBAYAR, ketik 2027-01 (gaji Desember 2026 yang dibayar 1 Jan 2027 = 2027-01)" },
  { key: "salary",              header: "Gaji",                  type: "money", width: 14, note: "Gaji pokok yang dibayar, sudah dikurangi potongan alpha/terlambat. Kosong = 0" },
  { key: "otherAllowance",      header: "Tunjangan Lainnya",     type: "money", width: 15, note: "Tunjangan, makan, transport, lembur, komisi. Kosong = 0" },
  { key: "insurancePremium",    header: "Premi BPJS Perusahaan", type: "money", width: 15, note: "BPJS Kesehatan + JKK + JKM (+ JKP) bagian perusahaan. Kosong = 0" },
  { key: "bonus",               header: "Bonus / THR",           type: "money", width: 13, note: "Kosong = 0" },
  { key: "pensionContribution", header: "Iuran JHT + JP",        type: "money", width: 13, note: "JHT + JP yang dipotong dari karyawan. Kosong = 0" },
  { key: "pph21Withheld",       header: "PPh 21 Dipotong",       type: "money", width: 14, note: "PPh 21 yang sudah dipotong & disetor untuk masa ini. Kosong = 0" },
  { key: "notes",               header: "Catatan",               type: "text",  width: 30 },
];

const SHEET = {
  employee:    { data: "Karyawan",              file: "template-impor-karyawan.xlsx" },
  salary:      { data: "Setting Gaji",          file: "template-impor-setting-gaji.xlsx" },
  priorIncome: { data: "Gaji Sebelum Aplikasi", file: "template-impor-gaji-sebelum-aplikasi.xlsx" },
} as const;

const COLUMNS: Record<ImportKind, ImportColumn[]> = {
  employee: EMPLOYEE_COLUMNS, salary: SALARY_COLUMNS, priorIncome: PRIOR_INCOME_COLUMNS,
};

export const columnsFor = (kind: ImportKind) => COLUMNS[kind];

// ── Template ──────────────────────────────────────────────────────────────────

export interface EmployeeTemplateLists {
  roles:     string[];
  branches:  string[];
  divisions: string[];
}

export interface SalaryTemplateLists {
  employees: { code: string; name: string }[];
}

const FIXED_LISTS: Record<string, string[]> = {
  "Ya/Tidak":      ["Ya", "Tidak"],
  "Status PTKP":   ["TK0", "TK1", "TK2", "TK3", "K0", "K1", "K2", "K3"],
  "Jenis Pegawai": ["Tetap", "Tidak Tetap"],
};

const EXAMPLES: Record<ImportKind, (lists: Record<string, string[]>) => Record<string, CellValue>[]> = {
  employee: (l) => [
    {
      name: "CONTOH - Budi Santoso (hapus baris ini)", roleName: l.Jabatan?.[0] ?? "", homeBranchName: l.Cabang?.[0] ?? "",
      phone: "081234567890", email: "budi@contoh.id", nikKtp: "3201234567890001",
      birthDate: new Date(Date.UTC(1995, 4, 17)), hireDate: new Date(Date.UTC(2026, 11, 1)),
      address: "Jl. Contoh No. 1, Jakarta", emergencyContact: "Ibu Budi - 081298765432", payDay: 25,
      ptkpStatus: "TK0", taxEmploymentType: "Tetap", commissionEnabled: "Ya",
    },
    {
      name: "CONTOH - Sari Dewi (hapus baris ini)", roleName: l.Jabatan?.[1] ?? l.Jabatan?.[0] ?? "",
      email: "sari@contoh.id", ptkpStatus: "K1", commissionEnabled: "Tidak",
    },
  ],
  salary: () => [
    { employeeCode: "CONTOH", effectiveDate: new Date(Date.UTC(2027, 0, 1)), baseSalary: 4500000, mealAllowancePerDay: 25000, tunjangan: 500000, notes: "Hapus baris ini" },
  ],
  priorIncome: () => [
    {
      employeeCode: "CONTOH", taxPeriod: "2027-01", salary: 4500000, otherAllowance: 2650000, insurancePremium: 180000,
      bonus: 0, pensionContribution: 135000, pph21Withheld: 91625, notes: "Gaji Desember 2026 dibayar 1 Jan 2027 — hapus baris ini",
    },
  ],
};

const NOTES: Record<ImportKind, string[]> = {
  employee: [
    "Impor hanya untuk karyawan BARU. Karyawan yang kode, email, atau NIK-nya sudah terdaftar akan ditolak (data lama tidak ditimpa).",
    "Akun login tidak dibuat otomatis — buat satu per satu di Pengaturan → User.",
    "File KTP dan kontrak diunggah per karyawan di halaman detail karyawan.",
  ],
  salary: [
    "Impor hanya untuk karyawan aktif yang BELUM punya setting gaji aktif. Perubahan gaji karyawan lama tetap lewat halaman karyawan.",
    "Kolom yang dikosongkan memakai nilai bawaan yang sama dengan form Setting Gaji (lihat kolom Keterangan).",
  ],
  priorIncome: [
    "Isi HANYA masa pajak yang gajinya dibayar di luar aplikasi (mulai masa Januari 2027). Satu baris = satu karyawan satu masa.",
    "Masa pajak = bulan gaji DIBAYAR, bukan bulan kerja. Masa yang sudah ada slip gajinya di aplikasi akan ditolak.",
    "Data ini hanya dipakai untuk PPh 21 masa terakhir (Desember / resign) dan bukti potong A1. Tidak dibayar ulang dan tidak dikirim ke Accurate.",
    "Angka diambil dari slip gaji / bukti potong bulanan yang sudah dilaporkan.",
  ],
};

const TITLE: Record<ImportKind, string> = {
  employee:    "Petunjuk Impor Karyawan",
  salary:      "Petunjuk Impor Setting Gaji",
  priorIncome: "Petunjuk Impor Gaji Sebelum Aplikasi",
};

const UPLOAD_PLACE: Record<ImportKind, string> = {
  employee:    "Karyawan → Impor",
  salary:      "Karyawan → Impor",
  priorIncome: "Gaji Sebelum Aplikasi → Impor Excel",
};

function applyCellFormat(ws: Worksheet, columns: ImportColumn[]) {
  columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = c.width ?? 16;
    // Teks: NIK & No. HP tidak berubah jadi angka (angka 0 di depan / digit akhir NIK tidak hilang)
    if (c.type === "text")    col.numFmt = "@";
    if (c.type === "date")    col.numFmt = "dd/mm/yyyy";
    if (c.type === "money")   col.numFmt = "#,##0";
    if (c.type === "percent") col.numFmt = "0.0#";
  });
}

/** Buat workbook template (dipisah dari unduh agar bisa dites) */
export async function buildImportTemplate(
  kind: ImportKind,
  lists: EmployeeTemplateLists | SalaryTemplateLists,
): Promise<Workbook> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  const columns = columnsFor(kind);

  const choice: Record<string, string[]> = kind === "employee"
    ? {
        Jabatan: (lists as EmployeeTemplateLists).roles,
        Cabang:  (lists as EmployeeTemplateLists).branches,
        Divisi:  (lists as EmployeeTemplateLists).divisions,
        ...FIXED_LISTS,
      }
    : { "Kode Karyawan": (lists as SalaryTemplateLists).employees.map((e) => e.code) };

  // ── Lembar isian ──
  const ws = wb.addWorksheet(SHEET[kind].data, { views: [{ state: "frozen", ySplit: 1 }], properties: { tabColor: { argb: "FFBE185D" } } });
  applyCellFormat(ws, columns);
  const header = ws.getRow(1);
  columns.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    cell.value = c.required ? `${c.header} *` : c.header;
    cell.font = { bold: true, color: { argb: c.required ? "FFFFFFFF" : "FF111111" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: c.required ? "FFBE185D" : "FFF1F5F9" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  header.height = 32;

  EXAMPLES[kind](choice).forEach((example) => {
    const row = ws.addRow(columns.map((c) => example[c.key] ?? null));
    row.font = { italic: true, color: { argb: "FF94A3B8" } };
  });

  // ── Lembar Daftar (pilihan dropdown) ──
  const listSheet = wb.addWorksheet("Daftar");
  const listNames = Object.keys(choice).filter((name) => choice[name].length > 0);
  const listRange: Record<string, string> = {};
  listNames.forEach((name, i) => {
    const colLetter = listSheet.getColumn(i + 1).letter;
    listSheet.getCell(`${colLetter}1`).value = name;
    listSheet.getCell(`${colLetter}1`).font = { bold: true };
    choice[name].forEach((v, r) => { listSheet.getCell(`${colLetter}${r + 2}`).value = v; });
    listSheet.getColumn(i + 1).width = Math.max(14, ...choice[name].map((v) => Math.min(40, v.length + 2)));
    listRange[name] = `Daftar!$${colLetter}$2:$${colLetter}$${choice[name].length + 1}`;
  });
  if (kind !== "employee") {
    // Nama karyawan di sebelah kode, agar mudah dicari
    const nameCol = listSheet.getColumn(2).letter;
    listSheet.getCell(`${nameCol}1`).value = "Nama Karyawan";
    listSheet.getCell(`${nameCol}1`).font = { bold: true };
    listSheet.getColumn(2).width = 30;
    (lists as SalaryTemplateLists).employees.forEach((e, r) => { listSheet.getCell(`${nameCol}${r + 2}`).value = e.name; });
  }

  // Dropdown pada baris isian (2 … 501). Isian di luar daftar tetap boleh — server yang menolak dengan pesan jelas.
  columns.forEach((c, i) => {
    if (!c.list || !listRange[c.list]) return;
    const letter = ws.getColumn(i + 1).letter;
    for (let r = 2; r <= MAX_IMPORT_ROWS + 1; r++) {
      ws.getCell(`${letter}${r}`).dataValidation = {
        type: "list", allowBlank: true, formulae: [listRange[c.list]],
        showErrorMessage: true, errorStyle: "warning", errorTitle: c.header, error: `Pilih ${c.header} dari daftar`,
      };
    }
  });

  // ── Lembar Petunjuk ──
  const help = wb.addWorksheet("Petunjuk");
  help.getColumn(1).width = 26;
  help.getColumn(2).width = 9;
  help.getColumn(3).width = 80;
  const title = help.addRow([TITLE[kind]]);
  title.font = { bold: true, size: 14 };
  help.addRow([]);
  const unit = kind === "employee" ? "karyawan" : kind === "salary" ? "karyawan (setting gaji)" : "karyawan per masa pajak";
  [
    `1. Isi di lembar "${SHEET[kind].data}", satu baris untuk satu ${unit}.`,
    "2. Hapus baris CONTOH (tulisan abu-abu) sebelum mengunggah.",
    "3. Kolom bertanda * (judul merah) wajib diisi.",
    "4. Untuk kolom berpilihan, pilih dari dropdown (daftar ada di lembar Daftar).",
    "5. Tanggal diketik seperti 15/01/2025 (tanggal/bulan/tahun).",
    `6. Maksimal ${MAX_IMPORT_ROWS} baris sekali impor. Simpan file, lalu unggah di aplikasi: ${UPLOAD_PLACE[kind]}.`,
    "7. Kalau ada kesalahan, TIDAK ADA data yang disimpan. Aplikasi menampilkan daftar baris & kolom yang perlu diperbaiki.",
    ...NOTES[kind].map((n) => `• ${n}`),
  ].forEach((line) => help.addRow([line]));
  help.addRow([]);
  const th = help.addRow(["Kolom", "Wajib", "Keterangan"]);
  th.font = { bold: true };
  columns.forEach((c) => help.addRow([c.header, c.required ? "Ya" : "", c.note ?? ""]));

  return wb;
}

export async function downloadImportTemplate(kind: ImportKind, lists: EmployeeTemplateLists | SalaryTemplateLists) {
  const wb = await buildImportTemplate(kind, lists);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = SHEET[kind].file;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Baca file yang diunggah ───────────────────────────────────────────────────

const normalizeHeader = (v: string) => v.replace(/\*/g, "").replace(/\s+/g, " ").trim().toLowerCase();

/** Nilai sel Excel → nilai dasar (teks / angka / tanggal / null) */
export function cellRaw(v: CellValue): string | number | Date | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v;
  if (typeof v === "string") return v.trim() === "" ? null : v.trim();
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? "Ya" : "Tidak";
  if (typeof v === "object") {
    if ("richText" in v) return cellRaw(v.richText.map((t) => t.text).join(""));
    if ("formula" in v || "sharedFormula" in v) return cellRaw((v as { result?: CellValue }).result ?? null);
    if ("text" in v) return cellRaw((v as { text: CellValue }).text);
    if ("error" in v) return null;
  }
  return null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Tanggal → "YYYY-MM-DD". Terima sel tanggal Excel, "15/01/2025", "15-01-2025", "2025-01-15". */
export function toDateString(v: string | number | Date | null): string | null {
  if (v === null) return null;
  // Sel tanggal dibaca exceljs sebagai tengah malam UTC
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : ymd(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  const s = String(v).trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return ymd(Number(m[3]), Number(m[2]), Number(m[1]));
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return ymd(Number(m[1]), Number(m[2]), Number(m[3]));
  return s; // biar server yang menyatakan "tidak valid"
}

function convertCell(
  column: ImportColumn,
  raw: string | number | Date | null,
  rowNumber: number,
  problems: ImportRowError[],
): string | number | null {
  if (raw === null) return null;
  switch (column.type) {
    case "date":
      return toDateString(raw);
    case "number":
    case "money":
    case "percent":
      return raw instanceof Date ? toDateString(raw) : raw;
    default: {
      if (raw instanceof Date) return toDateString(raw);
      if (typeof raw !== "number") return raw;
      // Angka di kolom teks: NIK lebih dari 15 digit tidak bisa disimpan Excel sebagai angka dengan tepat
      if (column.key === "nikKtp") {
        problems.push({
          row: rowNumber, field: column.header,
          message: "NIK tersimpan sebagai angka di Excel sehingga digit terakhir bisa berubah. Ubah format sel menjadi Teks, lalu ketik ulang NIK-nya.",
        });
        return null;
      }
      const s = String(raw);
      // No. HP yang tersimpan sebagai angka kehilangan 0 di depan
      return column.key === "phone" && s.startsWith("8") ? `0${s}` : s;
    }
  }
}

export interface ParsedImport {
  rows:     Record<string, string | number | null>[];
  problems: ImportRowError[];
  /** Kesalahan yang membuat file tidak bisa dibaca sama sekali */
  fileError?: string;
}

/** Baca lembar isian dari workbook (dipisah dari File agar bisa dites) */
export function readImportWorkbook(wb: Workbook, kind: ImportKind): ParsedImport {
  const columns = columnsFor(kind);
  const ws = wb.getWorksheet(SHEET[kind].data)
    ?? wb.worksheets.find((s) => normalizeHeader(String(cellRaw(s.getRow(1).getCell(1).value) ?? "")) === normalizeHeader(columns[0].header));
  if (!ws) {
    return { rows: [], problems: [], fileError: `Lembar "${SHEET[kind].data}" tidak ditemukan. Pakai file dari tombol "Unduh Contoh Excel".` };
  }

  const byHeader = new Map(columns.map((c) => [normalizeHeader(c.header), c]));
  const position = new Map<number, ImportColumn>();
  ws.getRow(1).eachCell((cell, col) => {
    const c = byHeader.get(normalizeHeader(String(cellRaw(cell.value) ?? "")));
    if (c) position.set(col, c);
  });
  const found = new Set([...position.values()].map((c) => c.key));
  const missing = columns.filter((c) => c.required && !found.has(c.key)).map((c) => c.header);
  if (missing.length > 0) {
    return { rows: [], problems: [], fileError: `Kolom wajib tidak ditemukan: ${missing.join(", ")}. Pakai file dari tombol "Unduh Contoh Excel".` };
  }

  const rows: ParsedImport["rows"] = [];
  const problems: ImportRowError[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const excelRow = ws.getRow(r);
    const values: Record<string, string | number | null> = Object.fromEntries(columns.map((c) => [c.key, null]));
    let filled = false;
    position.forEach((column, col) => {
      const raw = cellRaw(excelRow.getCell(col).value);
      if (raw !== null) filled = true;
      values[column.key] = convertCell(column, raw, r, problems);
    });
    if (filled) rows.push({ row: r, ...values });
  }

  if (rows.length === 0) return { rows, problems, fileError: "File belum berisi data (selain judul kolom)." };
  if (rows.length > MAX_IMPORT_ROWS) {
    return { rows: [], problems: [], fileError: `File berisi ${rows.length} baris. Maksimal ${MAX_IMPORT_ROWS} baris sekali impor — pecah menjadi beberapa file.` };
  }
  return { rows, problems };
}

export async function readImportFile(file: File, kind: ImportKind): Promise<ParsedImport> {
  const { default: ExcelJS } = await import("exceljs");
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(await file.arrayBuffer());
  } catch {
    return { rows: [], problems: [], fileError: "File tidak bisa dibaca. Pastikan file berformat .xlsx (Excel), bukan .xls atau .csv." };
  }
  return readImportWorkbook(wb, kind);
}
