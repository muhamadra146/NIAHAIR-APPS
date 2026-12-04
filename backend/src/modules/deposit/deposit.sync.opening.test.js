'use strict';

// FIN-041: faktur DP saldo awal milik Accurate — pembaruan dari aplikasi tidak pernah dikirim
// (nominal di aplikasi = sisa, nominal faktur asli di Accurate lebih besar).
jest.mock('../accurate/accurate.client', () => ({ accurateRequest: jest.fn() }));
jest.mock('../accurate/accurate.document', () => ({ deleteAccurateDocument: jest.fn() }));
jest.mock('../branch/branch.repository', () => ({ getAccurateBranchId: jest.fn().mockResolvedValue(50) }));
jest.mock('./deposit.sync.repository', () => ({ findDepositForSync: jest.fn(), markDepositSynced: jest.fn() }));
jest.mock('../../config/prisma', () => ({}));
jest.mock('../../utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));

const { accurateRequest } = require('../accurate/accurate.client');
const { findDepositForSync } = require('./deposit.sync.repository');
const { updateDepositInAccurate } = require('./deposit.sync.service');

test('deposit saldo awal → dilewati, Accurate tidak dipanggil', async () => {
  findDepositForSync.mockResolvedValue({ id: 'd1', accurateDepositId: 61600, isOpeningBalance: true, amount: '700000', customer: { customerNo: 'C.1' } });
  await expect(updateDepositInAccurate('d1')).resolves.toEqual({ skipped: true, reason: 'Saldo awal dari Accurate' });
  expect(accurateRequest).not.toHaveBeenCalled();
});
