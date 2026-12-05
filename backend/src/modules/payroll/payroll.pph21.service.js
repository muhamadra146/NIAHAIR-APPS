const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const repo = require("./payroll.repository");
const {
  PTKP_LABEL, TAX_ITEM_CATEGORIES, GROSS_REDUCING_DEDUCTIONS,
  computeAnnualTax, employeePensionContribution, priorIncomeAsSlip,
} = require("./payroll.tax");

// ── Laporan PPh 21 / bahan e-Bupot Coretax (PAY-037) ──────────────────
//   Bulanan  : bukti potong bulanan (BPMP pegawai tetap / BP21 tidak tetap) per masa pajak
//   Tahunan  : bukti potong A1 (masa terakhir: Desember / resign) dengan rincian hitung ulang

const DAY_MS = 24 * 60 * 60 * 1000;

// Kode objek pajak bukti potong 21 — sesuai daftar referensi converter resmi DJP (BPMP v.3, BP21 v.4)
const TAX_OBJECT_CODE = {
  PERMANENT:     "21-100-01", // penghasilan pegawai tetap
  NON_PERMANENT: "21-100-35", // upah pegawai tidak tetap yang dibayarkan secara bulanan (TER)
};

const num = (v) => Number(v ?? 0);
const round2 = (n) => Math.round(n * 100) / 100;
const payDateOf = (periodEnd) => new Date(new Date(periodEnd).getTime() + DAY_MS).toISOString().slice(0, 10);

const assertTaxPeriod = (taxPeriod) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(taxPeriod ?? "")) {
    throw new AppError("Masa pajak harus format YYYY-MM", StatusCodes.BAD_REQUEST);
  }
};

const employeeOf = (p) => ({
  id:           p.employee.id,
  name:         p.employee.name,
  employeeCode: p.employee.employeeCode,
  nikKtp:       p.employee.nikKtp,
  position:     p.employee.role?.name ?? null,
});

const groupByEmployee = (payrolls) => {
  const map = new Map();
  for (const p of payrolls) {
    if (!map.has(p.employee.id)) map.set(p.employee.id, []);
    map.get(p.employee.id).push(p);
  }
  return [...map.values()];
};

const sumTotals = (rows) => ({
  gross: round2(rows.reduce((s, r) => s + r.gross, 0)),
  pph21: round2(rows.reduce((s, r) => s + r.pph21, 0)),
});

/** Bruto Gaji Sebelum Aplikasi (A1): gaji + tunjangan lainnya + premi + bonus/THR */
const priorGross = (pi) => num(pi.salary) + num(pi.otherAllowance) + num(pi.insurancePremium) + num(pi.bonus);

/** Masa yang sudah berlaku: angka PPh 21 tersimpan di slip disetujui/dibayar */
const monthlyActual = async ({ taxPeriod, branchId }) => {
  const payrolls = await repo.findPph21ReportData({ taxPeriodPrefix: taxPeriod, branchId });

  // Pembayaran terpisah di luar aplikasi pada masa yang sama (PAY-041, mis. THR): satu bukti potong per
  // karyawan per masa → bruto & PPh digabung. Masa tanpa slip aplikasi sudah dilaporkan di luar aplikasi.
  const employeeIds = [...new Set(payrolls.map((p) => p.employee.id))];
  const outside = ((employeeIds.length ? await repo.findPriorIncomes({ employeeIds, year: taxPeriod.slice(0, 4) }) : null) ?? [])
    .filter((pi) => pi.taxPeriod === taxPeriod);

  const rows = groupByEmployee(payrolls).map((slips) => {
    const last  = slips[slips.length - 1];
    const final = slips.some((s) => s.taxMethod === "ANNUAL");
    const type  = last.employee.taxEmploymentType ?? "PERMANENT";
    const mine  = outside.filter((pi) => pi.employeeId === last.employee.id);
    const outsideGross = round2(mine.reduce((s, pi) => s + priorGross(pi), 0));
    const outsidePph21 = round2(mine.reduce((s, pi) => s + num(pi.pph21Withheld), 0));
    return {
      employee:        employeeOf(last),
      ptkpStatus:      last.taxPtkpStatus,
      ptkpLabel:       PTKP_LABEL[last.taxPtkpStatus] ?? null,
      employmentType:  type,
      taxObjectCode:   TAX_OBJECT_CODE[type],
      // Masa terakhir dilaporkan lewat bukti potong A1, bukan bukti potong bulanan
      document:        final ? "A1" : type === "PERMANENT" ? "BPMP" : "BP21",
      method:          final ? "ANNUAL" : "TER",
      terRate:         final ? null : num(last.taxTerRate),
      gross:           round2(slips.reduce((s, p) => s + num(p.taxGross), 0) + outsideGross),
      pph21:           round2(slips.reduce((s, p) => s + num(p.pph21), 0) + outsidePph21),
      // Bagian yang dibayar di luar aplikasi (sudah termasuk di gross & pph21)
      outsideGross,
      outsidePph21,
      withholdingDate: payDateOf(last.periodEnd),
      slipCount:       slips.length,
      statuses:        [...new Set(slips.map((s) => s.status))],
    };
  });

  return { taxPeriod, data: rows, totals: sumTotals(rows) };
};

