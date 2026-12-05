'use strict';

// ── FIN-042: perhitungan retur penjualan (pure — tanpa DB / Accurate) ────────
//
// Nilai baris = harga yang dibayar client untuk baris itu: harga × qty − diskon baris,
// + PPN (bila PPN di luar harga), − bagian diskon membership nominal. Σ nilai baris = grand total.
// Retur sebagian qty = nilai baris × qty retur ÷ qty baris; retur yang menghabiskan sisa
// qty sebuah baris mengambil SISA nilai (tidak ada selisih pembulatan tertinggal).
// Bahan baku (isMaterial, kelompok lineGroup yang sama) ikut diretur sebanding dengan qty layanan,
// bernilai 0 di aplikasi (nilainya bagian dari baris layanan; di Accurate harga bahan dipisah).

const { Prisma } = require("@prisma/client");
const { isMemberDiscountEligible } = require("../membership/membership.discount");

const D    = (v) => new Prisma.Decimal(String(v ?? 0));
const ZERO = D(0);
const r2   = (d) => D(d).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
const r4   = (d) => D(d).toDecimalPlaces(4, Prisma.Decimal.ROUND_HALF_UP);

/** Retur yang masih berlaku (belum dibatalkan) — menahan qty */
const ACTIVE_RETURN_STATUSES = ["PENDING", "POSTED"];

/**
 * Bagian diskon membership NOMINAL per baris (sama dengan pembagian di invoice.sync.mapper):
 * dibagi ke baris yang dapat diskon member sebanding harga × qty; baris terakhir menyerap sisa.
 * Membership persen sudah ada di diskon baris → tidak ada bagian di sini.
 * @returns {Map<string, Prisma.Decimal>} invoiceItemId → bagian diskon
 */
const membershipShares = (invoice) => {
  const shares = new Map();
  const total  = D(invoice.membershipDiscountTotal);
  if (total.lte(0)) return shares;
  const isFixed = Math.abs(Number(invoice.subtotal) + Number(invoice.totalTax ?? 0) - Number(total) - Number(invoice.grandTotal)) < 0.01;
  if (!isFixed) return shares;

  const billable = invoice.items.filter((l) => !l.isMaterial);
  const eligible = billable.filter((l) => isMemberDiscountEligible(l.item, invoice.membership, false));
  const lines    = eligible.length > 0 ? eligible : billable;
  const base     = lines.reduce((s, l) => s + Number(l.price) * Number(l.qty), 0);
  if (!(base > 0)) return shares;

  let distributed = 0;
  lines.forEach((l, idx) => {
    const isLast = idx === lines.length - 1;
    const share  = isLast
      ? Number(total) - distributed
      : Math.round(((Number(l.price) * Number(l.qty)) / base) * Number(total));
    shares.set(l.id, D(share));
    distributed += share;
  });
  return shares;
};

/**
 * Nilai (harga dibayar client) & bagian PPN tiap baris layanan/barang invoice.
 * PPN dokumen (totalTax, sudah dibulatkan) dibagi ke baris kena PPN sebanding dasar pajaknya.
 * Selisih pembulatan ditaruh di baris terakhir agar Σ nilai = grand total.
 * @returns {Map<string, { value: Prisma.Decimal, tax: Prisma.Decimal }>}
 */
const invoiceLineValues = (invoice) => {
  const lines     = invoice.items.filter((l) => !l.isMaterial);
  const gross     = (l) => D(l.price).mul(D(l.qty)).sub(D(l.discount));
  const taxable   = lines.filter((l) => l.taxable && invoice.taxable);
  const taxBase   = taxable.reduce((s, l) => s.add(gross(l)), ZERO);
  const totalTax  = D(invoice.totalTax);
  const members   = membershipShares(invoice);

  // PPN per baris (sebanding dasar pajak, dibulatkan ke rupiah seperti PPN dokumen)
  const taxOf = new Map();
  let taxLeft = totalTax;
  taxable.forEach((l, idx) => {
    const t = idx === taxable.length - 1 || taxBase.isZero()
      ? taxLeft
      : totalTax.mul(gross(l)).div(taxBase).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP);
    taxOf.set(l.id, t);
    taxLeft = taxLeft.sub(t);
  });

  const result = new Map();
  let sum = ZERO;
  for (const l of lines) {
    const tax    = taxOf.get(l.id) ?? ZERO;
    // PPN termasuk harga → gross sudah memuat PPN; PPN di luar harga → ditambah
    const before = invoice.inclusiveTax ? gross(l) : gross(l).add(tax);
    const member = members.get(l.id) ?? ZERO;
    const value  = r2(before.sub(member));
    // Bagian PPN ikut turun sebanding bila ada diskon membership nominal
    const lineTax = before.gt(0) ? r2(tax.mul(value).div(before)) : ZERO;
    result.set(l.id, { value, tax: lineTax });
    sum = sum.add(value);
  }

  // Selisih pembulatan → baris terakhir yang bernilai
  const diff = D(invoice.grandTotal).sub(sum);
  if (!diff.isZero()) {
    const last = [...lines].reverse().find((l) => result.get(l.id).value.gt(0)) ?? lines[lines.length - 1];
    if (last) {
      const cur = result.get(last.id);
      result.set(last.id, { value: cur.value.add(diff), tax: cur.tax });
    }
  }
  return result;
};

