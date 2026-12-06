// Isi awal database baru (jalankan sesudah `pnpm exec prisma migrate deploy`):  pnpm seed
//
// Hanya data tetap (21_PROJECT_CONVENTIONS 5.15) dan aman dijalankan berulang (idempotent):
//   1. 8 peran login (Super Admin, Owner, Manager, Cashier, Staff Operasional, Inventory, Office, Finance).
//   2. Akun Super Admin pertama dari .env: SEED_SUPER_ADMIN_EMAIL, SEED_SUPER_ADMIN_PASSWORD
//      (+ opsional SEED_SUPER_ADMIN_NAME, SEED_SUPER_ADMIN_USERNAME). Tidak ada password tertulis di kode.
//      Hanya dibuat bila BELUM ada akun Super Admin aktif — akun yang sudah ada tidak diubah, password tidak ditimpa.
//      Data karyawan SUPERADMIN yang tertinggal tanpa akun (akun pernah dihapus) dipakai ulang.
// Jabatan lain, cabang, gudang, shift, divisi, dan pengaturan lain diisi owner lewat aplikasi
// (keputusan production no. 11 & 12). Jabatan OWNER, 4 pengaturan sistem, dan tarif PPh 21 sudah
// dibuat oleh migration baseline (ADR-103).
require("dotenv").config({ quiet: true });

const bcrypt = require("bcryptjs");
const prisma = require("../src/config/prisma");
const { USER_ROLE_SEED, SUPER_ADMIN_EMPLOYEE, readSuperAdminSeedEnv } = require("../src/common/utils/seedSuperAdmin");

const SALT_ROUNDS = 12; // sama dengan user.service

/** Kesalahan isian / kondisi yang sudah dijelaskan — cukup pesannya, tanpa jejak program */
class SeedError extends Error {}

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
  const admins = await prisma.user.findMany({
    where:  { userRoleId: superAdminRole.id },
    select: { email: true, isActive: true },
  });
  const aktif = admins.filter((u) => u.isActive);
  if (aktif.length) {
    console.log(`Akun Super Admin sudah ada (${aktif.map((u) => u.email).join(", ")}) — tidak diubah.`);
    return;
  }
  if (admins.length) {
    // Semua akun Super Admin nonaktif: jangan buat akun kedua diam-diam, aktifkan yang lama.
    throw new SeedError(
      `Akun Super Admin ada tapi nonaktif (${admins.map((u) => u.email).join(", ")}). ` +
      `Aktifkan lewat database: UPDATE users SET "isActive" = true WHERE email = '<email>';`
    );
  }

  let cfg;
  try { cfg = readSuperAdminSeedEnv(process.env); } catch (e) { throw new SeedError(e.message); }

  const jobRole = await prisma.employeeRole.findUnique({ where: { code: SUPER_ADMIN_EMPLOYEE.jobRoleCode } });
  if (!jobRole) throw new SeedError(`Jabatan ${SUPER_ADMIN_EMPLOYEE.jobRoleCode} belum ada. Jalankan "pnpm exec prisma migrate deploy" dulu.`);

  // Data karyawan SUPERADMIN tertinggal tanpa akun (akun pernah dihapus) → dipakai ulang
  const leftover = await prisma.employee.findUnique({
    where:  { employeeCode: SUPER_ADMIN_EMPLOYEE.code },
    select: { id: true, user: { select: { id: true } } },
  });
  if (leftover?.user) throw new SeedError(`Kode karyawan ${SUPER_ADMIN_EMPLOYEE.code} sudah dipakai akun lain.`);

  // Email login = email karyawan (EMP-034); keduanya harus belum dipakai orang lain
  const notLeftover = leftover ? { NOT: { id: leftover.id } } : {};
  const [userEmail, empEmail, username] = await Promise.all([
    prisma.user.findFirst({ where: { email: { equals: cfg.email, mode: "insensitive" } }, select: { id: true } }),
    prisma.employee.findFirst({ where: { email: { equals: cfg.email, mode: "insensitive" }, ...notLeftover }, select: { id: true } }),
    cfg.username ? prisma.user.findFirst({ where: { username: { equals: cfg.username, mode: "insensitive" } }, select: { id: true } }) : null,
  ]);
  if (userEmail || empEmail) throw new SeedError(`Email ${cfg.email} sudah dipakai akun / karyawan lain.`);
  if (username) throw new SeedError(`Username ${cfg.username} sudah dipakai.`);

  const passwordHash = await bcrypt.hash(cfg.password, SALT_ROUNDS);
  await prisma.$transaction(async (tx) => {
    const data = { roleId: jobRole.id, name: cfg.name, email: cfg.email, commissionEnabled: false, isActive: true };
    const employee = leftover
      ? await tx.employee.update({ where: { id: leftover.id }, data })
      : await tx.employee.create({ data: { ...data, employeeCode: SUPER_ADMIN_EMPLOYEE.code } });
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
  const login = cfg.username ? `${cfg.email} atau username ${cfg.username}` : cfg.email;
  console.log(`Akun Super Admin dibuat${leftover ? " (data karyawan SUPERADMIN lama dipakai ulang)" : ""}: login dengan ${login}.`);
  console.log(`Password terbaca ${cfg.password.length} karakter. Hapus SEED_SUPER_ADMIN_PASSWORD dari .env server sesudah berhasil login.`);
}

async function main() {
  console.log("Mulai isi awal database...");
  const roles = await seedUserRoles();
  await seedSuperAdmin(roles.SUPER_ADMIN);
  console.log("Selesai.");
}

main()
  .catch((error) => {
    // Kesalahan isian cukup pesannya; kesalahan lain (koneksi, database) ditampilkan lengkap dengan kode Prisma
    if (error instanceof SeedError) console.error("Gagal:", error.message);
    else console.error("Gagal (kesalahan tak terduga):", error.code ? `[${error.code}]` : "", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
