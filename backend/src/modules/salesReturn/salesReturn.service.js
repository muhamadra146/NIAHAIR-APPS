'use strict';

// ── FIN-042: Retur Penjualan dari Invoice ─────────────────────────────────────
// Keputusan owner 2026-12-05 (rencana production no. 27): pola sama dengan Accurate —
// Retur Penjualan "dari Faktur" + Penerimaan Penjualan minus — agar tidak salah masuk Accurate.
//   · barang & jasa; Pengembalian Barang dipilih seperti Accurate (dikembalikan / tidak / sebagian)
//   · uang kembali lewat Penerimaan minus, kas/bank dipilih (Metode Pembayaran)
//   · dibuat Super Admin, Owner, Manager; alasan wajib; batal hanya Super Admin / Owner
//   · komisi TIDAK dipotong otomatis — retur jasa masuk daftar tinjauan Finance (27f B)
// Alur: simpan PENDING (qty ditahan) → kirim Accurate → POSTED (stok, invoice). Gagal di Accurate
// tanpa sisa dokumen → retur dihapus lagi (tidak ada yang berubah).

const { Prisma }      = require("@prisma/client");
const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const prisma   = require("../../config/prisma");
const logger   = require("../../utils/logger");
const { dailyPrefix, nextDailyNumber } = require("../../utils/dailyNumber");
const { wibDayStart, wibDayEnd } = require("../../utils/date");
const { validatePeriodOpen } = require("../inventory/inventory.period.service");
const { toBaseQty }          = require("../inventory/inventory.conversion");
const { getAccurateBranchId } = require("../branch/branch.repository");
const { resolveInvoiceStatus } = require("../invoice/invoice.status");
const { handleInvoicePaid }    = require("../invoice/invoice.workflow");
const repo = require("./salesReturn.repository");
const calc = require("./salesReturn.calc");
const { pushSalesReturnToAccurate, deleteSalesReturnFromAccurate } = require("./salesReturn.accurate.service");

const D = (v) => new Prisma.Decimal(String(v ?? 0));

/** Error perhitungan (calc) → AppError 422 */
const asAppError = (fn) => {
  try {
    return fn();
  } catch (err) {
    if (err.code === "UNPROCESSABLE") throw new AppError(err.message, StatusCodes.UNPROCESSABLE_ENTITY);
    throw err;
  }
};

/** Alasan invoice belum bisa diretur, atau null */
const returnBlocker = (invoice) => {
  if (invoice.status === "CANCELLED") return "Invoice sudah dibatalkan";
  if (!["PAID", "PARTIAL"].includes(invoice.status)) {
    return "Invoice belum dibayar — ubah atau batalkan invoice-nya, bukan diretur";
  }
  if (!invoice.accurateInvoiceId) {
    return "Invoice belum terkirim ke Accurate. Tunggu sinkron selesai, lalu coba lagi.";
  }
  if ((invoice.payments ?? []).some((p) => !p.accurateReceiptId)) {
    return "Ada pembayaran invoice yang belum terkirim ke Accurate. Tunggu sinkron selesai, lalu coba lagi.";
  }
  if (!invoice.customer?.customerNo) return "Pelanggan belum terkirim ke Accurate";
  if ((invoice.salesReturns ?? []).some((r) => r.status === "PENDING")) {
    return "Masih ada retur invoice ini yang belum selesai terkirim ke Accurate — Kirim ulang atau Batalkan dulu";
  }
  return null;
};

/** Metode pengembalian → akun kas/bank Accurate */
const resolveRefundBank = async (paymentMethodId) => {
  if (!paymentMethodId) throw new AppError("Pilih cara uang dikembalikan", StatusCodes.UNPROCESSABLE_ENTITY);
  const method = await repo.findPaymentMethodWithAccount(paymentMethodId);
  if (!method || method.isActive === false) {
    throw new AppError("Cara pengembalian tidak ditemukan atau nonaktif", StatusCodes.UNPROCESSABLE_ENTITY);
  }
  const bankId = method.cashAccount?.accurateAccountId ?? null;
  if (!bankId) {
    throw new AppError(`Metode ${method.name} belum punya akun kas/bank Accurate — atur di Pengaturan → Metode Pembayaran`, StatusCodes.UNPROCESSABLE_ENTITY);
  }
  return bankId;
};

