const logger = require('../../utils/logger');
const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const { accurateRequest } = require("../accurate/accurate.client");
const { mapAccurateToCustomer } = require("./customer.sync.mapper");
const { findByAccurateId, createFromAccurate, updateByAccurateId, deactivateMissingFromAccurate } = require("./customer.sync.repository");

const ACCURATE_CUSTOMER_LIST = "/customer/list.do";

// Semua field yang dibutuhkan mapper tersedia di list.do.
// address (billStreet/City/Province) tidak ada di list.do — akan null.
// "no" tidak ada di list.do tapi mapper sudah punya fallback ke customerNo.
const ACCURATE_FIELDS = "id,name,customerNo,email,mobilePhone,notes,suspended";

const syncCustomersFromAccurate = async ({ accurateBranchId } = {}) => {
  let page = 1;
  let pageCount = 1;
  let accurateRowCount = 0;

  // Counters — each represents a real action, never estimated.
  let created = 0;
  let updated = 0;
  let skippedDuplicate = 0;
  let failed = 0;
  let active = 0;
  let inactive = 0;

  // Task 1 — collect every raw ID returned by Accurate across all pages.
  const accurateIds = [];

  // Task 2 — track which IDs have already been processed in this run.
  // Prevents the same Accurate customer from being written twice when
  // the API returns duplicate IDs across page boundaries.
  const processedIds = new Set();
  const branchFilter = accurateBranchId ? `&branchId=${accurateBranchId}` : "";

  do {
    const response = await accurateRequest(
      `${ACCURATE_CUSTOMER_LIST}?fields=${ACCURATE_FIELDS}&sp.page=${page}${branchFilter}`
    );

    if (!response.s) {
      throw new AppError(
        `Accurate API returned error on page ${page}`,
        StatusCodes.BAD_GATEWAY
      );
    }

    pageCount = response.sp?.pageCount ?? 1;
    accurateRowCount = response.sp?.rowCount ?? 0;

    const customers = response.d ?? [];
    logger.info("SYNC ACCURATE CUSTOMER PAGE:", page, "/", pageCount);
    logger.info("FIRST CUSTOMER ID:", customers[0]?.id);

    for (const item of customers) {
      // Task 1: record raw ID before any guard so totals are honest.
      accurateIds.push(item.id);

      // Guard: Accurate returned an item with no id — nothing we can key on.
      if (!item.id) {
        failed++;
        continue;
      }

      const accurateId = parseInt(item.id, 10);

      // Task 2: duplicate guard — same ID already handled earlier in this run.
      if (processedIds.has(accurateId)) {
        logger.info("SKIP DUPLICATE:", accurateId);
        skippedDuplicate++;
        continue;
      }
      processedIds.add(accurateId);

      try {
        // Semua field yang diperlukan sudah ada di list.do — tidak perlu detail.do per customer.
        // Address (billStreet/City/Province) tidak tersedia di list.do → akan null.
        const mapped = mapAccurateToCustomer(item);

        // Track active/inactive before any DB write so counts are honest
        // even if the write fails.
        if (mapped.isActive) {
          active++;
        } else {
          inactive++;
        }

        // Task 3: lookup ONLY by accurateCustomerId.
        const existing = await findByAccurateId(accurateId);

        if (existing) {
          // Accurate owns all fields except birthDate, gender, membershipId.
          // - accurateCustomerId: the lookup key — never re-written.
          // - syncSource: preserve LOCAL for website-created customers; do not
          //   let an Accurate sync overwrite it to ACCURATE.
          // birthDate, gender, membershipId are absent from the mapper, so
          // updateData is already safe to apply in full.
          // address/city/province TIDAK ada di list.do (selalu null di sini) → jangan ditimpa,
          // agar alamat yang sudah ada tidak terhapus (temuan uji tombol 2026-11-15).
          const { accurateCustomerId, syncSource, address, city, province, ...updateData } = mapped;
          logger.info("UPDATE:", accurateId, existing.id);
          await updateByAccurateId(accurateId, updateData);
          updated++;
        } else {
          // No matching row — this is a real create.
          logger.info("CREATE:", accurateId);
          await createFromAccurate(mapped);
          created++;
        }
      } catch (_err) {
        logger.error(`[accurate customer sync] error processing id=${accurateId}`, _err.message);
        failed++;
      }
    }

    page++;
  } while (page <= pageCount);

  // ── Task 1: duplicate ID analysis ────────────────────────────────────────
  const uniqueAccurateIds = new Set(accurateIds.filter(Boolean).map(Number));
  logger.info({
    totalFromAccurate: accurateIds.length,
    uniqueFromAccurate: uniqueAccurateIds.size,
    duplicate: accurateIds.length - uniqueAccurateIds.size,
  });

  if (accurateIds.length !== uniqueAccurateIds.size) {
    const frequency = {};
    for (const id of accurateIds) {
      if (id) frequency[id] = (frequency[id] || 0) + 1;
    }
    const duplicateIds = Object.entries(frequency)
      .filter(([, count]) => count > 1)
      .map(([id, count]) => ({ id: Number(id), count }));
    logger.info("DUPLICATE IDs:", duplicateIds);
  }
  // ─────────────────────────────────────────────────────────────────────────

  // ── Task 5: soft-delete customers that are no longer in Accurate ──────────
  // Guard: skip deactivation if the list is empty — an unexpectedly empty
  // Accurate response must not mass-deactivate all local customers.
  let deactivated = 0;
  if (uniqueAccurateIds.size > 0) {
    const result = await deactivateMissingFromAccurate(Array.from(uniqueAccurateIds));
    deactivated = result.count;
    if (deactivated > 0) {
      logger.info("DEACTIVATED (no longer in Accurate):", deactivated);
    }
  }
  // ─────────────────────────────────────────────────────────────────────────

  // Task 4: final validation log.
  const totalProcessed = created + updated + skippedDuplicate + failed;
  logger.info("SYNC COMPLETE", {
    accurateRowCount,
    uniqueIds: processedIds.size,
    created,
    updated,
    skippedDuplicate,
    failed,
    active,
    inactive,
    deactivated,
    totalProcessed,
  });

  return { created, updated, skippedDuplicate, failed, active, inactive, deactivated };
};

module.exports = { syncCustomersFromAccurate };