// Mode uji coba dihapus (keputusan owner 2026-11-14): masa sebelum PPh 21 berlaku tidak punya
// slip dengan masa pajak, sehingga laporannya kosong.
const getMonthlyReport = async ({ taxPeriod, branchId }) => {
  assertTaxPeriod(taxPeriod);
  return monthlyActual({ taxPeriod, branchId });
};

// ── Bukti potong A1 ────────────────────────────────────────────────────

// Kategori item penghasilan → baris A1
const A1_LINE = {
  gaji:           "salary",
  rapel:          "salary",   // kekurangan gaji (PAY-038)
  bonus_omset:    "bonus",
  payout_cuti:    "bonus",
  thr:            "bonus",    // baris 7: tantiem, bonus, gratifikasi, THR
  bonus_insentif: "bonus",
};

/** Rincian penghasilan bruto A1 dari item slip (alpha/terlambat mengurangi gaji; premi = BPJS perusahaan yang masuk bruto) */
const a1Lines = (slips) => {
  const lines = { salary: 0, otherAllowance: 0, insurancePremium: 0, bonus: 0 };
  for (const p of slips) {
    let netIncome = 0;
    for (const i of p.items) {
      if (TAX_ITEM_CATEGORIES.includes(i.category)) continue;
      const amount = num(i.amount);
      if (i.type === "DEDUCTION") {
        if (GROSS_REDUCING_DEDUCTIONS.includes(i.category)) { lines.salary -= amount; netIncome -= amount; }
        continue;
      }
      lines[A1_LINE[i.category] ?? "otherAllowance"] += amount;
      netIncome += amount;
    }
    lines.insurancePremium += num(p.taxGross) - netIncome;
  }
  return Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, round2(v)]));
};

const getAnnualReport = async ({ year, branchId }) => {
  if (!/^\d{4}$/.test(String(year ?? ""))) throw new AppError("Tahun pajak harus format YYYY", StatusCodes.BAD_REQUEST);
  const [payrolls, setting] = await Promise.all([
    repo.findPph21ReportData({ taxPeriodPrefix: `${year}-`, branchId }),
    repo.findTaxSetting(Number(year)),
  ]);

  // Gaji Sebelum Aplikasi (PAY-041): masa yang dibayar di luar aplikasi ikut rincian A1 & hitung setahun
  const employeeIds  = [...new Set(payrolls.map((p) => p.employee.id))];
  const priorIncomes = (employeeIds.length ? await repo.findPriorIncomes({ employeeIds, year }) : null) ?? [];

  const rows = [];
  for (const slips of groupByEmployee(payrolls)) {
    const finalSlip = [...slips].reverse().find((s) => s.taxMethod === "ANNUAL");
    if (!finalSlip || !setting) continue;
    const priorOutside = priorIncomes
      .filter((pi) => pi.employeeId === finalSlip.employee.id && pi.taxPeriod <= finalSlip.taxPeriod)
      .map(priorIncomeAsSlip);
    const used   = [...priorOutside, ...slips.filter((s) => s.taxPeriod <= finalSlip.taxPeriod)];
    const priors = used.filter((s) => s.id !== finalSlip.id);

    const calc = computeAnnualTax({
      gross:      num(finalSlip.taxGross),
      pension:    employeePensionContribution(finalSlip.items),
      ptkpStatus: finalSlip.taxPtkpStatus,
      setting,
      priorSlips: priors,
      taxPeriod:  finalSlip.taxPeriod,
    }).detail;

    rows.push({
      employee:      employeeOf(finalSlip),
      ptkpStatus:    finalSlip.taxPtkpStatus,
      ptkpLabel:     PTKP_LABEL[finalSlip.taxPtkpStatus] ?? null,
      taxObjectCode: TAX_OBJECT_CODE.PERMANENT,
      periodFrom:    used[0].taxPeriod,
      periodTo:      finalSlip.taxPeriod,
      lines:         a1Lines(used),
      gross:         round2(calc.yearGross),
      positionCost:  round2(calc.positionCost),
      pension:       round2(calc.yearPension),
      neto:          round2(calc.neto),
      ptkp:          calc.ptkp,
      pkp:           calc.pkp,
      annualTax:     calc.annualTax,
      withheldBefore: round2(calc.withheld),
      // PPh masa terakhir yang tersimpan di slip (minus = lebih potong dikembalikan)
      finalPeriodTax: num(finalSlip.pph21),
      withholdingDate: payDateOf(finalSlip.periodEnd),
    });
  }

  const totals = {
    gross:     round2(rows.reduce((s, r) => s + r.gross, 0)),
    annualTax: rows.reduce((s, r) => s + r.annualTax, 0),
  };
  return { year: Number(year), data: rows, totals };
};

module.exports = { getMonthlyReport, getAnnualReport, TAX_OBJECT_CODE };
