// Penanda "Belum tersync" di detail invoice (permintaan owner 2026-12-09) memakai status job
// TERAKHIR per dokumen — job lama yang gagal tidak boleh menutupi kiriman ulang yang sudah berhasil.
'use strict';

jest.mock('../../config/prisma', () => ({ syncQueue: { findMany: jest.fn() } }));

const prisma = require('../../config/prisma');
const repo   = require('./syncQueue.repository');

beforeEach(() => jest.clearAllMocks());

test('findLatestByEntities: satu job terbaru per entity, arah aplikasi → Accurate', async () => {
  // findMany sudah diurutkan terbaru dulu (orderBy createdAt desc)
  prisma.syncQueue.findMany.mockResolvedValue([
    { entityId: 'inv1', status: 'SUCCESS', errorMessage: null },
    { entityId: 'inv2', status: 'FAILED',  errorMessage: 'PPN belum diatur' },
    { entityId: 'inv1', status: 'FAILED',  errorMessage: 'gagal lama' },
  ]);
  const rows = await repo.findLatestByEntities({ entityType: 'INVOICE', entityIds: ['inv1', 'inv2'] });
  expect(rows).toEqual([
    { entityId: 'inv1', status: 'SUCCESS', errorMessage: null },
    { entityId: 'inv2', status: 'FAILED',  errorMessage: 'PPN belum diatur' },
  ]);
  expect(prisma.syncQueue.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where:   { entityType: 'INVOICE', entityId: { in: ['inv1', 'inv2'] }, direction: 'APP_TO_ACCURATE' },
    orderBy: { createdAt: 'desc' },
  }));
});

test('findLatestByEntities: daftar id kosong → [] tanpa query', async () => {
  await expect(repo.findLatestByEntities({ entityType: 'PAYMENT', entityIds: [] })).resolves.toEqual([]);
  expect(prisma.syncQueue.findMany).not.toHaveBeenCalled();
});
