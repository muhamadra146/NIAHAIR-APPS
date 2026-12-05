'use strict';

// FIN-042: alur service retur penjualan (Accurate dulu, data aplikasi kemudian)

jest.mock('../../config/prisma', () => ({ $transaction: jest.fn((fn) => fn({ tx: true })) }));
jest.mock('./salesReturn.repository');
jest.mock('./salesReturn.accurate.service', () => ({
  pushSalesReturnToAccurate:     jest.fn(),
  deleteSalesReturnFromAccurate: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../inventory/inventory.period.service', () => ({ validatePeriodOpen: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../inventory/inventory.conversion', () => ({
  toBaseQty: jest.fn(async (_c, _i, _u, qty) => new (require('@prisma/client').Prisma.Decimal)(String(qty))),
}));
jest.mock('../branch/branch.repository', () => ({ getAccurateBranchId: jest.fn().mockResolvedValue(50) }));
jest.mock('../invoice/invoice.workflow', () => ({ handleInvoicePaid: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));

const { Prisma } = require('@prisma/client');
const repo = require('./salesReturn.repository');
const { pushSalesReturnToAccurate, deleteSalesReturnFromAccurate } = require('./salesReturn.accurate.service');
const { handleInvoicePaid } = require('../invoice/invoice.workflow');
const svc = require('./salesReturn.service');

const D = (v) => new Prisma.Decimal(String(v));
const user = { id: 'user-1', employeeId: 'emp-1' };

const invoiceFixture = (o = {}) => ({
  id: 'inv1', invoiceNo: 'INV-20261201-0001', status: o.status ?? 'PAID', branchId: 'br1', customerId: 'cus1',
  grandTotal: D(450000), subtotal: D(450000), totalTax: D(0), totalDeposit: D(0), paidAmount: D(o.paid ?? 450000),
  outstandingAmount: D(o.outstanding ?? 0), returnTotal: D(0), refundTotal: D(0), membershipDiscountTotal: D(0),
  taxable: false, inclusiveTax: false, accurateInvoiceId: o.accurateInvoiceId === undefined ? 17054 : o.accurateInvoiceId,
  customer: { id: 'cus1', name: 'Rina', customerNo: 'C.001' }, membership: null,
  items: [{
    id: 'shampo', itemId: 'item-shampo', unitId: 'u1', qty: D(3), price: D(150000), discount: D(0), subtotal: D(450000),
    taxable: false, isMaterial: false, lineGroup: null, accurateInvoiceDetailId: 503,
    item: { id: 'item-shampo', name: 'SHAMPO', itemCode: 'SHAMPO', itemType: 'INVENTORY', commissionCategoryId: null },
    unit: { id: 'u1', name: 'PCS' }, commissions: [],
  }],
  payments: o.payments ?? [{ id: 'p1', accurateReceiptId: 1 }],
  salesReturns: o.salesReturns ?? [],
});

const returnRow = (o = {}) => ({
  id: 'ret1', returnNo: 'RJ-20261205-0001', invoiceId: 'inv1', branchId: 'br1', status: o.status ?? 'PENDING',
  returnDate: new Date(), reason: 'Rusak', goodsStatus: 'RETURNED', returnAmount: D(150000), refundAmount: D(o.refund ?? 150000),
  refundPaymentMethodId: 'pm1', accurateReturnId: o.accurateReturnId ?? null, accurateRefundReceiptId: o.accurateRefundReceiptId ?? null,
  commissionReview: o.commissionReview ?? 'NOT_NEEDED',
  invoice: { id: 'inv1', invoiceNo: 'INV-20261201-0001' },
  items: [{
    id: 'ri1', invoiceItemId: 'shampo', itemId: 'item-shampo', unitId: 'u1', qty: D(1), amount: D(150000), goodsReturned: true,
    inventoryMovementId: o.movementId ?? null, item: { name: 'SHAMPO' },
  }],
});

beforeEach(() => {
  jest.clearAllMocks();
  repo.findInvoiceForReturn.mockResolvedValue(invoiceFixture());
  repo.findPaymentMethodWithAccount.mockResolvedValue({ id: 'pm1', name: 'Tunai', isActive: true, cashAccount: { accurateAccountId: 88 } });
  repo.findLastReturnNo.mockResolvedValue(null);
  repo.createPending.mockResolvedValue({ id: 'ret1' });
  repo.findOtherActiveItems.mockResolvedValue([]);
  repo.transitionStatus.mockResolvedValue({ count: 1 });
  repo.lockInvoice.mockResolvedValue([]);
  repo.findInvoiceBalance.mockResolvedValue({
    id: 'inv1', status: 'PAID', grandTotal: D(450000), totalDeposit: D(0), paidAmount: D(450000), returnTotal: D(0), refundTotal: D(0),
  });
  repo.findSaleMovement.mockResolvedValue({ warehouseId: 'wh1', unitCost: D(90000) });
  repo.applyStockMovement.mockResolvedValue('mv1');
  repo.findById.mockResolvedValue(returnRow());
  pushSalesReturnToAccurate.mockResolvedValue({ returnAmount: D(150000), refundAmount: D(150000) });
});

const body = { reason: 'Rusak', paymentMethodId: 'pm1', items: [{ invoiceItemId: 'shampo', qty: 1, goodsReturned: true }] };

describe('createSalesReturn', () => {
  test('invoice Lunas: PENDING → Accurate → POSTED, stok kembali, uang kembali tercatat di invoice', async () => {
    await svc.createSalesReturn('inv1', body, user);

    expect(repo.createPending).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      returnNo: expect.stringMatching(/^RJ-\d{8}-0001$/), status: 'PENDING', goodsStatus: 'RETURNED',
      refundPaymentMethodId: 'pm1', commissionReview: 'NOT_NEEDED', createdBy: 'user-1', createdByEmployeeId: 'emp-1',
    }));
    const pending = repo.createPending.mock.calls[0][1];
    expect(Number(pending.returnAmount)).toBe(150000);
    expect(Number(pending.refundAmount)).toBe(150000);

    expect(pushSalesReturnToAccurate).toHaveBeenCalledWith(expect.objectContaining({ bankId: 88, accurateBranchId: 50 }));
    expect(repo.transitionStatus).toHaveBeenCalledWith(expect.anything(), 'ret1', 'PENDING', expect.objectContaining({ status: 'POSTED' }));

    const [, , balance] = repo.updateInvoiceBalance.mock.calls[0];
    expect(Number(balance.returnTotal)).toBe(150000);
    expect(Number(balance.refundTotal)).toBe(150000);
    expect(Number(balance.outstandingAmount)).toBe(0);
    expect(balance.status).toBe('PAID');

    expect(repo.applyStockMovement).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      warehouseId: 'wh1', itemId: 'item-shampo', salesReturnId: 'ret1',
    }));
    expect(Number(repo.applyStockMovement.mock.calls[0][1].qtyChange)).toBe(1);
    expect(repo.linkItemMovement).toHaveBeenCalledWith(expect.anything(), 'ri1', 'mv1');
    expect(handleInvoicePaid).not.toHaveBeenCalled();
  });

  test.each([
    [{ status: 'UNPAID', paid: 0, outstanding: 450000 }, /belum dibayar/],
    [{ status: 'CANCELLED' }, /dibatalkan/],
    [{ accurateInvoiceId: null }, /belum terkirim ke Accurate/],
    [{ payments: [{ id: 'p1', accurateReceiptId: null }] }, /pembayaran invoice yang belum terkirim/],
    [{ salesReturns: [{ id: 'old', status: 'PENDING', items: [] }] }, /belum selesai/],
  ])('invoice belum bisa diretur → 422, tidak ada yang dibuat %#', async (o, msg) => {
    repo.findInvoiceForReturn.mockResolvedValue(invoiceFixture(o));
    await expect(svc.createSalesReturn('inv1', body, user)).rejects.toMatchObject({ statusCode: 422, message: expect.stringMatching(msg) });
    expect(repo.createPending).not.toHaveBeenCalled();
  });

  test('ada uang kembali tapi cara pengembalian tidak dipilih → 422', async () => {
    await expect(svc.createSalesReturn('inv1', { ...body, paymentMethodId: null }, user))
      .rejects.toMatchObject({ statusCode: 422, message: 'Pilih cara uang dikembalikan' });
  });

  test('metode tanpa akun kas/bank Accurate → 422', async () => {
    repo.findPaymentMethodWithAccount.mockResolvedValue({ id: 'pm1', name: 'QRIS', isActive: true, cashAccount: null });
    await expect(svc.createSalesReturn('inv1', body, user)).rejects.toThrow(/belum punya akun kas\/bank Accurate/);
  });

  test('Accurate menolak tanpa dokumen tertinggal → retur dibuang, tidak ada yang berubah', async () => {
    pushSalesReturnToAccurate.mockRejectedValue(Object.assign(new Error('Accurate menolak Retur Penjualan: x'), { statusCode: 422 }));
    await expect(svc.createSalesReturn('inv1', body, user)).rejects.toThrow('Accurate menolak Retur Penjualan: x');
    expect(repo.remove).toHaveBeenCalledWith('ret1');
    expect(repo.updateInvoiceBalance).not.toHaveBeenCalled();
    expect(repo.applyStockMovement).not.toHaveBeenCalled();
  });

  test('Accurate gagal setelah retur terbentuk & tidak bisa dihapus → retur disimpan "Belum selesai"', async () => {
    pushSalesReturnToAccurate.mockRejectedValue(new Error('Penerimaan ditolak.'));
    repo.findById
      .mockResolvedValueOnce(returnRow())
      .mockResolvedValueOnce(returnRow({ accurateReturnId: 900 }));
    await expect(svc.createSalesReturn('inv1', body, user)).rejects.toThrow(/Kirim ulang atau Batalkan/);
    expect(repo.remove).not.toHaveBeenCalled();
  });

  test('invoice Sebagian: retur menutup sisa tagihan, kelebihan dikembalikan, invoice jadi Lunas', async () => {
    repo.findInvoiceForReturn.mockResolvedValue(invoiceFixture({ status: 'PARTIAL', paid: 350000, outstanding: 100000 }));
    repo.findInvoiceBalance.mockResolvedValue({
      id: 'inv1', status: 'PARTIAL', grandTotal: D(450000), totalDeposit: D(0), paidAmount: D(350000), returnTotal: D(0), refundTotal: D(0),
    });
    pushSalesReturnToAccurate.mockResolvedValue({ returnAmount: D(150000), refundAmount: D(50000) });

    await svc.createSalesReturn('inv1', body, user);

    expect(Number(repo.createPending.mock.calls[0][1].refundAmount)).toBe(50000);
    const [, , balance] = repo.updateInvoiceBalance.mock.calls[0];
    expect(Number(balance.outstandingAmount)).toBe(0);
    expect(balance.status).toBe('PAID');
    expect(repo.createInvoiceStatusHistory).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ oldStatus: 'PARTIAL', newStatus: 'PAID' }));
    expect(handleInvoicePaid).toHaveBeenCalledWith('inv1', 'user-1');
  });

  test('invoice Sebagian: retur lebih kecil dari sisa tagihan → 422 (ubah invoice)', async () => {
    repo.findInvoiceForReturn.mockResolvedValue(invoiceFixture({ status: 'PARTIAL', paid: 100000, outstanding: 350000 }));
    await expect(svc.createSalesReturn('inv1', body, user)).rejects.toThrow(/ubah invoice/);
    expect(repo.createPending).not.toHaveBeenCalled();
  });
});

