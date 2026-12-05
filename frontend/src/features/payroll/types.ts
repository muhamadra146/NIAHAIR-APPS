export type PayrollStatus   = "DRAFT" | "PENDING_APPROVAL" | "APPROVED" | "PAID";
export type PayrollItemType = "INCOME" | "DEDUCTION";

export interface PayrollItem {
  id:        string;
  payrollId: string;
  type:      PayrollItemType;
  category:  string;
  label:     string;
  amount:    number;
  quantity:  number | null;
  rate:      number | null;
  isAuto:    boolean;
  notes:     string | null;
  /** Item manual (PAY-038): penambah & waktu */
  createdBy?: string | null;
  createdAt?: string;
  creator?:   { id: string; email: string; employee: { name: string } | null } | null;
}

// ── Item gaji manual (PAY-038) ────────────────────────────────────────
export type ManualItemCategory = "thr" | "bonus_insentif" | "rapel" | "komisi_sebelum" | "koreksi_lebih_bayar" | "potongan_lain";

export const MANUAL_ITEM_TYPES: { value: ManualItemCategory; label: string; type: PayrollItemType; hint: string }[] = [
  { value: "thr",                 label: "THR",                     type: "INCOME",    hint: "Penghasilan · menambah bruto PPh 21" },
  { value: "bonus_insentif",      label: "Bonus / Insentif",        type: "INCOME",    hint: "Penghasilan · menambah bruto PPh 21" },
  { value: "rapel",               label: "Rapel / Kekurangan Gaji", type: "INCOME",    hint: "Penghasilan · menambah bruto PPh 21" },
  { value: "komisi_sebelum",      label: "Komisi sebelum aplikasi", type: "INCOME",    hint: "Slip transisi: komisi treatment sebelum aplikasi dipakai · menambah bruto PPh 21 · tidak memotong stok" },
  { value: "koreksi_lebih_bayar", label: "Koreksi Kelebihan Bayar", type: "DEDUCTION", hint: "Potongan · mengurangi bruto PPh 21" },
  { value: "potongan_lain",       label: "Potongan Lainnya",        type: "DEDUCTION", hint: "Potongan · tidak memengaruhi PPh 21 (seperti kasbon)" },
];

export interface ManualItemInput {
  category?: ManualItemCategory;
  amount:    number;
  notes:     string;
}

// ── Koreksi komponen otomatis (PAY-040) ───────────────────────────────
// Hanya komponen yang bergantung absensi; gaji pokok, tunjangan tetap, komisi, BPJS & PPh 21 tidak bisa dikoreksi.
export type OverrideCategory = "makan" | "transport" | "lembur" | "libur_kerja" | "absen" | "terlambat";

export const OVERRIDE_COMPONENTS: { value: OverrideCategory; label: string; type: PayrollItemType }[] = [
  { value: "makan",       label: "Uang Makan",          type: "INCOME"    },
  { value: "transport",   label: "Tunjangan Transport", type: "INCOME"    },
  { value: "lembur",      label: "Lembur",              type: "INCOME"    },
  { value: "libur_kerja", label: "Kerja di Hari Libur", type: "INCOME"    },
  { value: "absen",       label: "Potongan Alpha",      type: "DEDUCTION" },
  { value: "terlambat",   label: "Potongan Terlambat",  type: "DEDUCTION" },
];

export interface PayrollOverride {
  id:         string;
  payrollId:  string;
  category:   OverrideCategory;
  /** Angka yang dipakai di slip */
  amount:     number | string;
  /** Angka hasil hitung otomatis terakhir (sebelum dikoreksi) */
  autoAmount: number | string;
  reason:     string;
  createdBy:  string | null;
  createdAt:  string;
  updatedAt:  string;
  creator?:   { email: string; employee: { name: string } | null } | null;
}

export interface OverrideInput {
  amount: number;
  reason: string;
}

// ── Gaji Sebelum Aplikasi (PAY-041) ───────────────────────────────────
// Ringkasan gaji yang dibayar di luar aplikasi per masa pajak (baris A1) — untuk PPh 21 masa terakhir & A1.
export interface PriorIncomeAmounts {
  salary:              number;
  otherAllowance:      number;
  insurancePremium:    number;
  bonus:               number;
  pensionContribution: number;
  pph21Withheld:       number;
}