/**
 * Qty & nilai yang sudah diretur per baris invoice dari retur yang masih berlaku.
 * @param {Array<{ status, items: Array<{ invoiceItemId, qty, amount, taxAmount, accurateCashDiscount }> }>} returns
 */
const returnedByLine = (returns) => {
  const map = new Map();
  for (const ret of returns ?? []) {
    if (!ACTIVE_RETURN_STATUSES.includes(ret.status)) continue;
    for (const it of ret.items ?? []) {
      const cur = map.get(it.invoiceItemId) ?? { qty: ZERO, amount: ZERO, tax: ZERO, cashDiscount: ZERO };
      map.set(it.invoiceItemId, {
        qty:          cur.qty.add(D(it.qty)),
        amount:       cur.amount.add(D(it.amount)),
        tax:          cur.tax.add(D(it.taxAmount)),
        cashDiscount: cur.cashDiscount.add(D(it.accurateCashDiscount)),
      });
    }
  }
  return map;
};

/**
 * Baris yang bisa diretur (untuk form): qty & nilai sisa per baris layanan/barang.
 */
const returnableLines = (invoice) => {
  const values   = invoiceLineValues(invoice);
  const returned = returnedByLine(invoice.salesReturns);
  return invoice.items.filter((l) => !l.isMaterial).map((l) => {
    const { value, tax } = values.get(l.id);
    const done = returned.get(l.id) ?? { qty: ZERO, amount: ZERO };
    const remainingQty   = Prisma.Decimal.max(ZERO, D(l.qty).sub(done.qty));
    const remainingValue = Prisma.Decimal.max(ZERO, value.sub(done.amount));
    const materials = invoice.items.filter((m) => m.isMaterial && l.lineGroup && m.lineGroup === l.lineGroup);
    return {
      invoiceItemId:   l.id,
      itemId:          l.itemId,
      itemCode:        l.item?.itemCode ?? null,
      itemName:        l.item?.name ?? null,
      itemType:        l.item?.itemType ?? null,
      unitName:        l.unit?.name ?? null,
      qty:             D(l.qty),
      value,
      tax,
      returnedQty:     done.qty,
      remainingQty,
      remainingValue,
      hasCommission:   !!l.item?.commissionCategoryId || (l.commissions?.length ?? 0) > 0,
      materials:       materials.map((m) => ({ invoiceItemId: m.id, itemName: m.item?.name ?? null, qty: D(m.qty), unitName: m.unit?.name ?? null })),
    };
  });
};

/** Pengembalian Barang (Accurate returnStatusType) dari pilihan per baris stok */
const deriveGoodsStatus = (stockFlags) => {
  if (stockFlags.length === 0) return "RETURNED"; // hanya jasa — sama dengan retur jasa tim (SRT.2025.08.00004)
  if (stockFlags.every(Boolean)) return "RETURNED";
  if (stockFlags.every((f) => !f)) return "NOT_RETURNED";
  return "PARTIALLY_RETURNED";
};

const unprocessable = (message) => Object.assign(new Error(message), { code: "UNPROCESSABLE" });

/**
 * Susun rencana retur dari permintaan kasir.
 * @param {object} invoice  invoice + items(item, unit, commissions) + salesReturns(items) + membership
 * @param {Array<{ invoiceItemId: string, qty: number, goodsReturned?: boolean }>} request
 * @returns {{ items: object[], returnAmount, taxAmount, goodsStatus, needsCommissionReview, hasStockReturn }}
 *   items: baris SalesReturnItem (layanan/barang + bahan bakunya)
 * @throws Error(code UNPROCESSABLE) bila permintaan tidak valid
 */
