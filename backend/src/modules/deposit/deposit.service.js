const { Prisma }      = require("@prisma/client");
const { StatusCodes } = require("http-status-codes");
const AppError        = require("../../common/errors/AppError");
const { writeAuditLog } = require("../../common/utils/auditLog");
const { paginate, paginationMeta } = require("../../utils/pagination");
const { resolveOrderBy } = require("../../utils/sort");
const { wibDayStart, wibDayEnd, wibDateStr } = require("../../utils/date");

const ORDER_MAP = {
  createdAt:    { createdAt: "asc" },
  "-createdAt": { createdAt: "desc" },
  amount:       { amount: "asc" },
  "-amount":    { amount: "desc" },
  status:       { status: "asc" },
  "-status":    { status: "desc" },
};
const prisma          = require("../../config/prisma");
const { createSyncJob }                                       = require("../syncQueue/syncQueue.service");
const { updateDepositInAccurate, deleteDepositFromAccurate }  = require("./deposit.sync.service");
const { pushDepositRefundToAccurate }                         = require("./deposit.refund.sync.service");
const { getAccurateBranchId }                                 = require("../branch/branch.repository");
const {
  findAll,
  count,
  findById,
  findCustomerById,
  findAppointmentById,
  create,
  updateStatus,
  sumPaid,
  findPaymentsForRefund,
  findPaymentMethodForRefund,
  updateDeposit,
  removeDeposit,
  updateAppointmentLink,
} = require("./deposit.repository");

const D = (v) => new Prisma.Decimal(String(v));

// ── Computed fields ───────────────────────────────────────────────────
// usedAmount and remainingAmount are derived from InvoiceDeposit records.
// They are never stored — calculated at read time.
// Deposit REFUNDED / CANCELLED tidak punya sisa saldo (uang sudah dikembalikan / batal).

const NO_BALANCE_STATUSES = ["REFUNDED", "CANCELLED"];

const withComputed = (deposit) => {
  const usedAmount = (deposit.invoiceDeposits ?? []).reduce(
    (sum, id) => sum.add(D(id.amountApplied)),
    D("0")
  );
  const remainingAmount = NO_BALANCE_STATUSES.includes(deposit.status)
    ? D("0")
    : D(deposit.amount).sub(usedAmount);
  return { ...deposit, usedAmount, remainingAmount };
};

// ── List ──────────────────────────────────────────────────────────────

const listDeposits = async ({ page, limit, customerId, appointmentId, status, branchId, startDate, endDate, sortBy }) => {
  const { skip, take, page: pageNum, limit: limitNum } = paginate(page, limit);
  const orderBy = resolveOrderBy(sortBy, ORDER_MAP);

  const where = {};
  if (customerId)    where.customerId    = customerId;
  if (appointmentId) where.appointmentId = appointmentId;
  if (status)        where.status        = status;
  if (branchId)      where.branchId      = branchId;

  // Periode memakai tanggal deposit (paidAt, diisi user) — sama dengan yang tampil di daftar;
  // deposit tanpa tanggal memakai createdAt.
  if (startDate || endDate) {
    const range = {};
    if (startDate) range.gte = wibDayStart(startDate);
    if (endDate)   range.lte = wibDayEnd(endDate);
    where.OR = [
      { paidAt: range },
      { paidAt: null, createdAt: range },
    ];
  }

  const [deposits, total] = await Promise.all([
    findAll({ skip, take, where, orderBy }),
    count(where),
  ]);

  return {
    data: deposits.map(withComputed),
    meta: paginationMeta(total, pageNum, limitNum),
  };
};

// ── Single ────────────────────────────────────────────────────────────

const getDepositById = async (id) => {
  const deposit = await findById(id);
  if (!deposit) throw new AppError("Deposit tidak ditemukan", StatusCodes.NOT_FOUND);
  return withComputed(deposit);
};

// ── Create ────────────────────────────────────────────────────────────

