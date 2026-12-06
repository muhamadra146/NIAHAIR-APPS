'use strict';

// Koreksi komponen otomatis (PAY-040 — keputusan owner 2026-12-04): slip transisi saat aplikasi mulai
// dipakai di tengah periode. Contoh = panduan untuk owner (Sari, TK/0, aplikasi mulai 10 Jan 2027).
jest.mock('./payroll.repository');
jest.mock('../syncQueue/syncQueue.service', () => ({ createSyncJob: jest.fn() }));
jest.mock('../notification/notification.service', () => ({ payrollPending: jest.fn() }));
jest.mock('../../config/prisma', () => ({ $transaction: jest.fn() }));

const { safeParse } = require('valibot');
const fs     = require('fs');
const path   = require('path');
const repo   = require('./payroll.repository');
const prisma = require('../../config/prisma');
const svc    = require('./payroll.service');
const tax    = require('./payroll.tax');
const { setOverrideSchema } = require('./payroll.validation');

const seedSql = fs.readFileSync(path.join(__dirname, '../../../prisma/migrations/20261206000000_baseline/migration.sql'), 'utf8');
const [pasal17Brackets, terA, terB, terC] = [...seedSql.matchAll(/'(\[\{"upTo".*?\])'/g)].map((m) => JSON.parse(m[1]));
const TAX_SETTING = {
  year: 2024, ptkpSelf: '54000000', ptkpMarried: '4500000', ptkpDependent: '4500000', maxDependents: 3,
  positionCostPercent: '5', positionCostMonthlyMax: '500000', pasal17Brackets, terA, terB, terC,
};

const D = (v) => String(v);
const auto = (type, category, amount, extra = {}) => ({ type, category, label: category, amount: D(amount), quantity: null, rate: null, isAuto: true, ...extra });

describe('applyOverrides — contoh slip transisi Sari (Gaji Januari, mulai 10 Jan)', () => {
  // Hasil hitung otomatis: 1–9 Jan tidak ada absensi → dianggap alpha 8 hari
  const built = {
    items: [
      auto('INCOME', 'gaji', 4500000), auto('INCOME', 'tunjangan', 500000),
      auto('INCOME', 'makan', 475000, { quantity: '19', rate: '25000' }),
      auto('INCOME', 'transport', 422222, { quantity: '19', rate: '22222.22' }),
      auto('INCOME', 'komisi', 800000),
      auto('DEDUCTION', 'absen', 1200000, { quantity: '8', rate: '150000' }),
      auto('DEDUCTION', 'bpjs_jht', 90000), auto('DEDUCTION', 'bpjs_jp', 45000), auto('DEDUCTION', 'bpjs_kesehatan', 45000),
    ],
  };
  const overrides = [
    { category: 'makan', amount: '675000' }, { category: 'transport', amount: '600000' },
    { category: 'lembur', amount: '60000' }, { category: 'absen', amount: '0' }, { category: 'terlambat', amount: '25000' },
    { category: 'gaji', amount: '1' }, // bukan komponen yang boleh dikoreksi → diabaikan
  ];

  test('angka diganti, jumlah × tarif dikosongkan, komponen kosong ditambah, koreksi 0 → baris dibuang', () => {
    const { built: out, autoAmounts } = svc.applyOverrides(built, overrides);
    const byCat = Object.fromEntries(out.items.map((i) => [i.category, i]));
    expect(Number(byCat.makan.amount)).toBe(675000);
    expect(byCat.makan.quantity).toBeNull();
    expect(Number(byCat.transport.amount)).toBe(600000);
    expect(byCat.lembur).toMatchObject({ type: 'INCOME', label: 'Lembur', isAuto: true });
    expect(Number(byCat.lembur.amount)).toBe(60000);
    expect(byCat.terlambat).toMatchObject({ type: 'DEDUCTION', label: 'Potongan Terlambat' });
    expect(byCat.absen).toBeUndefined();
    expect(Number(byCat.gaji.amount)).toBe(4500000);
    expect(Object.fromEntries([...autoAmounts].map(([k, v]) => [k, Number(v)]))).toEqual({
      makan: 475000, transport: 422222, lembur: 0, absen: 1200000, terlambat: 0,
    });
    expect(built.items.find((i) => i.category === 'absen')).toBeDefined(); // data asli tidak diubah
  });

  test('PPh 21 dihitung dari angka akhir: bruto 7.640.000 → TER A 1,5% = 114.600 (tanpa koreksi: 28.386)', () => {
    const run = (items) => tax.computePayrollTax({
      items, employer: { kes: 180000, jkk: 0, jkm: 0, jkp: 0 }, periodEnd: new Date('2027-01-31T00:00:00Z'),
      ptkpStatus: 'TK0', employmentType: 'PERMANENT', resignDate: null, setting: TAX_SETTING, priorSlips: [],
    });
    const before = run(built.items);
    expect(before).toMatchObject({ taxGross: 5677222, pph21: 28386, taxPeriod: '2027-02' });

    const { built: out } = svc.applyOverrides(built, overrides);
    const after = run([...out.items, { type: 'INCOME', category: 'komisi_sebelum', amount: '350000', isAuto: false }]);
    expect(after).toMatchObject({ taxGross: 7640000, taxTerRate: 1.5, pph21: 114600 });
  });
});

