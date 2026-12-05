const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const repo = require("./payroll.repository");
const { getMonthlyReport, getAnnualReport } = require("./payroll.pph21.service");

// ── File XML impor bukti potong PPh 21 ke Coretax (PAY-037) ───────────
// Mengikuti template & converter resmi DJP (pajak.go.id → Kenali Coretax → Template XML dan Konverter
// Excel ke XML, diperbarui 20 Nov 2026): BPMP v.3 (MmPayrollBulk), BP21 v.4 (Bp21Bulk), BPA1 (A1Bulk).
// Urutan elemen = urutan xsd:sequence pada skema di dalam converter; Coretax menolak file yang urutan
// atau isinya tidak sesuai. Bila DJP merilis versi baru, cocokkan ulang daftar elemen di bawah.

const DOCUMENTS = ["BPMP", "BP21", "BPA1"];

const FORMAT = {
  BPMP: { root: "MmPayrollBulk", list: "ListOfMmPayroll", item: "MmPayroll" },
  BP21: { root: "Bp21Bulk",      list: "ListOfBp21",      item: "Bp21" },
  BPA1: { root: "A1Bulk",        list: "ListOfA1",        item: "A1" },
};

const RESIDENT        = "Resident"; // semua karyawan WNI
const NO_FACILITY     = "N/A";      // insentif DTP belum dipakai (PAY-037)
const PERSONAL_TKU    = "000000";   // ID TKU orang pribadi = NIK + 000000
const BP21_DEEMED     = 100;        // 21-100-35: norma 100% bruto
const BP21_DOCUMENT   = "PaymentProof"; // dokumen dasar pemotongan: bukti pembayaran gaji

const rupiah = (n) => Math.round(Number(n ?? 0));

const escapeXml = (value) => String(value)
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&apos;");

// Nilai null → elemen kosong xsi:nil (hanya dipakai untuk elemen yang nillable di skema)
const elementLine = ([name, value]) =>
  value == null ? `\t\t\t<${name} xsi:nil="true"/>` : `\t\t\t<${name}>${escapeXml(value)}</${name}>`;

const toXml = (document, tin, records) => {
  const { root, list, item } = FORMAT[document];
  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    `<${root} xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">`,
    `\t<TIN>${tin}</TIN>`,
    `\t<${list}>`,
    ...records.flatMap((r) => [`\t\t<${item}>`, ...Object.entries(r.fields).map(elementLine), `\t\t</${item}>`]),
    `\t</${list}>`,
    `</${root}>`,
    "",
  ].join("\n");
};

/** Kekurangan data karyawan yang membuat bukti potong ditolak Coretax */
const employeeProblems = (row) => {
  const { name, nikKtp, position } = row.employee;
  const problems = [];
  if (!nikKtp) problems.push(`${name}: NIK belum diisi`);
  else if (!/^\d{16}$/.test(nikKtp)) problems.push(`${name}: NIK harus 16 digit angka`);
  if (!row.ptkpLabel) problems.push(`${name}: status PTKP belum diisi`);
  if (!position) problems.push(`${name}: jabatan belum diisi`);
  return problems;
};

const recordOf = (row, fields, check) => ({
  employee: { id: row.employee.id, name: row.employee.name, employeeCode: row.employee.employeeCode },
  fields,
  check,
});

// ── BPMP (pegawai tetap) & BP21 (pegawai tidak tetap), per masa pajak ──

const bpmpFields = (row, month, year, idTku) => ({
  TaxPeriodMonth:            month,
  TaxPeriodYear:             year,
  CounterpartOpt:            RESIDENT,
  CounterpartPassport:       null,
  CounterpartTin:            row.employee.nikKtp,
  StatusTaxExemption:        row.ptkpLabel,
  Position:                  row.employee.position,
  TaxCertificate:            NO_FACILITY,
  TaxObjectCode:             row.taxObjectCode,
  Gross:                     rupiah(row.gross),
  Rate:                      row.terRate,
  IDPlaceOfBusinessActivity: idTku,
  WithholdingDate:           row.withholdingDate,
});

const bp21Fields = (row, month, year, idTku, taxPeriod) => ({
  TaxPeriodMonth:                             month,
  TaxPeriodYear:                              year,
  CounterpartTin:                             row.employee.nikKtp,
  IDPlaceOfBusinessActivityOfIncomeRecipient: `${row.employee.nikKtp}${PERSONAL_TKU}`,
  StatusTaxExemption:                         row.ptkpLabel,
  TaxCertificate:                             NO_FACILITY,
  TaxObjectCode:                              row.taxObjectCode,
  Gross:                                      rupiah(row.gross),
  Deemed:                                     BP21_DEEMED,
  Rate:                                       row.terRate,
  Document:                                   BP21_DOCUMENT,
  DocumentNumber:                             `GAJI-${row.employee.employeeCode}-${taxPeriod}`,
  DocumentDate:                               row.withholdingDate,
  IDPlaceOfBusinessActivity:                  idTku,
  WithholdingDate:                            row.withholdingDate,
});

const monthlyRecords = async ({ document, taxPeriod, branchId, idTku }) => {
  const report = await getMonthlyReport({ taxPeriod, branchId });
  const [year, month] = report.taxPeriod.split("-").map(Number);
  const records = [];
  const skipped = [];
  const problems = [];

  for (const row of report.data.filter((r) => r.document === document)) {
    // Skema Coretax: bruto harus > 0 — tanpa penghasilan tidak ada bukti potong
    if (rupiah(row.gross) <= 0) { skipped.push({ employee: row.employee.name, reason: "Bruto Rp0" }); continue; }
    problems.push(...employeeProblems(row));
    const fields = document === "BPMP"
      ? bpmpFields(row, month, year, idTku)
      : bp21Fields(row, month, year, idTku, report.taxPeriod);
    records.push(recordOf(row, fields, { pph21: row.pph21 }));
  }
  return { records, skipped, problems, fileName: `${document}-${report.taxPeriod}.xml` };
};

