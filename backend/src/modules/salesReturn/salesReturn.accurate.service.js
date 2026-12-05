'use strict';

// ── FIN-042: kirim retur penjualan ke Accurate ────────────────────────────────
// Accurate dulu, data aplikasi kemudian (sama dengan refund DP, FIN-040):
//   1. baca faktur di Accurate (detail.do) → baris retur dari baris faktur;
//   2. Retur Penjualan dari Faktur; total Accurate harus sama dengan nilai retur aplikasi
//      (toleransi pembulatan Rp 2) — beda lebih → retur dihapus lagi dan ditolak;
//   3. Penerimaan Penjualan minus sebesar uang yang dikembalikan (bila ada).
// Nomor dokumen disimpan segera setelah tiap langkah berhasil → percobaan ulang tidak membuat
// dokumen ganda. Gagal di langkah 3 → retur yang baru dibuat dihapus lagi.

const { Prisma }      = require("@prisma/client");
const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const logger   = require("../../utils/logger");
const { requestWithRetry, deleteAccurateDocument } = require("../accurate/accurate.document");
const mapper = require("./salesReturn.sync.mapper");

const D = (v) => new Prisma.Decimal(String(v ?? 0));
const AMOUNT_TOLERANCE = 2; // rupiah — selisih pembulatan PPN / harga per unit

const reasonOf = (resp) => (Array.isArray(resp?.d) ? resp.d.join("; ") : String(resp?.d ?? resp?.e ?? "ditolak Accurate"));

const callAccurate = async (endpoint, body, label) => {
  let resp;
  try {
    resp = await requestWithRetry(endpoint, { method: "POST", body });
  } catch (err) {
    throw new AppError(`Gagal menghubungi Accurate saat membuat ${label}: ${err.message}. Coba lagi.`, StatusCodes.BAD_GATEWAY);
  }
  if (!resp?.s || !resp.r?.id) {
    throw new AppError(`Accurate menolak ${label}: ${reasonOf(resp)}`, StatusCodes.UNPROCESSABLE_ENTITY);
  }
  return resp.r;
};

/** Baca faktur penjualan di Accurate (hanya membaca) */
const fetchInvoiceLines = async (accurateInvoiceId) => {
  let resp;
  try {
    resp = await requestWithRetry(`/sales-invoice/detail.do?id=${accurateInvoiceId}`, { method: "GET" });
  } catch (err) {
    throw new AppError(`Gagal membaca faktur di Accurate: ${err.message}. Coba lagi.`, StatusCodes.BAD_GATEWAY);
  }
  if (!resp?.s) {
    throw new AppError(`Faktur invoice ini tidak bisa dibaca di Accurate: ${reasonOf(resp)}`, StatusCodes.UNPROCESSABLE_ENTITY);
  }
  return resp.d?.detailItem ?? [];
};

/** Total retur menurut Accurate — dari respons simpan, bila tidak ada dibaca ulang */
const readReturnTotal = async (saved) => {
  const direct = saved?.totalAmount ?? saved?.returnAmount;
  if (direct != null) return D(direct);
  const resp = await requestWithRetry(`/sales-return/detail.do?id=${saved.id}`, { method: "GET" }).catch(() => null);
  const v = resp?.s ? (resp.d?.totalAmount ?? resp.d?.returnAmount) : null;
  return v != null ? D(v) : null;
};

const rupiah = (v) => `Rp ${Number(v).toLocaleString("id-ID", { maximumFractionDigits: 2 })}`;

/**
 * @param {object} p
 * @param {object} p.ret       SalesReturn + items(invoiceItem{ qty, accurateInvoiceDetailId, item })
 * @param {object} p.invoice   { accurateInvoiceId, taxable, inclusiveTax, customer{ customerNo } }
 * @param {Map}    p.prior     invoiceItemId → { qty, cashDiscount } dari retur lain yang masih berlaku
 * @param {number|null} p.bankId   akun kas/bank Accurate (wajib bila refundAmount > 0)
 * @param {number|null} p.accurateBranchId
 * @param {object} p.store     penyimpan langkah: saveReturnDoc, saveReceiptDoc, saveCashDiscounts, saveAmounts
 * @returns {{ returnAmount: Prisma.Decimal, refundAmount: Prisma.Decimal }} angka final (mengikuti Accurate)
 */