export interface PriorIncome {
  id:                  string;
  employeeId:          string;
  /** "2027-01" = bulan gaji dibayar */
  taxPeriod:           string;
  salary:              number | string;
  otherAllowance:      number | string;
  insurancePremium:    number | string;
  bonus:               number | string;
  pensionContribution: number | string;
  pph21Withheld:       number | string;
  /** Bruto pajak = gaji + tunjangan lainnya + premi + bonus */
  gross:               number;
  notes:               string | null;
  createdAt:           string;
  employee:            { id: string; name: string; employeeCode: string };
  creator?:            { email: string; employee: { name: string } | null } | null;
  /** Masa ini juga punya slip aplikasi → baris ini pembayaran terpisah (mis. THR) */
  appSlipInSameMasa?:  boolean;
  /** Hanya pada respons simpan / ubah / hapus: langkah untuk slip aplikasi di masa yang sama */
  warnings?:           string[];
}

export interface PriorIncomeListResult {
  year: number;
  data: PriorIncome[];
}

export interface PriorIncomeInput extends PriorIncomeAmounts {
  employeeId: string;
  taxPeriod:  string;
  notes:      string | null;
  /** Konfirmasi pembayaran terpisah di masa yang sudah ada slip aplikasinya */
  separatePayment?: boolean;
}

/** Gaji Sebelum Aplikasi di masa pajak yang sama dengan slip (detail payroll) */
export interface PriorIncomeSameMasa {
  id:            string;
  taxPeriod:     string;
  gross:         number;
  pph21Withheld: number;
  notes:         string | null;
}

export type PriorIncomeUpdateInput = PriorIncomeAmounts & { notes: string | null };

/** Status PTKP singkat (TK/0 …) untuk tampilan PPh 21 */
export const PTKP_SHORT: Record<string, string> = {
  TK0: "TK/0", TK1: "TK/1", TK2: "TK/2", TK3: "TK/3", K0: "K/0", K1: "K/1", K2: "K/2", K3: "K/3",
};

/** Masa pajak "2027-01" → "Januari 2027" */
export const fmtTaxPeriod = (taxPeriod: string) => {
  const [y, m] = taxPeriod.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
};

export interface PayrollAccurateSync {
  status:       "SYNCED" | "PENDING" | "FAILED";
  /** Alasan gagal terakhir (FAILED, atau PENDING yang akan dicoba ulang otomatis) */
  errorMessage: string | null;
  jobId:        string | null;
}

export interface CommissionBreakdownItem {
  id:               string;
  commissionAmount: number;
  approvedAt:       string;
  treatmentName:    string;
}

export interface Payroll {
  id:             string;
  employeeId:     string;
  branchId:       string;
  periodStart:    string;
  periodEnd:      string;
  status:         PayrollStatus;
  grossIncome:    number;
  totalDeductions: number;
  netSalary:      number;
  approvedBy:     string | null;
  approvedAt:     string | null;
  paidAt:         string | null;
  notes:          string | null;
  // Accurate Online sync (Jurnal Umum)
  accurateJournalId:     string | null;
  accurateJournalNumber: string | null;
  lastSyncAt:            string | null;
  /** Status jurnal Accurate (hanya payroll PAID) dari antrian sync */
  accurateSync?:         PayrollAccurateSync | null;
  // PPh 21 (PAY-037) — taxPeriod null = slip di luar ruang lingkup (tanggal gajian < 2027-01-01)
  taxPeriod?:     string | null;
  taxPtkpStatus?: string | null;
  taxGross?:      number | string | null;
  taxMethod?:     "TER" | "ANNUAL" | null;
  taxTerRate?:    number | string | null;
  pph21?:         number | string;
  createdAt:      string;
  updatedAt:      string;
  employee: {
    id:           string;
    name:         string;
    employeeCode: string | null;
    role:         { id: string; code: string; name: string };
    homeBranch:   { id: string; code: string; name: string } | null;
  };
  branch: { id: string; code: string; name: string };
  items:  PayrollItem[];
  /** Koreksi komponen otomatis (PAY-040) — hanya pada detail */
  overrides?: PayrollOverride[];
  /** Pembayaran terpisah di luar aplikasi pada masa pajak yang sama (PAY-041) — hanya pada detail */
  priorIncomesSameMasa?: PriorIncomeSameMasa[];
  commissionBreakdown?: CommissionBreakdownItem[];
  /** Hanya pada respons generate: celah periode dari payroll sebelumnya */
  warnings?: string[];
}

