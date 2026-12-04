const logger = require('../../utils/logger');
const { accurateRequest }                     = require("../accurate/accurate.client");
const { deleteAccurateDocument }              = require("../accurate/accurate.document");
const { getAccurateBranchId }                 = require("../branch/branch.repository");
const prisma                                  = require("../../config/prisma");
const { findDepositForSync, markDepositSynced } = require("./deposit.sync.repository");
const { mapDepositToAccurate }                  = require("./deposit.sync.mapper");

const ACCURATE_DEPOSIT_SAVE   = "/sales-invoice/save.do";

const syncDepositToAccurate = async (depositId) => {
  logger.info(`[deposit sync] start depositId=${depositId}`);

  const deposit = await findDepositForSync(depositId);

  if (!deposit) throw new Error(`Deposit tidak ditemukan: ${depositId}`);

  // Idempotency — skip if already synced to Accurate
  if (deposit.accurateDepositId) {
    return { skipped: true, reason: "Already synced" };
  }

  // FIN-040: deposit dibatalkan sebelum terkirim → faktur DP tidak perlu dibuat di Accurate
  if (deposit.status === "CANCELLED") {
    return { skipped: true, reason: "Deposit dibatalkan" };
  }

  const customer = deposit.customer;
  // accurateCustomerId confirms the customer record exists in Accurate;
  // customerNo is required for the payload. If either is missing the CUSTOMER
  // queue is likely still pending — throw so SyncQueue retries this job later.
  if (!customer?.accurateCustomerId || !customer?.customerNo) {
    throw new Error("Customer not synced to Accurate yet");
  }

  // Look up Accurate branch ID
  const depositBranch = await prisma.deposit.findUnique({
    where:  { id: depositId },
    select: { branchId: true },
  });
  const accurateBranchId = await getAccurateBranchId(depositBranch?.branchId);

  const payload = mapDepositToAccurate(deposit, accurateBranchId);

  logger.info("[deposit sync payload]", JSON.stringify(payload));

  // Use accurateRequest — owns auth headers and base URL.
  // Endpoint is relative; accurate.client prepends env.accurate.baseUrl.
  const response = await accurateRequest(ACCURATE_DEPOSIT_SAVE, {
    method: "POST",
    body:   payload,
  });

  // response.r = created entity, response.d = message / error detail
  if (!response.s || !response.r?.id) {
    throw new Error(`Accurate API error: ${JSON.stringify(response)}`);
  }

  const accurateId     = response.r.id;
  const accurateNumber = response.r.number ?? response.r.no ?? null;

  await markDepositSynced({
    id:                    depositId,
    accurateDepositId:     accurateId,
    accurateDepositNumber: accurateNumber,
  });

  logger.info(
    `[deposit sync] success depositId=${depositId}` +
    ` accurateId=${accurateId} number=${accurateNumber}`
  );

  return { synced: true, accurateId, accurateNumber };
};

const updateDepositInAccurate = async (depositId) => {
  logger.info(`[deposit sync] update in Accurate depositId=${depositId}`);

  const deposit = await findDepositForSync(depositId);
  if (!deposit?.accurateDepositId) return { skipped: true };
  // FIN-041: faktur DP saldo awal milik Accurate (nominal aslinya ≠ sisa di aplikasi) — jangan ditimpa
  if (deposit.isOpeningBalance) return { skipped: true, reason: "Saldo awal dari Accurate" };

  // Resolve branchId → Accurate branch ID (same as create flow)
  const accurateBranchId = await getAccurateBranchId(deposit.branchId);

  const payload = {
    ...mapDepositToAccurate(deposit, accurateBranchId),
    id: deposit.accurateDepositId,
  };

  const response = await accurateRequest(ACCURATE_DEPOSIT_SAVE, {
    method: "POST",
    body:   payload,
  });

  if (!response.s) {
    throw new Error(`Accurate update error: ${JSON.stringify(response)}`);
  }

  logger.info(`[deposit sync] updated in Accurate depositId=${depositId}`);
  return { updated: true };
};

// Faktur DP deposit di Accurate. Gagal hapus = AppError → deposit di aplikasi tidak dihapus (uji 2026-11-15)
const deleteDepositFromAccurate = (accurateDepositId) =>
  deleteAccurateDocument({ resource: "sales-invoice", id: accurateDepositId, label: "deposit" });

module.exports = { syncDepositToAccurate, updateDepositInAccurate, deleteDepositFromAccurate };