// ── Baca ──────────────────────────────────────────────────────────────────────

/** Baris yang bisa diretur + sisa tagihan (form retur) */
const getReturnable = async (invoiceId) => {
  const invoice = await repo.findInvoiceForReturn(invoiceId);
  if (!invoice) throw new AppError("Invoice tidak ditemukan", StatusCodes.NOT_FOUND);
  return {
    invoiceId:         invoice.id,
    invoiceNo:         invoice.invoiceNo,
    status:            invoice.status,
    grandTotal:        invoice.grandTotal,
    outstandingAmount: invoice.outstandingAmount,
    blocker:           returnBlocker(invoice),
    lines:             invoice.status === "CANCELLED" ? [] : calc.returnableLines(invoice),
  };
};

const listByInvoice = (invoiceId) => repo.findByInvoice(invoiceId);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const STATUSES = ["PENDING", "POSTED", "CANCELLED"];

/** Daftar retur per cabang & tanggal retur (WIB) */
const listSalesReturns = ({ branchId, startDate, endDate, status } = {}) => {
  for (const d of [startDate, endDate]) {
    if (d && !DATE_RE.test(d)) throw new AppError("Format tanggal harus TTTT-BB-HH", StatusCodes.BAD_REQUEST);
  }
  if (status && !STATUSES.includes(status)) throw new AppError("Status retur tidak valid", StatusCodes.BAD_REQUEST);
  return repo.findByDateRange({
    branchId: branchId || undefined,
    status:   status || undefined,
    start:    startDate ? wibDayStart(startDate) : undefined,
    end:      endDate ? wibDayEnd(endDate) : undefined,
  });
};

const getSalesReturn = async (id) => {
  const ret = await repo.findById(id);
  if (!ret) throw new AppError("Retur penjualan tidak ditemukan", StatusCodes.NOT_FOUND);
  return ret;
};

// ── Buat ──────────────────────────────────────────────────────────────────────

/**
 * @param {string} invoiceId
 * @param {{ reason: string, paymentMethodId?: string|null, items: Array<{ invoiceItemId, qty, goodsReturned? }> }} body
 * @param {{ id?: string, employeeId?: string }} user
 */
const createSalesReturn = async (invoiceId, body, user = {}) => {
  const reason = String(body.reason ?? "").trim();
  const invoice = await repo.findInvoiceForReturn(invoiceId);
  if (!invoice) throw new AppError("Invoice tidak ditemukan", StatusCodes.NOT_FOUND);

  const blocker = returnBlocker(invoice);
  if (blocker) throw new AppError(blocker, StatusCodes.UNPROCESSABLE_ENTITY);

  // Cek awal (di luar transaksi) — dihitung ulang di dalam transaksi setelah invoice dikunci
  const draft  = asAppError(() => calc.buildReturnPlan(invoice, body.items));
  const refund = asAppError(() => calc.computeRefund(invoice, draft.returnAmount));
  if (refund.gt(0)) await resolveRefundBank(body.paymentMethodId);
  if (draft.hasStockReturn) await validatePeriodOpen(new Date());

  const prefix   = dailyPrefix("RJ");
  const returnNo = nextDailyNumber(prefix, await repo.findLastReturnNo(prefix));

  const { id } = await prisma.$transaction(async (tx) => {
    await repo.lockInvoice(tx, invoiceId);
    const fresh = await repo.findInvoiceForReturn(invoiceId, tx);
    const freshBlocker = returnBlocker(fresh);
    if (freshBlocker) throw new AppError(freshBlocker, StatusCodes.UNPROCESSABLE_ENTITY);
    const plan         = asAppError(() => calc.buildReturnPlan(fresh, body.items));
    const refundAmount = asAppError(() => calc.computeRefund(fresh, plan.returnAmount));

    return repo.createPending(tx, {
      returnNo,
      invoiceId,
      branchId:              fresh.branchId,
      customerId:            fresh.customerId,
      returnDate:            new Date(),
      reason,
      goodsStatus:           plan.goodsStatus,
      status:                "PENDING",
      returnAmount:          plan.returnAmount,
      taxAmount:             plan.taxAmount,
      refundAmount,
      refundPaymentMethodId: refundAmount.gt(0) ? body.paymentMethodId : null,
      commissionReview:      plan.needsCommissionReview ? "PENDING" : "NOT_NEEDED",
      createdBy:             user.id ?? null,
      createdByEmployeeId:   user.employeeId ?? null,
      items: plan.items.map((i) => ({
        invoiceItemId: i.invoiceItemId,
        itemId:        i.itemId,
        unitId:        i.unitId,
        qty:           i.qty,
        amount:        i.amount,
        taxAmount:     i.taxAmount,
        isMaterial:    i.isMaterial,
        goodsReturned: i.goodsReturned,
      })),
    });
  });

  try {
    return await processPending(id, user);
  } catch (err) {
    const ret = await repo.findById(id).catch(() => null);
    if (ret?.status === "PENDING") {
      if (!ret.accurateReturnId && !ret.accurateRefundReceiptId) {
        // Tidak ada dokumen tertinggal di Accurate → retur dibuang, tidak ada yang berubah
        try {
          await repo.remove(id);
        } catch (e) {
          logger.warn(`[sales return] gagal membuang retur ${id}: ${e.message}`);
        }
      } else {
        err.message = `${err.message} Retur tersimpan sebagai "Belum selesai" di invoice: tekan Kirim ulang atau Batalkan.`;
      }
    }
    throw err;
  }
};

