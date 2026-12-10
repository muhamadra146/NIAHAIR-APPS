'use strict';

// Regresi ADR-104 (2026-12-09): peran terkunci-cabang (kasir, manager, staff) gagal 400
// "Pilih cabang terlebih dahulu" di detail booking, buat invoice dari booking, Booking Harian,
// pasang DP, detail pelanggan, dashboard & komplain. Frontend mengirim cabang aktif lewat
// header X-Branch-Id, sedangkan guard daftar hanya membaca ?branchId. Cabang aktif kini dipakai
// bila ?branchId kosong — tetap wajib cabang keanggotaan (Model B).

jest.mock('../../config/prisma', () => ({
  employeeBranch: { findMany: jest.fn() },
  appointment:    { findUnique: jest.fn() },
  invoice:        { findUnique: jest.fn() },
  deposit:        { findUnique: jest.fn() },
}));
jest.mock('../../modules/invoice/invoice.service', () => ({
  listInvoices:             jest.fn().mockResolvedValue({}),
  getDailyAssignment:       jest.fn().mockResolvedValue({}),
  getJobAssignmentInvoices: jest.fn().mockResolvedValue([]),
}));
jest.mock('../../modules/commission/commission.service', () => ({ generateCommission: jest.fn() }));
jest.mock('../../modules/appointment/appointment.service', () => ({
  listAppointments: jest.fn().mockResolvedValue({}),
}));
jest.mock('../../modules/deposit/deposit.service', () => ({
  listDeposits:      jest.fn().mockResolvedValue({}),
  getDepositSummary: jest.fn().mockResolvedValue({}),
}));
jest.mock('../../modules/deposit/deposit.opening.service', () => ({}));
jest.mock('../../modules/depositPayment/depositPayment.service', () => ({
  listDepositPayments:      jest.fn().mockResolvedValue({}),
  getDepositPaymentSummary: jest.fn().mockResolvedValue({}),
}));
jest.mock('../../modules/payment/payment.service', () => ({
  listPayments:      jest.fn().mockResolvedValue({}),
  getPaymentSummary: jest.fn().mockResolvedValue({}),
}));

const prisma         = require('../../config/prisma');
const ba             = require('./branchAccess');
const invoiceSvc     = require('../../modules/invoice/invoice.service');
const apptSvc        = require('../../modules/appointment/appointment.service');
const depositSvc     = require('../../modules/deposit/deposit.service');
const depPaySvc      = require('../../modules/depositPayment/depositPayment.service');
const paymentSvc     = require('../../modules/payment/payment.service');
const invoiceCtrl    = require('../../modules/invoice/invoice.controller');
const apptCtrl       = require('../../modules/appointment/appointment.controller');
const depositCtrl    = require('../../modules/deposit/deposit.controller');
const depPayCtrl     = require('../../modules/depositPayment/depositPayment.controller');
const paymentCtrl    = require('../../modules/payment/payment.controller');

const user = (roleCode) => ({ id: 'u1', roleCode, employeeId: 'e1' });
const mkReq = ({ role = 'CASHIER', query = {}, params = {}, header } = {}) => ({
  user: user(role), query, params, headers: header ? { 'x-branch-id': header } : {},
});
const res = { status: () => res, json: () => res };
const call = (ctrl, req) => new Promise((resolve) => {
  Promise.resolve(ctrl(req, res, (err) => resolve(err))).then(() => resolve(undefined));
});

beforeEach(() => {
  jest.clearAllMocks();
  prisma.employeeBranch.findMany.mockResolvedValue([{ branchId: 'A' }]); // anggota cabang A saja
});

describe('resolveListBranchId', () => {
  test('terkunci tanpa ?branchId → pakai cabang aktif (header)', async () => {
    await expect(ba.resolveListBranchId(mkReq({ header: 'A' }))).resolves.toBe('A');
  });
  test('terkunci: ?branchId menang atas header', async () => {
    prisma.employeeBranch.findMany.mockResolvedValue([{ branchId: 'A' }, { branchId: 'C' }]);
    await expect(ba.resolveListBranchId(mkReq({ query: { branchId: 'C' }, header: 'A' }))).resolves.toBe('C');
  });
  test('terkunci: cabang aktif bukan keanggotaan → 403', async () => {
    await expect(ba.resolveListBranchId(mkReq({ header: 'B' }))).rejects.toMatchObject({ statusCode: 403 });
  });
  test('terkunci: tanpa ?branchId & tanpa header → 400', async () => {
    await expect(ba.resolveListBranchId(mkReq())).rejects.toMatchObject({ statusCode: 400 });
  });
  test('all-branch: header diabaikan, kosong = semua cabang', async () => {
    await expect(ba.resolveListBranchId(mkReq({ role: 'OWNER', header: 'A' }))).resolves.toBeUndefined();
    expect(prisma.employeeBranch.findMany).not.toHaveBeenCalled();
  });
  test('all-branch: ?branchId dipakai apa adanya', async () => {
    await expect(ba.resolveListBranchId(mkReq({ role: 'FINANCE', query: { branchId: 'B' } }))).resolves.toBe('B');
  });
});