/** GET /payroll/period-preview — periode sebelum generate (COM-017) */
export interface PayrollPeriodPreview {
  yearMonth:   string | null;  // bulan kerja = nama gaji (null pada mode rentang)
  payDay:      number | null;
  periodStart: string;
  periodEnd:   string;
  payDate:     string | null;
  conflict:    string | null;  // tumpang tindih → generate ditolak
  warnings:    string[];       // celah dari payroll sebelumnya
}

export interface PayrollPeriodPreviewParams {
  employeeId?:  string;
  payDay?:      number;
  yearMonth?:   string;
  periodStart?: string;
  periodEnd?:   string;
}

export interface GeneratePayrollInput {
  employeeId:   string;
  branchId:     string;
  yearMonth?:   string;
  periodStart?: string;
  periodEnd?:   string;
  notes?:       string;
}

export interface PayrollListParams {
  page?:       number;
  limit?:      number;
  employeeId?: string;
  branchId?:   string;
  status?:     PayrollStatus;
  yearMonth?:  string;
}

export interface BpjsReportRow {
  employee: {
    id:           string;
    name:         string;
    employeeCode: string | null;
    role:         { name: string };
  };
  periodStart:           string;
  periodEnd:             string;
  status:                PayrollStatus;
  baseSalary:            number;
  bpjsJht:               number;
  bpjsJhtEmployer:       number;
  bpjsJp:                number;
  bpjsJpEmployer:        number;
  bpjsKesehatan:         number;
  bpjsKesehatanEmployer: number;
  bpjsJkkEmployer:       number;
  bpjsJkmEmployer:       number;
  bpjsJkpEmployer:       number;
  totalEmployee:         number;
  totalEmployer:         number;
  totalBpjs:             number;
}

export interface BpjsReportTotals {
  baseSalary:            number;
  bpjsJht:               number;
  bpjsJhtEmployer:       number;
  bpjsJp:                number;
  bpjsJpEmployer:        number;
  bpjsKesehatan:         number;
  bpjsKesehatanEmployer: number;
  bpjsJkkEmployer:       number;
  bpjsJkmEmployer:       number;
  bpjsJkpEmployer:       number;
  totalEmployee:         number;
  totalEmployer:         number;
  totalBpjs:             number;
}

export interface BpjsReportResult {
  data:    BpjsReportRow[];
  totals:  BpjsReportTotals;
  period:  { yearMonth: string; periodStart: string; periodEnd: string };
}

export interface BpjsReportParams {
  branchId?:  string;
  yearMonth:  string;
}

// ── Laporan PPh 21 / bahan e-Bupot Coretax (PAY-037) ──────────────────
export interface Pph21Employee {
  id:           string;
  name:         string;
  employeeCode: string | null;
  nikKtp:       string | null;
  position:     string | null;
}

export interface Pph21MonthlyRow {
  employee:        Pph21Employee;
  ptkpStatus:      string | null;
  ptkpLabel:       string | null;
  employmentType:  "PERMANENT" | "NON_PERMANENT";
  taxObjectCode:   string;
  /** BPMP = bulanan pegawai tetap, BP21 = tidak tetap, A1 = masa terakhir (lihat laporan tahunan) */
  document:        "BPMP" | "BP21" | "A1";
  method:          "TER" | "ANNUAL";
  terRate:         number | null;
  gross:           number;
  pph21:           number;
  /** Bagian yang dibayar di luar aplikasi pada masa ini (PAY-041, sudah termasuk di gross & pph21) */
  outsideGross?:   number;
  outsidePph21?:   number;
  withholdingDate: string;
  slipCount:       number;
  statuses:        PayrollStatus[];
}

