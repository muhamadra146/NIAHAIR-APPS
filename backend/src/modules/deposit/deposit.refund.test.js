'use strict';

// FIN-040: refund / batal DP dikirim ke Accurate seperti cara manual tim
// (Retur Penjualan dari Faktur Uang Muka + Penerimaan minus). Keputusan owner 2026-11-16.

jest.mock('./deposit.repository');
jest.mock('../syncQueue/syncQueue.service', () => ({ createSyncJob: jest.fn() }));
jest.mock('./deposit.sync.service', () => ({ updateDepositInAccurate: jest.fn(), deleteDepositFromAccurate: jest.fn() }));
jest.mock('../branch/branch.repository', () => ({ getAccurateBranchId: jest.fn().mockResolvedValue(50) }));
jest.mock('../accurate/accurate.document', () => ({ requestWithRetry: jest.fn(), deleteAccurateDocument: jest.fn() }));
jest.mock('../../config/prisma', () => ({}));

const repo = require('./deposit.repository');
const { deleteDepositFromAccurate } = require('./deposit.sync.service');
const { requestWithRetry, deleteAccurateDocument } = require('../accurate/accurate.document');
const { refundDeposit, cancelDeposit } = require('./deposit.service');
const { pushDepositRefundToAccurate, buildReturnPayload, buildRefundReceiptPayload } = require('./deposit.refund.sync.service');

const BCA = { id: 'pm-bca', name: 'BCA Transfer', isActive: true, cashAccount: { accurateAccountId: 550 } };
const dep = (o = {}) => ({
  id: 'd1', customerId: 'c1', branchId: 'b1', amount: '1000000', status: 'PAID',
  invoiceDeposits: [], customer: { customerNo: 'C.05051' },
  accurateDepositId: 61701, accurateDepositNumber: 'SID.2026.11.00007',
  accurateReturnId: null, accurateRefundReceiptId: null, ...o,
});
const ok = (id, number) => ({ s: true, r: { id, number } });

beforeEach(() => {
  jest.clearAllMocks();
  repo.findPaymentsForRefund.mockResolvedValue([{ id: 'p1', paymentMethodId: 'pm-bca', accurateReceiptId: 49750 }]);
  repo.findPaymentMethodForRefund.mockResolvedValue(BCA);
  repo.updateStatus.mockImplementation((id, status, extra) => Promise.resolve({ ...dep(), status, ...extra }));
});

describe('payload Accurate', () => {
  test('retur = INVOICE_DP ke faktur DP, sebesar DP belum terpakai', () => {
    const p = buildReturnPayload({ deposit: dep(), returnAmount: '600000', description: 'x', transDate: '16/11/2026', accurateBranchId: 50 });
    expect(p).toMatchObject({ customerNo: 'C.05051', returnType: 'INVOICE_DP', invoiceId: 61701, returnDownPayment: 600000, branchId: 50 });
  });

  test('penerimaan minus = uang keluar dari bank yang dipilih', () => {
    const p = buildRefundReceiptPayload({ deposit: dep(), refundAmount: '600000', bankId: 550, description: 'x', transDate: '16/11/2026' });
    expect(p).toMatchObject({ bankId: 550, paymentMethod: 'CASH_OTHER', chequeAmount: -600000, totalPayment: -600000, detailInvoice: [{ invoiceId: 61701, paymentAmount: -600000 }] });
  });
});

