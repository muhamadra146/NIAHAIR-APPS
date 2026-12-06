// Isi awal database baru (jalankan sesudah `npx prisma migrate deploy`):  pnpm seed
//
// Hanya data tetap (21_PROJECT_CONVENTIONS 5.15) dan aman dijalankan berulang (idempotent):
//   1. 8 peran login (Super Admin, Owner, Manager, Cashier, Staff Operasional, Inventory, Office, Finance).
//   2. Akun Super Admin pertama dari .env: SEED_SUPER_ADMIN_EMAIL, SEED_SUPER_ADMIN_PASSWORD
//      (+ opsional SEED_SUPER_ADMIN_NAME, SEED_SUPER_ADMIN_USERNAME). Tidak ada password tertulis di kode.
//      Hanya dibuat bila BELUM ada akun Super Admin — akun yang sudah ada tidak diubah, password tidak ditimpa.
// Jabatan lain, cabang, gudang, dan pengaturan diisi owner lewat aplikasi (keputusan production no. 11 & 12).
// Data bawaan lain (jabatan OWNER, shift, divisi, pengaturan, tarif PPh 21) sudah dibuat oleh migration.
require("dotenv").config({ quiet: true });

const bcrypt = require("bcryptjs");
const prisma = require("../src/config/prisma");
const { USER_ROLE_SEED, SUPER_ADMIN_EMPLOYEE, readSuperAdminSeedEnv } = require("../src/common/utils/seedSuperAdmin");

const SALT_ROUNDS = 12; // sama dengan user.service

async function seedUserRoles() {
  const roles = {};
  for (const r of USER_ROLE_SEED) {
    // update kosong: nama yang sudah diubah di database tidak ditimpa
    roles[r.code] = await prisma.userRole.upsert({
      where:  { code: r.code },
      update: {},
      create: { code: r.code, name: r.name, isActive: true },
    });
  }
  console.log(`Peran login siap: ${USER_ROLE_SEED.length}`);
  return roles;
}

async function seedSuperAdmin(superAdminRole) {
  const existing = await prisma.user.findFirst({
    where:  { userRoleId: superAdminRole.id },
    select: { email: true },
  });
  if (existing) {
    console.log(`Akun Super Admin sudah ada (${existing.email}) — tidak diubah.`);
    return;
  }

  const cfg = readSuperAdminSeedEnv(process.env);

  const jobRole = await prisma.employeeRole.findUnique({ where: { code: SUPER_ADMIN_EMPLOYEE.jobRoleCode } });
  if (!jobRole) throw new Error(`Jabatan ${SUPER_ADMIN_EMPLOYEE.jobRoleCode} belum ada. Jalankan "npx prisma migrate deploy" dulu.`);

  // Email login = email karyawan (EMP-034); keduanya harus belum dipakai
  const [userEmail, empEmail, empCode, username] = await Promise.all([
    prisma.user.findFirst({ where: { email: { equals: cfg.email, mode: "insensitive" } }, select: { id: true } }),
    prisma.employee.findFirst({ where: { email: { equals: cfg.email, mode: "insensitive" } }, select: { id: true } }),
    prisma.employee.findUnique({ where: { employeeCode: SUPER_ADMIN_EMPLOYEE.code }, select: { id: true } }),
    cfg.username ? prisma.user.findFirst({ where: { username: { equals: cfg.username, mode: "insensitive" } }, select: { id: true } }) : null,
  ]);
  if (userEmail || empEmail) throw new Error(`Email ${cfg.email} sudah dipakai akun / karyawan lain.`);
  if (empCode) throw new Error(`Kode karyawan ${SUPER_ADMIN_EMPLOYEE.code} sudah dipakai.`);
  if (username) throw new Error(`Username ${cfg.username} sudah dipakai.`);

  const passwordHash = await bcrypt.hash(cfg.password, SALT_ROUNDS);
  await prisma.$transaction(async (tx) => {
    const employee = await tx.employee.create({
      data: {
        roleId:            jobRole.id,
        employeeCode:      SUPER_ADMIN_EMPLOYEE.code,
        name:              cfg.name,
        email:             cfg.email,
        commissionEnabled: false,
      },
    });
    await tx.user.create({
      data: {
        userRoleId: superAdminRole.id,
        employeeId: employee.id,
        email:      cfg.email,
        username:   cfg.username ?? null,
        passwordHash,
      },
    });
  });
  console.log(`Akun Super Admin dibuat: ${cfg.email}. Hapus SEED_SUPER_ADMIN_PASSWORD dari .env server sesudah berhasil login.`);
}

async function main() {
  console.log("Mulai isi awal database...");
  const roles = await seedUserRoles();
  await seedSuperAdmin(roles.SUPER_ADMIN);
  console.log("Selesai.");
}

main()
  .catch((error) => {
    console.error("Gagal:", error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
