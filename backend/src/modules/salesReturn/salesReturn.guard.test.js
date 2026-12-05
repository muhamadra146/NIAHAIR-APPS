'use strict';

// FIN-042: invoice yang punya retur (PENDING / POSTED) dikunci untuk modul lain

jest.mock('./salesReturn.repository', () => ({ countActiveByInvoice: jest.fn(), countAllByInvoice: jest.fn() }));

const { countActiveByInvoice } = require('./salesReturn.repository');
const { assertNoActiveReturn, hasActiveReturn } = require('./salesReturn.guard');

describe('salesReturn.guard', () => {
  test('ada retur aktif → 422 dengan petunjuk batalkan retur', async () => {
    countActiveByInvoice.mockResolvedValue(1);
    await expect(assertNoActiveReturn('inv1', 'diubah')).rejects.toMatchObject({
      statusCode: 422,
      message: 'Invoice ini punya retur penjualan, jadi tidak bisa diubah. Batalkan returnya dulu (Super Admin / Owner).',
    });
    expect(await hasActiveReturn('inv1')).toBe(true);
  });

  test('tanpa retur aktif (atau semua dibatalkan) → lolos', async () => {
    countActiveByInvoice.mockResolvedValue(0);
    await expect(assertNoActiveReturn('inv1', 'diubah')).resolves.toBeUndefined();
    expect(await hasActiveReturn('inv1')).toBe(false);
  });
});

describe('assertNoReturnHistory — ubah / hapus invoice', () => {
  const { countAllByInvoice } = require('./salesReturn.repository');
  const { assertNoReturnHistory } = require('./salesReturn.guard');

  test('retur yang sudah dibatalkan pun menahan (baris invoice dirujuk riwayat audit)', async () => {
    countAllByInvoice.mockResolvedValue(1);
    await expect(assertNoReturnHistory('inv1', 'dihapus')).rejects.toMatchObject({
      statusCode: 422,
      message: 'Invoice ini punya riwayat retur penjualan, jadi tidak bisa dihapus. Riwayat retur disimpan untuk audit.',
    });
  });

  test('tanpa riwayat retur → lolos', async () => {
    countAllByInvoice.mockResolvedValue(0);
    await expect(assertNoReturnHistory('inv1', 'diubah')).resolves.toBeUndefined();
  });
});
