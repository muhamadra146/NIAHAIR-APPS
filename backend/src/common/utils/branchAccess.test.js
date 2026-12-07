'use strict';

// Isolasi cabang data operasional (keputusan owner 2026-12-07, Model B).

jest.mock('../../config/prisma', () => ({
  employeeBranch:   { findMany: jest.fn() },
  invoice:          { findUnique: jest.fn() },
  appointmentPhoto: { findUnique: jest.fn() },
}));

const prisma = require('../../config/prisma');
const ba = require('./branchAccess');

const user = (roleCode, employeeId = 'e1') => ({ id: 'u1', roleCode, employeeId });

beforeEach(() => {
  jest.clearAllMocks();
  // Default: karyawan anggota cabang A saja
  prisma.employeeBranch.findMany.mockResolvedValue([{ branchId: 'A' }]);
});

describe('seesAllBranches', () => {
  test('SUPER_ADMIN / OWNER / FINANCE melihat semua cabang', () => {
    expect(ba.seesAllBranches(user('SUPER_ADMIN'))).toBe(true);
    expect(ba.seesAllBranches(user('OWNER'))).toBe(true);
    expect(ba.seesAllBranches(user('FINANCE'))).toBe(true);
  });
  test('peran lain terkunci ke cabangnya', () => {
    for (const r of ['MANAGER', 'CASHIER', 'STAFF_OPERASIONAL', 'INVENTORY', 'OFFICE']) {
      expect(ba.seesAllBranches(user(r))).toBe(false);
    }
  });
});

describe('assertBranchAccess', () => {
  test('all-branch lolos tanpa query keanggotaan', async () => {
    await expect(ba.assertBranchAccess(user('FINANCE'), 'Z')).resolves.toBeUndefined();
    expect(prisma.employeeBranch.findMany).not.toHaveBeenCalled();
  });
  test('terkunci: record di cabang sendiri lolos', async () => {
    await expect(ba.assertBranchAccess(user('CASHIER'), 'A')).resolves.toBeUndefined();
  });
  test('terkunci: record di cabang lain → 403', async () => {
    await expect(ba.assertBranchAccess(user('CASHIER'), 'B')).rejects.toMatchObject({ statusCode: 403 });
  });
  test('record tanpa cabang → dilewati', async () => {
    await expect(ba.assertBranchAccess(user('CASHIER'), null)).resolves.toBeUndefined();
  });
  test('panggilan internal (user kosong) → dilewati', async () => {
    await expect(ba.assertBranchAccess(null, 'B')).resolves.toBeUndefined();
  });
  test('terkunci multi-cabang: salah satu cocok → lolos', async () => {
    prisma.employeeBranch.findMany.mockResolvedValue([{ branchId: 'A' }, { branchId: 'C' }]);
    await expect(ba.assertBranchAccess(user('MANAGER'), 'C')).resolves.toBeUndefined();
  });
});

describe('assertListBranchAccess', () => {
  test('all-branch tanpa branchId → lolos (semua cabang)', async () => {
    await expect(ba.assertListBranchAccess(user('OWNER'), undefined)).resolves.toBeUndefined();
  });
  test('terkunci tanpa branchId → 400 (wajib pilih cabang)', async () => {
    await expect(ba.assertListBranchAccess(user('CASHIER'), undefined)).rejects.toMatchObject({ statusCode: 400 });
  });
  test('terkunci minta cabang sendiri → lolos', async () => {
    await expect(ba.assertListBranchAccess(user('CASHIER'), 'A')).resolves.toBeUndefined();
  });
  test('terkunci minta cabang lain → 403', async () => {
    await expect(ba.assertListBranchAccess(user('CASHIER'), 'B')).rejects.toMatchObject({ statusCode: 403 });
  });
  test('tanpa user (internal/tes) → dilewati', async () => {
    await expect(ba.assertListBranchAccess(null, undefined)).resolves.toBeUndefined();
  });
});

describe('assertRecordBranch (lewat induk)', () => {
  const load = jest.fn();
  beforeEach(() => load.mockReset());

  test('all-branch → tidak memuat DB', async () => {
    await expect(ba.assertRecordBranch(user('FINANCE'), load, 'x')).resolves.toBeUndefined();
    expect(load).not.toHaveBeenCalled();
  });
  test('tanpa user → tidak memuat DB', async () => {
    await expect(ba.assertRecordBranch(null, load, 'x')).resolves.toBeUndefined();
    expect(load).not.toHaveBeenCalled();
  });
  test('id kosong → tidak memuat DB', async () => {
    await expect(ba.assertRecordBranch(user('CASHIER'), load, undefined)).resolves.toBeUndefined();
    expect(load).not.toHaveBeenCalled();
  });
  test('terkunci: induk di cabang sendiri → lolos', async () => {
    load.mockResolvedValue('A');
    await expect(ba.assertRecordBranch(user('CASHIER'), load, 'x')).resolves.toBeUndefined();
  });
  test('terkunci: induk di cabang lain → 403', async () => {
    load.mockResolvedValue('B');
    await expect(ba.assertRecordBranch(user('CASHIER'), load, 'x')).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe('requireRecordBranch (middleware)', () => {
  const run = (mw, req) => new Promise((resolve) => mw(req, {}, (err) => resolve(err)));

  test('all-branch → next() tanpa memuat record', async () => {
    const mw = ba.requireRecordBranch(ba.recordBranchLoader('invoice'));
    const err = await run(mw, { user: user('FINANCE'), params: { id: 'i1' } });
    expect(err).toBeUndefined();
    expect(prisma.invoice.findUnique).not.toHaveBeenCalled();
  });
  test('terkunci: record di cabang sendiri → next()', async () => {
    prisma.invoice.findUnique.mockResolvedValue({ branchId: 'A' });
    const mw = ba.requireRecordBranch(ba.recordBranchLoader('invoice'));
    const err = await run(mw, { user: user('CASHIER'), params: { id: 'i1' } });
    expect(err).toBeUndefined();
  });
  test('terkunci: record di cabang lain → 403', async () => {
    prisma.invoice.findUnique.mockResolvedValue({ branchId: 'B' });
    const mw = ba.requireRecordBranch(ba.recordBranchLoader('invoice'));
    const err = await run(mw, { user: user('CASHIER'), params: { id: 'i1' } });
    expect(err).toMatchObject({ statusCode: 403 });
  });
  test('record tidak ada → next() (handler yang balas 404)', async () => {
    prisma.invoice.findUnique.mockResolvedValue(null);
    const mw = ba.requireRecordBranch(ba.recordBranchLoader('invoice'));
    const err = await run(mw, { user: user('CASHIER'), params: { id: 'i1' } });
    expect(err).toBeUndefined();
  });
  test('param kustom (invoiceId)', async () => {
    prisma.invoice.findUnique.mockResolvedValue({ branchId: 'B' });
    const mw = ba.requireRecordBranch(ba.recordBranchLoader('invoice'), 'invoiceId');
    const err = await run(mw, { user: user('CASHIER'), params: { invoiceId: 'i1' } });
    expect(err).toMatchObject({ statusCode: 403 });
  });
  test('loader lewat induk (appointmentPhoto → appointment)', async () => {
    prisma.appointmentPhoto.findUnique.mockResolvedValue({ appointment: { branchId: 'B' } });
    const mw = ba.requireRecordBranch(ba.recordBranchLoader('appointmentPhoto', 'appointment'));
    const err = await run(mw, { user: user('CASHIER'), params: { id: 'p1' } });
    expect(err).toMatchObject({ statusCode: 403 });
  });
});
