'use strict';

// Dasar Upah BPJS per karyawan + simpanan BPJS perusahaan di slip (PAY-039)
jest.mock('./payroll.repository');
jest.mock('../syncQueue/syncQueue.service', () => ({ createSyncJob: jest.fn() }));
jest.mock('../notification/notification.service', () => ({ payrollPending: jest.fn() }));
jest.mock('../../config/prisma', () => ({ $transaction: jest.fn() }));
jest.mock('../accurate/accurate.client', () => ({ accurateRequest: jest.fn() }));

const fs     = require('fs');
const path   = require('path');
const repo   = require('./payroll.repository');
const prisma = require('../../config/prisma');
const svc    = require('./payroll.service');
const { computeEmployerBpjs, bpjsBaseOf, employerBpjsFields } = require('./payroll.calc');
const { computeTaxGross } = require('./payroll.tax');

// Contoh sheet No. 1: gaji pokok 5 jt, BPJS dihitung dari 3,5 jt
const SETTING = {
  baseSalary: '5000000', bpjsBaseSalary: '3500000',
  bpjsJhtEmployerPercent: '3.7', bpjsJpEmployerPercent: '2', bpjsKesehatanEmployerPercent: '0',
  bpjsJkkEmployerPercent: '0.1', bpjsJkmEmployerPercent: '0.3',
};
const ITEMS = [{ type: 'INCOME', category: 'gaji', amount: '5000000', quantity: null }];

describe('bpjsBaseOf — dasar iuran BPJS karyawan', () => {
  test('Dasar Upah BPJS diisi → angka itu', () => {
    expect(Number(bpjsBaseOf(SETTING))).toBe(3500000);
  });
  test('kosong → gaji pokok penuh (perilaku lama)', () => {
    expect(Number(bpjsBaseOf({ ...SETTING, bpjsBaseSalary: null }))).toBe(5000000);
  });
});

describe('computeEmployerBpjs', () => {
  test('saat slip dihitung (forNewSlip) → dari Dasar Upah BPJS', () => {
    const e = computeEmployerBpjs({ items: ITEMS, setting: SETTING, forNewSlip: true });
    expect(e).toEqual({ baseSalary: 3500000, jht: 129500, jp: 70000, kes: 0, jkk: 3500, jkm: 10500, jkp: 0, total: 213500 });
  });

  test('Dasar Upah BPJS dipakai juga untuk slip proporsional (tidak ikut dipotong hari)', () => {
    const prorated = [{ type: 'INCOME', category: 'gaji', amount: '2500000', quantity: '13' }];
    expect(computeEmployerBpjs({ items: prorated, setting: SETTING, forNewSlip: true }).baseSalary).toBe(3500000);
  });

  test('Dasar Upah BPJS kosong → gaji pokok penuh', () => {
    const e = computeEmployerBpjs({ items: ITEMS, setting: { ...SETTING, bpjsBaseSalary: null }, forNewSlip: true });
    expect(e.baseSalary).toBe(5000000);
    expect(e.jht).toBe(185000);
  });

  test('slip lama tanpa simpanan → Dasar Upah BPJS diabaikan, angka lama tidak berubah', () => {
    const e = computeEmployerBpjs({ items: ITEMS, setting: SETTING, payroll: { bpjsBase: null } });
    expect(e.baseSalary).toBe(5000000);
  });

  test('slip dengan simpanan → angka simpanan dipakai walau Setting Gaji sudah diganti', () => {
    const payroll = employerBpjsFields(computeEmployerBpjs({ items: ITEMS, setting: SETTING, forNewSlip: true }));
    const changed = { ...SETTING, bpjsBaseSalary: '9000000', bpjsJkkEmployerPercent: '1.74' };
    const e = computeEmployerBpjs({ items: ITEMS, setting: changed, payroll });
    expect(e).toEqual({ baseSalary: 3500000, jht: 129500, jp: 70000, kes: 0, jkk: 3500, jkm: 10500, jkp: 0, total: 213500 });
  });

  test('simpanan dari database (Decimal string) dibaca sebagai angka', () => {
    const payroll = {
      bpjsBase: '3500000.00', bpjsJhtEmployer: '129500.00', bpjsJpEmployer: '70000.00',
      bpjsKesehatanEmployer: '0.00', bpjsJkkEmployer: '3500.00', bpjsJkmEmployer: '10500.00',
    };
    expect(computeEmployerBpjs({ items: ITEMS, setting: null, payroll }).total).toBe(213500);
  });
});

