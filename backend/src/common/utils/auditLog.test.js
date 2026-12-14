'use strict';

jest.mock('../../config/prisma', () => ({ auditLog: { create: jest.fn() } }));
jest.mock('../../utils/logger', () => ({ error: jest.fn() }));

const prisma = require('../../config/prisma');
const logger = require('../../utils/logger');
const { writeAuditLog } = require('./auditLog');

beforeEach(() => jest.clearAllMocks());

test('mencatat aksi ke audit_logs', async () => {
  await writeAuditLog({
    userId: 'u1', module: 'invoice', action: 'DELETE', recordId: 'inv1',
    oldData: { invoiceNo: 'INV-1', grandTotal: '500000' }, ipAddress: '1.2.3.4',
  });
  expect(prisma.auditLog.create).toHaveBeenCalledWith({
    data: expect.objectContaining({
      userId: 'u1', module: 'invoice', action: 'DELETE', recordId: 'inv1',
      oldData: { invoiceNo: 'INV-1', grandTotal: '500000' }, ipAddress: '1.2.3.4',
    }),
  });
});

test('best-effort: kegagalan DB tidak melempar, dicatat ke log', async () => {
  prisma.auditLog.create.mockRejectedValueOnce(new Error('db down'));
  await expect(writeAuditLog({ module: 'payment', action: 'DELETE', recordId: 'p1' })).resolves.toBeUndefined();
  expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('gagal mencatat'));
});
