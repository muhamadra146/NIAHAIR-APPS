// Ganti password sendiri — semua peran (EMP-038, keputusan owner 2026-12-06).
// Backend: PATCH /users/me/password (cek password lama, password baru minimal 6 karakter).
import { api } from "@/lib/axios";
import type { ApiResponse } from "@/types/api";
import type { AuthUser } from "@/types/auth";

export const MIN_PASSWORD_LENGTH = 6;

export async function changeMyPassword(currentPassword: string, newPassword: string) {
  const { data } = await api.patch<ApiResponse<{ message: string }>>("/users/me/password", {
    currentPassword,
    newPassword,
  });
  return data.data;
}

/** Cek isian sebelum dikirim. null = boleh dikirim. */
export function validateNewPassword(current: string, next: string, confirm: string): string | null {
  if (!current) return "Password lama wajib diisi";
  if (next.length < MIN_PASSWORD_LENGTH) return `Password baru minimal ${MIN_PASSWORD_LENGTH} karakter`;
  if (next !== confirm) return "Konfirmasi password tidak cocok";
  return null;
}

/** Peran yang boleh membuka halaman profil karyawan /employees/:id (sama dengan router.tsx) */
const EMPLOYEE_PAGE_ROLES: string[] = ["SUPER_ADMIN", "OWNER", "MANAGER", "OFFICE", "FINANCE"];

/**
 * Tujuan saat nama/avatar di pojok kanan atas ditekan.
 * Peran yang bisa membuka halaman karyawan → profil sendiri (tab Keamanan ada di sana).
 * Selain itu (Kasir, Staf Operasional, Inventory) atau akun tanpa data karyawan → Akun Saya.
 */
export function myProfilePath(user: AuthUser | null | undefined): string {
  if (user?.employee?.id && EMPLOYEE_PAGE_ROLES.includes(user.roleCode)) return `/employees/${user.employee.id}`;
  return "/akun-saya";
}
