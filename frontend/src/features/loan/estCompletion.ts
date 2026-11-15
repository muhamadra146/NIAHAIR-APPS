import { WIB_TZ, dateStrFromParts, toWibDateStr, wibDateParts } from "@/lib/utils";
import type { Loan } from "./types";

/**
 * Perkiraan selesai kasbon aktif (Kasbon Saya & detailnya).
 * Kasbon yang belum mulai dihitung dari bulan mulai: cicilan pertama di bulan mulai,
 * jadi selesai = bulan mulai + sisa cicilan − 1 (uji tombol 2026-11-15: dulu dari hari ini,
 * mis. mulai Apr 2027 × 3 cicilan tertulis selesai Feb 2027).
 */
export function loanEstCompletion(
  loan: Pick<Loan, "status" | "remainingAmount" | "monthlyDeduction" | "startDate">,
  monthStyle: "short" | "long" = "short",
): string | null {
  if (loan.status !== "ACTIVE") return null;
  const remaining = Number(loan.remainingAmount);
  const monthly   = Number(loan.monthlyDeduction);
  if (monthly <= 0 || remaining <= 0) return null;
  const monthsLeft = Math.ceil(remaining / monthly);

  const today   = toWibDateStr();
  const start   = loan.startDate ? loan.startDate.slice(0, 10) : today;
  const fmt     = (d: Date) => d.toLocaleDateString("id-ID", { month: monthStyle, year: "numeric", timeZone: WIB_TZ });

  if (start > today) {
    const [y, m] = start.split("-").map(Number);
    const end = new Date(dateStrFromParts(y, m + monthsLeft - 1, 1));
    return `${monthsLeft} cicilan, mulai ${fmt(new Date(dateStrFromParts(y, m, 1)))} · Est. selesai ${fmt(end)}`;
  }

  const now = wibDateParts();
  const end = new Date(dateStrFromParts(now.year, now.month + monthsLeft, 1));
  return `~${monthsLeft} bulan lagi · Est. selesai ${fmt(end)}`;
}
