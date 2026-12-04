'use strict';

// Impor karyawan dari Excel (EMP-037 — keputusan owner 2026-12-04):
// hanya karyawan BARU, semua atau tidak sama sekali, divisi hanya Owner/Super Admin, kode otomatis.
jest.mock('./employee.repository');
jest.mock('../../common/utils/fileStorage', () => ({ remove: jest.fn() }));

const repo = require('./employee.repository');
const svc  = require('./employee.service');

const OWNER   = { roleCode: 'OWNER' };
const FINANCE = { roleCode: 'FINANCE' };

const REF = {
  roles:     [{ id: 'r-hs', code: 'HS', name: 'Hairstylist' }, { id: 'r-ks', code: 'KS', name: 'Kasir' }],
  branches:  [{ id: 'b-pusat', code: 'PST', name: 'NIAHAIR Pusat' }],
  divisions: [{ id: 'd-ops', code: 'OPS', name: 'Operasional' }],
  employees: [{ employeeCode: 'EMP007', email: 'lama@niahair.id', nikKtp: '3201000000000001' }],
  users:     [{ email: 'Akun@NiaHair.id' }],
};

const row = (n, extra = {}) => ({ row: n, name: `Karyawan ${n}`, roleName: 'Hairstylist', ...extra });

beforeEach(() => {
  jest.clearAllMocks();
  repo.findImportReferences.mockResolvedValue(REF);
  repo.findLastEmployeeCode.mockResolvedValue({ employeeCode: 'EMP007' });
  repo.createManyForImport.mockImplementation(async (list) =>
    list.map((d, i) => ({ id: `e${i}`, employeeCode: d.employeeCode, name: d.name })));
});

const errorsOf = async (promise) => {
  try { await promise; } catch (e) { return e; }
  throw new Error('seharusnya ditolak');
};

describe('importEmployees — berhasil', () => {
  test('nama jabatan/cabang dicocokkan tanpa beda huruf besar/kecil; isian dirapikan & nilai bawaan dipakai', async () => {
    const res = await svc.importEmployees([
      row(2, {
        roleName: ' hairSTYLIST ', homeBranchName: 'niahair pusat', phone: '0812-3456-7890', email: 'Budi@NiaHair.ID',
        nikKtp: '3201000000000002', birthDate: '1995-05-17', hireDate: '2026-12-01', payDay: '25',
        ptkpStatus: 'tk/1', taxEmploymentType: 'Tidak Tetap', commissionEnabled: 'tidak',
      }),
      row(3, { roleName: 'KS' }),   // cocok lewat kode jabatan
    ], FINANCE);

    expect(res.count).toBe(2);
    const [budi, kasir] = repo.createManyForImport.mock.calls[0][0];
    expect(budi).toMatchObject({
      employeeCode: 'EMP008', roleId: 'r-hs', homeBranchId: 'b-pusat', divisionId: null, isDivisionManager: false,
      phone: '081234567890', email: 'budi@niahair.id', nikKtp: '3201000000000002', payDay: 25,
      ptkpStatus: 'TK1', taxEmploymentType: 'NON_PERMANENT', commissionEnabled: false,
    });
    expect(budi.birthDate.toISOString()).toBe('1995-05-17T00:00:00.000Z');
    expect(kasir).toMatchObject({ employeeCode: 'EMP009', roleId: 'r-ks', homeBranchId: null, taxEmploymentType: 'PERMANENT', commissionEnabled: true });
  });

  test('kode otomatis melewati kode yang diketik di file', async () => {
    await svc.importEmployees([row(2), row(3, { employeeCode: 'emp008' }), row(4)], OWNER);
    const codes = repo.createManyForImport.mock.calls[0][0].map((d) => d.employeeCode);
    expect(codes).toEqual(['EMP009', 'EMP008', 'EMP010']);
  });

  test('Owner boleh mengisi divisi & manager divisi', async () => {
    await svc.importEmployees([row(2, { divisionName: 'operasional', isDivisionManager: 'Ya', homeBranchName: 'PST' })], OWNER);
    expect(repo.createManyForImport.mock.calls[0][0][0]).toMatchObject({ divisionId: 'd-ops', isDivisionManager: true });
  });
});

