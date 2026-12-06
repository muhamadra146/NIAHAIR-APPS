// Label tipe gerakan stok di tab Mutasi (INV-005, INV-023).
// Tipe RETURN dipakai beberapa dokumen, jadi labelnya dibedakan menurut asal dokumen (referenceType):
//   · SALES_RETURN    → Retur Penjualan (masuk) / Batal Retur Penjualan (keluar lagi saat retur dibatalkan)
//   · INVOICE         → Batal Penjualan (barang invoice dikembalikan ke stok saat invoice diubah / dibatalkan / dihapus)
//   · TREATMENT       → Batal Pemakaian (bahan baku treatment dikembalikan ke stok)
//   · PURCHASE_RETURN → Retur Pembelian (dokumen PR-…) / Batal Pembelian (faktur pembelian dibatalkan / dihapus)
import type { InventoryMovementType } from "./types";

const MOVEMENT_LABEL: Record<InventoryMovementType, string> = {
  PURCHASE:        "Pembelian",
  SALE:            "Penjualan",
  SERVICE_USAGE:   "Pemakaian",
  PRODUCTION:      "Produksi",
  TRANSFER_IN:     "Transfer Masuk",
  TRANSFER_OUT:    "Transfer Keluar",
  ADJUSTMENT:      "Penyesuaian",
  OPENING_BALANCE: "Saldo Awal",
  RETURN:          "Retur",
  SYNC:            "Sinkronisasi",
};

export interface MovementLabelInput {
  movementType:  InventoryMovementType | string;
  referenceType: string | null;
  referenceNo:   string | null;
  qtyChange:     number | string;
}

/** Nomor retur pembelian dibuat aplikasi dengan awalan PR- (purchaseReturn.service buildReturnNo) */
const PURCHASE_RETURN_NO = /^PR-/;

export function movementLabel(m: MovementLabelInput): string {
  if (m.movementType !== "RETURN") {
    return MOVEMENT_LABEL[m.movementType as InventoryMovementType] ?? m.movementType;
  }
  switch (m.referenceType) {
    case "SALES_RETURN":
      return Number(m.qtyChange) < 0 ? "Batal Retur Penjualan" : "Retur Penjualan";
    case "INVOICE":
      return "Batal Penjualan";
    case "TREATMENT":
      return "Batal Pemakaian";
    case "PURCHASE_RETURN":
      return PURCHASE_RETURN_NO.test(m.referenceNo ?? "") ? "Retur Pembelian" : "Batal Pembelian";
    default:
      return MOVEMENT_LABEL.RETURN;
  }
}
