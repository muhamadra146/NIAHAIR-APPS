'use strict';

// Uji tombol 2026-11-15: Sync pelanggan dari Accurate mengosongkan alamat/kota/provinsi semua pelanggan,
// karena list.do tidak memuat alamat. Pelanggan yang sudah ada tidak boleh ditimpa alamatnya.
jest.mock('../accurate/accurate.client', () => ({ accurateRequest: jest.fn() }));
jest.mock('./customer.sync.repository', () => ({
  findByAccurateId: jest.fn(), createFromAccurate: jest.fn(), updateByAccurateId: jest.fn(), deactivateMissingFromAccurate: jest.fn(),
}));
jest.mock('../../utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));

const { accurateRequest } = require('../accurate/accurate.client');
const repo = require('./customer.sync.repository');
const { syncCustomersFromAccurate } = require('./customer.sync.service');

test('update pelanggan dari list.do tidak menyentuh address/city/province', async () => {
  accurateRequest.mockResolvedValueOnce({
    s: true,
    d: [{ id: 41250, name: 'SARI', customerNo: 'C.05054', mobilePhone: '6281200000001', suspended: false }],
    sp: { page: 1, pageCount: 1, rowCount: 1 },
  });
  repo.findByAccurateId.mockResolvedValue({ id: 'c1', address: 'Jl. Mawar 1', city: 'Cimahi', province: 'Jawa Barat' });
  repo.deactivateMissingFromAccurate.mockResolvedValue({ count: 0 });

  await syncCustomersFromAccurate();

  expect(repo.updateByAccurateId).toHaveBeenCalledTimes(1);
  const data = repo.updateByAccurateId.mock.calls[0][1];
  expect(data).toMatchObject({ name: 'SARI', mobilePhone: '6281200000001' });
  expect(data).not.toHaveProperty('address');
  expect(data).not.toHaveProperty('city');
  expect(data).not.toHaveProperty('province');
});
