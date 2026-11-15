'use strict';

// Uji tombol 2026-11-15: potongan komisi komplain terpotong lagi setiap komplain RESOLVED disimpan ulang
// (35.000 → 17.500 → 8.750). Potongan harus dihitung dari komisi sebelum potongan komplain ini.
jest.mock('./complaint.repository', () => ({ findById: jest.fn(), update: jest.fn() }));

const mockCommissions = {};
const mockTx = {
  commission: {
    findUnique: jest.fn(async ({ where }) => (mockCommissions[where.id] ? { ...mockCommissions[where.id] } : null)),
    update:     jest.fn(async ({ where, data }) => { mockCommissions[where.id] = { ...mockCommissions[where.id], ...data, commissionAmount: Number(data.commissionAmount) }; }),
  },
};
jest.mock('../../config/prisma', () => ({ $transaction: jest.fn((fn) => fn(mockTx)) }));

const repo = require('./complaint.repository');
const svc  = require('./complaint.service');

let saved;
beforeEach(() => {
  jest.clearAllMocks();
  mockCommissions.cm1 = { id: 'cm1', commissionAmount: 35000 };
  mockCommissions.cm2 = { id: 'cm2', commissionAmount: 20000 };
  saved = { id: 'k1', complaintNo: 'KMP-1', status: 'IN_PROGRESS', commissionId: null, commissionDeductionAmount: null };
  repo.findById.mockImplementation(async () => ({ ...saved }));
  repo.update.mockImplementation(async (_id, data) => { saved = { ...saved, ...data }; return saved; });
});

const resolve = (commissionId = 'cm1', fixed = 1, total = 2) =>
  svc.updateComplaint('k1', { status: 'RESOLVED', correctedStrands: fixed, totalStrands: total, commissionId }, 'u1');

test('selesaikan sekali: 35.000 dipotong 1/2 → 17.500', async () => {
  await resolve();
  expect(mockCommissions.cm1.commissionAmount).toBe(17500);
  expect(Number(saved.commissionDeductionAmount)).toBe(17500);
});

test('simpan ulang 2x dengan isian sama → komisi tetap 17.500', async () => {
  await resolve();
  await resolve();
  await resolve();
  expect(mockCommissions.cm1.commissionAmount).toBe(17500);
});

test('ubah helaian 1/2 → 1/4 → potongan dihitung dari komisi asli (35.000 × 1/4)', async () => {
  await resolve('cm1', 1, 2);
  await resolve('cm1', 1, 4);
  expect(mockCommissions.cm1.commissionAmount).toBe(26250);
  expect(Number(saved.commissionDeductionAmount)).toBe(8750);
});

test('ganti komisi → komisi lama dikembalikan utuh, komisi baru dipotong', async () => {
  await resolve('cm1');
  await resolve('cm2');
  expect(mockCommissions.cm1.commissionAmount).toBe(35000);
  expect(mockCommissions.cm2.commissionAmount).toBe(10000);
});
