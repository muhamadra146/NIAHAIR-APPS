'use strict';

// FIN-043 (revisi owner 2026-12-10): bahan baku di invoice selalu Rp 0 — HPP dicatat Accurate dari
// nilai persediaan. HPP yang tersimpan di invoice lama hanya terlihat oleh OWNER, SUPER_ADMIN,
// FINANCE — peran lain tidak menerimanya dari server.

jest.mock("../salesReturn/salesReturn.guard", () => ({
  assertNoActiveReturn:  jest.fn().mockResolvedValue(undefined),
  hasActiveReturn:       jest.fn().mockResolvedValue(false),
  assertNoReturnHistory: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('./invoice.repository', () => ({
  findById:               jest.fn(),
  findCustomerById:       jest.fn(),
  findAppointmentById:    jest.fn(),
  findBranchById:         jest.fn(),
  findItemById:           jest.fn(),
  findItemUnit:           jest.fn(),
  findActivePrice:        jest.fn(),
  findActivePriceGlobal:  jest.fn(),
  findMaxInvoiceSeqToday: jest.fn().mockResolvedValue(0),
  createWithTransaction:  jest.fn(),
  updateWithTransaction:  jest.fn(),
}));
jest.mock('../syncQueue/syncQueue.service', () => ({ createSyncJob: jest.fn(), getLatestSyncJobs: jest.fn().mockResolvedValue([]) }));
jest.mock('../inventory/inventory.service', () => ({
  generateSaleMovement: jest.fn(), reverseInvoiceSaleMovements: jest.fn(), reverseInvoiceServiceMovements: jest.fn(),
}));
jest.mock('../accurate/accurate.client', () => ({ accurateRequest: jest.fn() }));
jest.mock('./invoice.workflow', () => ({ handleInvoicePaid: jest.fn() }));
jest.mock('../membership/membership.service', () => ({ getActiveMembership: jest.fn().mockResolvedValue(null) }));
jest.mock('../membership/membership.repository', () => ({ findById: jest.fn() }));
jest.mock('../consultation/consultation.repository', () => ({ findByInvoiceId: jest.fn(), buildFirstInvoiceMap: jest.fn() }));
jest.mock('../treatment/treatmentJobAssignment.repository', () => ({ upsertMany: jest.fn() }));
jest.mock('../../config/prisma', () => ({
  commission:       { count: jest.fn().mockResolvedValue(0) },
  treatmentSession: { findFirst: jest.fn().mockResolvedValue(null) },
  invoice:          { findUnique: jest.fn().mockResolvedValue(null) },
}));

const repo = require('./invoice.repository');
const { createInvoice, updateInvoice } = require('./invoice.service');
const { canSeeMaterialCost, hideMaterialCost, hideMaterialCostInList } = require('./invoice.materialCost');

const ITEMS = {
  svc: { id: 'svc', itemCode: 'SVC', categoryId: 'jasa', excludeMemberDiscount: false, category: { parentId: null } },
  mat: { id: 'mat', itemCode: 'MAT', categoryId: 'bahan', excludeMemberDiscount: false, category: { parentId: null } },
};
const svc = (over = {}) => ({ itemId: 'svc', unitId: 'u1', qty: 1, price: 943500, taxable: false, lineGroup: 'g1', ...over });
const mat = (over = {}) => ({ itemId: 'mat', unitId: 'gram', qty: 100, isMaterial: true, lineGroup: 'g1', ...over });
const n = (v) => Number(v);

beforeEach(() => {
  jest.clearAllMocks();
  repo.findCustomerById.mockResolvedValue({ id: 'c1' });
  repo.findBranchById.mockResolvedValue({ id: 'b1' });
  repo.findItemById.mockImplementation(async (id) => ITEMS[id]);
  repo.findItemUnit.mockResolvedValue({ id: 'iu1' });
  repo.findActivePrice.mockResolvedValue(null);
  repo.findActivePriceGlobal.mockResolvedValue(null);
  repo.createWithTransaction.mockImplementation(async ({ invoiceData }) => ({ id: 'inv1', ...invoiceData }));
  repo.updateWithTransaction.mockImplementation(async ({ invoiceData }) => ({ id: 'inv1', ...invoiceData }));
});

const create = async (items) => {
  await createInvoice({ customerId: 'c1', items }, 'u1', 'b1');
  const call = repo.createWithTransaction.mock.calls[0][0];
  return { inv: call.invoiceData, lines: call.itemsData };
};
const matLine = (lines) => lines.find((l) => l.isMaterial);

describe('Harga bahan baku di invoice selalu Rp 0 (revisi 2026-12-10)', () => {
  test('harga dari kasir diabaikan → Rp 0, Master Item tidak dibaca', async () => {
    repo.findActivePrice.mockImplementation(async ({ itemId }) => (itemId === 'mat' ? { sellingPrice: '100' } : null));
    const { lines } = await create([svc(), mat({ price: 999999 })]);
    expect(n(matLine(lines).price)).toBe(0);
    expect(n(matLine(lines).subtotal)).toBe(0);
    expect(repo.findActivePrice).not.toHaveBeenCalledWith(expect.objectContaining({ itemId: 'mat' }));
    expect(repo.findActivePriceGlobal).not.toHaveBeenCalledWith(expect.objectContaining({ itemId: 'mat' }));
  });

  test('diskon dari kasir pada bahan baku diabaikan', async () => {
    const { lines } = await create([svc(), mat({ discountType: 'PERCENT', discountPercent: 50 })]);
    expect(n(matLine(lines).discount)).toBe(0);
    expect(matLine(lines).discountType).toBe('AMOUNT');
    expect(matLine(lines).taxable).toBe(false);
  });

  test('harga layanan & grand total tidak terpengaruh bahan baku', async () => {
    const { inv, lines } = await create([svc({ price: 750000 }), mat()]);
    expect(n(lines.find((l) => !l.isMaterial).price)).toBe(750000);
    expect(n(inv.grandTotal)).toBe(750000);
  });

  test('edit invoice lama yang menyimpan HPP → bahan baku jadi Rp 0', async () => {
    repo.findById.mockResolvedValue({ id: 'inv1', invoiceNo: 'INV-1', branchId: 'b1', customerId: 'c1', status: 'UNPAID', totalDeposit: '0', paidAmount: '0' });
    await updateInvoice('inv1', { items: [svc(), mat({ price: 120 })] }, 'u1');
    const { itemsData } = repo.updateWithTransaction.mock.calls[0][0];
    expect(n(matLine(itemsData).price)).toBe(0);
  });
});

describe('HPP bahan baku hanya untuk OWNER, SUPER_ADMIN, FINANCE', () => {
  const invoice = () => ({
    id: 'inv1',
    grandTotal: '943500',
    items: [
      { id: 'l1', isMaterial: false, price: '943500', subtotal: '943500', discount: '0' },
      { id: 'l2', isMaterial: true,  price: '100',    subtotal: '10000',  discount: '0' },
    ],
  });

  test.each(['SUPER_ADMIN', 'OWNER', 'FINANCE'])('%s melihat HPP', (roleCode) => {
    expect(canSeeMaterialCost({ roleCode })).toBe(true);
    const out = hideMaterialCost(invoice(), { roleCode });
    expect(out.items[1]).toMatchObject({ price: '100', subtotal: '10000' });
  });

  test.each(['MANAGER', 'CASHIER', 'STAFF_OPERASIONAL', 'OFFICE', 'INVENTORY'])('%s tidak menerima HPP', (roleCode) => {
    expect(canSeeMaterialCost({ roleCode })).toBe(false);
    const out = hideMaterialCost(invoice(), { roleCode });
    expect(out.items[1]).toMatchObject({ id: 'l2', isMaterial: true, price: null, subtotal: null, discount: null });
    // baris layanan & total tidak berubah
    expect(out.items[0]).toMatchObject({ price: '943500', subtotal: '943500' });
    expect(out.grandTotal).toBe('943500');
  });

  test('daftar invoice {data, meta} ikut disembunyikan', () => {
    const out = hideMaterialCostInList({ data: [invoice()], meta: { total: 1 } }, { roleCode: 'CASHIER' });
    expect(out.meta).toEqual({ total: 1 });
    expect(out.data[0].items[1].price).toBeNull();
  });

  test('tanpa user → disembunyikan (aman bawaan)', () => {
    expect(hideMaterialCost(invoice(), undefined).items[1].price).toBeNull();
  });

  test('invoice kosong / tanpa items tidak error', () => {
    expect(hideMaterialCost(null, { roleCode: 'CASHIER' })).toBeNull();
    expect(hideMaterialCost({ id: 'x' }, { roleCode: 'CASHIER' })).toEqual({ id: 'x' });
  });

  test.each([
    ['CASHIER', null],
    ['MANAGER', null],
    ['FINANCE', '100'],
  ])('respons GET /invoices/:id untuk %s → harga bahan baku %s', async (roleCode, expected) => {
    const ctrl = require('./invoice.controller');
    repo.findById.mockResolvedValue(invoice());
    const res = { status: jest.fn(() => res), json: jest.fn() };
    const next = jest.fn();
    await ctrl.getByIdController({ params: { id: 'inv1' }, user: { roleCode } }, res, next);
    expect(next).not.toHaveBeenCalled();
    const body = res.json.mock.calls[0][0];
    expect(body.data.items[1].price).toBe(expected);
    expect(body.data.items[0].price).toBe('943500');
  });
});