const pushSalesReturnToAccurate = async ({ ret, invoice, prior, bankId, accurateBranchId, store }) => {
  const transDate = mapper.accurateDate(ret.returnDate);
  let returnAmount = D(ret.returnAmount);
  let refundAmount = D(ret.refundAmount);
  let accurateReturnId = ret.accurateReturnId ?? null;
  let returnCreatedNow = false;

  // 1–2. Retur Penjualan dari Faktur
  if (!accurateReturnId) {
    const siLines = await fetchInvoiceLines(invoice.accurateInvoiceId);
    const { detailItem, cashDiscounts, missing } = mapper.buildReturnLines({
      items: ret.items, siLines, prior, goodsStatus: ret.goodsStatus,
    });
    if (missing.length > 0) {
      throw new AppError(
        `Baris invoice tidak ditemukan di faktur Accurate (${missing.join(", ")}). Faktur di Accurate mungkin sudah diubah — hubungi Super Admin.`,
        StatusCodes.UNPROCESSABLE_ENTITY,
      );
    }

    // Cek sebelum kirim: total yang akan dihitung Accurate harus sama dengan nilai retur aplikasi
    const expected = mapper.expectedAccurateTotal({ detailItem, taxable: invoice.taxable, inclusiveTax: invoice.inclusiveTax });
    if (expected.sub(returnAmount).abs().gt(AMOUNT_TOLERANCE)) {
      throw new AppError(
        `Nilai retur di Accurate (${rupiah(expected)}) berbeda dengan nilai retur aplikasi (${rupiah(returnAmount)}). Retur tidak dikirim — hubungi Super Admin.`,
        StatusCodes.UNPROCESSABLE_ENTITY,
      );
    }

    const payload = mapper.buildReturnPayload({ ret, invoice, detailItem, transDate, accurateBranchId });
    logger.info(`[sales return] retur payload ${JSON.stringify(payload)}`);
    const saved = await callAccurate("/sales-return/save.do", payload, "Retur Penjualan");
    accurateReturnId = saved.id;
    returnCreatedNow = true;
    await store.saveReturnDoc({ accurateReturnId: saved.id, accurateReturnNumber: saved.number ?? null });
    await store.saveCashDiscounts(cashDiscounts);

    // Cek sesudah kirim: pakai angka Accurate agar faktur kembali Lunas tepat Rp 0
    const actual = await readReturnTotal(saved);
    if (actual != null) {
      if (actual.sub(returnAmount).abs().gt(AMOUNT_TOLERANCE)) {
        await deleteAccurateDocument({ resource: "sales-return", id: saved.id, label: "retur penjualan" });
        await store.saveReturnDoc({ accurateReturnId: null, accurateReturnNumber: null });
        throw new AppError(
          `Accurate menghitung retur ${rupiah(actual)}, aplikasi ${rupiah(returnAmount)}. Retur di Accurate dihapus lagi — hubungi Super Admin.`,
          StatusCodes.UNPROCESSABLE_ENTITY,
        );
      }
      if (!actual.eq(returnAmount)) {
        refundAmount = Prisma.Decimal.max(D(0), refundAmount.add(actual.sub(returnAmount)));
        returnAmount = actual;
        await store.saveAmounts({ returnAmount, refundAmount });
      }
    }
  }

  // 3. Penerimaan minus (uang keluar)
  if (!ret.accurateRefundReceiptId && refundAmount.gt(0)) {
    const payload = mapper.buildRefundReceiptPayload({ ret: { ...ret, refundAmount }, invoice, bankId, transDate, accurateBranchId });
    logger.info(`[sales return] penerimaan minus payload ${JSON.stringify(payload)}`);
    let saved;
    try {
      saved = await callAccurate("/sales-receipt/save.do", payload, "Penerimaan minus (uang keluar)");
    } catch (err) {
      if (returnCreatedNow) {
        try {
          await deleteAccurateDocument({ resource: "sales-return", id: accurateReturnId, label: "retur penjualan" });
          await store.saveReturnDoc({ accurateReturnId: null, accurateReturnNumber: null });
        } catch (cleanupErr) {
          // Retur tetap tercatat → percobaan berikutnya memakai retur yang sama
          logger.warn(`[sales return] retur ${accurateReturnId} gagal dihapus: ${cleanupErr.message}`);
        }
      }
      throw err;
    }
    await store.saveReceiptDoc({ accurateRefundReceiptId: saved.id, accurateRefundReceiptNumber: saved.number ?? null });
  }

  return { returnAmount, refundAmount };
};

/** Hapus dokumen Accurate retur: penerimaan minus dulu, lalu retur. Tiap langkah disimpan. */
const deleteSalesReturnFromAccurate = async ({ ret, store }) => {
  if (ret.accurateRefundReceiptId) {
    await deleteAccurateDocument({ resource: "sales-receipt", id: ret.accurateRefundReceiptId, label: "penerimaan minus retur" });
    await store.saveReceiptDoc({ accurateRefundReceiptId: null, accurateRefundReceiptNumber: null });
  }
  if (ret.accurateReturnId) {
    await deleteAccurateDocument({ resource: "sales-return", id: ret.accurateReturnId, label: "retur penjualan" });
    await store.saveReturnDoc({ accurateReturnId: null, accurateReturnNumber: null });
  }
};

module.exports = { pushSalesReturnToAccurate, deleteSalesReturnFromAccurate, AMOUNT_TOLERANCE };