const createDeposit = async ({ customerId, appointmentId, amount, notes, paidAt, branchId, createdByEmployeeId }) => {
  // Tanggal deposit tidak boleh setelah hari ini (kalender WIB)
  if (paidAt && String(paidAt).slice(0, 10) > wibDateStr()) {
    throw new AppError("Tanggal deposit tidak boleh setelah hari ini", StatusCodes.UNPROCESSABLE_ENTITY);
  }

  const customer = await findCustomerById(customerId);
  if (!customer) throw new AppError("Customer tidak ditemukan", StatusCodes.NOT_FOUND);

  if (appointmentId) {
    const appointment = await findAppointmentById(appointmentId);
    if (!appointment) throw new AppError("Booking tidak ditemukan", StatusCodes.NOT_FOUND);
    if (appointment.customerId !== customerId) {
      throw new AppError(
        "Booking bukan milik pelanggan ini",
        StatusCodes.UNPROCESSABLE_ENTITY
      );
    }
  }

  const deposit = await create({
    customerId,
    appointmentId: appointmentId ?? null,
    branchId,
    createdByEmployeeId: createdByEmployeeId ?? null,
    amount: D(amount),
    status: "UNPAID",
    paidAt: paidAt ? new Date(paidAt) : null,
    notes:  notes ?? null,
  });

  await createSyncJob({
    entityType: "DEPOSIT",
    entityId:   deposit.id,
    direction:  "APP_TO_ACCURATE",
  });

  return withComputed(deposit);
};

// ── Refund ────────────────────────────────────────────────────────────

// FIN-040: uang DP dikembalikan → kirim ke Accurate dulu (Retur uang muka + Penerimaan minus),
// baru status diubah. Accurate menolak = status tetap.
const sendRefundToAccurate = async (deposit, { returnAmount, refundAmount, reason, paymentMethodId }) => {
  let bankId = null;
  if (refundAmount.gt(0)) {
    if (!paymentMethodId) {
      throw new AppError("Pilih cara uang dikembalikan", StatusCodes.UNPROCESSABLE_ENTITY);
    }
    const method = await findPaymentMethodForRefund(paymentMethodId);
    if (!method || method.isActive === false) {
      throw new AppError("Cara pengembalian tidak ditemukan atau nonaktif", StatusCodes.UNPROCESSABLE_ENTITY);
    }
    bankId = method.cashAccount?.accurateAccountId ?? null;
    if (!bankId) {
      throw new AppError(`Metode ${method.name} belum punya akun kas/bank Accurate — atur di Pengaturan → Metode Pembayaran`, StatusCodes.UNPROCESSABLE_ENTITY);
    }
  }

  // Faktur DP & semua pembayarannya harus sudah ada di Accurate agar retur & penerimaan minus bisa dibuat
  const payments = await findPaymentsForRefund(deposit.id);
  if (!deposit.accurateDepositId || payments.some((p) => !p.accurateReceiptId)) {
    throw new AppError(
      "Deposit atau pembayarannya belum terkirim ke Accurate. Tunggu sinkron selesai (atau tekan Sinkron ulang), lalu coba lagi.",
      StatusCodes.UNPROCESSABLE_ENTITY,
    );
  }
  if (!deposit.customer?.customerNo) {
    throw new AppError("Pelanggan belum terkirim ke Accurate", StatusCodes.UNPROCESSABLE_ENTITY);
  }

  const accurateBranchId = await getAccurateBranchId(deposit.branchId);
  await pushDepositRefundToAccurate({ deposit, returnAmount, refundAmount, bankId, reason, accurateBranchId });
};

