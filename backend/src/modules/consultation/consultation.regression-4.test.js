'use strict';

// Regresi (2026-11-26): nama tim di kepala formulir Catatan Klien selalu kosong karena hanya
// dibaca dari penugasan lama (TreatmentAssignment, tidak lagi diisi). Tim yang mengerjakan kini
// dicatat lewat Input Pekerjaan (TreatmentJobAssignment) — data catatan harus membawanya,
// tanpa nominal komisi.
jest.mock('../../config/prisma', () => ({
  clientConsultationNote: { findUnique: jest.fn(), findMany: jest.fn() },
  invoice:                { findMany: jest.fn() },
}));

const prisma = require('../../config/prisma');
const repo   = require('./consultation.repository');

const treatmentItemsSelect = (call) =>
  call.include.invoice.select.treatmentSessions.select.treatmentItems.select;

beforeEach(() => {
  jest.clearAllMocks();
  prisma.clientConsultationNote.findUnique.mockResolvedValue({ id: 'n1', customerId: 'c1', invoiceId: 'i1' });
  prisma.clientConsultationNote.findMany.mockResolvedValue([]);
  prisma.invoice.findMany.mockResolvedValue([]);
});

describe('Catatan Klien membawa nama tim dari Input Pekerjaan', () => {
  test.each([
    ['detail',     () => repo.findById('n1'),             () => prisma.clientConsultationNote.findUnique],
    ['per invoice', () => repo.findByInvoiceId('i1'),     () => prisma.clientConsultationNote.findUnique],
    ['daftar',     () => repo.findAll({ skip: 0, take: 10, where: {} }), () => prisma.clientConsultationNote.findMany],
  ])('%s: jobAssignments ikut dengan nama karyawan', async (_label, run, fn) => {
    await run();
    const { jobAssignments } = treatmentItemsSelect(fn().mock.calls[0][0]);
    expect(jobAssignments.where).toEqual({ employeeId: { not: null } });
    expect(jobAssignments.select.employee.select).toMatchObject({ name: true });
  });

  test('nominal komisi tidak ikut terkirim', async () => {
    await repo.findById('n1');
    const { jobAssignments } = treatmentItemsSelect(prisma.clientConsultationNote.findUnique.mock.calls[0][0]);
    expect(Object.keys(jobAssignments.select)).toEqual(['employee']);
    expect(jobAssignments.select).not.toHaveProperty('commissionAmount');
  });
});