describe('generate slip dengan Dasar Upah BPJS', () => {
  const seedSql = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations/20261206000000_baseline/migration.sql'), 'utf8');
  const [pasal17Brackets, terA, terB, terC] = [...seedSql.matchAll(/'(\[\{"upTo".*?\])'/g)].map((m) => JSON.parse(m[1]));
  const TAX_SETTING = {
    year: 2024, ptkpSelf: '54000000', ptkpMarried: '4500000', ptkpDependent: '4500000', maxDependents: 3,
    positionCostPercent: '5', positionCostMonthlyMax: '500000', pasal17Brackets, terA, terB, terC,
  };
  const salary = (bpjsBaseSalary) => ({
    baseSalary: '5000000', bpjsBaseSalary, mealAllowancePerDay: 0, tunjangan: 0, transportAllowance: 0,
    overtimeRatePerHour: 0, holidayRatePerDay: 0, absentDeductionPerDay: 0,
    bpjsJhtPercent: '2', bpjsJpPercent: '1', bpjsKesehatanEmployeePercent: '1',
    bpjsJhtEmployerPercent: '3.7', bpjsJpEmployerPercent: '2', bpjsKesehatanEmployerPercent: '4',
    bpjsJkkEmployerPercent: '0.1', bpjsJkmEmployerPercent: '0.3',
  });
  const genData = (bpjsBaseSalary) => ({
    salarySetting: salary(bpjsBaseSalary), schedules: [], attendances: [], commissions: [], activeLoans: [],
    unusedLeavePayouts: [], approvedLatePermissions: [], holidays: [], omsetBonusTiers: [], branchOmset: 0,
    employment: { hireDate: null, resignDate: null, taxEmploymentType: 'PERMANENT', ptkpStatus: 'TK0' },
  });
  const amountOf = (items, category) => Number(items.find((i) => i.category === category)?.amount ?? 0);
  let created;

  beforeEach(() => {
    jest.clearAllMocks();
    repo.findOverlapping.mockResolvedValue(null);
    repo.findPreviousPayroll.mockResolvedValue(null);
    repo.findEmployeePayDay.mockResolvedValue(1);
    repo.findScheduleDates.mockResolvedValue([]);
    repo.findTaxSetting.mockResolvedValue(TAX_SETTING);
    repo.findTaxYearPayrolls.mockResolvedValue([]);
    prisma.$transaction.mockImplementation((fn) => fn({
      payroll:    { create: jest.fn(({ data }) => { created = data; return { id: 'pr1', ...data, items: data.items.createMany.data }; }) },
      commission: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    }));
  });
  const generate = (yearMonth) => svc.generate({ employeeId: 'e1', branchId: 'b1', yearMonth }, 'u1');

  test('Dasar Upah 3,5 jt → potongan karyawan & simpanan perusahaan dari 3,5 jt; gaji tetap 5 jt', async () => {
    repo.getGenerationData.mockResolvedValue(genData('3500000'));
    const r = await generate('2027-01');
    expect(amountOf(r.items, 'gaji')).toBe(5000000);
    expect(amountOf(r.items, 'bpjs_jht')).toBe(70000);
    expect(amountOf(r.items, 'bpjs_jp')).toBe(35000);
    expect(amountOf(r.items, 'bpjs_kesehatan')).toBe(35000);
    expect(created).toMatchObject({
      bpjsBase: 3500000, bpjsJhtEmployer: 129500, bpjsJpEmployer: 70000,
      bpjsKesehatanEmployer: 140000, bpjsJkkEmployer: 3500, bpjsJkmEmployer: 10500,
    });
    // bruto pajak = 5 jt + Kes 140.000 + JKK 3.500 + JKM 10.500
    expect(Number(created.taxGross)).toBe(5154000);
  });

  test('Dasar Upah kosong → semua dari gaji pokok (perilaku lama)', async () => {
    repo.getGenerationData.mockResolvedValue(genData(null));
    const r = await generate('2027-01');
    expect(amountOf(r.items, 'bpjs_jht')).toBe(100000);
    expect(created).toMatchObject({ bpjsBase: 5000000, bpjsJhtEmployer: 185000, bpjsKesehatanEmployer: 200000 });
  });

  test('slip sebelum PPh 21 berlaku tetap menyimpan BPJS perusahaan', async () => {
    repo.getGenerationData.mockResolvedValue(genData('3500000'));
    await generate('2026-10');
    expect(created).toMatchObject({ taxPeriod: null, bpjsBase: 3500000, bpjsJkkEmployer: 3500 });
  });
});

describe('bruto pajak memakai JKK & JKM dari Dasar Upah BPJS', () => {
  test('sheet No. 1: 7.794.607 + JKK 3.500 + JKM 10.500 = 7.808.607', () => {
    const items = [
      { type: 'INCOME', category: 'gaji',      amount: '5000000' },
      { type: 'INCOME', category: 'tunjangan', amount: '1000000' },
      { type: 'INCOME', category: 'lembur',    amount: '20000' },
      { type: 'INCOME', category: 'libur_kerja', amount: '100000' },
      { type: 'INCOME', category: 'transport', amount: '425926' },
      { type: 'INCOME', category: 'makan',     amount: '1200000' },
      { type: 'INCOME', category: 'komisi',    amount: '48681' },
      { type: 'DEDUCTION', category: 'bpjs_jht', amount: '70000' },
      { type: 'DEDUCTION', category: 'bpjs_jp',  amount: '35000' },
    ];
    const employer = computeEmployerBpjs({ items, setting: SETTING, forNewSlip: true });
    expect(computeTaxGross({ items, employer })).toBe(7808607);
  });
});