const refundDeposit = async (id, { reason, paymentMethodId } = {}) => {
  const deposit = await findById(id);
  if (!deposit) throw new AppError("Deposit tidak ditemukan", StatusCodes.NOT_FOUND);

  const refundable = ["PAID", "PARTIAL_USED"];
  if (!refundable.includes(deposit.status)) {
    throw new AppError(
      "Hanya deposit berstatus Aktif atau Sebagian Terpakai yang bisa di-refund",
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }

  // Uang yang dikembalikan = DP dibayar − yang sudah dipakai di invoice (FIN-039: mengurangi pendapatan)
  const used           = withComputed(deposit).usedAmount;
  const paid           = D(await sumPaid(id));
  const refundedAmount = paid.gt(used) ? paid.sub(used) : D("0");
  // DP yang belum terpakai keluar dari Uang Muka Penjualan di Accurate (FIN-040)
  const unused         = D(deposit.amount).sub(used);
  const returnAmount   = unused.gt(0) ? unused : D("0");

  await sendRefundToAccurate(deposit, { returnAmount, refundAmount: refundedAmount, reason, paymentMethodId });

  const updated = await updateStatus(id, "REFUNDED", {
    refundedAt: new Date(),
    refundedAmount,
    refundReason: reason,
    refundPaymentMethodId: refundedAmount.gt(0) ? paymentMethodId : null,
  });
  return withComputed(updated);
};

// ── Cancel ────────────────────────────────────────────────────────────

const cancelDeposit = async (id, { reason, paymentMethodId } = {}) => {
  const deposit = await findById(id);
  if (!deposit) throw new AppError("Deposit tidak ditemukan", StatusCodes.NOT_FOUND);

  const cancellable = ["PENDING", "UNPAID", "PAID"];
  if (!cancellable.includes(deposit.status)) {
    throw new AppError(
      "Hanya deposit yang belum dipakai (Belum Dibayar atau Aktif) yang bisa dibatalkan",
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }

  if (deposit.invoiceDeposits?.length > 0) {
    throw new AppError(
      "Deposit yang sudah dipakai di invoice tidak bisa dibatalkan",
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }

  // Batal setelah dibayar = uang DP dikembalikan, diperlakukan sama dengan refund (keputusan user 2026-10-14)
  const paid = D(await sumPaid(id));

  if (paid.gt(0)) {
    // FIN-040: retur seluruh DP + penerimaan minus sebesar uang yang sudah dibayar
    await sendRefundToAccurate(deposit, { returnAmount: D(deposit.amount), refundAmount: paid, reason, paymentMethodId });
    const updated = await updateStatus(id, "CANCELLED", {
      refundedAt: new Date(),
      refundedAmount: paid,
      refundReason: reason,
      refundPaymentMethodId: paymentMethodId,
    });
    return withComputed(updated);
  }

  // Belum ada uang masuk → faktur DP cukup dihapus di Accurate (gagal hapus = status tetap)
  if (deposit.accurateDepositId) {
    await deleteDepositFromAccurate(deposit.accurateDepositId);
  }
  const updated = await updateStatus(id, "CANCELLED", {
    refundReason: reason,
    ...(deposit.accurateDepositId ? { accurateDepositId: null, accurateDepositNumber: null } : {}),
  });
  return withComputed(updated);
};

// ── Update ────────────────────────────────────────────────────────────

const editDeposit = async (id, { notes, amount }) => {
  const deposit = await findById(id);
  if (!deposit) throw new AppError("Deposit tidak ditemukan", StatusCodes.NOT_FOUND);

  const data = {};
  if (notes !== undefined) data.notes = notes ?? null;

  if (amount !== undefined) {
    if (deposit.status !== "UNPAID") {
      throw new AppError("Nominal tidak bisa diubah setelah deposit dibayar", StatusCodes.UNPROCESSABLE_ENTITY);
    }
    if (D(amount).lte(D("0"))) {
      throw new AppError("Amount harus lebih dari 0", StatusCodes.UNPROCESSABLE_ENTITY);
    }
    data.amount = D(amount);
  }

  const updated = await updateDeposit(id, data);

  // If amount changed and deposit is already in Accurate, update there too
  if (amount !== undefined && deposit.accurateDepositId) {
    await updateDepositInAccurate(id);
  }

  return withComputed(updated);
};

// ── Delete ────────────────────────────────────────────────────────────

const deleteDeposit = async (id, userId = null, ipAddress = null) => {
  const deposit = await findById(id);
  if (!deposit) throw new AppError("Deposit tidak ditemukan", StatusCodes.NOT_FOUND);

  if (deposit.invoiceDeposits?.length > 0) {
    throw new AppError(
      "Deposit yang sudah dipakai di invoice tidak bisa dihapus",
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }

  const blocked = ["PAID", "PARTIAL_USED", "USED"];
  if (blocked.includes(deposit.status)) {
    throw new AppError(
      "Deposit yang sudah dibayar tidak bisa dihapus — gunakan Batalkan atau Refund",
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }

  const dpCount = await prisma.depositPayment.count({ where: { depositId: id } });
  if (dpCount > 0) {
    throw new AppError(
      "Hapus semua pembayaran deposit terlebih dahulu sebelum menghapus deposit ini",
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }

  if (deposit.accurateDepositId) {
    await deleteDepositFromAccurate(deposit.accurateDepositId);
  }

  await removeDeposit(id);

  // #2: jejak hapus data transaksi (best-effort)
  await writeAuditLog({
    userId, ipAddress, module: "deposit", action: "DELETE", recordId: id,
    oldData: { amount: String(deposit.amount ?? ""), status: deposit.status },
  });

  return { deleted: true };
};

// ── Link appointment ──────────────────────────────────────────────────

const linkAppointmentToDeposit = async (id, appointmentId) => {
  const deposit = await findById(id);
  if (!deposit) throw new AppError("Deposit tidak ditemukan", StatusCodes.NOT_FOUND);

  // Deposit batal tidak bisa ditautkan ke booking (G1-28)
  if (deposit.status === "CANCELLED") {
    throw new AppError("Deposit yang sudah dibatalkan tidak bisa ditautkan ke booking", StatusCodes.UNPROCESSABLE_ENTITY);
  }

  const appointment = await findAppointmentById(appointmentId);
  if (!appointment) throw new AppError("Booking tidak ditemukan", StatusCodes.NOT_FOUND);

  if (appointment.customerId !== deposit.customerId) {
    throw new AppError(
      "Booking bukan milik pelanggan deposit ini",
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }

  const updated = await updateAppointmentLink(id, appointmentId);
  return withComputed(updated);
};

// ── Summary ───────────────────────────────────────────────────────────

const getDepositSummary = async ({ branchId } = {}) => {
  const baseWhere = branchId ? { branchId } : {};
  const statuses  = ["UNPAID", "PAID", "PARTIAL_USED", "USED"];

  const results = await Promise.all(
    statuses.map((s) =>
      prisma.deposit.aggregate({
        where: { ...baseWhere, status: s },
        _count: { id: true },
        _sum:   { amount: true },
      })
    )
  );

  return Object.fromEntries(
    statuses.map((s, i) => [s, { count: results[i]._count.id, total: String(results[i]._sum.amount ?? 0) }])
  );
};

// ── Resync ────────────────────────────────────────────────────────────

const resyncDeposit = async (id) => {
  const deposit = await findById(id);
  if (!deposit) throw new AppError("Deposit tidak ditemukan", StatusCodes.NOT_FOUND);

  // FIN-041: saldo awal dari Accurate — faktur DP & penerimaannya sudah ada di Accurate, tidak dikirim ulang
  if (deposit.isOpeningBalance) {
    throw new AppError("Deposit saldo awal dari Accurate tidak dikirim ulang — faktur DP aslinya sudah ada di Accurate", StatusCodes.UNPROCESSABLE_ENTITY);
  }

  if (deposit.accurateDepositId) {
    await updateDepositInAccurate(id);
    return { updated: true };
  }

  // FIN-040: deposit batal yang faktur DP-nya sudah dihapus / belum pernah terkirim — tidak dikirim lagi
  if (deposit.status === "CANCELLED") {
    throw new AppError("Deposit sudah dibatalkan — tidak perlu dikirim ke Accurate", StatusCodes.UNPROCESSABLE_ENTITY);
  }

  await createSyncJob({ entityType: "DEPOSIT", entityId: id, direction: "APP_TO_ACCURATE" });
  return { queued: true };
};

module.exports = { listDeposits, getDepositById, createDeposit, editDeposit, deleteDeposit, refundDeposit, cancelDeposit, linkAppointmentToDeposit, getDepositSummary, resyncDeposit };
