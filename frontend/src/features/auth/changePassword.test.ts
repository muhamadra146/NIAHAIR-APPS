import { describe, it, expect } from "vitest";
import { validateNewPassword, myProfilePath } from "./changePassword";
import type { AuthUser, UserRole } from "@/types/auth";

// No. 30e (keputusan owner 2026-12-06): semua peran bisa mengganti password sendiri (EMP-038)

const user = (roleCode: UserRole, employeeId: string | null = "e1"): AuthUser => ({
  id: "u1", email: "uji@contoh.id", roleCode, employeeId,
  role: { id: "r1", code: roleCode, name: roleCode },
  employee: employeeId ? { id: employeeId, name: "Uji", employeeCode: "EMP001" } : null,
  branches: [],
});

describe("validateNewPassword", () => {
  it("isian benar → boleh dikirim", () => {
    expect(validateNewPassword("lama123", "baru456", "baru456")).toBeNull();
  });
  it("password lama kosong ditolak", () => {
    expect(validateNewPassword("", "baru456", "baru456")).toBe("Password lama wajib diisi");
  });
  it("password baru kurang dari 6 karakter ditolak (sama dengan backend)", () => {
    expect(validateNewPassword("lama123", "12345", "12345")).toBe("Password baru minimal 6 karakter");
    expect(validateNewPassword("lama123", "123456", "123456")).toBeNull();
  });
  it("konfirmasi berbeda ditolak", () => {
    expect(validateNewPassword("lama123", "baru456", "baru457")).toBe("Konfirmasi password tidak cocok");
  });
});

describe("myProfilePath", () => {
  it("Super Admin, Owner, Manager, Office, Finance → profil karyawan sendiri", () => {
    for (const r of ["SUPER_ADMIN", "OWNER", "MANAGER", "OFFICE", "FINANCE"] as UserRole[]) {
      expect(myProfilePath(user(r))).toBe("/employees/e1");
    }
  });
  it("Kasir, Staf Operasional, Inventory → Akun Saya", () => {
    for (const r of ["CASHIER", "STAFF_OPERASIONAL", "INVENTORY"] as UserRole[]) {
      expect(myProfilePath(user(r))).toBe("/akun-saya");
    }
  });
  it("akun tanpa data karyawan → Akun Saya", () => {
    expect(myProfilePath(user("SUPER_ADMIN", null))).toBe("/akun-saya");
    expect(myProfilePath(null)).toBe("/akun-saya");
  });
});
