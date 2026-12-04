'use strict';

// Gaji Sebelum Aplikasi (PAY-041 — keputusan owner 2026-12-04): ringkasan gaji yang dibayar di luar
// aplikasi per masa pajak, agar PPh 21 masa terakhir & A1 lengkap setahun.
jest.mock('./payrollPriorIncome.repository');

const { safeParse } = require('valibot');
const repo = require('./payrollPriorIncome.repository');
const svc  = require('./payrollPriorIncome.service');
const { createPriorIncomeSchema, normalizeTaxPeriod } = require('./payrollPriorIncome.validation');

const SARI = { id: 'e1', name: 'Sari', employeeCode: 'EMP001' };
// Contoh panduan: Gaji Desember 2026 Sari dibayar 1 Jan 2027 → masa Januari 2027
const JANUARI = { employeeId: 'e1', taxPeriod: '2027-01', salary: 4500000, otherAllowance: 2650000, insurancePremium: 180000, bonus: 0, pensionContribution: 135000, pph21Withheld: 91625 };

beforeAll(() => { jest.useFakeTimers({ now: new Date('2027-03-15T03:00:00Z'), doNotFake: ['nextTick', 'setImmediate'] }); });
afterAll(() => jest.useRealTimers());

beforeEach(() => {
  jest.clearAllMocks();
  repo.findEmployeeById.mockResolvedValue(SARI);
  repo.findEmployeesForImport.mockResolvedValue([SARI, { id: 'e2', name: 'Budi', employeeCode: 'EMP002' }]);
  repo.findPayrollsInPeriods.mockResolvedValue([]);
  repo.findApprovedFinalPayrolls.mockResolvedValue([]);
  repo.findExistingPairs.mockResolvedValue([]);
  repo.create.mockImplementation(async (d) => ({ id: 'pi1', ...d, employee: SARI }));
  repo.createManyForImport.mockImplementation(async (list) => list.length);
});

describe('validasi', () => {
  test('masa pajak: 2027-01, sel tanggal Excel, 01/2027 → 2027-01', () => {
    expect(normalizeTaxPeriod('2027-1')).toBe('2027-01');
    expect(normalizeTaxPeriod('2027-01-31')).toBe('2027-01');
    expect(normalizeTaxPeriod('1/2027')).toBe('2027-01');
    const r = safeParse(createPriorIncomeSchema, { employeeId: 'e1', taxPeriod: '01/2027', salary: 'Rp 4.500.000', pph21Withheld: '91625' });
    expect(r.success).toBe(true);
    expect(r.output).toMatchObject({ taxPeriod: '2027-01', salary: 4500000, otherAllowance: 0, pph21Withheld: 91625 });
  });

  test('masa salah format / angka negatif / bukan angka → ditolak', () => {
    expect(safeParse(createPriorIncomeSchema, { employeeId: 'e1', taxPeriod: 'Januari' }).success).toBe(false);
    expect(safeParse(createPriorIncomeSchema, { employeeId: 'e1', taxPeriod: '2027-13' }).success).toBe(false);
    expect(safeParse(createPriorIncomeSchema, { employeeId: 'e1', taxPeriod: '2027-01', salary: -1 }).success).toBe(false);
    expect(safeParse(createPriorIncomeSchema, { employeeId: 'e1', taxPeriod: '2027-01', salary: 'sejuta' }).success).toBe(false);
  });
});

