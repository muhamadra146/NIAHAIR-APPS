'use strict';

// Gaji Sebelum Aplikasi (PAY-041) ikut PPh 21 masa terakhir & bukti potong A1.
// Contoh panduan: Sari TK/0, tanggal gajian 1 — masa Januari 2027 (Gaji Des 2026) dibayar di luar aplikasi.
jest.mock('./payroll.repository');

const fs   = require('fs');
const path = require('path');
const repo = require('./payroll.repository');
const tax  = require('./payroll.tax');
const pph21 = require('./payroll.pph21.service');

const seedSql = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations/20261106_pph21_setup/migration.sql'), 'utf8');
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