// ── Koreksi lewat service (slip Draft) ────────────────────────────────────────

const SALARY = {
  baseSalary: '6000000', mealAllowancePerDay: 0, tunjangan: 0, transportAllowance: 0, overtimeRatePerHour: 0,
  holidayRatePerDay: 0, absentDeductionPerDay: 0, bpjsJhtPercent: '0', bpjsJpPercent: '0', bpjsKesehatanEmployeePercent: '0',
  bpjsJhtEmployerPercent: '0', bpjsJpEmployerPercent: '0', bpjsKesehatanEmployerPercent: '0', bpjsJkkEmployerPercent: '0', bpjsJkmEmployerPercent: '0',
};
const DRAFT = {
  id: 'pr1', status: 'DRAFT', employeeId: 'e1', branchId: 'b1',
  periodStart: new Date('2027-01-01'), periodEnd: new Date('2027-01-31'),
  items: [{ id: 'auto1', type: 'INCOME', category: 'gaji', amount: '6000000', isAuto: true }],
  overrides: [],
};
const OVERRIDE_MAKAN = { id: 'ov1', payrollId: 'pr1', category: 'makan', amount: '675000', autoAmount: '0', reason: '27 hari hadir', createdBy: 'u1', createdAt: new Date() };

let saved;
beforeEach(() => {
  jest.clearAllMocks();
  saved = null;
  repo.getGenerationData.mockResolvedValue({
    salarySetting: SALARY, schedules: [], attendances: [], commissions: [], activeLoans: [],
    unusedLeavePayouts: [], approvedLatePermissions: [], holidays: [], omsetBonusTiers: [], branchOmset: 0,
    employment: { hireDate: null, resignDate: null, ptkpStatus: 'TK0', taxEmploymentType: 'PERMANENT' },
  });
  repo.findTaxSetting.mockResolvedValue(TAX_SETTING);
  repo.findTaxYearPayrolls.mockResolvedValue([]);
  repo.findPriorIncomes.mockResolvedValue([]);
  repo.upsertOverride.mockImplementation((d) => ({ id: 'ov-new', ...d }));
  prisma.$transaction.mockImplementation((fn) => fn({ commission: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) } }));
  repo.update.mockImplementation((id, data) => { saved = data; return { id, ...data }; });
});

