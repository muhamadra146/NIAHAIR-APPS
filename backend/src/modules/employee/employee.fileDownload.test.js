'use strict';

// No. 28 (rencana production): tombol Download file KTP / kontrak karyawan.
// Bucket R2 privat tanpa CORS → backend memberi link unduhan sementara, hak akses sama dengan
// melihat file (EMP-029: SA, Owner, Manager, Office, Finance, atau karyawan itu sendiri).

jest.mock('./employee.repository', () => ({ findById: jest.fn() }));
jest.mock('../../common/utils/fileStorage', () => ({ signedDownloadUrl: jest.fn() }));

const repo = require('./employee.repository');
const fileStorage = require('../../common/utils/fileStorage');
const { getFileDownload } = require('./employee.service');

const EMP = {
  id: 'emp-1', employeeCode: 'EMP021', name: 'Sari Dewi',
  ktpFileUrl: 'r2://employees/2026/11/0b6f2a52-1c1e-4b6e-9a1e-2f9d1c3e4a5b.pdf', contractFileUrl: null,
};

beforeEach(() => {
  jest.clearAllMocks();
  repo.findById.mockResolvedValue(EMP);
  fileStorage.signedDownloadUrl.mockReturnValue('https://r2.example/ktp.pdf?sig');
});

describe('getFileDownload', () => {
  test.each(['SUPER_ADMIN', 'OWNER', 'MANAGER', 'OFFICE', 'FINANCE'])('%s boleh mengunduh', async (roleCode) => {
    await expect(getFileDownload('emp-1', 'ktp', { roleCode, employeeId: 'lain' })).resolves.toEqual({ url: 'https://r2.example/ktp.pdf?sig' });
    expect(fileStorage.signedDownloadUrl).toHaveBeenCalledWith(EMP.ktpFileUrl, 'KTP_EMP021_Sari Dewi');
  });

  test('karyawan boleh mengunduh file miliknya sendiri', async () => {
    await expect(getFileDownload('emp-1', 'ktp', { roleCode: 'STAFF_OPERASIONAL', employeeId: 'emp-1' })).resolves.toHaveProperty('url');
  });

  test('karyawan lain (bukan pengelola) ditolak 403', async () => {
    await expect(getFileDownload('emp-1', 'ktp', { roleCode: 'CASHIER', employeeId: 'emp-2' })).rejects.toMatchObject({ statusCode: 403 });
    expect(fileStorage.signedDownloadUrl).not.toHaveBeenCalled();
  });

  test('file belum diunggah → 404; jenis tidak dikenal → 400; karyawan tidak ada → 404', async () => {
    const owner = { roleCode: 'OWNER' };
    await expect(getFileDownload('emp-1', 'contract', owner)).rejects.toMatchObject({ statusCode: 404, message: 'File Kontrak belum diunggah' });
    await expect(getFileDownload('emp-1', 'npwp', owner)).rejects.toMatchObject({ statusCode: 400 });
    repo.findById.mockResolvedValue(null);
    await expect(getFileDownload('x', 'ktp', owner)).rejects.toMatchObject({ statusCode: 404 });
  });

  test('penyimpanan belum diatur / file lama bukan R2 → 503 dengan pesan jelas', async () => {
    fileStorage.signedDownloadUrl.mockReturnValue(null);
    await expect(getFileDownload('emp-1', 'ktp', { roleCode: 'OWNER' })).rejects.toMatchObject({ statusCode: 503 });
  });
});
