const { USER_ROLE_SEED, SUPER_ADMIN_EMPLOYEE, readSuperAdminSeedEnv } = require("./seedSuperAdmin");
const { ROLES } = require("../constants/role.constant");

// Rencana production: akun Super Admin pertama dari .env server, bukan password "123456" di kode

describe("USER_ROLE_SEED", () => {
  test("berisi tepat 8 peran login, kodenya sama dengan role.constant", () => {
    expect(USER_ROLE_SEED.map((r) => r.code).sort()).toEqual(Object.values(ROLES).sort());
    expect(new Set(USER_ROLE_SEED.map((r) => r.code)).size).toBe(8);
  });
  test("kode karyawan Super Admin tidak diawali EMP (urutan kode otomatis aman)", () => {
    expect(SUPER_ADMIN_EMPLOYEE.code.startsWith("EMP")).toBe(false);
    expect(SUPER_ADMIN_EMPLOYEE.jobRoleCode).toBe("OWNER");
  });
});

describe("readSuperAdminSeedEnv", () => {
  const ok = { SEED_SUPER_ADMIN_EMAIL: " Admin@Contoh.ID ", SEED_SUPER_ADMIN_PASSWORD: "rahasia-kuat-123" };

  test("email & password terisi → nama bawaan Super Admin, email huruf kecil tanpa spasi", () => {
    expect(readSuperAdminSeedEnv(ok)).toEqual({ email: "admin@contoh.id", password: "rahasia-kuat-123", name: "Super Admin" });
  });

  test("nama & username dari .env dipakai bila diisi; username tidak diubah huruf kecil (login peka huruf)", () => {
    const r = readSuperAdminSeedEnv({ ...ok, SEED_SUPER_ADMIN_NAME: " Dina ", SEED_SUPER_ADMIN_USERNAME: " SuperDina " });
    expect(r).toMatchObject({ name: "Dina", username: "SuperDina" });
  });

  test("email atau password kosong → ditolak, menyebut nama isian yang kurang", () => {
    expect(() => readSuperAdminSeedEnv({})).toThrow("SEED_SUPER_ADMIN_EMAIL dan SEED_SUPER_ADMIN_PASSWORD");
    expect(() => readSuperAdminSeedEnv({ SEED_SUPER_ADMIN_EMAIL: "a@b.id", SEED_SUPER_ADMIN_PASSWORD: "   " }))
      .toThrow("SEED_SUPER_ADMIN_PASSWORD");
  });

  test("format email salah / password kurang dari 6 karakter → ditolak", () => {
    expect(() => readSuperAdminSeedEnv({ ...ok, SEED_SUPER_ADMIN_EMAIL: "bukan-email" })).toThrow("format email tidak valid");
    expect(() => readSuperAdminSeedEnv({ ...ok, SEED_SUPER_ADMIN_PASSWORD: "12345" })).toThrow("password minimal 6 karakter");
  });

  test("username kurang dari 3 karakter → ditolak", () => {
    expect(() => readSuperAdminSeedEnv({ ...ok, SEED_SUPER_ADMIN_USERNAME: "ab" })).toThrow("username minimal 3 karakter");
  });
});
