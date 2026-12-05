'use strict';

// FIN-042: penjaga untuk modul lain (invoice, pembayaran, sinkron invoice).
// Invoice yang punya retur (belum dibatalkan) tidak boleh diubah, dibatalkan, dihapus, dibayar,
// dipasang DP, atau dihapus pembayarannya — nilai retur & dokumen Accurate bergantung padanya.
// Modul kecil terpisah agar invoice / payment tidak bergantung pada seluruh service retur.

const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const { countActiveByInvoice, countAllByInvoice } = require("./salesReturn.repository");

const hasActiveReturn = async (invoiceId) => (await countActiveByInvoice(invoiceId)) > 0;

/**
 * Ubah & hapus invoice mengganti / menghapus baris invoice, padahal baris itu dirujuk riwayat
 * retur — termasuk retur yang sudah dibatalkan (disimpan untuk audit). Jadi ditolak.
 */
const assertNoReturnHistory = async (invoiceId, action) => {
  if ((await countAllByInvoice(invoiceId)) > 0) {
    throw new AppError(
      `Invoice ini punya riwayat retur penjualan, jadi tidak bisa ${action}. Riwayat retur disimpan untuk audit.`,
      StatusCodes.UNPROCESSABLE_ENTITY,
    );
  }
};

/** @param {string} action  kata kerja untuk pesan, mis. "diubah", "dihapus pembayarannya" */
const assertNoActiveReturn = async (invoiceId, action) => {
  if (await hasActiveReturn(invoiceId)) {
    throw new AppError(
      `Invoice ini punya retur penjualan, jadi tidak bisa ${action}. Batalkan returnya dulu (Super Admin / Owner).`,
      StatusCodes.UNPROCESSABLE_ENTITY,
    );
  }
};

module.exports = { hasActiveReturn, assertNoActiveReturn, assertNoReturnHistory };