/** Penyimpan langkah Accurate (dipakai kirim & hapus) */
const storeFor = (id) => ({
  saveReturnDoc:     (data) => repo.update(id, data),
  saveReceiptDoc:    (data) => repo.update(id, data),
  saveAmounts:       (data) => repo.update(id, data),
  saveCashDiscounts: async (map) => {
    for (const [itemId, disc] of map) await repo.updateItemCashDiscount(itemId, disc);
  },
});

const priorMap = (rows) => {
  const map = new Map();
  for (const r of rows) {
    const cur = map.get(r.invoiceItemId) ?? { qty: D(0), cashDiscount: D(0) };
    map.set(r.invoiceItemId, { qty: cur.qty.add(D(r.qty)), cashDiscount: cur.cashDiscount.add(D(r.accurateCashDiscount)) });
  }
  return map;
};

/** Kirim ke Accurate lalu posting (dipakai saat buat & Kirim ulang) */
const processPending = async (id, user = {}) => {
  const ret = await repo.findById(id);
  if (!ret) throw new AppError("Retur penjualan tidak ditemukan", StatusCodes.NOT_FOUND);
  if (ret.status !== "PENDING") throw new AppError("Retur ini sudah selesai diproses", StatusCodes.CONFLICT);

  const invoice = await repo.findInvoiceForReturn(ret.invoiceId);
  const bankId  = D(ret.refundAmount).gt(0) && !ret.accurateRefundReceiptId
    ? await resolveRefundBank(ret.refundPaymentMethodId)
    : null;
  const accurateBranchId = await getAccurateBranchId(ret.branchId);
  const prior = priorMap(await repo.findOtherActiveItems(ret.invoiceId, id));

  const { returnAmount, refundAmount } = await pushSalesReturnToAccurate({
    ret, invoice, prior, bankId, accurateBranchId, store: storeFor(id),
  });

  const { becamePaid } = await postReturn(id, { returnAmount, refundAmount }, user);
  if (becamePaid) {
    await handleInvoicePaid(ret.invoiceId, user.id).catch((e) =>
      logger.warn(`[sales return] alur lunas invoice ${ret.invoiceId} gagal: ${e.message}`));
  }
  return repo.findById(id);
};

