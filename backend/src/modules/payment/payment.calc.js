'use strict';

const { Prisma } = require("@prisma/client");
const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const { resolveInvoiceStatus } = require("../invoice/invoice.status");

const D = (v) => new Prisma.Decimal(String(v));

/**
 * Hitung saldo invoice sesudah satu pembayaran. Pure & tanpa I/O.
 *
 * Dipanggil DI DALAM transaksi (di bawah lock baris invoice, lihat payment.repository
 * createWithTransaction) supaya pembayaran serentak pada invoice yang sama tidak saling
 * menimpa saldo (#4c). Karena murni, logikanya diuji terpisah di payment.calc.test.js.
 *
 * Melempar 422 bila pembayaran melebihi sisa tagihan (G1-08).
 * @param {{ grandTotal, totalDeposit, paidAmount }} inv  nilai invoice SAAT INI (hasil lock)
 * @param {number|string} amount  nominal pembayaran
 * @returns {{ newPaidAmount, newOutstanding, newStatus }}
 */
function computePaymentUpdate({ grandTotal, totalDeposit, paidAmount }, amount) {
  const remaining = D(grandTotal).sub(D(totalDeposit)).sub(D(paidAmount));
  if (D(amount).gt(remaining)) {
    const label = Number(Prisma.Decimal.max(D("0"), remaining)).toLocaleString("id-ID");
    throw new AppError(`Pembayaran melebihi sisa tagihan (Rp ${label})`, StatusCodes.UNPROCESSABLE_ENTITY);
  }
  const newPaidAmount  = D(paidAmount).add(D(amount));
  const newOutstanding = Prisma.Decimal.max(D("0"), D(grandTotal).sub(D(totalDeposit)).sub(newPaidAmount));
  const newStatus      = resolveInvoiceStatus(newOutstanding, D(totalDeposit).add(newPaidAmount));
  return { newPaidAmount, newOutstanding, newStatus };
}

module.exports = { computePaymentUpdate };
