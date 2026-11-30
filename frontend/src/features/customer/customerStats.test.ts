// Angka ringkasan detail pelanggan (keputusan owner 2026-11-24): kunjungan dihitung dari invoice,
// bukan booking selesai — pelanggan walk-in tanpa booking ikut terhitung.
import { describe, expect, test } from "vitest";
import { customerStats } from "./customerStats";

const inv = (invoiceDate: string, status = "PAID", grandTotal = "100000", outstandingAmount = "0") =>
  ({ invoiceDate, status, grandTotal, outstandingAmount });

describe("customerStats", () => {
  test("kunjungan = hari (WIB) dengan invoice tidak batal; dua invoice sehari = 1 kunjungan", () => {
    const s = customerStats([
      inv("2026-11-20T03:00:00.000Z"),
      inv("2026-11-20T09:00:00.000Z"),          // hari yang sama (WIB)
      inv("2026-11-21T02:00:00.000Z", "UNPAID"),
      inv("2026-11-22T02:00:00.000Z", "CANCELLED"),
    ]);
    expect(s.visits).toBe(2);
    expect(s.lastVisit).toBe("2026-11-21T02:00:00.000Z");
  });

  test("hari dihitung menurut WIB, bukan UTC", () => {
    // Sama-sama 20 Nov UTC, tapi 23:30 WIB (20 Nov) vs 01:00 WIB (21 Nov) → 2 kunjungan
    expect(customerStats([inv("2026-11-20T16:30:00.000Z"), inv("2026-11-20T18:00:00.000Z")]).visits).toBe(2);
    // Beda hari UTC, tapi 00:30 WIB & 09:00 WIB sama-sama 21 Nov → 1 kunjungan
    expect(customerStats([inv("2026-11-20T17:30:00.000Z"), inv("2026-11-21T02:00:00.000Z")]).visits).toBe(1);
  });

  test("total belanja (lunas), tagihan terbuka, dan saldo deposit", () => {
    const s = customerStats(
      [inv("2026-11-20T03:00:00.000Z", "PAID", "500000"), inv("2026-11-21T03:00:00.000Z", "PARTIAL", "300000", "100000")],
      [{ status: "PAID", remainingAmount: "200000" }, { status: "USED", remainingAmount: "0" }, { status: "PARTIAL_USED", remainingAmount: "50000" }],
    );
    expect(s).toMatchObject({ lifetimeSpending: 500000, outstanding: 100000, depositBalance: 250000 });
  });

  test("tanpa invoice", () => {
    expect(customerStats([])).toMatchObject({ visits: 0, lastVisit: null, lifetimeSpending: 0 });
  });
});
