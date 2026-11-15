'use strict';

// Hapus dokumen di Accurate secara aman (temuan uji tombol 2026-11-15)
jest.mock('./accurate.client', () => ({ accurateRequest: jest.fn() }));
jest.mock('../../utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));

const { accurateRequest } = require('./accurate.client');
const { deleteAccurateDocument } = require('./accurate.document');

const RATE = { s: false, d: ['Jumlah request API melebihi toleransi yang diperbolehkan. Batas maksimum 8 request per detik.'] };
const call = () => deleteAccurateDocument({ resource: 'sales-receipt', id: 49402, label: 'pembayaran', retry: { delayMs: 1 } });

beforeEach(() => jest.clearAllMocks());

test('Accurate menghapus → selesai', async () => {
  accurateRequest.mockResolvedValueOnce({ s: true });
  await expect(call()).resolves.toEqual({ deleted: true });
  expect(accurateRequest).toHaveBeenCalledWith('/sales-receipt/delete.do', { method: 'POST', body: { id: 49402 } });
});

test('batas request per detik → dicoba ulang lalu berhasil', async () => {
  accurateRequest.mockResolvedValueOnce(RATE).mockResolvedValueOnce(RATE).mockResolvedValueOnce({ s: true });
  await expect(call()).resolves.toEqual({ deleted: true });
  expect(accurateRequest).toHaveBeenCalledTimes(3);
});

test('ditolak tetapi dokumen sudah tidak ada → dianggap terhapus', async () => {
  accurateRequest
    .mockResolvedValueOnce({ s: false, d: ['Data tidak ditemukan'] })
    .mockResolvedValueOnce({ s: false, d: ['Data tidak ditemukan'] });
  await expect(call()).resolves.toEqual({ deleted: true, alreadyGone: true });
  expect(accurateRequest).toHaveBeenLastCalledWith('/sales-receipt/detail.do?id=49402', { method: 'GET' });
});

test('ditolak dan dokumen masih ada → 422 dengan alasan Accurate', async () => {
  accurateRequest
    .mockResolvedValueOnce({ s: false, d: ['Penerimaan sudah dipakai'] })
    .mockResolvedValueOnce({ s: true, d: { id: 49402 } });
  await expect(call()).rejects.toMatchObject({ statusCode: 422, message: expect.stringContaining('Penerimaan sudah dipakai') });
});

test('masih dibatasi setelah semua percobaan → 422, detail yang juga dibatasi TIDAK dianggap terhapus', async () => {
  accurateRequest.mockResolvedValue(RATE);
  await expect(call()).rejects.toMatchObject({ statusCode: 422 });
});

test('Accurate tidak bisa dihubungi → 502', async () => {
  accurateRequest.mockRejectedValueOnce(new Error('ECONNRESET'));
  await expect(call()).rejects.toMatchObject({ statusCode: 502 });
});
