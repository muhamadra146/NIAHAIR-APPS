import { describe, it, expect } from "vitest";
import { isAllowedWithoutBranch, canSetupWithoutBranch } from "./branchSetup";
import type { AuthUser, UserRole } from "@/types/auth";

// Code review 2026-12-06: di server baru belum ada cabang → Super Admin terkunci di layar "belum ada cabang".
// Keputusan owner: Super Admin & Owner tetap bisa membuka Pengaturan & Akun Saya (EMP-035).

const user = (roleCode: UserRole): AuthUser => ({
  id: "u1", email: "uji@contoh.id", roleCode, employeeId: "e1",
  role: { id: "r1", code: roleCode, name: roleCode },
  employee: { id: "e1", name: "Uji", employeeCode: "SUPERADMIN" },
  branches: [],
});

describe("isAllowedWithoutBranch", () => {
  it("Super Admin & Owner boleh membuka Pengaturan dan Akun Saya", () => {
    for (const r of ["SUPER_ADMIN", "OWNER"] as UserRole[]) {
      expect(canSetupWithoutBranch(user(r))).toBe(true);
      expect(isAllowedWithoutBranch(user(r), "/settings")).toBe(true);
      expect(isAllowedWithoutBranch(user(r), "/akun-saya")).toBe(true);
    }
  });
  it("halaman lain tetap tertutup, juga untuk Super Admin", () => {
    expect(isAllowedWithoutBranch(user("SUPER_ADMIN"), "/dashboard")).toBe(false);
    expect(isAllowedWithoutBranch(user("SUPER_ADMIN"), "/invoices")).toBe(false);
    expect(isAllowedWithoutBranch(user("SUPER_ADMIN"), "/settingsx")).toBe(false);
  });
  it("peran lain tidak boleh, termasuk ke Pengaturan", () => {
    for (const r of ["MANAGER", "FINANCE", "CASHIER", "STAFF_OPERASIONAL", "INVENTORY", "OFFICE"] as UserRole[]) {
      expect(isAllowedWithoutBranch(user(r), "/settings")).toBe(false);
      expect(isAllowedWithoutBranch(user(r), "/akun-saya")).toBe(false);
    }
    expect(isAllowedWithoutBranch(null, "/settings")).toBe(false);
  });
});