describe('cancelSalesReturn', () => {
  test('retur POSTED: Accurate dihapus dulu, stok keluar lagi, total retur invoice dikurangi', async () => {
    repo.findById.mockResolvedValue(returnRow({ status: 'POSTED', movementId: 'mv1' }));
    repo.findInvoiceBalance.mockResolvedValue({
      id: 'inv1', status: 'PAID', grandTotal: D(450000), totalDeposit: D(0), paidAmount: D(450000), returnTotal: D(150000), refundTotal: D(150000),
    });
    repo.findMovement.mockResolvedValue({ id: 'mv1', warehouseId: 'wh1', qtyChange: D(1), unitCost: D(90000), inventory: { itemId: 'item-shampo' } });

    await svc.cancelSalesReturn('ret1', { reason: 'Salah input' }, user);

    expect(deleteSalesReturnFromAccurate).toHaveBeenCalled();
    expect(repo.transitionStatus).toHaveBeenCalledWith(expect.anything(), 'ret1', 'POSTED', expect.objectContaining({
      status: 'CANCELLED', cancelledBy: 'user-1', cancelReason: 'Salah input',
    }));
    const [, , balance] = repo.updateInvoiceBalance.mock.calls[0];
    expect(Number(balance.returnTotal)).toBe(0);
    expect(Number(balance.refundTotal)).toBe(0);
    expect(balance.status).toBe('PAID');
    expect(Number(repo.applyStockMovement.mock.calls[0][1].qtyChange)).toBe(-1);
  });

  test('retur PENDING: hanya dokumen Accurate dihapus & status dibatalkan (stok / invoice belum berubah)', async () => {
    repo.findById.mockResolvedValue(returnRow({ status: 'PENDING', accurateReturnId: 900 }));
    await svc.cancelSalesReturn('ret1', { reason: 'Gagal kirim' }, user);
    expect(deleteSalesReturnFromAccurate).toHaveBeenCalled();
    expect(repo.updateInvoiceBalance).not.toHaveBeenCalled();
    expect(repo.applyStockMovement).not.toHaveBeenCalled();
  });

  test('Accurate menolak hapus → status retur tidak berubah', async () => {
    repo.findById.mockResolvedValue(returnRow({ status: 'POSTED' }));
    deleteSalesReturnFromAccurate.mockRejectedValueOnce(new Error('Tidak bisa menghapus retur penjualan di Accurate'));
    await expect(svc.cancelSalesReturn('ret1', { reason: 'x y z' }, user)).rejects.toThrow(/Tidak bisa menghapus/);
    expect(repo.transitionStatus).not.toHaveBeenCalled();
  });
});