describe('simpan', () => {
  test('tersimpan + bruto = gaji + tunjangan lainnya + premi + bonus', async () => {
    const r = await svc.create(JANUARI, 'u1');
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ employeeId: 'e1', taxPeriod: '2027-01', salary: 4500000, pph21Withheld: 91625, createdBy: 'u1' }));
    expect(r.gross).toBe(7330000);
  });

  test('masa sebelum 2027 / masa depan → ditolak', async () => {
    await expect(svc.create({ ...JANUARI, taxPeriod: '2026-12' }, 'u1')).rejects.toMatchObject({ statusCode: 422, message: expect.stringContaining('mulai Januari 2027') });
    await expect(svc.create({ ...JANUARI, taxPeriod: '2027-04' }, 'u1')).rejects.toMatchObject({ statusCode: 422, message: 'Masa pajak tidak boleh di masa depan' });
  });

  test('masa yang sudah ada slip gajinya di aplikasi → ditolak (tidak boleh dobel)', async () => {
    repo.findPayrollsInPeriods.mockResolvedValue([{ employeeId: 'e1', taxPeriod: '2027-01', status: 'PAID' }]);
    await expect(svc.create(JANUARI, 'u1')).rejects.toMatchObject({ statusCode: 422, message: expect.stringContaining('sudah ada slip gaji di aplikasi') });
    expect(repo.create).not.toHaveBeenCalled();
  });

  test('PPh 21 tahunan sudah disetujui → tahun itu terkunci (tambah, ubah, hapus)', async () => {
    repo.findApprovedFinalPayrolls.mockResolvedValue([{ employeeId: 'e1', taxPeriod: '2027-12' }]);
    await expect(svc.create(JANUARI, 'u1')).rejects.toMatchObject({ statusCode: 422, message: expect.stringContaining('sudah disetujui') });
    repo.findById.mockResolvedValue({ id: 'pi1', ...JANUARI });
    await expect(svc.update('pi1', { salary: 1 })).rejects.toMatchObject({ statusCode: 422 });
    await expect(svc.remove('pi1')).rejects.toMatchObject({ statusCode: 422 });
    expect(repo.update).not.toHaveBeenCalled();
    expect(repo.remove).not.toHaveBeenCalled();
  });

  test('karyawan & masa yang sama sudah diisi → ditolak', async () => {
    repo.findExistingPairs.mockResolvedValue([{ employeeId: 'e1', taxPeriod: '2027-01' }]);
    await expect(svc.create(JANUARI, 'u1')).rejects.toMatchObject({ message: expect.stringContaining('sudah diisi') });
  });
});

describe('impor Excel', () => {
  const row = (n, extra = {}) => ({ row: n, employeeCode: 'emp001', taxPeriod: '2027-01', salary: 4500000, otherAllowance: '2.650.000', insurancePremium: 180000, pensionContribution: 135000, pph21Withheld: 91625, ...extra });

  test('berhasil: kode tanpa beda huruf besar/kecil, angka teks dirapikan, semua dalam satu transaksi', async () => {
    const r = await svc.importRows([row(2), row(3, { employeeCode: 'EMP002', taxPeriod: '2027-02-28' })], 'u1');
    expect(r).toEqual({ count: 2 });
    const list = repo.createManyForImport.mock.calls[0][0];
    expect(list[0]).toMatchObject({ employeeId: 'e1', taxPeriod: '2027-01', otherAllowance: 2650000, createdBy: 'u1' });
    expect(list[1]).toMatchObject({ employeeId: 'e2', taxPeriod: '2027-02' });
  });

  test('ada kesalahan → tidak ada yang disimpan, semua dilaporkan per baris', async () => {
    repo.findPayrollsInPeriods.mockResolvedValue([{ employeeId: 'e2', taxPeriod: '2027-02', status: 'DRAFT' }]);
    const err = await svc.importRows([
      row(2),
      row(3),                                                  // dobel dengan baris 2
      row(4, { employeeCode: 'EMP999' }),
      row(5, { employeeCode: 'EMP002', taxPeriod: '2027-02' }),// sudah ada slip aplikasi
      row(6, { salary: 'sejuta' }),
      row(7, { employeeCode: 'CONTOH' }),
    ], 'u1').catch((e) => e);
    expect(err.statusCode).toBe(422);
    expect(err.errors).toEqual(expect.arrayContaining([
      { row: 3, field: 'Masa Pajak', message: 'Karyawan & masa yang sama dengan baris 2' },
      { row: 4, field: 'Kode Karyawan', message: 'Karyawan dengan kode EMP999 tidak ditemukan' },
      { row: 5, field: 'Masa Pajak', message: expect.stringContaining('Budi: Masa Februari 2027 sudah ada slip gaji di aplikasi') },
      { row: 6, field: 'Gaji', message: 'Gaji harus berupa angka' },
      { row: 7, field: 'Kode Karyawan', message: 'Baris contoh dari template belum dihapus' },
    ]));
    expect(repo.createManyForImport).not.toHaveBeenCalled();
  });
});
