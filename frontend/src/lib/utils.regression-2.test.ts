import { describe, it, expect } from "vitest";
import { formatCurrency } from "./utils";

// FIN-043 (keputusan owner 2026-12-09): HPP bahan baku hanya dikirim server ke OWNER / SUPER_ADMIN /
// FINANCE. Untuk peran lain harga baris bahan baku = null → tampil "—", bukan "Rp 0" yang menyesatkan.

describe("formatCurrency", () => {
  it("null / undefined → tanda strip", () => {
    expect(formatCurrency(null)).toBe("—");
    expect(formatCurrency(undefined)).toBe("—");
  });

  it("angka tetap diformat rupiah (termasuk 0)", () => {
    expect(formatCurrency("943500").replace(/\s/g, " ")).toBe("Rp 943.500");
    expect(formatCurrency(0).replace(/\s/g, " ")).toBe("Rp 0");
  });
});
