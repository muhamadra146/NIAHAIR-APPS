// Data untuk "Tarik Saldo DP dari Accurate" (FIN-041, keputusan owner 2026-12-04).
const prisma = require("../../config/prisma");

/** Faktur DP Accurate yang sudah tercatat di aplikasi (dibuat aplikasi atau ditarik sebelumnya) */
const findExistingAccurateDepositIds = async (accurateIds) => {
  const rows = await prisma.deposit.findMany({
    where:  { accurateDepositId: { in: accurateIds } },
    select: { accurateDepositId: true },
  });
  return new Set(rows.map((r) => r.accurateDepositId));
};

/** Penerimaan Accurate yang sudah dipakai pembayaran deposit di aplikasi (accurateReceiptId unik) */
const findUsedReceiptIds = async (receiptIds) => {
  const rows = await prisma.depositPayment.findMany({
    where:  { accurateReceiptId: { in: receiptIds } },
    select: { accurateReceiptId: true },
  });
  return new Set(rows.map((r) => r.accurateReceiptId));
};

const findCustomersByNo = (customerNos) =>
  prisma.customer.findMany({
    where:  { customerNo: { in: customerNos } },
    select: { id: true, customerNo: true, name: true },
  });

const findActiveBranches = () =>
  prisma.branch.findMany({
    where:  { isActive: true },
    select: { id: true, name: true, accurateBranchId: true },
  });

/** Metode bayar aktif beserta akun kas Accurate-nya (pencocokan penerimaan DP) */
const findActivePaymentMethods = () =>
  prisma.paymentMethod.findMany({
    where:   { isActive: true },
    select:  { id: true, code: true, name: true, cashAccount: { select: { accurateAccountId: true, name: true } } },
    orderBy: { name: "asc" },
  });

/**
 * Simpan satu deposit saldo awal + pembayarannya (satu transaksi). Tidak membuat antrian sync:
 * faktur DP & penerimaannya sudah ada di Accurate.
 */
const createOpeningDeposit = ({ deposit, payment }) =>
  prisma.$transaction(async (tx) => {
    const created = await tx.deposit.create({ data: deposit, select: { id: true } });
    await tx.depositPayment.create({ data: { ...payment, depositId: created.id } });
    return created;
  });

/** Nomor pembayaran terbesar dengan awalan tertentu (untuk nomor berikutnya) */
const findLastPaymentNo = async (prefix) => {
  const row = await prisma.depositPayment.findFirst({
    where:   { paymentNo: { startsWith: prefix } },
    orderBy: { paymentNo: "desc" },
    select:  { paymentNo: true },
  });
  return row?.paymentNo ?? null;
};

module.exports = {
  findExistingAccurateDepositIds, findUsedReceiptIds, findCustomersByNo, findActiveBranches,
  findActivePaymentMethods, createOpeningDeposit, findLastPaymentNo,
};
