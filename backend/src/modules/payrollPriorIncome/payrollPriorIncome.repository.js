// Gaji Sebelum Aplikasi (PAY-041)
const prisma = require("../../config/prisma");

const INCLUDE = {
  employee: { select: { id: true, name: true, employeeCode: true } },
  creator:  { select: { id: true, email: true, employee: { select: { name: true } } } },
};

const findAll = ({ year, employeeId }) =>
  prisma.payrollPriorIncome.findMany({
    where: {
      ...(year ? { taxPeriod: { startsWith: `${year}-` } } : {}),
      ...(employeeId ? { employeeId } : {}),
    },
    include: INCLUDE,
    orderBy: [{ employee: { name: "asc" } }, { taxPeriod: "asc" }],
  });

const findById = (id) => prisma.payrollPriorIncome.findUnique({ where: { id }, include: INCLUDE });

const findByEmployeePeriod = (employeeId, taxPeriod) =>
  prisma.payrollPriorIncome.findUnique({ where: { employeeId_taxPeriod: { employeeId, taxPeriod } } });

const findEmployeeById = (id) =>
  prisma.employee.findUnique({ where: { id }, select: { id: true, name: true, employeeCode: true } });

const findEmployeesForImport = () =>
  prisma.employee.findMany({ select: { id: true, name: true, employeeCode: true } });

/** Slip aplikasi di masa pajak yang sama (boleh hanya untuk pembayaran terpisah, mis. THR) */
const findPayrollsInPeriods = (pairs) =>
  pairs.length === 0 ? Promise.resolve([]) : prisma.payroll.findMany({
    where:  { OR: pairs.map(({ employeeId, taxPeriod }) => ({ employeeId, taxPeriod })) },
    select: { id: true, employeeId: true, taxPeriod: true, status: true, periodStart: true },
  });

/** PPh 21 tahunan (masa terakhir) yang sudah disetujui/dibayar → data tahun itu dikunci */
const findApprovedFinalPayrolls = (pairs) =>
  pairs.length === 0 ? Promise.resolve([]) : prisma.payroll.findMany({
    where: {
      taxMethod: "ANNUAL",
      status:    { in: ["APPROVED", "PAID"] },
      OR: pairs.map(({ employeeId, year }) => ({ employeeId, taxPeriod: { startsWith: `${year}-` } })),
    },
    select: { employeeId: true, taxPeriod: true },
  });

const findExistingPairs = (pairs) =>
  pairs.length === 0 ? Promise.resolve([]) : prisma.payrollPriorIncome.findMany({
    where:  { OR: pairs.map(({ employeeId, taxPeriod }) => ({ employeeId, taxPeriod })) },
    select: { employeeId: true, taxPeriod: true },
  });

const create = (data) => prisma.payrollPriorIncome.create({ data, include: INCLUDE });

const update = (id, data) => prisma.payrollPriorIncome.update({ where: { id }, data, include: INCLUDE });

const remove = (id) => prisma.payrollPriorIncome.delete({ where: { id } });

/** Impor: semua dalam SATU transaksi */
const createManyForImport = (list) =>
  prisma.$transaction(async (tx) => {
    const { count } = await tx.payrollPriorIncome.createMany({ data: list });
    return count;
  });

module.exports = {
  findAll, findById, findByEmployeePeriod, findEmployeeById, findEmployeesForImport,
  findPayrollsInPeriods, findApprovedFinalPayrolls, findExistingPairs,
  create, update, remove, createManyForImport,
};