/** PENDING → POSTED: stok kembali, total retur & sisa tagihan invoice */
const postReturn = (id, { returnAmount, refundAmount }, user) =>
  prisma.$transaction(async (tx) => {
    const { count } = await repo.transitionStatus(tx, id, "PENDING", { status: "POSTED", returnAmount, refundAmount });
    if (count === 0) throw new AppError("Retur ini sudah diproses", StatusCodes.CONFLICT);

    const ret = await repo.findById(id, tx);
    await repo.lockInvoice(tx, ret.invoiceId);
    const invoice = await repo.findInvoiceBalance(tx, ret.invoiceId);

    const returnTotal = D(invoice.returnTotal).add(D(returnAmount));
    const refundTotal = D(invoice.refundTotal).add(D(refundAmount));
    const { outstanding, received } = calc.invoiceBalanceAfter(invoice, { returnTotal, refundTotal });
    const newStatus = resolveInvoiceStatus(outstanding, received);
    await repo.updateInvoiceBalance(tx, invoice.id, { returnTotal, refundTotal, outstandingAmount: outstanding, status: newStatus });
    if (newStatus !== invoice.status) {
      await repo.createInvoiceStatusHistory(tx, {
        invoiceId: invoice.id, oldStatus: invoice.status, newStatus,
        notes: `Retur penjualan ${ret.returnNo}`, createdBy: user.id ?? null,
      });
    }

    // Barang / bahan baku yang dikembalikan masuk lagi ke gudang asal penjualan
    for (const it of ret.items) {
      if (!it.goodsReturned) continue;
      const sale = await repo.findSaleMovement(tx, it.invoiceItemId);
      const warehouseId = sale?.warehouseId ?? (await repo.findWarehouseForBranch(tx, ret.branchId))?.id;
      if (!warehouseId) {
        throw new AppError("Cabang invoice belum punya gudang — barang retur tidak bisa dikembalikan ke stok", StatusCodes.UNPROCESSABLE_ENTITY);
      }
      const baseQty = await toBaseQty(tx, it.itemId, it.unitId, it.qty);
      const movementId = await repo.applyStockMovement(tx, {
        warehouseId,
        itemId:        it.itemId,
        qtyChange:     baseQty,
        unitCost:      sale?.unitCost ?? null,
        salesReturnId: id,
        returnNo:      ret.returnNo,
        notes:         `Retur penjualan ${ret.returnNo} dari ${ret.invoice.invoiceNo}: ${it.item.name}`,
        createdBy:     user.id,
        createdByEmployeeId: user.employeeId,
      });
      await repo.linkItemMovement(tx, it.id, movementId);
    }

    return { becamePaid: invoice.status !== "PAID" && newStatus === "PAID" };
  });

/** Kirim ulang retur yang belum selesai */
const retrySalesReturn = async (id, user = {}) => processPending(id, user);

// ── Batal (Super Admin / Owner) ───────────────────────────────────────────────

const cancelSalesReturn = async (id, { reason }, user = {}) => {
  const ret = await repo.findById(id);
  if (!ret) throw new AppError("Retur penjualan tidak ditemukan", StatusCodes.NOT_FOUND);
  if (ret.status === "CANCELLED") throw new AppError("Retur sudah dibatalkan", StatusCodes.UNPROCESSABLE_ENTITY);

  const reverseStock = ret.status === "POSTED" && ret.items.some((i) => i.inventoryMovementId);
  if (reverseStock) await validatePeriodOpen(new Date());

  // Accurate dulu: penerimaan minus lalu retur. Ditolak = data aplikasi tidak berubah.
  await deleteSalesReturnFromAccurate({ ret, store: storeFor(id) });

  const cancelData = {
    status:       "CANCELLED",
    cancelledAt:  new Date(),
    cancelledBy:  user.id ?? null,
    cancelReason: String(reason ?? "").trim(),
  };

  await prisma.$transaction(async (tx) => {
    const { count } = await repo.transitionStatus(tx, id, ret.status, cancelData);
    if (count === 0) throw new AppError("Retur ini sudah diproses permintaan lain", StatusCodes.CONFLICT);
    if (ret.status !== "POSTED") return; // PENDING: belum mengubah stok / invoice

    await repo.lockInvoice(tx, ret.invoiceId);
    const invoice = await repo.findInvoiceBalance(tx, ret.invoiceId);
    const returnTotal = Prisma.Decimal.max(D(0), D(invoice.returnTotal).sub(D(ret.returnAmount)));
    const refundTotal = Prisma.Decimal.max(D(0), D(invoice.refundTotal).sub(D(ret.refundAmount)));
    const { outstanding, received } = calc.invoiceBalanceAfter(invoice, { returnTotal, refundTotal });
    const newStatus = resolveInvoiceStatus(outstanding, received);
    await repo.updateInvoiceBalance(tx, invoice.id, { returnTotal, refundTotal, outstandingAmount: outstanding, status: newStatus });
    if (newStatus !== invoice.status) {
      await repo.createInvoiceStatusHistory(tx, {
        invoiceId: invoice.id, oldStatus: invoice.status, newStatus,
        notes: `Retur penjualan ${ret.returnNo} dibatalkan`, createdBy: user.id ?? null,
      });
    }

    for (const it of ret.items) {
      if (!it.inventoryMovementId) continue;
      const mv = await repo.findMovement(tx, it.inventoryMovementId);
      if (!mv) continue;
      await repo.applyStockMovement(tx, {
        warehouseId:   mv.warehouseId,
        itemId:        mv.inventory.itemId,
        qtyChange:     D(mv.qtyChange).negated(),
        unitCost:      mv.unitCost,
        salesReturnId: id,
        returnNo:      ret.returnNo,
        notes:         `Batal retur penjualan ${ret.returnNo}: ${it.item.name}`,
        createdBy:     user.id,
        createdByEmployeeId: user.employeeId,
      });
    }
  });

  return repo.findById(id);
};

