'use strict';

// Permintaan owner 2026-12-09: penanda "Belum tersync" di detail invoice bila invoice atau
// pembayarannya belum berhasil masuk Accurate (mis. INV-20261209-0001 tertahan PPN master item).

jest.mock("../salesReturn/salesReturn.guard", () => ({
  assertNoActiveReturn:  jest.fn().mockResolvedValue(undefined),
  hasActiveReturn:       jest.fn().mockResolvedValue(false),
  assertNoReturnHistory: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('./invoice.repository', () => ({ findById: jest.fn() }));
jest.mock('../syncQueue/syncQueue.service', () => ({ createSyncJob: jest.fn(), getLatestSyncJobs: jest.fn() }));
jest.mock('../inventory/inventory.service', () => ({
  generateSaleMovement: jest.fn(), reverseInvoiceSaleMovements: jest.fn(), reverseInvoiceServiceMovements: jest.fn(),
}));
jest.mock('../accurate/accurate.client', () => ({ accurateRequest: jest.fn() }));
jest.mock('./invoice.workflow', () => ({ handleInvoicePaid: jest.fn() }));
jest.mock('../membership/membership.service', () => ({ getActiveMembership: jest.fn() }));
jest.mock('../membership/membership.repository', () => ({ findById: jest.fn() }));
jest.mock('../consultation/consultation.repository', () => ({ findByInvoiceId: jest.fn(), buildFirstInvoiceMap: jest.fn() }));
jest.mock('../treatment/treatmentJobAssignment.repository', () => ({ upsertMany: jest.fn() }));
jest.mock('../../config/prisma', () => ({}));

const repo = require('./invoice.repository');
const { getLatestSyncJobs } = require('../syncQueue/syncQueue.service');
const { getInvoiceDetail } = require('./invoice.service');

const PPN_ERR = 'PPN belum diatur di master item Accurate: 101302 WESTERN FULL COLOR 1.';
const inv = (over = {}) => ({
  id: 'inv1', invoiceNo: 'INV-20261209-0001', status: 'UNPAID', accurateInvoiceId: null,
  items: [], payments: [{ id: 'p1' }], ...over,
});
// jobs: { INVOICE: [...], PAYMENT: [...] }
const withJobs = (jobs) => getLatestSyncJobs.mockImplementation(async (entityType) => jobs[entityType] ?? []);
const job = (entityId, status, errorMessage = null) => ({ entityId, status, errorMessage });

beforeEach(() => jest.clearAllMocks());

describe('getInvoiceDetail → accurateSync', () => {
  test('invoice & pembayaran SUCCESS → tersync', async () => {
    repo.findById.mockResolvedValue(inv({ accurateInvoiceId: 77 }));
    withJobs({ INVOICE: [job('inv1', 'SUCCESS')], PAYMENT: [job('p1', 'SUCCESS')] });
    const r = await getInvoiceDetail('inv1');
    expect(r.accurateSync).toEqual({ synced: true, status: 'SUCCESS', message: null });
    expect(getLatestSyncJobs).toHaveBeenCalledWith('INVOICE', ['inv1']);
    expect(getLatestSyncJobs).toHaveBeenCalledWith('PAYMENT', ['p1']);
  });

  test('invoice FAILED (PPN master item) → belum tersync + alasan', async () => {
    repo.findById.mockResolvedValue(inv());
    withJobs({ INVOICE: [job('inv1', 'FAILED', PPN_ERR)] });
    const r = await getInvoiceDetail('inv1');
    expect(r.accurateSync).toEqual({ synced: false, status: 'FAILED', message: `Invoice: ${PPN_ERR}` });
  });

  test.each(['PENDING', 'PROCESSING'])('invoice %s → belum tersync, menunggu', async (status) => {
    repo.findById.mockResolvedValue(inv());
    withJobs({ INVOICE: [job('inv1', status)] });
    const r = await getInvoiceDetail('inv1');
    expect(r.accurateSync).toEqual({ synced: false, status: 'PENDING', message: null });
  });

  test('invoice tersync tapi pembayaran gagal → belum tersync', async () => {
    repo.findById.mockResolvedValue(inv({ accurateInvoiceId: 77 }));
    withJobs({ INVOICE: [job('inv1', 'SUCCESS')], PAYMENT: [job('p1', 'FAILED', 'Invoice not synced to Accurate yet')] });
    const r = await getInvoiceDetail('inv1');
    expect(r.accurateSync).toEqual({ synced: false, status: 'FAILED', message: 'Pembayaran: Invoice not synced to Accurate yet' });
  });

  test('gagal & menunggu sekaligus → status FAILED, alasan dari yang gagal', async () => {
    repo.findById.mockResolvedValue(inv({ payments: [{ id: 'p1' }, { id: 'p2' }] }));
    withJobs({ INVOICE: [job('inv1', 'FAILED', PPN_ERR)], PAYMENT: [job('p1', 'PENDING'), job('p2', 'FAILED', 'Invoice not synced to Accurate yet')] });
    const r = await getInvoiceDetail('inv1');
    expect(r.accurateSync.status).toBe('FAILED');
    expect(r.accurateSync.message).toBe(`Invoice: ${PPN_ERR}\nPembayaran: Invoice not synced to Accurate yet`);
  });

  test('tanpa job & belum punya faktur Accurate → belum tersync (tidak ada antrean)', async () => {
    repo.findById.mockResolvedValue(inv({ payments: [] }));
    withJobs({});
    const r = await getInvoiceDetail('inv1');
    expect(r.accurateSync).toMatchObject({ synced: false, status: 'FAILED' });
    expect(r.accurateSync.message).toMatch(/antrean/i);
  });

  test.each([
    ['dibatalkan', { status: 'CANCELLED' }],
    ['sudah punya faktur Accurate (data lama)', { accurateInvoiceId: 55 }],
  ])('tanpa job, %s → tersync', async (_l, over) => {
    repo.findById.mockResolvedValue(inv({ payments: [], ...over }));
    withJobs({});
    const r = await getInvoiceDetail('inv1');
    expect(r.accurateSync.synced).toBe(true);
  });

  test('invoice tidak ditemukan → 404', async () => {
    repo.findById.mockResolvedValue(null);
    await expect(getInvoiceDetail('x')).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('GET /invoices/:id menyertakan accurateSync', () => {
  test('respons detail berisi status sync', async () => {
    const ctrl = require('./invoice.controller');
    repo.findById.mockResolvedValue(inv());
    withJobs({ INVOICE: [job('inv1', 'FAILED', PPN_ERR)] });
    const res = { status: jest.fn(() => res), json: jest.fn() };
    const next = jest.fn();
    await ctrl.getByIdController({ params: { id: 'inv1' }, user: { roleCode: 'CASHIER' } }, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.json.mock.calls[0][0].data.accurateSync).toMatchObject({ synced: false, status: 'FAILED' });
  });
});
