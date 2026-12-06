// Data untuk isi awal database (prisma/seed.js). Tidak ada password tertulis di kode:
// akun Super Admin pertama diambil dari .env server (rencana production no. 7 & catatan "Saat server siap").
const { object, string, pipe, email, minLength, optional, trim, toLowerCase, safeParse } = require("valibot");
const { ROLES } = require("../constants/role.constant");

/** 8 peran login — kode sama dengan role.constant.js, nama sama dengan yang dipakai di laptop uji */
const USER_ROLE_SEED = [
  { code: ROLES.SUPER_ADMIN,       name: "Super Admin" },
  { code: ROLES.OWNER,             name: "Owner" },
  { code: ROLES.MANAGER,           name: "Manager" },
  { code: ROLES.CASHIER,           name: "Cashier" },
  { code: ROLES.STAFF_OPERASIONAL, name: "Staff Operasional" },
  { code: ROLES.INVENTORY,         name: "Inventory" },
  { code: ROLES.OFFICE,            name: "Office" },
  { code: ROLES.FINANCE,           name: "Finance" },
];

/**
 * Akun login wajib terhubung ke data karyawan (EMP-023). Karyawan untuk Super Admin mengikuti pola
 * migration 20260606_user_identity_cleanup: jabatan OWNER (dibuat migration itu), komisi nonaktif.
 * Kode tidak diawali "EMP" agar urutan kode otomatis EMP001, EMP002, … karyawan asli tidak terganggu.
 */
const SUPER_ADMIN_EMPLOYEE = { code: "SUPERADMIN", jobRoleCode: "OWNER" };

const ENV_KEYS = {
  email:    "SEED_SUPER_ADMIN_EMAIL",
  password: "SEED_SUPER_ADMIN_PASSWORD",
  name:     "SEED_SUPER_ADMIN_NAME",
  username: "SEED_SUPER_ADMIN_USERNAME",
};

// Aturan sama dengan pembuatan akun di aplikasi (user.validation createUserSchema):
// email huruf kecil tanpa spasi; username hanya dipangkas spasinya — login dengan username peka
// huruf besar/kecil (auth.repository findUserByUsername), jadi disimpan persis seperti yang ditulis.
const SuperAdminEnvSchema = object({
  email:    pipe(string(), trim(), toLowerCase(), email(`${ENV_KEYS.email}: format email tidak valid`)),
  password: pipe(string(), minLength(6, `${ENV_KEYS.password}: password minimal 6 karakter`)),
  name:     pipe(string(), trim(), minLength(1, `${ENV_KEYS.name}: nama wajib diisi`)),
  username: optional(pipe(string(), trim(), minLength(3, `${ENV_KEYS.username}: username minimal 3 karakter`))),
});

/**
 * Baca & periksa isian Super Admin dari .env. Melempar Error berisi semua masalah sekaligus.
 * SEED_SUPER_ADMIN_NAME kosong → "Super Admin"; SEED_SUPER_ADMIN_USERNAME kosong → login cukup dengan email.
 */
function readSuperAdminSeedEnv(env) {
  const missing = [ENV_KEYS.email, ENV_KEYS.password].filter((k) => !String(env[k] ?? "").trim());
  if (missing.length) {
    throw new Error(`Isi ${missing.join(" dan ")} di .env server untuk membuat akun Super Admin pertama.`);
  }
  const input = {
    email:    env[ENV_KEYS.email],
    password: env[ENV_KEYS.password],
    name:     String(env[ENV_KEYS.name] ?? "").trim() || "Super Admin",
    ...(String(env[ENV_KEYS.username] ?? "").trim() ? { username: env[ENV_KEYS.username] } : {}),
  };
  const r = safeParse(SuperAdminEnvSchema, input);
  if (!r.success) throw new Error(r.issues.map((i) => i.message).join("; "));
  return r.output;
}

module.exports = { USER_ROLE_SEED, SUPER_ADMIN_EMPLOYEE, ENV_KEYS, readSuperAdminSeedEnv };