// ── Tinjauan komisi retur jasa (27f B) ────────────────────────────────────────

/** Retur jasa yang komisinya perlu ditinjau Finance, beserta usulan potongan per staf */
const listCommissionReview = async ({ status = "PENDING", branchId } = {}) => {
  if (!["PENDING", "DONE"].includes(status)) {
    throw new AppError("Status tinjauan harus PENDING atau DONE", StatusCodes.BAD_REQUEST);
  }
  const rows = await repo.findCommissionReview({ status, branchId });
  return rows.map((ret) => ({
    id:                    ret.id,
    returnNo:              ret.returnNo,
    returnDate:            ret.returnDate,
    reason:                ret.reason,
    returnAmount:          ret.returnAmount,
    commissionReview:      ret.commissionReview,
    commissionReviewedAt:  ret.commissionReviewedAt,
    commissionReviewNotes: ret.commissionReviewNotes,
    invoice:               ret.invoice,
    customer:              ret.customer,
    branch:                ret.branch,
    lines: ret.items.map((it) => {
      const lineQty = D(it.invoiceItem.qty);
      const ratio   = lineQty.isZero() ? D(0) : D(it.qty).div(lineQty);
      return {
        invoiceItemId: it.invoiceItemId,
        itemName:      it.item.name,
        itemCode:      it.item.itemCode,
        qty:           it.qty,
        lineQty,
        amount:        it.amount,
        commissions:   it.invoiceItem.commissions.map((c) => ({
          id:               c.id,
          employee:         c.employee,
          commissionAmount: c.commissionAmount,
          status:           c.status,
          inPayroll:        !!c.payrollId,
          isManualOverride: c.isManualOverride,
          // Usulan: komisi × bagian yang diretur (dibulatkan ke rupiah) — keputusan tetap di Finance
          proposedCut:      D(c.commissionAmount).mul(ratio).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP),
        })),
      };
    }),
  }));
};

const markCommissionReviewed = async (id, { notes }, user = {}) => {
  const ret = await repo.findById(id);
  if (!ret) throw new AppError("Retur penjualan tidak ditemukan", StatusCodes.NOT_FOUND);
  if (ret.status !== "POSTED") throw new AppError("Hanya retur yang sudah selesai yang bisa ditinjau komisinya", StatusCodes.UNPROCESSABLE_ENTITY);
  if (ret.commissionReview !== "PENDING") {
    throw new AppError("Komisi retur ini tidak perlu / sudah ditinjau", StatusCodes.UNPROCESSABLE_ENTITY);
  }
  await repo.update(id, {
    commissionReview:      "DONE",
    commissionReviewedBy:  user.id ?? null,
    commissionReviewedAt:  new Date(),
    commissionReviewNotes: String(notes ?? "").trim(),
  });
  return repo.findById(id);
};

module.exports = {
  returnBlocker,
  getReturnable,
  listByInvoice,
  listSalesReturns,
  getSalesReturn,
  createSalesReturn,
  retrySalesReturn,
  cancelSalesReturn,
  listCommissionReview,
  markCommissionReviewed,
};