export interface Pph21MonthlyResult {
  taxPeriod: string;
  data:      Pph21MonthlyRow[];
  totals:    { gross: number; pph21: number };
}

export interface Pph21AnnualRow {
  employee:       Pph21Employee;
  ptkpStatus:     string;
  ptkpLabel:      string | null;
  taxObjectCode:  string;
  periodFrom:     string;
  periodTo:       string;
  lines:          { salary: number; otherAllowance: number; insurancePremium: number; bonus: number };
  gross:          number;
  positionCost:   number;
  pension:        number;
  neto:           number;
  ptkp:           number;
  pkp:            number;
  annualTax:      number;
  withheldBefore: number;
  finalPeriodTax: number;
  withholdingDate: string;
}

export interface Pph21AnnualResult {
  year:   number;
  data:   Pph21AnnualRow[];
  totals: { gross: number; annualTax: number };
}

// File XML impor bukti potong Coretax (template DJP: BPMP v.3, BP21 v.4, BPA1)
export type CoretaxDocument = "BPMP" | "BP21" | "BPA1";

export interface CoretaxXmlParams {
  document:   CoretaxDocument;
  taxPeriod?: string;
  year?:      string;
  branchId?:  string;
}

export interface CoretaxRecord {
  employee: { id: string; name: string; employeeCode: string | null };
  /** Isi bukti potong dengan nama elemen XML Coretax (urutan = urutan kolom converter DJP) */
  fields:   Record<string, string | number | null>;
  /** Angka hitungan aplikasi untuk dicek (tidak masuk XML) */
  check:    Record<string, number>;
}

export interface CoretaxXmlResult {
  document: CoretaxDocument;
  fileName: string;
  xml:      string;
  count:    number;
  records:  CoretaxRecord[];
  skipped:  { employee: string; reason: string }[];
}

// Rekap Penghasilan (bahan PPh 21) — satu baris per karyawan
export interface IncomeRecapAmounts {
  gaji:                  number;
  tunjangan:             number;
  transport:             number;
  makan:                 number;
  komisi:                number;
  lembur:                number;
  bonus:                 number;
  payoutCuti:            number;
  lainnya:               number;
  totalIncome:           number;
  potonganAbsen:         number;
  /** Koreksi kelebihan bayar (item manual, PAY-038) — mengurangi bruto pajak */
  koreksi:               number;
  bpjsJht:               number;
  bpjsJp:                number;
  bpjsKesehatan:         number;
  bpjsJhtEmployer:       number;
  bpjsJpEmployer:        number;
  bpjsKesehatanEmployer: number;
  bpjsJkkEmployer:       number;
  bpjsJkmEmployer:       number;
  bpjsJkpEmployer:       number;
  /** Bruto pajak & PPh 21 tersimpan di slip (PAY-037); 0 untuk slip di luar ruang lingkup */
  taxGross:              number;
  pph21:                 number;
  netSalary:             number;
}

export interface IncomeRecapRow extends IncomeRecapAmounts {
  employee: {
    id:           string;
    name:         string;
    employeeCode: string | null;
    nikKtp:       string | null;
    role:         { name: string };
  };
  slipCount:   number;
  periodStart: string;
  periodEnd:   string;
}

export interface IncomeRecapResult {
  data:   IncomeRecapRow[];
  totals: IncomeRecapAmounts;
  period: { mode: "MONTH" | "YEAR"; yearMonth: string | null; year: number | null; periodStart: string; periodEnd: string };
}

export interface IncomeRecapParams {
  branchId?:  string;
  yearMonth?: string;
  year?:      string;
}

export interface BulkGenerateInput {
  branchId:  string;
  payDay?:   number;
  yearMonth: string;
  notes?:    string;
}

export interface BulkGenerateResult {
  summary: { total: number; created: number; errors: number };
  results: Array<{
    employeeId:   string;
    employeeName: string;
    status:       "created" | "error";
    message?:     string;
    payrollId?:   string;
    warnings?:    string[];
  }>;
}