describe('validasi koreksi', () => {
  test.each([
    [{ amount: 675000, reason: '27 hari hadir' }, true],
    [{ amount: 0, reason: 'alpha keliru' }, true],          // boleh 0
    [{ amount: -1, reason: 'x salah' }, false],
    [{ amount: 1000, reason: '  ' }, false],                // alasan wajib
    [{ amount: 1000 }, false],
  ])('%p → valid=%p', (body, ok) => expect(safeParse(setOverrideSchema, body).success).toBe(ok));
});

describe('setOverride / removeOverride', () => {
  test('koreksi tersimpan (angka otomatis asli, alasan, siapa) lalu slip dihitung ulang dengan angka baru', async () => {
    repo.findById.mockResolvedValueOnce(DRAFT).mockResolvedValueOnce({ ...DRAFT, overrides: [OVERRIDE_MAKAN] });
    await svc.setOverride('pr1', 'makan', { amount: 675000, reason: '27 hari hadir' }, 'u1');

    expect(repo.upsertOverride).toHaveBeenCalledWith(expect.objectContaining({ payrollId: 'pr1', category: 'makan', reason: '27 hari hadir', createdBy: 'u1' }));
    expect(Number(repo.upsertOverride.mock.calls[0][0].amount)).toBe(675000);
    expect(Number(repo.upsertOverride.mock.calls[0][0].autoAmount)).toBe(0);
    const savedItems = repo.replaceAutoItems.mock.calls[0][1];
    expect(Number(savedItems.find((i) => i.category === 'makan').amount)).toBe(675000);
    expect(Number(saved.grossIncome)).toBe(6675000);
    expect([...repo.updateOverrideAutoAmounts.mock.calls[0][1].keys()]).toEqual(['makan']);
  });

  test('gaji pokok / komisi / PPh tidak bisa dikoreksi → 400', async () => {
    for (const cat of ['gaji', 'komisi', 'pph21', 'bpjs_jht']) {
      await expect(svc.setOverride('pr1', cat, { amount: 1, reason: 'uji' }, 'u1')).rejects.toMatchObject({ statusCode: 400 });
    }
    expect(repo.upsertOverride).not.toHaveBeenCalled();
  });

  test('slip bukan Draft → 422', async () => {
    repo.findById.mockResolvedValue({ ...DRAFT, status: 'APPROVED' });
    await expect(svc.setOverride('pr1', 'makan', { amount: 1, reason: 'uji' }, 'u1')).rejects.toMatchObject({ statusCode: 422 });
  });

  test('hitung ulang gagal → koreksi baru dibatalkan; koreksi lama dikembalikan', async () => {
    repo.findTaxSetting.mockResolvedValue(null);
    repo.findById.mockResolvedValue(DRAFT);
    await expect(svc.setOverride('pr1', 'makan', { amount: 1, reason: 'uji' }, 'u1')).rejects.toMatchObject({ statusCode: 422 });
    expect(repo.deleteOverride).toHaveBeenCalledWith('pr1', 'makan');

    repo.findById.mockResolvedValue({ ...DRAFT, overrides: [OVERRIDE_MAKAN] });
    await expect(svc.setOverride('pr1', 'makan', { amount: 2, reason: 'uji' }, 'u1')).rejects.toMatchObject({ statusCode: 422 });
    expect(repo.restoreOverride).toHaveBeenCalledWith(OVERRIDE_MAKAN);
  });

  test('kembalikan ke otomatis: hapus koreksi & hitung ulang; yang belum dikoreksi → 404', async () => {
    repo.findById.mockResolvedValueOnce({ ...DRAFT, overrides: [OVERRIDE_MAKAN] }).mockResolvedValueOnce(DRAFT);
    await svc.removeOverride('pr1', 'makan', 'u1');
    expect(repo.deleteOverride).toHaveBeenCalledWith('pr1', 'makan');
    expect(repo.replaceAutoItems).toHaveBeenCalled();

    repo.findById.mockResolvedValue(DRAFT);
    await expect(svc.removeOverride('pr1', 'lembur', 'u1')).rejects.toMatchObject({ statusCode: 404 });
  });
});
