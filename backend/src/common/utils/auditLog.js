'use strict';

const prisma = require("../../config/prisma");
const logger = require("../../utils/logger");

/**
 * Catat jejak aksi penting (mis. hapus data transaksi) ke tabel audit_logs (#2).
 *
 * Best-effort: kegagalan pencatatan TIDAK membatalkan operasi utama — dicatat ke log.
 * Panggil SESUDAH operasi berhasil, dengan snapshot ringkas (oldData) berisi field kunci
 * (nomor, nominal, status) sebagai string/primitif agar aman diserialkan ke kolom JSON.
 *
 * @param {{ userId?, module, action, recordId?, oldData?, newData?, ipAddress? }} p
 */
async function writeAuditLog({ userId, module, action, recordId, oldData = null, newData = null, ipAddress = null } = {}) {
  if (!prisma.auditLog) return; // klien Prisma tanpa model (mis. mock di tes) → lewati diam-diam
  try {
    await prisma.auditLog.create({
      data: {
        userId:    userId ?? null,
        module,
        action,
        recordId:  recordId ?? null,
        oldData:   oldData ?? undefined,
        newData:   newData ?? undefined,
        ipAddress: ipAddress ?? null,
      },
    });
  } catch (err) {
    logger.error(`[audit] gagal mencatat ${action} ${module}/${recordId ?? "-"}: ${err.message}`);
  }
}

module.exports = { writeAuditLog };
