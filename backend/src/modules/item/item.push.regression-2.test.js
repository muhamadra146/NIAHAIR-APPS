'use strict';

// Uji tombol 2026-11-15: item baru masuk Accurate tanpa kategori & satuan; ubah item tidak pernah disync.
jest.mock('./item.repository', () => ({
  findById: jest.fn(), findByItemCode: jest.fn(), findCommissionCategoryById: jest.fn(), create: jest.fn(), update: jest.fn(),
  findAll: jest.fn(), count: jest.fn(), findServiceMaterials: jest.fn(),
}));
jest.mock('../syncQueue/syncQueue.service', () => ({ createSyncJob: jest.fn() }));

const { mapItemToAccurate } = require('./item.push.mapper');
const repo = require('./item.repository');
const { createSyncJob } = require('../syncQueue/syncQueue.service');
const { updateItem } = require('./item.service');

describe('mapItemToAccurate', () => {
  test('kategori & satuan ikut dikirim; item baru tanpa id', () => {
    expect(mapItemToAccurate({ name: 'A', itemType: 'SERVICE', itemCode: 'X1', category: { name: 'JASA' }, defaultUnit: { name: 'dus' } }))
      .toEqual({ name: 'A', itemType: 'SERVICE', no: 'X1', itemCategoryName: 'JASA', unit1Name: 'dus' });
  });
  test('item yang sudah di Accurate dikirim dengan id (perbarui)', () => {
    expect(mapItemToAccurate({ name: 'A', itemType: 'SERVICE', accurateItemId: 15550 })).toMatchObject({ id: 15550 });
  });
});

describe('updateItem → sinkron ke Accurate', () => {
  const item = { id: 'i1', itemCode: 'X1', name: 'A', itemType: 'SERVICE', categoryId: 'c1', defaultUnitId: 'u1', accurateItemId: 15550 };
  beforeEach(() => { jest.clearAllMocks(); repo.findById.mockResolvedValue(item); repo.update.mockResolvedValue(item); });

  test('ubah nama → job ITEM dibuat', async () => {
    await updateItem('i1', { name: 'B' });
    expect(createSyncJob).toHaveBeenCalledWith({ entityType: 'ITEM', entityId: 'i1', direction: 'APP_TO_ACCURATE' });
  });
  test('ubah kategori komisi / diskon member saja → tidak sinkron', async () => {
    await updateItem('i1', { excludeMemberDiscount: true });
    expect(createSyncJob).not.toHaveBeenCalled();
  });
  test('item belum ada di Accurate → tidak membuat job update', async () => {
    repo.findById.mockResolvedValue({ ...item, accurateItemId: null });
    await updateItem('i1', { name: 'B' });
    expect(createSyncJob).not.toHaveBeenCalled();
  });
});
