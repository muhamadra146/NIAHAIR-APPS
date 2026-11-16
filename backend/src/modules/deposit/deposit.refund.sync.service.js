// ── FIN-040: Refund / batal DP yang sudah dibayar → Accurate ─────────────────
// Mengikuti cara manual tim di Accurate (contoh SRT.2026.08.00001 + 1109.2026.08.00339):
//   1. Retur Penjualan "dari Faktur Uang Muka" (returnType INVOICE_DP) sebesar DP yang belum terpakai
//      → jurnal Debit Uang Muka Penjualan / Kredit Piutang; faktur DP jadi minus (Belum Lunas).
//   2. Penerimaan Penjualan MINUS sebesar uang yang dikembalikan, dari kas/bank yang dipilih kasir
//      → uang keluar dari kas/bank; faktur DP kembali Lunas (sisa 0).
// Dipanggil SEBELUM status deposit diubah: bila Accurate menolak, status di aplikasi tidak berubah.
// Nomor dokumen disimpan segera setelah tiap langkah berhasil, sehingga percobaan ulang tidak
// membuat dokumen ganda.
const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const logger   = require("../../utils/logger");
const { wibDateStr } = require("../../utils/date");
const { requestWithRetry, deleteAccurateDocument } = require("../accurate/accurate.document");
const { saveRefundReturn, saveRefundReceipt } = require("./deposit.repository");

const reasonOf = (resp) => (Array.isArray(resp?.d) ? resp.d.join("; ") : String(resp?.d ?? resp?.e ?? "ditolak Accurate"));

// dd/mm/yyyy menurut kalender WIB
const accurateDate = (date = new Date()) => {
  const [y, m, d] = wibDateStr(date).split("-");
  return `${d}/${m}/${y}`;
};

// Keterangan = alasan dari kasir saja, sama persis dengan cara manual tim (keputusan owner 2026-11-16).
// Faktur DP sudah tertaut lewat invoiceId / detailInvoice.
const buildDescription = ({ reason }) => reason;

/** Payload Retur Penjualan dari Faktur Uang Muka (pure) */
const buildReturnPayload = ({ deposit, returnAmount, description, transDate, accurateBranchId }) => ({
  customerNo:        deposit.customer.customerNo,
  transDate,
  returnType:        "INVOICE_DP",
  invoiceId:         deposit.accurateDepositId,
  returnDownPayment: Number(returnAmount),
  description,
  ...(accurateBranchId ? { branchId: accurateBranchId } : {}),
});

/** Payload Penerimaan Penjualan minus = uang keluar ke client (pure) */
const buildRefundReceiptPayload = ({ deposit, refundAmount, bankId, description, transDate, accurateBranchId }) => {
  const minus = -Number(refundAmount);
  return {
    customerNo:    deposit.customer.customerNo,
    transDate,
    description,
    bankId,
    // "Tunai/Lainnya" — sama dengan penerimaan minus manual tim (contoh 1109.2026.08.00339)
    paymentMethod: "CASH_OTHER",
    chequeAmount:  minus,
    totalPayment:  minus,
    ...(accurateBranchId ? { branchId: accurateBranchId } : {}),
    detailInvoice: [{ invoiceId: deposit.accurateDepositId, paymentAmount: minus }],
  };
};

const callAccurate = async (endpoint, body, label) => {
  let resp;
  try {
    resp = await requestWithRetry(endpoint, { method: "POST", body });
  } catch (err) {
    throw new AppError(`Gagal menghubungi Accurate saat membuat ${label}: ${err.message}. Status deposit tidak diubah — coba lagi.`, StatusCodes.BAD_GATEWAY);
  }
  if (!resp?.s || !resp.r?.id) {
    throw new AppError(`Accurate menolak ${label}: ${reasonOf(resp)}. Status deposit tidak diubah — coba lagi.`, StatusCodes.UNPROCESSABLE_ENTITY);
  }
  return { id: resp.r.id, number: resp.r.number ?? null };
};

/**
 * @param {object} p
 * @param {object} p.deposit        deposit + customer, accurateDepositId/Number, accurateReturnId, accurateRefundReceiptId
 * @param {Prisma.Decimal} p.returnAmount  DP yang belum terpakai (dikeluarkan dari Uang Muka Penjualan)
 * @param {Prisma.Decimal} p.refundAmount  uang yang dikembalikan ke client
 * @param {number|null} p.bankId    accurateAccountId kas/bank cara pengembalian (wajib bila refundAmount > 0)
 * @param {string} p.reason         alasan dari kasir
 * @param {number|null} p.accurateBranchId
 */
const pushDepositRefundToAccurate = async ({ deposit, returnAmount, refundAmount, bankId, reason, accurateBranchId }) => {
  const description = buildDescription({ reason, deposit });
  const transDate   = accurateDate();
  const result = {
    accurateReturnId:            deposit.accurateReturnId ?? null,
    accurateReturnNumber:        deposit.accurateReturnNumber ?? null,
    accurateRefundReceiptId:     deposit.accurateRefundReceiptId ?? null,
    accurateRefundReceiptNumber: deposit.accurateRefundReceiptNumber ?? null,
  };

  // 1. Retur Penjualan dari Faktur Uang Muka
  let returnCreatedNow = false;
  if (!result.accurateReturnId && Number(returnAmount) > 0) {
    const payload = buildReturnPayload({ deposit, returnAmount, description, transDate, accurateBranchId });
    logger.info(`[deposit refund] retur payload ${JSON.stringify(payload)}`);
    const doc = await callAccurate("/sales-return/save.do", payload, "Retur Penjualan uang muka");
    result.accurateReturnId     = doc.id;
    result.accurateReturnNumber = doc.number;
    returnCreatedNow = true;
    await saveRefundReturn(deposit.id, { accurateReturnId: doc.id, accurateReturnNumber: doc.number });
  }

  // 2. Penerimaan minus (uang keluar)
  if (!result.accurateRefundReceiptId && Number(refundAmount) > 0) {
    const payload = buildRefundReceiptPayload({ deposit, refundAmount, bankId, description, transDate, accurateBranchId });
    logger.info(`[deposit refund] penerimaan minus payload ${JSON.stringify(payload)}`);
    let doc;
    try {
      doc = await callAccurate("/sales-receipt/save.do", payload, "Penerimaan minus (uang keluar)");
    } catch (err) {
      // Batalkan retur yang baru dibuat agar Accurate tidak setengah jalan
      if (returnCreatedNow) {
        try {
          await deleteAccurateDocument({ resource: "sales-return", id: result.accurateReturnId, label: "retur uang muka" });
          await saveRefundReturn(deposit.id, { accurateReturnId: null, accurateReturnNumber: null });
        } catch (cleanupErr) {
          // Retur tetap tercatat di deposit → percobaan berikutnya memakai retur yang sama
          logger.warn(`[deposit refund] retur ${result.accurateReturnId} gagal dibatalkan: ${cleanupErr.message}`);
        }
      }
      throw err;
    }
    result.accurateRefundReceiptId     = doc.id;
    result.accurateRefundReceiptNumber = doc.number;
    await saveRefundReceipt(deposit.id, { accurateRefundReceiptId: doc.id, accurateRefundReceiptNumber: doc.number });
  }

  logger.info(`[deposit refund] deposit=${deposit.id} retur=${result.accurateReturnNumber} penerimaan=${result.accurateRefundReceiptNumber}`);
  return result;
};

module.exports = { pushDepositRefundToAccurate, buildReturnPayload, buildRefundReceiptPayload, accurateDate };
