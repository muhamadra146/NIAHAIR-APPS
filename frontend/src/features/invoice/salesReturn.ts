// ── FIN-042: Retur Penjualan dari Invoice — tipe & hitungan pratinjau ─────────
// Angka final dihitung ulang backend (salesReturn.calc.js); rumus di sini sama agar
// pratinjau di form cocok dengan hasil simpan.

export type SalesReturnStatus = "PENDING" | "POSTED" | "CANCELLED";
export type SalesReturnGoodsStatus = "RETURNED" | "NOT_RETURNED" | "PARTIALLY_RETURNED";
export type SalesReturnCommissionReview = "NOT_NEEDED" | "PENDING" | "DONE";

export const GOODS_STATUS_LABEL: Record<SalesReturnGoodsStatus, string> = {
  RETURNED:           "Barang Dikembalikan",
  NOT_RETURNED:       "Barang TIDAK Dikembalikan",
  PARTIALLY_RETURNED: "Sebagian Barang Dikembalikan",
};

export const RETURN_STATUS_LABEL: Record<SalesReturnStatus, string> = {
  PENDING:   "Belum selesai",
  POSTED:    "Selesai",
  CANCELLED: "Dibatalkan",
};

export interface ReturnableLine {
  invoiceItemId:  string;
  itemId:         string;
  itemCode:       string | null;
  itemName:       string | null;
  itemType:       "INVENTORY" | "SERVICE" | string | null;
  unitName:       string | null;
  qty:            string;
  value:          string;
  tax:            string;
  returnedQty:    string;
  remainingQty:   string;
  remainingValue: string;
  hasCommission:  boolean;
  materials:      { invoiceItemId: string; itemName: string | null; qty: string; unitName: string | null }[];
}

export interface ReturnableInvoice {
  invoiceId:         string;
  invoiceNo:         string;
  status:            string;
  grandTotal:        string;
  outstandingAmount: string;
  /** Alasan invoice belum bisa diretur (null = bisa) */
  blocker:           string | null;
  lines:             ReturnableLine[];
}

export interface SalesReturnItem {
  id:            string;
  invoiceItemId: string;
  qty:           string;
  amount:        string;
  isMaterial:    boolean;
  goodsReturned: boolean;
  inventoryMovementId: string | null;
  item?: { id: string; name: string; itemCode: string; itemType: string };
  unit?: { id: string; name: string };
}

export interface SalesReturn {
  id:                          string;
  returnNo:                    string;
  invoiceId:                   string;
  returnDate:                  string;
  reason:                      string;
  goodsStatus:                 SalesReturnGoodsStatus;
  status:                      SalesReturnStatus;
  returnAmount:                string;
  refundAmount:                string;
  accurateReturnNumber:        string | null;
  accurateRefundReceiptNumber: string | null;
  commissionReview:            SalesReturnCommissionReview;
  commissionReviewNotes:       string | null;
  cancelledAt:                 string | null;
  cancelReason:                string | null;
  refundPaymentMethod?: { id: string; name: string } | null;
  createdByEmployee?:   { id: string; name: string } | null;
  items:                SalesReturnItem[];
}

export interface CreateSalesReturnInput {
  reason:          string;
  paymentMethodId: string | null;
  items:           { invoiceItemId: string; qty: number; goodsReturned: boolean }[];
}

export interface CommissionReviewRow {
  id:                    string;
  returnNo:              string;
  returnDate:            string;
  reason:                string;
  returnAmount:          string;
  commissionReview:      SalesReturnCommissionReview;
  commissionReviewedAt:  string | null;
  commissionReviewNotes: string | null;
  invoice:  { id: string; invoiceNo: string; invoiceDate: string };
  customer: { id: string; name: string };
  branch:   { id: string; name: string };
  lines: {
    invoiceItemId: string;
    itemName:      string;
    itemCode:      string;
    qty:           string;
    lineQty:       string;
    amount:        string;
    commissions: {
      id:               string;
      employee:         { id: string; name: string; employeeCode: string };
      commissionAmount: string;
      status:           string;
      inPayroll:        boolean;
      isManualOverride: boolean;
      proposedCut:      string;
    }[];
  }[];
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Nilai retur satu baris: sisa qty habis → sisa nilai; selain itu sebanding qty (sama dengan backend) */
export function lineReturnAmount(line: ReturnableLine, qty: number): number {
  if (!(qty > 0)) return 0;
  const remainingQty = Number(line.remainingQty);
  if (Math.abs(qty - remainingQty) < 1e-9) return Number(line.remainingValue);
  const lineQty = Number(line.qty);
  return lineQty > 0 ? round2((Number(line.value) * qty) / lineQty) : 0;
}

/** Baris punya stok (barang, atau layanan dengan bahan baku) → ada pilihan kembali ke stok */
export const hasStock = (line: ReturnableLine) => line.itemType === "INVENTORY" || line.materials.length > 0;

/** Pengembalian Barang dari pilihan per baris stok (sama dengan backend deriveGoodsStatus) */
export function deriveGoodsStatus(flags: boolean[]): SalesReturnGoodsStatus {
  if (flags.length === 0 || flags.every(Boolean)) return "RETURNED";
  if (flags.every((f) => !f)) return "NOT_RETURNED";
  return "PARTIALLY_RETURNED";
}

/** Uang kembali = nilai retur − sisa tagihan; invoice Sebagian dengan retur < sisa → ditolak (ubah invoice) */
export function refundPreview(status: string, outstanding: number, returnAmount: number) {
  const out = Math.max(0, outstanding);
  if (status === "PARTIAL" && returnAmount < out) {
    return { refund: 0, coversOutstanding: Math.min(returnAmount, out), tooSmall: true };
  }
  return { refund: round2(Math.max(0, returnAmount - out)), coversOutstanding: Math.min(returnAmount, out), tooSmall: false };
}
