'use strict';

// Impor setting gaji dari Excel (EMP-037 — keputusan owner 2026-12-04): hanya karyawan aktif tanpa
// setting gaji aktif, semua atau tidak sama sekali, sel kosong = nilai bawaan form.
jest.mock('./salary.repository');

const repo = require('./salary.repository');
const svc  = require('./salary.service');
const { parseNumberCell } = require('./salary.validation');

const EMPLOYEES = [
  { id: 'e1', employeeCode: 'EMP001', name: 'Rina', isActive: true,  salarySettings: [] },
  { id: 'e2', employeeCode: 'EMP002', name: 'Budi', isActive: true,  salarySettings: [{ id: 's-lama' }] },
  { id: 'e3', employeeCode: 'EMP003', name: 'Sari', isActive: false, salarySettings: [] },
  { id: 'e4', employeeCode: 'EMP004', name: 'Dedi', isActive: true,  salarySettings: [] },
];

beforeEach(() => {
  jest.clearAllMocks();
  repo.findEmployeesForImport.mockResolvedValue(EMPLOYEES);
  repo.createManyForImport.mockImplementation(async (list) => ({ count: list.length }));
});

const errorsOf = async (promise) => {
  try { await promise; } catch (e) { return e; }
  throw new Error('seharusnya ditolak');
};

describe('angka dari sel Excel', () => {
  test('pemisah ribuan, Rp, persen koma, kosong', () => {
    expect(parseNumberCell(1500000)).toBe(1500000);
    expect(parseNumberCell('Rp 1.500.000')).toBe(1500000);
    expect(parseNumberCell('1,500,000')).toBe(1500000);
    expect(parseNumberCell('3,7')).toBe(3.7);
    expect(parseNumberCell('3.7%')).toBe(3.7);
    expect(parseNumberCell('  ')).toBeNull();
    expect(parseNumberCell(null)).toBeNull();
    expect(Number.isNaN(parseNumberCell('satu juta'))).toBe(true);
  });
});

describe('importSettings', () => {
  test('berhasil: kode tanpa beda huruf besar/kecil, sel kosong = nilai bawaan form', async () => {
    const res = await svc.importSettings([
      { row: 2, employeeCode: 'emp001', effectiveDate: '2027-01-01', baseSalary: 4500000, tunjangan: 'Rp 1.000.000', bpjsJhtEmployerPercent: '3,7', notes: 'Impor awal' },
      { row: 3, employeeCode: 'EMP004', effectiveDate: '2027-01-01', baseSalary: '3.200.000', bpjsBaseSalary: '' },
    ]);
    expect(res).toEqual({ count: 2 });
    const [rina, dedi] = repo.createManyForImport.mock.calls[0][0];
    expect(rina).toMatchObject({
      employeeId: 'e1', baseSalary: 4500000, tunjangan: 1000000, bpjsJhtEmployerPercent: 3.7,
      mealAllowancePerDay: 0, lateDeductionBracket1: 25000, bpjsJhtPercent: 2, bpjsKesehatanEmployerPercent: 4,
      bpjsBaseSalary: null, isActive: true, endDate: null, notes: 'Impor awal',
    });
    expect(rina.effectiveDate.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(rina).not.toHaveProperty('row');
    expect(dedi).toMatchObject({ employeeId: 'e4', baseSalary: 3200000, bpjsBaseSalary: null });
  });

  test('ditolak semua: kode tidak ada, sudah punya setting aktif, nonaktif, dobel, angka salah, contoh', async () => {
    const err = await errorsOf(svc.importSettings([
      { row: 2, employeeCode: 'EMP999', effectiveDate: '2027-01-01', baseSalary: 1 },
      { row: 3, employeeCode: 'EMP002', effectiveDate: '2027-01-01', baseSalary: 1 },
      { row: 4, employeeCode: 'EMP003', effectiveDate: '2027-01-01', baseSalary: 1 },
      { row: 5, employeeCode: 'EMP001', effectiveDate: '2027-01-01', baseSalary: 1 },
      { row: 6, employeeCode: 'EMP001', effectiveDate: '2027-02-30', baseSalary: '', tunjangan: 'sejuta', bpjsJpPercent: 120 },
      { row: 7, employeeCode: 'CONTOH', effectiveDate: '2027-01-01', baseSalary: 1 },
    ]));
    expect(err.statusCode).toBe(422);
    expect(err.message).toMatch(/Belum ada setting gaji yang disimpan/);
    expect(err.errors).toEqual(expect.arrayContaining([
      { row: 2, field: 'Kode Karyawan', message: 'Karyawan dengan kode EMP999 tidak ditemukan' },
      { row: 3, field: 'Kode Karyawan', message: 'Budi (EMP002) sudah punya setting gaji aktif — ubah lewat halaman karyawan' },
      { row: 4, field: 'Kode Karyawan', message: 'Sari (EMP003) sudah nonaktif' },
      { row: 6, field: 'Tanggal Berlaku', message: 'Tanggal berlaku tidak valid' },
      { row: 6, field: 'Gaji Pokok', message: 'Gaji pokok wajib diisi' },
      { row: 6, field: 'Tunjangan / Bulan', message: 'Tunjangan / bulan harus berupa angka' },
      { row: 6, field: 'JP Karyawan %', message: 'JP karyawan % maksimal 100' },
      { row: 7, field: 'Kode Karyawan', message: 'Baris contoh dari template belum dihapus' },
    ]));
    expect(repo.createManyForImport).not.toHaveBeenCalled();
  });

  test('kolom wajib kosong / tidak ada → pesan "wajib diisi" (bukan pesan teknis)', async () => {
    const err = await errorsOf(svc.importSettings([{ row: 2 }, { row: 3, employeeCode: null, effectiveDate: '  ', baseSalary: null }]));
    for (const row of [2, 3]) {
      expect(err.errors.filter((e) => e.row === row)).toEqual([
        { row, field: 'Kode Karyawan', message: 'Kode karyawan wajib diisi' },
        { row, field: 'Tanggal Berlaku', message: 'Tanggal berlaku wajib diisi' },
        { row, field: 'Gaji Pokok', message: 'Gaji pokok wajib diisi' },
      ]);
    }
  });

  test('kode sama di dua baris → baris kedua ditolak', async () => {
    const err = await errorsOf(svc.importSettings([
      { row: 2, employeeCode: 'EMP001', effectiveDate: '2027-01-01', baseSalary: 1 },
      { row: 3, employeeCode: 'emp001', effectiveDate: '2027-01-01', baseSalary: 2 },
    ]));
    expect(err.errors).toEqual([{ row: 3, field: 'Kode Karyawan', message: 'Kode karyawan sama dengan baris 2' }]);
  });

  test('setting aktif dibuat orang lain saat menyimpan → 409, tidak ada yang tersimpan', async () => {
    repo.createManyForImport.mockResolvedValue({ clash: { employeeId: 'e1' } });
    await expect(svc.importSettings([{ row: 2, employeeCode: 'EMP001', effectiveDate: '2027-01-01', baseSalary: 1 }]))
      .rejects.toMatchObject({ statusCode: 409 });
  });
});
