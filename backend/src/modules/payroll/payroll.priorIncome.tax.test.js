'use strict';

// Gaji Sebelum Aplikasi (PAY-041) ikut PPh 21 masa terakhir & bukti potong A1.
// Contoh panduan: Sari TK/0, tanggal gajian 1 — masa Januari 2027 (Gaji Des 2026) dibayar di luar aplikasi.
jest.mock('./payroll.repository');

const fs   = require('fs');
const path = require('path');
const repo = require('./payroll.repository');
const tax  = require('./payroll.tax');
const pph21 = require('./payroll.pph21.service');

const seedSql = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations/20261206000000_baseline/migration.sql'), 'utf8');
const [pasal17Brackets, terA, terB, terC] = [...seedSql.matchAll(/'(\[\{"upTo".*?\])'/g)].map((m) => JSON.parse(m[1]));
const SETTING = {
  year: 2027, ptkpSelf: '54000000', ptkpMarried: '4500000', ptkpDependent: '4500000', maxDependents: 3,
  positionCostPercent: '5', positionCostMonthlyMax: '500000', pasal17Brackets, terA, terB, terC,
};

const PRIOR_JAN = {
  id: 'pi1', employeeId: 'e1', taxPeriod: '2027-01', salary: '4500000', otherAllowance: '2650000',
  insurancePremium: '180000', bonus: '0', pensionContribution: '135000', pph21Withheld: '91625',
};

test('bentuk slip sebelumnya: bruto 7.330.000, PPh dipotong 91.625, iuran 135.000, baris A1', () => {
  const s = tax.priorIncomeAsSlip(PRIOR_JAN);
  expect(s).toMatchObject({ taxPeriod: '2027-01', taxGross: 7330000, pph21: 91625, isPrior: true });
  expect(tax.employeePensionContribution(s.items)).toBe(135000);
});

test('PPh 21 Desember menghitung setahun termasuk masa Januari di luar aplikasi (12 bulan biaya jabatan)', () => {
  const slipItems = [
    { type: 'INCOME', category: 'gaji', amount: '4500000' }, { type: 'INCOME', category: 'tunjangan', amount: '2650000' },
    { type: 'DEDUCTION', category: 'bpjs_jht', amount: '90000' }, { type: 'DEDUCTION', category: 'bpjs_jp', amount: '45000' },
  ];
  const employer = { kes: 180000 };
  // masa Februari–November di aplikasi (10 slip), masing-masing bruto 7.330.000 TER A 1,25% = 91.625
  const appSlips = Array.from({ length: 10 }, (_, i) => ({ taxPeriod: `2027-${String(i + 2).padStart(2, '0')}`, taxGross: 7330000, pph21: 91625, items: slipItems }));
  const run = (priorSlips) => tax.computePayrollTax({
    items: slipItems, employer, periodEnd: new Date('2027-11-30T00:00:00Z'),
    ptkpStatus: 'TK0', employmentType: 'PERMANENT', resignDate: null, setting: SETTING, priorSlips,
  });

  const withPrior = run([tax.priorIncomeAsSlip(PRIOR_JAN), ...appSlips]);
  expect(withPrior.taxMethod).toBe('ANNUAL');
  expect(withPrior.detail).toMatchObject({ yearGross: 7330000 * 12, months: 12, withheld: 91625 * 11, yearPension: 135000 * 12 });

  // Tanpa Gaji Sebelum Aplikasi: hanya 11 bulan → PPh Desember salah
  const withoutPrior = run(appSlips);
  expect(withoutPrior.detail.months).toBe(11);
  expect(withoutPrior.pph21).not.toBe(withPrior.pph21);
});

