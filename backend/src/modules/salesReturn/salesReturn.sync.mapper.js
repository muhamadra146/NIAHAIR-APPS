'use strict';

// ── FIN-042: payload Accurate untuk retur penjualan (pure) ────────────────────
//
// Mengikuti cara tim di Accurate (contoh SRT.2025.08.00004):
//   1. Retur Penjualan "dari Faktur" (returnType INVOICE) — baris diambil dari baris faktur
//      di Accurate (salesInvoiceDetailId), harga & diskon nominal faktur dipakai apa adanya,
//      sehingga total retur = bagian faktur yang dikembalikan (termasuk baris bahan baku: Rp 0
//      sejak FIN-043 revisi 2026-12-10; faktur lama bisa masih berisi harga bahan baku yang
//      dipisahkan dari layanan — tetap benar karena harga diambil dari faktur Accurate).
//   2. Penerimaan Penjualan MINUS atas faktur yang sama = uang keluar ke client.
// "Pengembalian Barang" (returnStatusType) dari pilihan kasir: RETURNED / NOT_RETURNED /
// PARTIALLY_RETURNED; bila sebagian, tiap baris diberi returnDetailStatusType.

const { Prisma } = require("@prisma/client");
const { wibDateStr } = require("../../utils/date");
const { computeDocumentTax } = require("../../utils/tax");

const D  = (v) => new Prisma.Decimal(String(v ?? 0));
const r2 = (d) => D(d).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
const r4 = (d) => D(d).toDecimalPlaces(4, Prisma.Decimal.ROUND_HALF_UP);

/** dd/mm/yyyy menurut kalender WIB */
const accurateDate = (date = new Date()) => {
  const [y, m, d] = wibDateStr(date).split("-");
  return `${d}/${m}/${y}`;
};

const lineWarehouseId = (si) => si.warehouseId ?? si.warehouse?.id ?? null;

/**
 * Cocokkan baris retur dengan baris faktur Accurate (lewat accurateInvoiceDetailId yang
 * disimpan saat invoice disinkron). Tidak cocok → null (pemanggil menolak retur).
 */
const findSiLine = (siLines, invoiceItem) =>
  siLines.find((l) => Number(l.id) === Number(invoiceItem.accurateInvoiceDetailId)) ?? null;

/**
 * Baris retur Accurate.
 * @param {object} p
 * @param {Array}  p.items     SalesReturnItem + invoiceItem{ qty, accurateInvoiceDetailId, item{ itemCode, itemType } }
 * @param {Array}  p.siLines   detailItem faktur dari Accurate (detail.do)
 * @param {Map}    p.prior     invoiceItemId → { qty, cashDiscount } retur lain yang masih berlaku
 * @param {string} p.goodsStatus RETURNED | NOT_RETURNED | PARTIALLY_RETURNED
 * @returns {{ detailItem: object[], cashDiscounts: Map<string, Prisma.Decimal>, missing: string[] }}
 */
const buildReturnLines = ({ items, siLines, prior, goodsStatus }) => {
  const detailItem    = [];
  const cashDiscounts = new Map();
  const missing       = [];

  for (const it of items) {
    const si = findSiLine(siLines, it.invoiceItem);
    if (!si) { missing.push(it.invoiceItem?.item?.itemCode ?? it.invoiceItemId); continue; }

    const lineQty = D(it.invoiceItem.qty);
    const p       = prior.get(it.invoiceItemId) ?? { qty: D(0), cashDiscount: D(0) };
    const isLast  = p.qty.add(D(it.qty)).gte(lineQty);
    const siQty   = D(si.quantity);
    const qty     = lineQty.isZero() ? D(it.qty) : r4(siQty.mul(D(it.qty)).div(lineQty));
    const siDisc  = D(si.itemCashDiscount);
    const disc    = isLast ? siDisc.sub(p.cashDiscount) : (siQty.isZero() ? D(0) : r2(siDisc.mul(qty).div(siQty)));
    cashDiscounts.set(it.id, disc.lt(0) ? D(0) : disc);

    const entry = {
      salesInvoiceDetailId: Number(si.id),
      itemNo:               si.item?.no ?? it.invoiceItem?.item?.itemCode,
      quantity:             Number(qty),
      unitPrice:            Number(si.unitPrice),
    };
    const unitId = si.itemUnitId ?? si.itemUnit?.id ?? null;
    if (unitId) entry.itemUnitId = Number(unitId);
    else if (si.itemUnit?.name) entry.itemUnitName = si.itemUnit.name;
    if (disc.gt(0)) entry.itemCashDiscount = Number(disc);
    if (si.useTax1) entry.useTax1 = true;
    const wh = lineWarehouseId(si);
    if (wh) entry.warehouseId = Number(wh);
    if (goodsStatus === "PARTIALLY_RETURNED") {
      // Jasa tidak punya stok — diberi RETURNED seperti retur jasa tim
      const isStock = it.isMaterial || it.invoiceItem?.item?.itemType === "INVENTORY";
      entry.returnDetailStatusType = !isStock || it.goodsReturned ? "RETURNED" : "NOT_RETURNED";
    }
    detailItem.push(entry);
  }
  return { detailItem, cashDiscounts, missing };
};

/**
 * Perkiraan total retur di Accurate (dipakai untuk cek sebelum & sesudah kirim):
 * Σ(qty × harga − diskon) + PPN bila PPN di luar harga (dibulatkan sekali per dokumen).
 */
const expectedAccurateTotal = ({ detailItem, taxable, inclusiveTax }) => {
  let base = D(0);
  let taxBase = D(0);
  for (const l of detailItem) {
    const amt = D(l.quantity).mul(D(l.unitPrice)).sub(D(l.itemCashDiscount ?? 0));
    base = base.add(amt);
    if (l.useTax1) taxBase = taxBase.add(amt);
  }
  if (!taxable || inclusiveTax) return r2(base);
  return r2(base.add(computeDocumentTax(taxBase, false)));
};

/** Payload Retur Penjualan dari Faktur */
const buildReturnPayload = ({ ret, invoice, detailItem, transDate, accurateBranchId }) => ({
  customerNo:       invoice.customer.customerNo,
  transDate,
  returnType:       "INVOICE",
  invoiceId:        Number(invoice.accurateInvoiceId),
  returnStatusType: ret.goodsStatus,
  description:      ret.reason,
  taxable:          invoice.taxable ?? false,
  inclusiveTax:     invoice.inclusiveTax ?? false,
  ...(accurateBranchId ? { branchId: accurateBranchId } : {}),
  detailItem,
});

/** Payload Penerimaan Penjualan minus atas faktur (uang keluar ke client) */
const buildRefundReceiptPayload = ({ ret, invoice, bankId, transDate, accurateBranchId }) => {
  const minus = -Number(ret.refundAmount);
  return {
    customerNo:    invoice.customer.customerNo,
    transDate,
    description:   ret.reason,
    bankId,
    // "Tunai/Lainnya" — sama dengan penerimaan minus refund DP (FIN-040)
    paymentMethod: "CASH_OTHER",
    chequeAmount:  minus,
    totalPayment:  minus,
    ...(accurateBranchId ? { branchId: accurateBranchId } : {}),
    detailInvoice: [{ invoiceId: Number(invoice.accurateInvoiceId), paymentAmount: minus }],
  };
};

module.exports = {
  accurateDate,
  findSiLine,
  buildReturnLines,
  expectedAccurateTotal,
  buildReturnPayload,
  buildRefundReceiptPayload,
};