describe('tinjauan komisi (27f B)', () => {
  test('usulan potongan = komisi × bagian yang diretur', async () => {
    repo.findCommissionReview.mockResolvedValue([{
      id: 'ret1', returnNo: 'RJ-1', returnDate: new Date(), reason: 'Komplain', returnAmount: D(1500000), commissionReview: 'PENDING',
      invoice: { id: 'inv1' }, customer: {}, branch: {},
      items: [{
        invoiceItemId: 'svc', qty: D(1), amount: D(1500000), item: { name: 'COLOR', itemCode: 'COL' },
        invoiceItem: { qty: D(2), commissions: [{ id: 'c1', commissionAmount: D(150001), status: 'APPROVED', payrollId: null, isManualOverride: false, employee: { name: 'Sari' } }] },
      }],
    }]);
    const [row] = await svc.listCommissionReview({ status: 'PENDING' });
    expect(Number(row.lines[0].commissions[0].proposedCut)).toBe(75001);
    expect(row.lines[0].commissions[0].inPayroll).toBe(false);
  });

  test('tandai sudah ditinjau: hanya retur POSTED yang menunggu tinjauan', async () => {
    repo.findById.mockResolvedValue(returnRow({ status: 'POSTED', commissionReview: 'PENDING' }));
    await svc.markCommissionReviewed('ret1', { notes: 'Komisi Sari dipotong lewat override' }, user);
    expect(repo.update).toHaveBeenCalledWith('ret1', expect.objectContaining({
      commissionReview: 'DONE', commissionReviewedBy: 'user-1', commissionReviewNotes: 'Komisi Sari dipotong lewat override',
    }));

    repo.findById.mockResolvedValue(returnRow({ status: 'POSTED', commissionReview: 'NOT_NEEDED' }));
    await expect(svc.markCommissionReviewed('ret1', { notes: 'abc' }, user)).rejects.toThrow(/tidak perlu/);
  });
});
