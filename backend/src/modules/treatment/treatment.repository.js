const prisma = require("../../config/prisma");

const INCLUDE = {
  customer: {
    select: { id: true, name: true, mobilePhone: true },
  },
  branch: {
    select: { id: true, name: true },
  },
  appointment: {
    select: { id: true, bookingNo: true, visitDate: true, status: true },
  },
  treatmentItems: {
    include: {
      item:        { select: { id: true, name: true, itemCode: true } },
      unit:        { select: { id: true, name: true } },
      assignments: {
        include: {
          employee: { select: { id: true, name: true, employeeCode: true } },
        },
      },
      // Siapa mengerjakan apa (Input Pekerjaan) — untuk Riwayat Treatment di detail pelanggan.
      // Hanya nama staf & nama pekerjaan; nominal komisi tidak ikut dikirim.
      jobAssignments: {
        where:  { employeeId: { not: null } },
        select: {
          id:            true,
          employee:      { select: { id: true, name: true } },
          commissionJob: { select: { id: true, name: true } },
        },
      },
    },
  },
};

const findAll = ({ skip, take, where }) =>
  prisma.treatmentSession.findMany({
    skip,
    take,
    where,
    orderBy: { createdAt: "desc" },
    include: INCLUDE,
  });

const count = (where) => prisma.treatmentSession.count({ where });

const findById = (id) =>
  prisma.treatmentSession.findUnique({ where: { id }, include: INCLUDE });

const findCustomerById = (id) =>
  prisma.customer.findUnique({ where: { id }, select: { id: true } });

const findBranchById = (id) =>
  prisma.branch.findUnique({ where: { id }, select: { id: true } });

const findAppointmentById = (id) =>
  prisma.appointment.findUnique({ where: { id }, select: { id: true, customerId: true } });

// Akses cabang karyawan (aturan sama dengan branch middleware)
const findEmployeeBranchAccess = (employeeId, branchId) =>
  prisma.employeeBranch.findFirst({ where: { employeeId, branchId, isActive: true }, select: { id: true } });

const create = (data) =>
  prisma.treatmentSession.create({ data, include: INCLUDE });

const update = (id, data) =>
  prisma.treatmentSession.update({ where: { id }, data, include: INCLUDE });

module.exports = {
  findAll,
  count,
  findById,
  findCustomerById,
  findBranchById,
  findAppointmentById,
  findEmployeeBranchAccess,
  create,
  update,
};