describe('importEmployees — ditolak, tidak ada yang disimpan', () => {
  test('semua kesalahan dilaporkan sekaligus dengan nomor baris & judul kolom', async () => {
    const err = await errorsOf(svc.importEmployees([
      row(2, { name: '' }),
      row(3, { roleName: 'Tukang Sapu', homeBranchName: 'Cabang Bulan' }),
      row(4, { nikKtp: '123', email: 'bukan-email', payDay: 40, ptkpStatus: 'K9', commissionEnabled: 'mungkin' }),
    ], OWNER));

    expect(err.statusCode).toBe(422);
    expect(err.message).toMatch(/Belum ada karyawan yang disimpan/);
    expect(err.errors).toEqual(expect.arrayContaining([
      { row: 2, field: 'Nama', message: 'Nama wajib diisi' },
      { row: 3, field: 'Jabatan', message: 'Jabatan "Tukang Sapu" tidak ditemukan (pilih dari lembar Daftar)' },
      { row: 3, field: 'Cabang Utama', message: 'Cabang "Cabang Bulan" tidak ditemukan atau nonaktif' },
      { row: 4, field: 'NIK KTP', message: 'NIK KTP harus 16 digit angka' },
      { row: 4, field: 'Email', message: 'Format email tidak valid' },
      { row: 4, field: 'Tanggal Gajian', message: 'Tanggal gajian harus angka 1–31' },
      { row: 4, field: 'Status PTKP', message: 'Status PTKP harus salah satu dari TK0–TK3 atau K0–K3' },
      { row: 4, field: 'Dapat Komisi', message: 'Dapat komisi harus "Ya" atau "Tidak"' },
    ]));
    expect(err.errors.map((e) => e.row)).toEqual([...err.errors.map((e) => e.row)].sort((a, b) => a - b));
    expect(repo.createManyForImport).not.toHaveBeenCalled();
  });

  test('karyawan lama tidak ditimpa: kode, email (termasuk email login), dan NIK yang sudah ada ditolak', async () => {
    const err = await errorsOf(svc.importEmployees([
      row(2, { employeeCode: 'emp007' }),
      row(3, { email: 'LAMA@niahair.id' }),
      row(4, { email: 'akun@niahair.id' }),
      row(5, { nikKtp: '3201000000000001' }),
    ], OWNER));
    expect(err.errors).toEqual([
      { row: 2, field: 'Kode Karyawan', message: 'Kode EMP007 sudah dipakai karyawan lain' },
      { row: 3, field: 'Email', message: 'Email sudah dipakai karyawan atau akun login lain' },
      { row: 4, field: 'Email', message: 'Email sudah dipakai karyawan atau akun login lain' },
      { row: 5, field: 'NIK KTP', message: 'NIK KTP sudah terdaftar untuk karyawan lain' },
    ]);
    expect(repo.createManyForImport).not.toHaveBeenCalled();
  });

  test('isian sama di dua baris file → baris berikutnya ditolak', async () => {
    const err = await errorsOf(svc.importEmployees([
      row(2, { email: 'a@x.id', nikKtp: '3201000000000009', employeeCode: 'X1' }),
      row(3, { email: 'A@x.id', nikKtp: '3201000000000009', employeeCode: 'x1' }),
    ], OWNER));
    expect(err.errors).toEqual([
      { row: 3, field: 'Kode Karyawan', message: 'Kode karyawan sama dengan baris 2' },
      { row: 3, field: 'Email', message: 'Email sama dengan baris 2' },
      { row: 3, field: 'NIK KTP', message: 'NIK KTP sama dengan baris 2' },
    ]);
  });

  test('Finance mengisi divisi → ditolak (EMP-033: hanya Owner / Super Admin)', async () => {
    const err = await errorsOf(svc.importEmployees([row(2, { divisionName: 'Operasional' })], FINANCE));
    expect(err.errors).toEqual([
      { row: 2, field: 'Divisi', message: 'Divisi dan Manager Divisi hanya boleh diisi Owner atau Super Admin — kosongkan kolomnya' },
    ]);
  });

  test('manager divisi tanpa divisi / tanpa cabang utama ditolak', async () => {
    const err = await errorsOf(svc.importEmployees([row(2, { isDivisionManager: 'ya' })], OWNER));
    expect(err.errors).toEqual([
      { row: 2, field: 'Manager Divisi', message: 'Manager divisi wajib punya divisi' },
      { row: 2, field: 'Manager Divisi', message: 'Manager divisi wajib punya cabang utama' },
    ]);
  });

  test('kolom wajib kosong / tidak ada → pesan "wajib diisi" (bukan pesan teknis)', async () => {
    const err = await errorsOf(svc.importEmployees([{ row: 2 }, { row: 3, name: null, roleName: '   ' }], OWNER));
    for (const r of [2, 3]) {
      expect(err.errors.filter((e) => e.row === r)).toEqual([
        { row: r, field: 'Nama', message: 'Nama wajib diisi' },
        { row: r, field: 'Jabatan', message: 'Jabatan wajib diisi' },
      ]);
    }
  });

  test('baris contoh dari template yang belum dihapus ditolak', async () => {
    const err = await errorsOf(svc.importEmployees([row(2, { name: 'CONTOH - Budi Santoso' })], OWNER));
    expect(err.errors).toEqual([{ row: 2, field: 'Nama', message: 'Baris contoh dari template belum dihapus' }]);
  });

  test('data bentrok saat menyimpan (diisi orang lain bersamaan) → 409, minta impor ulang', async () => {
    repo.createManyForImport.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }));
    await expect(svc.importEmployees([row(2)], OWNER)).rejects.toMatchObject({ statusCode: 409 });
  });
});
