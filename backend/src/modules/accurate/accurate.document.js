// ── Hapus dokumen di Accurate secara aman ─────────────────────────────
// Dipakai sebelum data di aplikasi dihapus (pembayaran, pembayaran deposit, deposit, invoice) agar
// aplikasi & Accurate tetap sama (temuan uji tombol 2026-11-15: penolakan Accurate dulu diabaikan
// sehingga dokumen terhapus di aplikasi tetapi masih ada di Accurate).
//   · Accurate membatasi 8 request/detik per token → penolakan karena batas itu dicoba ulang.
//   · Ditolak tetapi dokumen sudah tidak ada di Accurate → dianggap sudah terhapus.
//   · Ditolak dan dokumen masih ada → AppError; data di aplikasi TIDAK boleh dihapus.
const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const logger   = require("../../utils/logger");
const { accurateRequest } = require("./accurate.client");

const RATE_LIMIT_PATTERN = /melebihi toleransi|request per detik|proses paralel/i;
const MAX_ATTEMPTS = 4;

const reasonOf = (resp) => (Array.isArray(resp?.d) ? resp.d.join("; ") : String(resp?.d ?? resp?.e ?? "ditolak Accurate"));
const isRateLimited = (resp) => resp && resp.s === false && RATE_LIMIT_PATTERN.test(reasonOf(resp));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Panggil Accurate; ulangi bila ditolak karena batas request per detik */
const requestWithRetry = async (endpoint, options, { attempts = MAX_ATTEMPTS, delayMs = 1100 } = {}) => {
  let resp;
  for (let i = 1; i <= attempts; i++) {
    resp = await accurateRequest(endpoint, options);
    if (!isRateLimited(resp) || i === attempts) return resp;
    await wait(delayMs * i);
  }
  return resp;
};

/**
 * @param {object} p
 * @param {string} p.resource  segmen API Accurate, mis. "sales-receipt", "sales-invoice"
 * @param {string|number} p.id id dokumen di Accurate
 * @param {string} p.label     nama dokumen untuk pesan, mis. "pembayaran"
 * @param {object} [p.retry]   opsi uji (attempts, delayMs)
 */
const deleteAccurateDocument = async ({ resource, id, label, retry }) => {
  let resp;
  try {
    resp = await requestWithRetry(`/${resource}/delete.do`, { method: "POST", body: { id } }, retry);
  } catch (err) {
    throw new AppError(`Gagal menghubungi Accurate saat menghapus ${label}: ${err.message}. Data di aplikasi tidak diubah — coba lagi.`, StatusCodes.BAD_GATEWAY);
  }
  if (resp?.s) {
    logger.info(`[accurate delete] ${resource} id=${id} terhapus`);
    return { deleted: true };
  }

  // Ditolak: dokumen mungkin sudah tidak ada (mis. percobaan sebelumnya sempat menghapus)
  const detail = await requestWithRetry(`/${resource}/detail.do?id=${id}`, { method: "GET" }, retry).catch(() => null);
  if (detail && detail.s === false && !isRateLimited(detail)) {
    logger.info(`[accurate delete] ${resource} id=${id} sudah tidak ada di Accurate`);
    return { deleted: true, alreadyGone: true };
  }

  const reason = reasonOf(resp);
  logger.warn(`[accurate delete] ${resource} id=${id} ditolak: ${reason}`);
  throw new AppError(
    `Tidak bisa menghapus ${label} di Accurate: ${reason}. Data di aplikasi tidak diubah — coba lagi.`,
    StatusCodes.UNPROCESSABLE_ENTITY,
  );
};

module.exports = { deleteAccurateDocument, requestWithRetry, isRateLimited };
