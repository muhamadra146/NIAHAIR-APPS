import { describe, it, expect } from "vitest";
import { movementLabel, type MovementLabelInput } from "./movementLabel";

// No. 30f (keputusan owner 2026-12-06): gerakan RETURN diberi label sesuai asal dokumen,
// tidak lagi semuanya "Retur Pembelian".

const m = (over: Partial<MovementLabelInput>): MovementLabelInput =>
  ({ movementType: "RETURN", referenceType: null, referenceNo: null, qtyChange: "1", ...over });

describe("movementLabel", () => {
  it("tipe selain RETURN tetap memakai label biasa", () => {
    expect(movementLabel(m({ movementType: "PURCHASE" }))).toBe("Pembelian");
    expect(movementLabel(m({ movementType: "SALE", qtyChange: "-2" }))).toBe("Penjualan");
    expect(movementLabel(m({ movementType: "SERVICE_USAGE" }))).toBe("Pemakaian");
    expect(movementLabel(m({ movementType: "OPENING_BALANCE" }))).toBe("Saldo Awal");
  });

  it("retur penjualan: masuk = Retur Penjualan, keluar (retur dibatalkan) = Batal Retur Penjualan", () => {
    expect(movementLabel(m({ referenceType: "SALES_RETURN", referenceNo: "RJ-20261205-0001", qtyChange: "2" }))).toBe("Retur Penjualan");
    expect(movementLabel(m({ referenceType: "SALES_RETURN", referenceNo: "RJ-20261205-0001", qtyChange: "-2" }))).toBe("Batal Retur Penjualan");
  });

  it("barang invoice dikembalikan ke stok = Batal Penjualan", () => {
    expect(movementLabel(m({ referenceType: "INVOICE", referenceNo: "INV-20261205-0002" }))).toBe("Batal Penjualan");
  });

  it("bahan baku treatment dikembalikan ke stok = Batal Pemakaian", () => {
    expect(movementLabel(m({ referenceType: "TREATMENT", referenceNo: "INV-20261205-0002" }))).toBe("Batal Pemakaian");
  });

  it("retur pembelian (PR-…) vs faktur pembelian dibatalkan / dihapus (PI-…)", () => {
    expect(movementLabel(m({ referenceType: "PURCHASE_RETURN", referenceNo: "PR-20261120-0001", qtyChange: "-3" }))).toBe("Retur Pembelian");
    expect(movementLabel(m({ referenceType: "PURCHASE_RETURN", referenceNo: "PI-20261120-0004", qtyChange: "-3" }))).toBe("Batal Pembelian");
    expect(movementLabel(m({ referenceType: "PURCHASE_RETURN", referenceNo: null, qtyChange: "-3" }))).toBe("Batal Pembelian");
  });

  it("RETURN tanpa asal yang dikenal = Retur; tipe tak dikenal ditampilkan apa adanya", () => {
    expect(movementLabel(m({ referenceType: null }))).toBe("Retur");
    expect(movementLabel(m({ movementType: "LAINNYA" }))).toBe("LAINNYA");
  });
});
