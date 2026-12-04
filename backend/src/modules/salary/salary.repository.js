const prisma = require("../../config/prisma");

const findByEmployee = (employeeId) =>
  prisma.employeeSalarySettings.findMany({
    where: { employeeId },
    orderBy: { effectiveDate: "desc" },
  });

const findActiveByEmployee = (employeeId) =>
  prisma.employeeSalarySettings.findFirst({
    where: { employeeId, isActive: true },
    orderBy: { effectiveDate: "desc" },
  });

const findById = (id) =>
  prisma.employeeSalarySettings.findUnique({ where: { id } });

const create = (data) =>
  prisma.employeeSalarySettings.create({ data });

const update = (id, data) =>
  prisma.employeeSalarySettings.update({ where: { id }, data });

const deactivatePrevious = (employeeId, excludeId) =>
  prisma.employeeSalarySettings.updateMany({
    where: { employeeId, isActive: true, id: { not: excludeId } },
    data:  { isActive: false },
  });

// ── Impor Excel (EMP-037) ─────────────────────────────────────────────

/** Semua karyawan + apakah sudah punya setting gaji aktif (pembanding impor) */
const findEmployeesForImport = () =>
  prisma.employee.findMany({
    select: {
      id: true, employeeCode: true, name: true, isActive: true,
      salarySettings: { where: { isActive: true }, select: { id: true }, take: 1 },
    },
  });

/** Simpan semua setting gaji impor dalam SATU transaksi: satu gagal → tidak ada yang tersimpan */
const createManyForImport = (list) =>
  prisma.$transaction(async (tx) => {
    // Cek ulang di dalam transaksi: setting aktif yang baru dibuat orang lain tidak boleh tertimpa
    const clash = await tx.employeeSalarySettings.findFirst({
      where:  { employeeId: { in: list.map((d) => d.employeeId) }, isActive: true },
      select: { employeeId: true },
    });
    if (clash) return { clash };
    const { count } = await tx.employeeSalarySettings.createMany({ data: list });
    return { count };
  });

module.exports = {
  findByEmployee, findActiveByEmployee, findById, create, update, deactivatePrevious,
  findEmployeesForImport, createManyForImport,
};