const buildReturnPlan = (invoice, request) => {
  const values   = invoiceLineValues(invoice);
  const returned = returnedByLine(invoice.salesReturns);
  const byId     = new Map(invoice.items.map((l) => [l.id, l]));
  const seen     = new Set();

  const items = [];
  const stockFlags = [];
  let returnAmount = ZERO;
  let taxAmount    = ZERO;
  let needsCommissionReview = false;

  for (const req of request) {
    const line = byId.get(req.invoiceItemId);
    if (!line) throw unprocessable("Baris yang diretur tidak ada di invoice ini");
    if (line.isMaterial) throw unprocessable(`Bahan baku "${line.item?.name ?? ""}" tidak bisa diretur sendiri — ikut layanannya`);
    if (seen.has(line.id)) throw unprocessable(`Baris "${line.item?.name ?? ""}" dipilih dua kali`);
    seen.add(line.id);

    const qty = r4(req.qty);
    if (qty.lte(0)) throw unprocessable(`Qty retur "${line.item?.name ?? ""}" harus lebih dari 0`);

    const done         = returned.get(line.id) ?? { qty: ZERO, amount: ZERO, tax: ZERO, cashDiscount: ZERO };
    const remainingQty = D(line.qty).sub(done.qty);
    if (qty.gt(remainingQty)) {
      throw unprocessable(`Qty retur "${line.item?.name ?? ""}" melebihi sisa yang bisa diretur (sisa ${remainingQty.toString()})`);
    }

    const { value, tax } = values.get(line.id);
    const isLastPart = qty.eq(remainingQty);
    const amount = isLastPart ? value.sub(done.amount) : r2(value.mul(qty).div(D(line.qty)));
    const lineTax = isLastPart ? tax.sub(done.tax) : r2(tax.mul(qty).div(D(line.qty)));

    const isStock = line.item?.itemType === "INVENTORY";
    const materials = invoice.items.filter((m) => m.isMaterial && line.lineGroup && m.lineGroup === line.lineGroup);
    // Invoice lama tanpa kelompok bahan baku: bahan tidak tertaut ke layanan → tidak bisa dipecah
    if (!line.lineGroup && invoice.items.some((m) => m.isMaterial && !m.lineGroup)) {
      throw unprocessable("Invoice lama ini punya bahan baku tanpa kelompok layanan — retur belum didukung. Hubungi Super Admin.");
    }
    const goodsReturned = req.goodsReturned === true;
    if (isStock || materials.length > 0) stockFlags.push(goodsReturned);

    items.push({
      invoiceItemId: line.id,
      itemId:        line.itemId,
      unitId:        line.unitId,
      qty,
      amount,
      taxAmount:     lineTax,
      isMaterial:    false,
      goodsReturned: isStock ? goodsReturned : false,
      // dipakai mapper Accurate: sisa diskon faktur untuk retur terakhir sebuah baris
      _isLastPart:   isLastPart,
      _lineQty:      D(line.qty),
      _priorCashDiscount: done.cashDiscount,
    });

    for (const m of materials) {
      const mDone = returned.get(m.id) ?? { qty: ZERO, cashDiscount: ZERO };
      const mQty  = isLastPart ? D(m.qty).sub(mDone.qty) : r4(D(m.qty).mul(qty).div(D(line.qty)));
      if (mQty.lte(0)) continue;
      items.push({
        invoiceItemId: m.id,
        itemId:        m.itemId,
        unitId:        m.unitId,
        qty:           mQty,
        amount:        ZERO,
        taxAmount:     ZERO,
        isMaterial:    true,
        goodsReturned,
        _isLastPart:   isLastPart,
        _lineQty:      D(m.qty),
        _priorCashDiscount: mDone.cashDiscount,
      });
    }

    returnAmount = returnAmount.add(amount);
    taxAmount    = taxAmount.add(lineTax);
    if (!!line.item?.commissionCategoryId || (line.commissions?.length ?? 0) > 0) needsCommissionReview = true;
  }

  if (items.length === 0) throw unprocessable("Pilih minimal satu baris yang diretur");

  return {
    items,
    returnAmount: r2(returnAmount),
    taxAmount:    r2(taxAmount),
    goodsStatus:  deriveGoodsStatus(stockFlags),
    needsCommissionReview,
    hasStockReturn: items.some((i) => i.goodsReturned),
  };
};

/**
 * Uang yang dikembalikan = nilai retur − sisa tagihan sebelum retur (FIN-042).
 * Invoice Sebagian: retur harus menutup sisa tagihan; retur yang lebih kecil → ubah invoice saja.
 */
const computeRefund = ({ status, outstandingAmount }, returnAmount) => {
  const outstanding = Prisma.Decimal.max(ZERO, D(outstandingAmount));
  if (status === "PARTIAL" && D(returnAmount).lt(outstanding)) {
    throw unprocessable(
      `Nilai retur (Rp ${Number(returnAmount).toLocaleString("id-ID")}) lebih kecil dari sisa tagihan ` +
      `(Rp ${Number(outstanding).toLocaleString("id-ID")}). Untuk invoice yang belum lunas, ubah invoice-nya saja.`,
    );
  }
  return Prisma.Decimal.max(ZERO, D(returnAmount).sub(outstanding));
};

/**
 * Sisa tagihan & status invoice setelah total retur/uang kembali berubah.
 * sisa = grandTotal − DP − dibayar − (retur − dikembalikan), minimal 0.
 */
const invoiceBalanceAfter = (invoice, { returnTotal, refundTotal }) => {
  const outstanding = Prisma.Decimal.max(
    ZERO,
    D(invoice.grandTotal).sub(D(invoice.totalDeposit)).sub(D(invoice.paidAmount)).sub(D(returnTotal).sub(D(refundTotal))),
  );
  const received = D(invoice.totalDeposit).add(D(invoice.paidAmount)).sub(D(refundTotal));
  return { outstanding, received };
};

module.exports = {
  ACTIVE_RETURN_STATUSES,
  membershipShares,
  invoiceLineValues,
  returnedByLine,
  returnableLines,
  deriveGoodsStatus,
  buildReturnPlan,
  computeRefund,
  invoiceBalanceAfter,
};