// Pilihan A (keputusan owner 2026-12-04): pembayaran terpisah di luar aplikasi pada masa yang sudah ada slip
// aplikasinya. Contoh: karyawan gajian 14, aplikasi mulai 10 Maret 2027, THR 4.500.000 dibayar awal Maret di luar aplikasi.
describe('pembayaran terpisah di masa yang sama (THR di luar aplikasi)', () => {
  const slipItems = [
    { type: 'INCOME', category: 'gaji', amount: '4500000' }, { type: 'INCOME', category: 'tunjangan', amount: '2650000' },
    { type: 'DEDUCTION', category: 'bpjs_jht', amount: '90000' }, { type: 'DEDUCTION', category: 'bpjs_jp', amount: '45000' },
  ];
  const THR = (pph) => ({ id: 'pi3', employeeId: 'e1', taxPeriod: '2027-03', salary: '0', otherAllowance: '0', insurancePremium: '0', bonus: '4500000', pensionContribution: '0', pph21Withheld: String(pph) });
  // Gaji Februari (14 Feb – 13 Mar) dibayar 14 Maret → masa Maret
  const run = (items, priorSlips) => tax.computePayrollTax({
    items, employer: { kes: 180000 }, periodEnd: new Date('2027-03-13T00:00:00Z'),
    ptkpStatus: 'TK0', employmentType: 'PERMANENT', resignDate: null, setting: SETTING, priorSlips,
  });

  test('PPh slip = TER(gaji + THR) × total − PPh yang sudah dipotong di luar aplikasi', () => {
    const alone    = run(slipItems, []);
    // Pembanding: seolah THR dibayar lewat slip yang sama
    const together = run([...slipItems, { type: 'INCOME', category: 'thr', amount: '4500000' }], []);
    expect(alone).toMatchObject({ taxPeriod: '2027-03', taxGross: 7330000, pph21: 91625 });

    const noTaxOutside = run(slipItems, [tax.priorIncomeAsSlip(THR(0))]);
    expect(noTaxOutside.taxGross).toBe(7330000);                // bruto slip sendiri tidak berubah
    expect(noTaxOutside.pph21).toBe(together.pph21);            // tarif dari total masa
    expect(noTaxOutside.taxTerRate).toBe(together.taxTerRate);

    const taxedOutside = run(slipItems, [tax.priorIncomeAsSlip(THR(225000))]);
    expect(taxedOutside.pph21).toBe(together.pph21 - 225000);   // PPh THR yang sudah dipotong dikurangkan
  });

  test('laporan PPh 21 bulanan masa Maret: satu baris, bruto & PPh digabung', async () => {
    const employee = { id: 'e1', name: 'Sari', employeeCode: 'EMP001', nikKtp: null, role: { name: 'Hairstylist' }, taxEmploymentType: 'PERMANENT' };
    repo.findPph21ReportData.mockResolvedValue([{
      id: 'p03', employee, taxPeriod: '2027-03', taxGross: '7330000', pph21: '300000', taxPtkpStatus: 'TK0', taxMethod: 'TER', taxTerRate: '2.5',
      status: 'APPROVED', periodEnd: new Date('2027-03-13'), items: slipItems,
    }]);
    repo.findPriorIncomes.mockResolvedValue([PRIOR_JAN, THR(225000)]);

    const { data: [row], totals } = await pph21.getMonthlyReport({ taxPeriod: '2027-03' });
    expect(repo.findPriorIncomes).toHaveBeenCalledWith({ employeeIds: ['e1'], year: '2027' });
    expect(row).toMatchObject({ document: 'BPMP', gross: 7330000 + 4500000, pph21: 300000 + 225000, outsideGross: 4500000, outsidePph21: 225000 });
    expect(totals).toEqual({ gross: 11830000, pph21: 525000 });  // masa Januari (masa lain) tidak ikut
  });
});

test('A1: masa Januari dari Gaji Sebelum Aplikasi ikut rincian & periode', async () => {
  const items = [
    { type: 'INCOME', category: 'gaji', amount: '4500000' }, { type: 'INCOME', category: 'tunjangan', amount: '2650000' },
    { type: 'DEDUCTION', category: 'bpjs_jht', amount: '90000' }, { type: 'DEDUCTION', category: 'bpjs_jp', amount: '45000' },
  ];
  const employee = { id: 'e1', name: 'Sari', employeeCode: 'EMP001', nikKtp: null, role: { name: 'Hairstylist' } };
  const slips = Array.from({ length: 11 }, (_, i) => {
    const m = String(i + 2).padStart(2, '0');
    return { id: `p${m}`, employee, taxPeriod: `2027-${m}`, taxGross: '7330000', pph21: '91625', taxPtkpStatus: 'TK0', taxMethod: m === '12' ? 'ANNUAL' : 'TER', items, periodEnd: new Date(`2027-${m}-01`) };
  });
  repo.findPph21ReportData.mockResolvedValue(slips);
  repo.findTaxSetting.mockResolvedValue(SETTING);
  repo.findPriorIncomes.mockResolvedValue([PRIOR_JAN]);

  const { data: [a1] } = await pph21.getAnnualReport({ year: '2027' });
  expect(repo.findPriorIncomes).toHaveBeenCalledWith({ employeeIds: ['e1'], year: '2027' });
  expect(a1).toMatchObject({ periodFrom: '2027-01', periodTo: '2027-12', gross: 7330000 * 12, withheldBefore: 91625 * 11 });
  expect(a1.lines).toMatchObject({ salary: 4500000 * 12, otherAllowance: 2650000 * 12, insurancePremium: 180000 * 12, bonus: 0 });
});
