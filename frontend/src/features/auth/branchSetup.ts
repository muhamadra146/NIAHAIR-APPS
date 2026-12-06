// Instalasi baru, belum ada cabang sama sekali (EMP-035, ADR-103; keputusan owner 2026-12-06):
// Super Admin & Owner tetap bisa membuka Pengaturan (untuk membuat / sinkron cabang) dan Akun Saya.
// Halaman lain dan peran lain diarahkan ke layar "belum ada cabang".
import type { AuthUser } from "@/types/auth";
import { isFullAccess } from "@/lib/access";

/** Halaman yang tetap boleh dibuka Super Admin & Owner selama belum ada cabang */
export const SETUP_PATHS = ["/settings", "/akun-saya"] as const;

export const canSetupWithoutBranch = (user: AuthUser | null | undefined) => isFullAccess(user);

export function isAllowedWithoutBranch(user: AuthUser | null | undefined, pathname: string): boolean {
  if (!canSetupWithoutBranch(user)) return false;
  return SETUP_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}