describe('refundDeposit', () => {
  test('sebagian terpakai: retur sisa DP, penerimaan minus sisa uang, lalu status REFUNDED', async () => {
    repo.findById.mockResolvedValue(dep({ status: 'PARTIAL_USED', invoiceDeposits: [{ amountApplied: '400000' }] }));
    repo.sumPaid.mockResolvedValue('1000000');
    requestWithRetry.mockResolvedValueOnce(ok(2450, 'SRT.2026.11.00001')).mockResolvedValueOnce(ok(49800, '1109.2026.11.00021'));

    await refundDeposit('d1', { reason: 'Klien pindah kota', paymentMethodId: 'pm-bca' });

    const [retEp, retOpt] = requestWithRetry.mock.calls[0];
    const [rcpEp, rcpOpt] = requestWithRetry.mock.calls[1];
    expect(retEp).toBe('/sales-return/save.do');
    expect(retOpt.body.returnDownPayment).toBe(600000);
    expect(retOpt.body.description).toBe('Klien pindah kota');
    expect(rcpOpt.body.description).toBe('Klien pindah kota');
    expect(rcpEp).toBe('/sales-receipt/save.do');
    expect(rcpOpt.body.totalPayment).toBe(-600000);
    expect(rcpOpt.body.bankId).toBe(550);
    expect(repo.saveRefundReturn).toHaveBeenCalledWith('d1', { accurateReturnId: 2450, accurateReturnNumber: 'SRT.2026.11.00001' });
    expect(repo.saveRefundReceipt).toHaveBeenCalledWith('d1', { accurateRefundReceiptId: 49800, accurateRefundReceiptNumber: '1109.2026.11.00021' });
    const [, status, extra] = repo.updateStatus.mock.calls[0];
    expect(status).toBe('REFUNDED');
    expect(Number(extra.refundedAmount)).toBe(600000);
    expect(extra).toMatchObject({ refundReason: 'Klien pindah kota', refundPaymentMethodId: 'pm-bca' });
  });

  test('Accurate menolak retur → status tidak berubah', async () => {
    repo.findById.mockResolvedValue(dep());
    repo.sumPaid.mockResolvedValue('1000000');
    requestWithRetry.mockResolvedValueOnce({ s: false, d: ['Faktur sudah ditutup'] });

    await expect(refundDeposit('d1', { reason: 'x', paymentMethodId: 'pm-bca' }))
      .rejects.toMatchObject({ statusCode: 422, message: expect.stringContaining('Faktur sudah ditutup') });
    expect(repo.updateStatus).not.toHaveBeenCalled();
  });

  test('penerimaan minus ditolak → retur yang baru dibuat dihapus lagi, status tidak berubah', async () => {
    repo.findById.mockResolvedValue(dep());
    repo.sumPaid.mockResolvedValue('1000000');
    requestWithRetry.mockResolvedValueOnce(ok(2450, 'SRT.1')).mockResolvedValueOnce({ s: false, d: 'Saldo kurang' });
    deleteAccurateDocument.mockResolvedValue({ deleted: true });

    await expect(refundDeposit('d1', { reason: 'x', paymentMethodId: 'pm-bca' })).rejects.toMatchObject({ statusCode: 422 });
    expect(deleteAccurateDocument).toHaveBeenCalledWith(expect.objectContaining({ resource: 'sales-return', id: 2450 }));
    expect(repo.saveRefundReturn).toHaveBeenLastCalledWith('d1', { accurateReturnId: null, accurateReturnNumber: null });
    expect(repo.updateStatus).not.toHaveBeenCalled();
  });

  test('percobaan ulang: retur yang sudah tercatat tidak dibuat dua kali', async () => {
    repo.findById.mockResolvedValue(dep({ accurateReturnId: 2450, accurateReturnNumber: 'SRT.1' }));
    repo.sumPaid.mockResolvedValue('1000000');
    requestWithRetry.mockResolvedValueOnce(ok(49800, '1109.X'));

    await refundDeposit('d1', { reason: 'x', paymentMethodId: 'pm-bca' });
    expect(requestWithRetry).toHaveBeenCalledTimes(1);
    expect(requestWithRetry.mock.calls[0][0]).toBe('/sales-receipt/save.do');
  });

  test('tanpa cara pengembalian → 422', async () => {
    repo.findById.mockResolvedValue(dep());
    repo.sumPaid.mockResolvedValue('1000000');
    await expect(refundDeposit('d1', { reason: 'x' })).rejects.toMatchObject({ statusCode: 422 });
    expect(requestWithRetry).not.toHaveBeenCalled();
  });

  test('metode tanpa akun kas Accurate → 422', async () => {
    repo.findById.mockResolvedValue(dep());
    repo.sumPaid.mockResolvedValue('1000000');
    repo.findPaymentMethodForRefund.mockResolvedValue({ ...BCA, cashAccount: null });
    await expect(refundDeposit('d1', { reason: 'x', paymentMethodId: 'pm-bca' })).rejects.toMatchObject({ statusCode: 422 });
    expect(requestWithRetry).not.toHaveBeenCalled();
  });

  test('pembayaran DP belum terkirim ke Accurate → 422, tidak ada yang dikirim', async () => {
    repo.findById.mockResolvedValue(dep());
    repo.sumPaid.mockResolvedValue('1000000');
    repo.findPaymentsForRefund.mockResolvedValue([{ id: 'p1', accurateReceiptId: null }]);
    await expect(refundDeposit('d1', { reason: 'x', paymentMethodId: 'pm-bca' }))
      .rejects.toMatchObject({ statusCode: 422, message: expect.stringContaining('belum terkirim') });
    expect(requestWithRetry).not.toHaveBeenCalled();
  });
});

describe('cancelDeposit', () => {
  test('sudah dibayar: retur seluruh DP + penerimaan minus sebesar uang dibayar', async () => {
    repo.findById.mockResolvedValue(dep());
    repo.sumPaid.mockResolvedValue('1000000');
    requestWithRetry.mockResolvedValueOnce(ok(1, 'SRT')).mockResolvedValueOnce(ok(2, 'RCP'));

    await cancelDeposit('d1', { reason: 'Batal booking', paymentMethodId: 'pm-bca' });
    expect(requestWithRetry.mock.calls[0][1].body.returnDownPayment).toBe(1000000);
    expect(requestWithRetry.mock.calls[1][1].body.totalPayment).toBe(-1000000);
    expect(repo.updateStatus.mock.calls[0][1]).toBe('CANCELLED');
  });

  test('belum dibayar: faktur DP dihapus di Accurate, lalu status CANCELLED', async () => {
    repo.findById.mockResolvedValue(dep({ status: 'UNPAID' }));
    repo.sumPaid.mockResolvedValue(0);

    await cancelDeposit('d1', { reason: 'Tidak jadi' });
    expect(deleteDepositFromAccurate).toHaveBeenCalledWith(61701);
    expect(requestWithRetry).not.toHaveBeenCalled();
    expect(repo.updateStatus).toHaveBeenCalledWith('d1', 'CANCELLED', {
      refundReason: 'Tidak jadi', accurateDepositId: null, accurateDepositNumber: null,
    });
  });

  test('belum dibayar & hapus di Accurate gagal → status tidak berubah', async () => {
    repo.findById.mockResolvedValue(dep({ status: 'UNPAID' }));
    repo.sumPaid.mockResolvedValue(0);
    deleteDepositFromAccurate.mockRejectedValue(Object.assign(new Error('ditolak'), { statusCode: 422 }));

    await expect(cancelDeposit('d1', { reason: 'x' })).rejects.toMatchObject({ statusCode: 422 });
    expect(repo.updateStatus).not.toHaveBeenCalled();
  });
});

test('pushDepositRefundToAccurate: tanpa uang dikembalikan → hanya retur', async () => {
  requestWithRetry.mockResolvedValueOnce(ok(1, 'SRT'));
  await pushDepositRefundToAccurate({ deposit: dep(), returnAmount: '100000', refundAmount: '0', bankId: null, reason: 'x' });
  expect(requestWithRetry).toHaveBeenCalledTimes(1);
});
