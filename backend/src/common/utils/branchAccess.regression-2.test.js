'use strict';

// Regresi keputusan owner 2026-12-12: catatan klien & komplain TIDAK boleh dibaca lintas-cabang.
// Isolasi Model B diperluas ke modul consultation & complaint:
//   - daftar difilter cabang aktif (resolveListBranchId di controller),
//   - operasi by-id dicek lewat cabang record (requireRecordBranch di route).
// Peran terkunci-cabang (kasir/manager/office) hanya cabangnya; all-branch (owner/finance) bebas.

jest.mock('../../config/prisma', () => ({
  employeeBranch:         { findMany: jest.fn() },
  complaint:              { findUnique: jest.fn() },
  clientConsultationNote: { findUnique: jest.fn() },
  invoice:                { findUnique: jest.fn() },
}));
jest.mock('../../modules/complaint/complaint.service', () => ({
  getAll:   jest.fn().mockResolvedValue({}),
  getStats: jest.fn().mockResolvedValue({}),
}));
jest.mock('../../modules/consultation/consultation.service', () => ({
  listNotes:              jest.fn().mockResolvedValue({}),
  getUnfilledInvoiceList: jest.fn().mockResolvedValue({}),
  getStatsData:           jest.fn().mockResolvedValue({}),
}));

const prisma        = require('../../config/prisma');
const ba            = require('./branchAccess');
const complaintSvc  = require('../../modules/complaint/complaint.service');
const consultSvc    = require('../../modules/consultation/consultation.service');
const complaintCtrl = require('../../modules/complaint/complaint.controller');
const consultCtrl   = require('../../modules/consultation/consultation.controller');

const user  = (roleCode) => ({ id: 'u1', roleCode, employeeId: 'e1' });
const mkReq = ({ role = 'CASHIER', query = {}, params = {}, header } = {}) => ({
  user: user(role), query, params, headers: header ? { 'x-branch-id': header } : {},
});
const res  = { status: () => res, json: () => res };
const call = (ctrl, req) => new Promise((resolve) => {
  Promise.resolve(ctrl(req, res, (err) => resolve(err))).then(() => resolve(undefined));
});
const runMw = (mw, req) => new Promise((resolve) => { mw(req, res, (err) => resolve(err)); });

beforeEach(() => {
  jest.clearAllMocks();
  prisma.employeeBranch.findMany.mockResolvedValue([{ branchId: 'A' }]); // anggota cabang A saja
});

describe('daftar catatan klien & komplain difilter cabang aktif', () => {
  const cases = [
    ['GET /complaints',                             complaintCtrl.getAllController,            () => complaintSvc.getAll],
    ['GET /complaints/stats',                       complaintCtrl.getStatsController,          () => complaintSvc.getStats],
    ['GET /consultation-notes',                     consultCtrl.getAllController,              () => consultSvc.listNotes],
    ['GET /consultation-notes/unfilled-invoices',   consultCtrl.getUnfilledInvoicesController, () => consultSvc.getUnfilledInvoiceList],
    ['GET /consultation-notes/stats',               consultCtrl.getStatsController,            () => consultSvc.getStatsData],
  ];

  test.each(cases)('%s → kasir cabang aktif A: lolos & difilter A', async (_label, ctrl, svc) => {
    const err = await call(ctrl, mkReq({ header: 'A' }));
    expect(err).toBeUndefined();
    // argumen pertama = filter; sebagian controller juga meneruskan req.user sebagai argumen kedua
    expect(svc().mock.calls[0][0]).toEqual(expect.objectContaining({ branchId: 'A' }));
  });

  test.each(cases)('%s → cabang aktif bukan keanggotaan ditolak 403', async (_label, ctrl, svc) => {
    const err = await call(ctrl, mkReq({ header: 'B' }));
    expect(err).toMatchObject({ statusCode: 403 });
    expect(svc()).not.toHaveBeenCalled();
  });

  test.each(cases)('%s → OWNER tanpa ?branchId tetap semua cabang', async (_label, ctrl, svc) => {
    const err = await call(ctrl, mkReq({ role: 'OWNER', header: 'A' }));
    expect(err).toBeUndefined();
    expect(svc().mock.calls[0][0].branchId).toBeUndefined();
  });
});

describe('operasi by-id dicek lewat cabang record (requireRecordBranch)', () => {
  test('GET /complaints/:id — komplain cabang lain → 403', async () => {
    prisma.complaint.findUnique.mockResolvedValue({ branchId: 'B' });
    const guard = ba.requireRecordBranch(ba.recordBranchLoader('complaint'));
    const err = await runMw(guard, mkReq({ params: { id: 'k1' }, header: 'A' }));
    expect(err).toMatchObject({ statusCode: 403 });
  });

  test('GET /complaints/:id — komplain cabang sendiri → lolos', async () => {
    prisma.complaint.findUnique.mockResolvedValue({ branchId: 'A' });
    const guard = ba.requireRecordBranch(ba.recordBranchLoader('complaint'));
    const err = await runMw(guard, mkReq({ params: { id: 'k1' }, header: 'A' }));
    expect(err).toBeUndefined();
  });

  test('GET /consultation-notes/:id — catatan cabang lain → 403', async () => {
    prisma.clientConsultationNote.findUnique.mockResolvedValue({ branchId: 'B' });
    const guard = ba.requireRecordBranch(ba.recordBranchLoader('clientConsultationNote'));
    const err = await runMw(guard, mkReq({ params: { id: 'n1' }, header: 'A' }));
    expect(err).toMatchObject({ statusCode: 403 });
  });

  test('GET /consultation-notes/invoice/:invoiceId — invoice cabang lain → 403', async () => {
    prisma.invoice.findUnique.mockResolvedValue({ branchId: 'B' });
    const guard = ba.requireRecordBranch(ba.recordBranchLoader('invoice'), 'invoiceId');
    const err = await runMw(guard, mkReq({ params: { invoiceId: 'i1' }, header: 'A' }));
    expect(err).toMatchObject({ statusCode: 403 });
  });

  test('all-branch (OWNER) by-id → tidak dibatasi cabang', async () => {
    prisma.complaint.findUnique.mockResolvedValue({ branchId: 'B' });
    const guard = ba.requireRecordBranch(ba.recordBranchLoader('complaint'));
    const err = await runMw(guard, mkReq({ role: 'OWNER', params: { id: 'k1' }, header: 'A' }));
    expect(err).toBeUndefined();
  });
});
