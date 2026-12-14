'use strict';

// Regression: G1-08 — pembayaran invoice melebihi sisa tagihan diterima (lebih bayar tercatat).
// Keputusan owner: tolak 422; uang kembalian ditangani kasir, tidak dicatat.
// Found by /qa on 2026-10-15

// FIN-042: penjaga retur penjualan — invoice di test ini tidak punya retur
jest.mock("../salesReturn/salesReturn.guard", () => ({
  assertNoActiveReturn: jest.fn().mockResolvedValue(undefined),
  hasActiveReturn:      jest.fn().mockResolvedValue(false),
  assertNoReturnHistory: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('./payment.repository', () => ({
  findPaymentById:       jest.fn(),
  findLastNumber:        jest.fn().mockResolvedValue(null),
  findInvoiceForPayment: jest.fn(),
  findPaymentMethodById: jest.fn(),
  createWithTransaction: jest.fn(),
}));
jest.mock('../invoice/invoice.workflow', () => ({ handleInvoicePaid: jest.fn() }));
jest.mock('../syncQueue/syncQueue.service', () => ({ createSyncJob: jest.fn() }));
jest.mock('./payment.sync.service', () => ({ deletePaymentFromAccurate: jest.fn() }));
jest.mock('../../config/prisma', () => ({}));

const repo = require('./payment.repository');
const { createPayment } = require('./payment.service');

beforeEach(() => {
  jest.clearAllMocks();
  // Sisa tagihan = 300.000 − 100.000 (deposit) − 50.000 (sudah bayar) = 150.000
  repo.findInvoiceForPayment.mockResolvedValue({
    id: 'inv1', status: 'PARTIAL', branchId: 'b1',
    grandTotal: '300000', totalDeposit: '100000', paidAmount: '50000', outstandingAmount: '150000',
  });
  repo.findPaymentMethodById.mockResolvedValue({ id: 'pm1', isActive: true });
  repo.createWithTransaction.mockResolvedValue({ payment: { id: 'pay1' }, newStatus: 'PARTIAL' });
});

const pay = (amount) => createPayment({ invoiceId: 'inv1', paymentMethodId: 'pm1', amount, branchId: 'b1' }, 'u1');

test('melebihi sisa tagihan → 422 dengan nominal sisa', async () => {
  await expect(pay(150001)).rejects.toMatchObject({
    statusCode: 422,
    message:    'Pembayaran melebihi sisa tagihan (Rp 150.000)',
  });
  expect(repo.createWithTransaction).not.toHaveBeenCalled();
});

test('tepat sebesar sisa tagihan → diterima & invoice PAID', async () => {
  const { handleInvoicePaid } = require('../invoice/invoice.workflow');
  repo.createWithTransaction.mockResolvedValue({ payment: { id: 'pay1' }, newStatus: 'PAID' });
  await pay(150000);
  // pre-check lolos (pas sisa) → transaksi dipanggil dgn amount; status PAID (dari transaksi) memicu handleInvoicePaid
  expect(repo.createWithTransaction).toHaveBeenCalledWith(expect.objectContaining({ amount: 150000 }));
  expect(handleInvoicePaid).toHaveBeenCalledWith('inv1', 'u1');
});