// ── BPA1 (pegawai tetap, masa terakhir: Desember / resign) ─────────────

const a1Fields = (row, year, idTku) => {
  const start = Number(row.periodFrom.slice(5));
  const end   = Number(row.periodTo.slice(5));
  return {
    WorkForSecondEmployer:        "No",
    TaxPeriodMonthStart:          start,
    TaxPeriodMonthEnd:            end,
    TaxPeriodYear:                year,
    CounterpartOpt:               RESIDENT,
    CounterpartPassport:          null,
    CounterpartTin:               row.employee.nikKtp,
    TaxExemptOpt:                 row.ptkpLabel,
    // Masuk/keluar di tengah tahun tidak disetahunkan (PAY-037) → PartialYear, bukan Annualized
    StatusOfWithholding:          start === 1 && end === 12 ? "FullYear" : "PartialYear",
    CounterpartPosition:          row.employee.position,
    TaxObjectCode:                row.taxObjectCode,
    NumberOfMonths:               0,
    SalaryPensionJhtTht:          rupiah(row.lines.salary),
    GrossUpOpt:                   "No", // skema gross: PPh dipotong dari gaji
    IncomeTaxBenefit:             0,
    OtherBenefit:                 rupiah(row.lines.otherAllowance),
    Honorarium:                   0,
    InsurancePaidByEmployer:      rupiah(row.lines.insurancePremium),
    Natura:                       0,
    TantiemBonusThr:              rupiah(row.lines.bonus),
    PensionContributionJhtThtFee: rupiah(row.pension),
    Zakat:                        0,
    PrevWhTaxSlip:                null,
    TaxCertificate:               NO_FACILITY,
    // Petunjuk converter DJP: "DIISI 0" — Coretax mengambil PPh yang sudah dipotong dari BPMP
    Article21IncomeTax:           0,
    IDPlaceOfBusinessActivity:    idTku,
    WithholdingDate:              row.withholdingDate,
  };
};

const A1_AMOUNT_FIELDS = ["SalaryPensionJhtTht", "OtherBenefit", "InsurancePaidByEmployer", "TantiemBonusThr", "PensionContributionJhtThtFee"];

const annualRecords = async ({ year, branchId, idTku }) => {
  const report = await getAnnualReport({ year, branchId });
  const records = [];
  const skipped = [];
  const problems = [];

  for (const row of report.data) {
    if (rupiah(row.gross) <= 0) { skipped.push({ employee: row.employee.name, reason: "Bruto setahun Rp0" }); continue; }
    problems.push(...employeeProblems(row));
    const fields = a1Fields(row, report.year, idTku);
    if (A1_AMOUNT_FIELDS.some((f) => fields[f] < 0)) {
      problems.push(`${row.employee.name}: rincian penghasilan A1 minus — cek item slip`);
    }
    records.push(recordOf(row, fields, {
      gross: row.gross, positionCost: row.positionCost, neto: row.neto, ptkp: row.ptkp, pkp: row.pkp,
      annualTax: row.annualTax, withheldBefore: row.withheldBefore, finalPeriodTax: row.finalPeriodTax,
    }));
  }
  return { records, skipped, problems, fileName: `BPA1-${report.year}.xml` };
};

// ── Entry point ───────────────────────────────────────────────────────

/**
 * File XML impor bukti potong Coretax dari slip disetujui/dibayar.
 * @returns {{ document, fileName, xml, count, records, skipped }}
 *   records = isi tiap bukti potong (nama elemen XML) untuk Excel pengecekan; skipped = karyawan bruto 0
 */
const buildCoretaxXml = async ({ document, taxPeriod, year, branchId } = {}) => {
  if (!DOCUMENTS.includes(document)) {
    throw new AppError("Jenis bukti potong harus BPMP, BP21, atau BPA1", StatusCodes.BAD_REQUEST);
  }
  const idTku = await repo.findPph21IdTku();
  if (!idTku) {
    throw new AppError(
      "ID TKU pemotong belum diisi. Minta Owner/Super Admin mengisinya di Pengaturan → Tarif PPh 21.",
      StatusCodes.UNPROCESSABLE_ENTITY,
    );
  }

  const result = document === "BPA1"
    ? await annualRecords({ year, branchId, idTku })
    : await monthlyRecords({ document, taxPeriod, branchId, idTku });

  if (result.problems.length > 0) {
    throw new AppError(
      "Data karyawan belum lengkap untuk bukti potong Coretax",
      StatusCodes.UNPROCESSABLE_ENTITY,
      result.problems.map((message) => ({ field: "employee", message })),
    );
  }
  if (result.records.length === 0) {
    throw new AppError(`Tidak ada bukti potong ${document} untuk dibuat`, StatusCodes.UNPROCESSABLE_ENTITY);
  }

  return {
    document,
    fileName: result.fileName,
    // NPWP pemotong = 16 digit pertama ID TKU
    xml:      toXml(document, idTku.slice(0, 16), result.records),
    count:    result.records.length,
    records:  result.records,
    skipped:  result.skipped,
  };
};

module.exports = { buildCoretaxXml };