describe('daftar per-cabang: kasir tanpa ?branchId memakai cabang aktif', () => {
  const cases = [
    ['GET /invoices?appointmentId (detail booking)', invoiceCtrl.getAllController,
      { appointmentId: 'ap1' }, () => invoiceSvc.listInvoices],
    ['GET /invoices/daily-assignment', invoiceCtrl.dailyAssignmentController,
      { date: '2026-12-09' }, () => invoiceSvc.getDailyAssignment],
    ['GET /invoices/job-assignments', invoiceCtrl.jobAssignmentsController,
      { startDate: '2026-12-09' }, () => invoiceSvc.getJobAssignmentInvoices],
    ['GET /appointments?startDate (dashboard)', apptCtrl.getAllController,
      { startDate: '2026-12-09', endDate: '2026-12-09' }, () => apptSvc.listAppointments],
    ['GET /deposits?customerId (pasang DP)', depositCtrl.getAllController,
      { customerId: 'c1' }, () => depositSvc.listDeposits],
    ['GET /deposits/summary', depositCtrl.summaryController,
      {}, () => depositSvc.getDepositSummary],
    ['GET /deposit-payments', depPayCtrl.getAllController,
      {}, () => depPaySvc.listDepositPayments],
    ['GET /deposit-payments/summary', depPayCtrl.summaryController,
      {}, () => depPaySvc.getDepositPaymentSummary],
    ['GET /payments', paymentCtrl.getAllController,
      {}, () => paymentSvc.listPayments],
    ['GET /payments/summary', paymentCtrl.summaryController,
      {}, () => paymentSvc.getPaymentSummary],
  ];

  test.each(cases)('%s → lolos & difilter cabang aktif', async (_label, ctrl, query, svc) => {
    const err = await call(ctrl, mkReq({ query, header: 'A' }));
    expect(err).toBeUndefined();
    expect(svc()).toHaveBeenCalledWith(expect.objectContaining({ branchId: 'A' }));
  });

  test.each(cases)('%s → cabang aktif bukan keanggotaan ditolak 403', async (_label, ctrl, query, svc) => {
    const err = await call(ctrl, mkReq({ query, header: 'B' }));
    expect(err).toMatchObject({ statusCode: 403 });
    expect(svc()).not.toHaveBeenCalled();
  });

  test.each(cases)('%s → OWNER tanpa ?branchId tetap semua cabang', async (_label, ctrl, query, svc) => {
    const err = await call(ctrl, mkReq({ role: 'OWNER', query, header: 'A' }));
    expect(err).toBeUndefined();
    const arg = svc().mock.calls[0][0];
    expect(arg.branchId).toBeUndefined();
  });
});

describe('daftar bersarang tetap dicek lewat record induk', () => {
  test('GET /appointments/:appointmentId/deposits — booking cabang lain → 403', async () => {
    prisma.appointment.findUnique.mockResolvedValue({ branchId: 'B' });
    const err = await call(depositCtrl.getAllController, mkReq({ params: { appointmentId: 'ap1' }, header: 'A' }));
    expect(err).toMatchObject({ statusCode: 403 });
  });
  test('GET /invoices/:invoiceId/payments — invoice cabang sendiri → lolos', async () => {
    prisma.invoice.findUnique.mockResolvedValue({ branchId: 'A' });
    const err = await call(paymentCtrl.getAllController, mkReq({ params: { invoiceId: 'i1' }, header: 'A' }));
    expect(err).toBeUndefined();
    expect(paymentSvc.listPayments).toHaveBeenCalledWith(expect.objectContaining({ invoiceId: 'i1' }));
  });
});
