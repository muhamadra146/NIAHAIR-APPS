const logger = require('../../utils/logger');
const { Prisma }      = require("@prisma/client");
const { StatusCodes } = require("http-status-codes");
const AppError        = require("../../common/errors/AppError");
const { writeAuditLog } = require("../../common/utils/auditLog");
const { paginate, paginationMeta } = require("../../utils/pagination");
const { resolveOrderBy }           = require("../../utils/sort");
const { wibDayStart, wibDayEnd }   = require("../../utils/date");
const { handleInvoicePaid }        = require("./invoice.workflow");

const ORDER_MAP = {
  invoiceDate:    { invoiceDate: "asc" },
  "-invoiceDate": { invoiceDate: "desc" },
  createdAt:      { createdAt: "asc" },
  "-createdAt":   { createdAt: "desc" },
  grandTotal:     { grandTotal: "asc" },
  "-grandTotal":  { grandTotal: "desc" },
};
const { createSyncJob, getLatestSyncJobs } = require("../syncQueue/syncQueue.service");
const { generateSaleMovement, reverseInvoiceSaleMovements, reverseInvoiceServiceMovements } = require("../inventory/inventory.service");
const { accurateRequest }          = require("../accurate/accurate.client");
const { deleteAccurateDocument }   = require("../accurate/accurate.document");
const { resolveInvoiceStatus }     = require("./invoice.status");
const prisma                       = require("../../config/prisma");
const notification = require("../notification/notification.service");
const {
  findAll,
  count,
  findById,
  countToday,
  findCustomerById,
  findAppointmentById,
  findBranchById,
  findItemById,
  findItemUnit,
  findActivePrice,
  findActivePriceGlobal,
  findTreatmentSessionsByIds,
  findDepositsByIds,
  findDepositForApply,
  findInvoiceForDepositApply,
  createWithTransaction,
  applyDepositWithTransaction,
  updateWithTransaction,
  cancelWithTransaction,
  markInvoiceAccurateRemoved,
  countPaymentsByInvoice,
  deleteWithTransaction,
  findMaxInvoiceSeqToday,
  findDailyAssignment,
  findCommissionGenerateList,
  findAllPaidForJobAssignment,
  findTreatmentItemsForJobLimit,
  findByIdForWorksheet,
} = require("./invoice.repository");
const { getActiveMembership } = require("../membership/membership.service");
const { isMemberDiscountEligible, memberLineDiscount } = require("../membership/membership.discount");
const { findById: findMembershipById } = require("../membership/membership.repository");
const { findJobQtyLimitViolations } = require("../commission/commission.calc");
const { computeDocumentTax }        = require("../../utils/tax");
const { assertNoActiveReturn, assertNoReturnHistory } = require("../salesReturn/salesReturn.guard");

const D = (v) => new Prisma.Decimal(String(v));

// PPN 11% per dokumen, dibulatkan ke rupiah penuh — helper bersama dengan faktur pembelian
// (lihat utils/tax.js, keputusan user 2026-10-17).

// Guard nominal baris invoice (G1-01): harga tidak negatif, diskon item ≤ harga × qty.
// Dipakai create & update supaya grandTotal tidak pernah negatif.
const assertLineAmounts = ({ price, qty, discount }) => {
  if (price.lt(D("0"))) {
    throw new AppError("Harga tidak boleh negatif", StatusCodes.UNPROCESSABLE_ENTITY);
  }
  if (discount.lt(D("0"))) {
    throw new AppError("Diskon tidak boleh negatif", StatusCodes.UNPROCESSABLE_ENTITY);
  }
  if (discount.gt(price.mul(qty))) {
    throw new AppError("Diskon tidak boleh melebihi harga", StatusCodes.UNPROCESSABLE_ENTITY);
  }
};

const assertGrandTotal = (grandTotal) => {
  if (grandTotal.lt(D("0"))) {
    throw new AppError("Total invoice tidak boleh negatif", StatusCodes.UNPROCESSABLE_ENTITY);
  }
};

// Label status deposit untuk pesan error (Bahasa Indonesia)
const DEPOSIT_STATUS_LABEL = {
  PENDING:      "menunggu",
  UNPAID:       "belum dibayar",
  PARTIAL:      "dibayar sebagian",
  PAID:        "sudah dibayar",
  PARTIAL_USED: "terpakai sebagian",
  USED:         "sudah terpakai habis",
  REFUNDED:     "sudah dikembalikan",
  CANCELLED:    "dibatalkan",
};

const rupiah = (v) => `Rp ${Number(v).toLocaleString("id-ID", { maximumFractionDigits: 2 })}`;

// ── Hitung baris & total invoice (dipakai create DAN update) ─────────
//
// Satu sumber perhitungan supaya edit invoice selalu menghasilkan angka yang sama dengan
// create untuk input yang sama (P2: diskon membership tidak boleh terpotong dua kali).
// Diskon membership persen dihitung dari harga asli (price × qty) dan dibandingkan dengan
// diskon manual baris: yang nominalnya lebih besar yang dipakai, tidak ditumpuk (keputusan
// owner 2026-10-23). Baris dari POS berisi diskon manual saja; membershipDiscountTotal dari
// POS = 0 berarti kasir mematikan diskon membership, selain itu persen dihitung ulang di sini.
const computeInvoiceLines = async ({ items, branchId, taxable, inclusiveTax, activeMembership, membershipDiscountOverride, bodyMembershipDiscount }) => {
  const itemsData    = [];
  let membershipDiscountRunning = D("0");
  // Total (setelah diskon item + PPN) item yang dapat diskon membership — batas diskon nominal
  let memberEligibleTotal = D("0");
  // Membership persen berlaku kecuali kasir mematikannya (POS mengirim membershipDiscountTotal = 0)
  const memberPercentOn = activeMembership?.membership?.discountType === "PERCENTAGE"
    && !(membershipDiscountOverride && (bodyMembershipDiscount ?? D("0")).lte(D("0")));
  let totalSubtotal = D("0");
  let totalDiscount = D("0");
  // Dasar PPN = Σ (harga × qty − diskon) baris layanan kena PPN; PPN dihitung SEKALI per dokumen
  let taxBase        = D("0");
  let lastTaxableIdx = -1;
  // totalSubtotal / totalTax hanya dari item layanan (isMaterial=false)
  // item bahan baku (isMaterial=true) tidak masuk grand total — harga Rp 0, hanya pengurang stok

  for (const line of items) {
    const isMaterial = line.isMaterial === true;

    const item = await findItemById(line.itemId);
    if (!item) throw new AppError(`Item tidak ditemukan: ${line.itemId}`, StatusCodes.NOT_FOUND);

    const itemUnit = await findItemUnit({ itemId: line.itemId, unitId: line.unitId });
    if (!itemUnit) {
      throw new AppError(
        `Satuan tidak valid untuk item ${item.itemCode}`,
        StatusCodes.UNPROCESSABLE_ENTITY
      );
    }

    // Bahan baku: selalu Rp 0 — harga & diskon dari klien diabaikan. Biaya bahan baku (HPP) dicatat
    // Accurate sendiri dari nilai rata-rata persediaan saat faktur memuat baris barang ini
    // (FIN-043, revisi keputusan owner 2026-12-10).
    // Layanan/produk: harga dari klien bila ada, selain itu dari ItemPrice.
    let price;
    if (isMaterial) {
      price = D("0");
    } else if (line.price !== undefined && line.price !== null) {
      price = D(line.price);
    } else {
      let priceRecord = await findActivePrice({ itemId: line.itemId, unitId: line.unitId, branchId });
      if (!priceRecord) {
        priceRecord = await findActivePriceGlobal({ itemId: line.itemId, unitId: line.unitId });
      }
      if (!priceRecord) {
        throw new AppError(
          `Harga aktif untuk item ${item.itemCode} belum diatur`,
          StatusCodes.UNPROCESSABLE_ENTITY
        );
      }
      price = D(priceRecord.sellingPrice);
    }
    // Diskon membership hanya untuk item yang kategorinya dicentang di paket & tidak dikecualikan
    const memberEligible  = isMemberDiscountEligible(item, activeMembership?.membership, isMaterial);
    const qty             = D(line.qty);
    const discountType    = isMaterial ? "AMOUNT" : (line.discountType ?? "AMOUNT");
    const discountPercent = discountType === "PERCENT" ? D(line.discountPercent ?? 0) : null;
    let discount          = isMaterial
      ? D("0")
      : discountType === "PERCENT"
        ? price.mul(qty).mul(discountPercent).div(D("100")).toDecimalPlaces(2)
        : D(line.discountAmount ?? 0);
    assertLineAmounts({ price, qty, discount });

    // Diskon membership persen vs diskon manual baris: dipakai yang NOMINALNYA LEBIH BESAR,
    // tidak ditumpuk (keputusan owner 2026-10-23). Seri → diskon membership.
    if (!isMaterial && memberPercentOn && memberEligible) {
      const membershipItemDiscount = memberLineDiscount(price, qty, activeMembership.membership.discountValue);
      if (membershipItemDiscount.gte(discount)) {
        discount = membershipItemDiscount;
        membershipDiscountRunning = membershipDiscountRunning.add(membershipItemDiscount);
      }
    }

    const grossLine       = price.mul(qty).sub(discount);

    // Bahan baku tidak kena PPN (pajak hanya untuk layanan yg masuk tagihan)
    const lineTaxable = !isMaterial && taxable && (line.taxable ?? false);

    let lineSubtotal, itemTax;
    if (!lineTaxable) {
      lineSubtotal = grossLine;
      itemTax      = D("0");
    } else if (inclusiveTax) {
      // Price already contains tax; extract DPP (dirapikan di level dokumen setelah loop)
      lineSubtotal = grossLine.div(D("1.11")).toDecimalPlaces(2);
      itemTax      = grossLine.sub(lineSubtotal);
    } else {
      // Tax added on top of DPP
      lineSubtotal = grossLine;
      itemTax      = grossLine.mul(D("0.11")).toDecimalPlaces(2);
    }

    // Bahan baku TIDAK masuk total yang ditagih ke client
    if (!isMaterial) {
      totalSubtotal = totalSubtotal.add(lineSubtotal);
      totalDiscount = totalDiscount.add(discount);
      if (lineTaxable) {
        taxBase = taxBase.add(grossLine);
        lastTaxableIdx = itemsData.length;
      }
      if (memberEligible) memberEligibleTotal = memberEligibleTotal.add(lineSubtotal).add(itemTax);
    }

    itemsData.push({
      itemId:         line.itemId,
      unitId:         line.unitId,
      qty,
      price,
      discount,
      discountType,
      discountPercent: discountType === "PERCENT" ? discountPercent : null,
      subtotal:        lineSubtotal,
      taxable:         lineTaxable,
      taxName:         lineTaxable ? "PPN" : null,
      taxRate:         lineTaxable ? D("11") : D("0"),
      isMaterial,
      lineGroup:       line.lineGroup ?? null,
    });
  }

  // PPN dibulatkan ke rupiah penuh per dokumen, mengikuti Accurate (keputusan user 2026-10-17)
  const totalTax = computeDocumentTax(taxBase, inclusiveTax);
  if (inclusiveTax && lastTaxableIdx >= 0) {
    // Inclusive: DPP dokumen = dasar − PPN bulat. Selisih pembulatan DPP per baris
    // ditaruh di baris kena PPN terakhir agar Σ subtotal + PPN = Σ harga (grand total tetap).
    const dppPerLine = itemsData.reduce(
      (s, l) => (l.taxable && !l.isMaterial ? s.add(l.subtotal) : s), D("0"));
    const adjust = taxBase.sub(totalTax).sub(dppPerLine);
    if (!adjust.isZero()) {
      itemsData[lastTaxableIdx].subtotal = itemsData[lastTaxableIdx].subtotal.add(adjust);
      totalSubtotal = totalSubtotal.add(adjust);
    }
  }

  // Compute membership discount total and final grandTotal
  let membershipDiscountTotal = D("0");
  const membershipId = activeMembership?.membership?.id ?? null;

  if (activeMembership?.membership?.discountType === "PERCENTAGE") {
    // Persen: dihitung ulang per baris di atas (angka dari POS hanya penanda aktif/tidak)
    membershipDiscountTotal = membershipDiscountRunning;
  } else if (membershipDiscountOverride) {
    membershipDiscountTotal = bodyMembershipDiscount;
    // Nominal: tidak boleh melebihi total item yang dapat diskon
    if (activeMembership?.membership?.discountType === "FIXED_AMOUNT" && membershipDiscountTotal.gt(memberEligibleTotal)) {
      membershipDiscountTotal = memberEligibleTotal;
    }
  } else if (activeMembership) {
    if (activeMembership.membership.discountType === "FIXED_AMOUNT") {
      const discountValue    = D(activeMembership.membership.discountValue);
      membershipDiscountTotal = discountValue.gt(memberEligibleTotal) ? memberEligibleTotal : discountValue;
    }
  }

  // For FIXED_AMOUNT: deduct membership discount from grandTotal at invoice level.
  // This applies for both auto-apply and override cases — the frontend does NOT bake
  // FIXED_AMOUNT into per-item subtotals, so we must deduct here.
  // For PERCENTAGE: grandTotal is already correct (discount baked into per-item subtotals).
  const preDiscountGrandTotal = totalSubtotal.add(totalTax);
  const isFixedAmount         = activeMembership?.membership?.discountType === "FIXED_AMOUNT";
  const fixedAmountApplied    = isFixedAmount && membershipDiscountTotal.gt(D("0"));
  const grandTotal = fixedAmountApplied
    ? (preDiscountGrandTotal.sub(membershipDiscountTotal).gt(D("0"))
        ? preDiscountGrandTotal.sub(membershipDiscountTotal)
        : D("0"))
    : preDiscountGrandTotal;
  assertGrandTotal(grandTotal);

  return { itemsData, totalSubtotal, totalDiscount, totalTax, grandTotal, membershipDiscountTotal, membershipId };
};

// ── List ──────────────────────────────────────────────────────────────

const listInvoices = async ({ page, limit, customerId, branchId, status, appointmentId, startDate, endDate, sortBy }) => {
  const { skip, take, page: pageNum, limit: limitNum } = paginate(page, limit);
  const orderBy = resolveOrderBy(sortBy, ORDER_MAP, "-invoiceDate");

  const where = {};
  if (customerId)   where.customerId   = customerId;
  if (branchId)     where.branchId     = branchId;
  if (status)       where.status       = status;
  if (appointmentId) where.appointmentId = appointmentId;

  if (startDate || endDate) {
    where.invoiceDate = {};
    if (startDate) where.invoiceDate.gte = wibDayStart(startDate);
    if (endDate)   where.invoiceDate.lte = wibDayEnd(endDate);
  }

  const [data, total] = await Promise.all([
    findAll({ skip, take, where, orderBy }),
    count(where),
  ]);

  return { data, meta: paginationMeta(total, pageNum, limitNum) };
};

// ── Single ────────────────────────────────────────────────────────────

const getInvoiceById = async (id) => {
  const invoice = await findById(id);
  if (!invoice) throw new AppError("Invoice tidak ditemukan", StatusCodes.NOT_FOUND);
  return invoice;
};

// ── Status kirim ke Accurate (penanda "Belum tersync", permintaan owner 2026-12-09) ──
// Tersync = job terakhir invoice DAN setiap pembayarannya SUCCESS. Pembayaran ikut dihitung karena
// tertahan bila invoice-nya gagal ("Invoice not synced to Accurate yet").
// Tanpa job sama sekali: invoice yang belum punya faktur Accurate & tidak dibatalkan = belum tersync.
const getAccurateSyncState = async (invoice) => {
  const paymentIds = (invoice.payments ?? []).map((p) => p.id);
  const [invoiceJobs, paymentJobs] = await Promise.all([
    getLatestSyncJobs("INVOICE", [invoice.id]),
    getLatestSyncJobs("PAYMENT", paymentIds),
  ]);

  const problems = [];
  const invoiceJob = invoiceJobs[0];
  if (invoiceJob) {
    if (invoiceJob.status !== "SUCCESS") problems.push({ label: "Invoice", ...invoiceJob });
  } else if (!invoice.accurateInvoiceId && invoice.status !== "CANCELLED") {
    problems.push({ label: "Invoice", status: "FAILED", errorMessage: "Belum masuk antrean kirim ke Accurate" });
  }
  for (const j of paymentJobs) {
    if (j.status !== "SUCCESS") problems.push({ label: "Pembayaran", ...j });
  }

  if (problems.length === 0) return { synced: true, status: "SUCCESS", message: null };
  const failed = problems.filter((p) => p.status === "FAILED");
  return {
    synced:  false,
    status:  failed.length > 0 ? "FAILED" : "PENDING",
    message: failed.length > 0 ? failed.map((p) => `${p.label}: ${p.errorMessage ?? "-"}`).join("\n") : null,
  };
};

/** Detail invoice untuk layar: data invoice + status kirim ke Accurate */
const getInvoiceDetail = async (id) => {
  const invoice = await getInvoiceById(id);
  return { ...invoice, accurateSync: await getAccurateSyncState(invoice) };
};

// ── Invoice number generator: INV-YYYYMMDD-XXXX ───────────────────────

const buildInvoiceNo = async () => {
  const now  = new Date(Date.now() + 7 * 3600 * 1000); // WIB (UTC+7)
  const yyyy = now.getUTCFullYear();
  const mm   = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd   = String(now.getUTCDate()).padStart(2, "0");
  const prefix = `INV-${yyyy}${mm}${dd}-`;

  const maxSeq = await findMaxInvoiceSeqToday(prefix);
  return `${prefix}${String(maxSeq + 1).padStart(4, "0")}`;
};

// ── Create ────────────────────────────────────────────────────────────

const createInvoice = async (body, userId, branchId, createdByEmployeeId = null) => {
  // Key-existence check distinguishes "absent = auto-apply" from "present as 0 = staff override"
  const membershipDiscountOverride = 'membershipDiscountTotal' in body;
  const { customerId, appointmentId, treatmentSessionIds, deposits = [], items, notes,
          taxable = false, inclusiveTax = false } = body;
  const bodyMembershipDiscount = membershipDiscountOverride ? D(body.membershipDiscountTotal ?? 0) : null;

  const customer = await findCustomerById(customerId);
  if (!customer) throw new AppError("Customer tidak ditemukan", StatusCodes.NOT_FOUND);

  // Booking harus ada & milik pelanggan yang sama (G1-14)
  if (appointmentId) {
    const appointment = await findAppointmentById(appointmentId);
    if (!appointment) throw new AppError("Booking tidak ditemukan", StatusCodes.NOT_FOUND);
    if (appointment.customerId !== customerId) {
      throw new AppError("Booking bukan milik pelanggan ini", StatusCodes.UNPROCESSABLE_ENTITY);
    }
  }

  const branch = await findBranchById(branchId);
  if (!branch) throw new AppError("Cabang tidak ditemukan", StatusCodes.NOT_FOUND);

  // Always fetch active membership — needed to determine discountType for grandTotal adjustment
  // even when override is present. The loop guard (!membershipDiscountOverride) prevents
  // auto-apply when the frontend has already handled the discount.
  let activeMembership = null;
  try {
    activeMembership = await getActiveMembership(customerId);
  } catch (err) {
    logger.warn(`[invoice create] membership fetch failed for customer ${customerId}: ${err.message}`);
  }

  if (treatmentSessionIds && treatmentSessionIds.length > 0) {
    const sessions = await findTreatmentSessionsByIds(treatmentSessionIds);
    if (sessions.length !== treatmentSessionIds.length) {
      throw new AppError("Satu atau lebih sesi treatment tidak ditemukan", StatusCodes.NOT_FOUND);
    }
    const alreadyAttached = sessions.filter((s) => s.invoiceId !== null);
    if (alreadyAttached.length > 0) {
      throw new AppError(
        "Satu atau lebih sesi treatment sudah terhubung ke invoice lain",
        StatusCodes.CONFLICT
      );
    }
  }

  // Resolve price and build line items (logika sama dengan update)
  const { itemsData, totalSubtotal, totalDiscount, totalTax, grandTotal, membershipDiscountTotal, membershipId } =
    await computeInvoiceLines({ items, branchId, taxable, inclusiveTax, activeMembership, membershipDiscountOverride, bodyMembershipDiscount });

  // ── Validate and apply deposits ───────────────────────────────────────
  let totalDeposit = D("0");
  const depositsData = [];

  if (deposits.length > 0) {
    const depositRecords = await findDepositsByIds(deposits.map((d) => d.depositId));

    for (const { depositId, amount } of deposits) {
      const deposit = depositRecords.find((d) => d.id === depositId);
      if (!deposit) {
        throw new AppError(`Deposit tidak ditemukan: ${depositId}`, StatusCodes.NOT_FOUND);
      }

      const usable = ["PAID", "PARTIAL_USED"];
      if (!usable.includes(deposit.status)) {
        throw new AppError(
          `Deposit tidak bisa dipakai (status: ${DEPOSIT_STATUS_LABEL[deposit.status] ?? deposit.status}). Hanya deposit yang sudah dibayar dan masih bersisa yang bisa dipakai.`,
          StatusCodes.UNPROCESSABLE_ENTITY
        );
      }

      if (deposit.customerId !== customerId) {
        throw new AppError(
          "Deposit milik pelanggan lain",
          StatusCodes.UNPROCESSABLE_ENTITY
        );
      }

      const alreadyUsed = deposit.invoiceDeposits.reduce(
        (sum, id) => sum.add(D(id.amountApplied)),
        D("0")
      );
      const depositRemaining = D(deposit.amount).sub(alreadyUsed);

      if (depositRemaining.lte(D("0"))) {
        throw new AppError(
          "Saldo deposit sudah habis",
          StatusCodes.UNPROCESSABLE_ENTITY
        );
      }

      const amountToApply = D(amount);
      const stillNeeded   = grandTotal.sub(totalDeposit);

      if (amountToApply.gt(depositRemaining)) {
        throw new AppError(
          `Jumlah deposit (${rupiah(amountToApply)}) melebihi sisa saldo deposit (${rupiah(depositRemaining)})`,
          StatusCodes.UNPROCESSABLE_ENTITY
        );
      }
      if (amountToApply.gt(stillNeeded)) {
        throw new AppError(
          `Jumlah deposit (${rupiah(amountToApply)}) melebihi sisa tagihan invoice (${rupiah(stillNeeded)})`,
          StatusCodes.UNPROCESSABLE_ENTITY
        );
      }

      totalDeposit = totalDeposit.add(amountToApply);

      const newDepositStatus = depositRemaining.sub(amountToApply).gt(D("0"))
        ? "PARTIAL_USED"
        : "USED";

      depositsData.push({ depositId, amountApplied: amountToApply, newDepositStatus });
    }
  }

  // ── Determine invoice status ──────────────────────────────────────────
  const outstandingAmount = grandTotal.sub(totalDeposit);

  const invoiceStatus = resolveInvoiceStatus(outstandingAmount, totalDeposit);

  const invoiceNo = await buildInvoiceNo();

  const invoiceData = {
    customerId,
    branchId,
    appointmentId:          appointmentId ?? null,
    invoiceNo,
    invoiceDate:            new Date(),
    subtotal:               totalSubtotal,
    totalDiscount,
    totalTax,
    totalDeposit,
    grandTotal,
    membershipDiscountTotal,
    membershipId,
    paidAmount:             D("0"),
    outstandingAmount,
    status:                 invoiceStatus,
    notes:                  notes ?? null,
    createdByEmployeeId:    createdByEmployeeId ?? null,
    taxable,
    inclusiveTax,
  };

  const invoice = await createWithTransaction({
    invoiceData,
    itemsData,
    sessionIds:   treatmentSessionIds ?? [],
    depositsData,
    userId,
  });

  // Stock OUT on invoice creation — physical goods are consumed at this point.
  // #4b: potong stok harus menyertai pembuatan invoice. Bila gagal (mis. gudang belum
  // terpetakan / periode tutup), batalkan invoice yang baru dibuat agar TIDAK pernah ada
  // invoice tanpa pergerakan stok (setara satu transaksi — kompensasi).
  try {
    await generateSaleMovement(invoice.id);
  } catch (err) {
    try {
      await deleteWithTransaction(invoice.id, { resolveDepositStatus: resolveReleasedDepositStatus });
    } catch (rollbackErr) {
      logger.error(`[invoice create] gagal membatalkan invoice ${invoice.id} sesudah potong stok gagal: ${rollbackErr.message}`);
    }
    throw err;
  }

  // Auto-create treatment session so staff can assign immediately in Assignment Harian
  try {
    await setupTreatmentSession(invoice.id);
  } catch (err) {
    logger.warn(`[invoice create] treatment session setup failed for ${invoice.id}: ${err.message}`);
  }

  // Deposit fully covered the invoice — trigger same workflow as payment path
  if (invoice.status === "PAID") {
    await handleInvoicePaid(invoice.id, userId);
  }

  // Queue Accurate push — worker picks it up asynchronously
  await createSyncJob({
    entityType: "INVOICE",
    entityId:   invoice.id,
    direction:  "APP_TO_ACCURATE",
  });

  return invoice;
};

// ── Reset treatment session items after invoice edit ─────────────────
//
// Deletes all treatment items (and their assignments) for the session,
// then recreates them from the updated invoice items.
// Only called when no commissions exist — safe to wipe and rebuild.

const resetTreatmentSessionItems = async (invoiceId) => {
  const session = await prisma.treatmentSession.findFirst({
    where:  { invoiceId },
    select: { id: true },
  });
  if (!session) return;

  // Delete all treatment items — cascades to assignments & material usages
  await prisma.treatmentItem.deleteMany({ where: { treatmentSessionId: session.id } });

  // Recreate from updated invoice items
  const invoice = await prisma.invoice.findUnique({
    where:  { id: invoiceId },
    select: { items: { select: { itemId: true, unitId: true, qty: true, price: true, isMaterial: true } } },
  });
  if (!invoice) return;

  // Hanya buat TreatmentItem dari layanan (isMaterial=false)
  for (const line of invoice.items.filter((i) => !i.isMaterial)) {
    const itemUnit = await prisma.itemUnit.findFirst({
      where:  { itemId: line.itemId, unitId: line.unitId },
      select: { conversionFactor: true },
    });
    await prisma.treatmentItem.create({
      data: {
        treatmentSessionId: session.id,
        itemId:             line.itemId,
        unitId:             line.unitId,
        qty:                line.qty,
        priceSnapshot:      line.price,
        conversionSnapshot: itemUnit ? Number(itemUnit.conversionFactor) : 1,
      },
    });
  }
};

// ── Update ────────────────────────────────────────────────────────────

const updateInvoice = async (id, body, userId) => {
  const existing = await findById(id);
  if (!existing) throw new AppError("Invoice tidak ditemukan", StatusCodes.NOT_FOUND);
  if (existing.status === "CANCELLED") {
    throw new AppError("Invoice yang sudah dibatalkan tidak bisa diubah", StatusCodes.UNPROCESSABLE_ENTITY);
  }
  if (existing.status === "PAID") {
    throw new AppError("Invoice yang sudah lunas tidak bisa diubah", StatusCodes.UNPROCESSABLE_ENTITY);
  }
  await assertNoReturnHistory(id, "diubah"); // FIN-042: baris invoice dirujuk riwayat retur

  // Block edit if commissions already generated
  const commissionCount = await prisma.commission.count({ where: { invoiceId: id } });
  if (commissionCount > 0) {
    throw new AppError(
      "Tidak dapat mengubah invoice yang sudah memiliki komisi. Hapus komisi terlebih dahulu.",
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }

  const membershipDiscountOverride = 'membershipDiscountTotal' in body;
  const { items, notes, taxable = false, inclusiveTax = false } = body;
  const bodyMembershipDiscount = membershipDiscountOverride ? D(body.membershipDiscountTotal ?? 0) : null;
  const branchId = existing.branchId;

  let activeMembership = null;
  try {
    activeMembership = await getActiveMembership(existing.customerId);
  } catch (err) {
    logger.warn(`[invoice update] membership fetch failed for customer ${existing.customerId}: ${err.message}`);
  }
  // Membership pelanggan sudah berakhir/dibatalkan, tetapi POS meminta diskon membership invoice
  // dipertahankan (membershipDiscountTotal > 0): hitung ulang dengan paket asal invoice.
  if (!activeMembership && existing.membershipId && bodyMembershipDiscount?.gt(D("0"))) {
    try {
      const original = await findMembershipById(existing.membershipId);
      if (original) activeMembership = { membership: original };
    } catch (err) {
      logger.warn(`[invoice update] original membership fetch failed for invoice ${id}: ${err.message}`);
    }
  }

  // Re-resolve prices and build new line items — fungsi yang SAMA dengan createInvoice (P2)
  const { itemsData, totalSubtotal, totalDiscount, totalTax, grandTotal, membershipDiscountTotal, membershipId } =
    await computeInvoiceLines({ items, branchId, taxable, inclusiveTax, activeMembership, membershipDiscountOverride, bodyMembershipDiscount });

  // Keep existing deposits and payments; recalculate outstanding
  const existingTotalDeposit = D(existing.totalDeposit);
  const existingPaidAmount   = D(existing.paidAmount);
  // P3 / FIN-017: total baru tidak boleh lebih kecil dari uang yang sudah diterima (DP + pembayaran).
  // Kelebihan bayar ditolak (keputusan owner) — jangan diam-diam jadi Lunas & sisa 0.
  const received = existingTotalDeposit.add(existingPaidAmount);
  if (grandTotal.lt(received)) {
    throw new AppError(
      `Total baru (${rupiah(grandTotal)}) lebih kecil dari uang yang sudah diterima (${rupiah(received)}). Hapus pembayaran / lepas DP dulu.`,
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }
  const newOutstanding       = grandTotal.sub(existingTotalDeposit).sub(existingPaidAmount);
  const safeOutstanding      = newOutstanding.lte(D("0")) ? D("0") : newOutstanding;

  const newStatus = resolveInvoiceStatus(safeOutstanding, existingTotalDeposit.add(existingPaidAmount));

  // Membership pelanggan sudah berakhir/dibatalkan tetapi diskon membership yang tersimpan
  // dipertahankan (override dari POS): tetap tautkan ke paket asal invoice. Tanpa ini
  // membershipId menjadi null sehingga diskon tampil dua kali (Diskon Item + Diskon Membership).
  const keptMembershipId = membershipId
    ?? (membershipDiscountTotal.gt(D("0")) ? existing.membershipId ?? null : null);

  const invoiceData = {
    subtotal:               totalSubtotal,
    totalDiscount,
    totalTax,
    grandTotal,
    membershipDiscountTotal,
    membershipId:           keptMembershipId,
    outstandingAmount:      safeOutstanding,
    status:                 newStatus,
    notes:                  notes ?? null,
    taxable,
    inclusiveTax,
  };

  // Reverse old SALE movements before items are replaced
  await reverseInvoiceSaleMovements(existing.invoiceNo);

  const updated = await updateWithTransaction({
    invoiceId: id,
    invoiceData,
    itemsData,
    oldStatus: existing.status,
    userId,
  });

  // Generate new SALE movements for the updated items
  await generateSaleMovement(id);

  // Reset treatment session items to match updated invoice items
  try {
    await resetTreatmentSessionItems(id);
  } catch (err) {
    logger.warn(`[invoice update] treatment session reset failed for ${id}: ${err.message}`);
  }

  // Re-sync to Accurate
  await createSyncJob({ entityType: "INVOICE", entityId: id, direction: "APP_TO_ACCURATE" });

  if (newStatus === "PAID" && existing.status !== "PAID") {
    await handleInvoicePaid(id, userId);
  }

  return updated;
};

// ── Apply deposit to existing invoice ────────────────────────────────

const applyDepositToInvoice = async (invoiceId, { depositId, amount }, userId) => {
  const invoice = await findInvoiceForDepositApply(invoiceId);
  if (!invoice) throw new AppError("Invoice tidak ditemukan", StatusCodes.NOT_FOUND);

  if (["PAID", "CANCELLED"].includes(invoice.status)) {
    throw new AppError(
      `Deposit tidak bisa dipasang ke invoice yang ${invoice.status === "PAID" ? "sudah lunas" : "sudah dibatalkan"}`,
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }
  await assertNoActiveReturn(invoiceId, "dipasang DP"); // FIN-042

  const deposit = await findDepositForApply(depositId);
  if (!deposit) throw new AppError("Deposit tidak ditemukan", StatusCodes.NOT_FOUND);

  const usable = ["PAID", "PARTIAL_USED"];
  if (!usable.includes(deposit.status)) {
    throw new AppError(
      `Deposit tidak bisa dipakai (status: ${DEPOSIT_STATUS_LABEL[deposit.status] ?? deposit.status}). Hanya deposit yang sudah dibayar dan masih bersisa yang bisa dipakai.`,
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }

  if (deposit.customerId !== invoice.customerId) {
    throw new AppError("Deposit milik pelanggan lain", StatusCodes.UNPROCESSABLE_ENTITY);
  }

  const alreadyApplied = deposit.invoiceDeposits.some((d) => d.invoiceId === invoiceId);
  if (alreadyApplied) {
    throw new AppError("Deposit ini sudah diterapkan ke invoice ini", StatusCodes.UNPROCESSABLE_ENTITY);
  }

  const alreadyUsed = deposit.invoiceDeposits.reduce(
    (sum, id) => sum.add(D(id.amountApplied)),
    D("0")
  );
  const depositRemaining  = D(deposit.amount).sub(alreadyUsed);
  const outstandingAmount = D(invoice.outstandingAmount);
  const amountToApply     = D(amount);

  if (amountToApply.lte(D("0"))) {
    throw new AppError("Nominal harus lebih dari 0", StatusCodes.UNPROCESSABLE_ENTITY);
  }
  if (amountToApply.gt(depositRemaining)) {
    throw new AppError(
      `Jumlah (${rupiah(amountToApply)}) melebihi sisa saldo deposit (${rupiah(depositRemaining)})`,
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }
  if (amountToApply.gt(outstandingAmount)) {
    throw new AppError(
      `Jumlah (${rupiah(amountToApply)}) melebihi sisa tagihan invoice (${rupiah(outstandingAmount)})`,
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }

  const newDepositStatus  = depositRemaining.sub(amountToApply).gt(D("0")) ? "PARTIAL_USED" : "USED";
  const newTotalDeposit   = D(invoice.totalDeposit).add(amountToApply);
  const newOutstanding    = outstandingAmount.sub(amountToApply);
  const newInvoiceStatus  = resolveInvoiceStatus(newOutstanding, newTotalDeposit.add(D(invoice.paidAmount ?? 0)));

  const updated = await applyDepositWithTransaction({
    invoiceId,
    depositId,
    amountApplied:    amountToApply,
    newDepositStatus,
    newTotalDeposit,
    newOutstanding,
    newInvoiceStatus,
    oldInvoiceStatus: invoice.status,
    userId,
  });

  if (newInvoiceStatus === "PAID") {
    await handleInvoicePaid(invoiceId, userId);
  }

  await createSyncJob({ entityType: "INVOICE", entityId: invoiceId, direction: "APP_TO_ACCURATE" });

  return updated;
};

// ── Setup Treatment Session ───────────────────────────────────────────
//
// Menghubungkan invoice ke TreatmentSession dan membuat TreatmentItem dari item layanan.
//
// FLOW BARU (setelah redesign):
//   - TreatmentSession dibuat saat booking → IN_PROGRESS (bukan dari invoice).
//   - Fungsi ini dipanggil saat invoice dibuat/diupdate:
//     1. Jika session sudah ada (dari IN_PROGRESS) → link invoiceId + buat TreatmentItems.
//     2. Jika belum ada (walk-in / edge case) → buat session + items sekaligus.
//   - Idempotent: jika session sudah punya items, tidak lakukan apa-apa.

const setupTreatmentSession = async (invoiceId) => {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: {
      id:            true,
      customerId:    true,
      branchId:      true,
      appointmentId: true,
      status:        true,
      items: {
        select: {
          id:         true,
          itemId:     true,
          unitId:     true,
          qty:        true,
          price:      true,
          isMaterial: true,
          item:   { select: { id: true, name: true, itemCode: true, itemType: true } },
          unit:   { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!invoice) throw new AppError("Invoice tidak ditemukan", StatusCodes.NOT_FOUND);

  // ── Cari session yang sudah ada ──────────────────────────────────────
  // Prioritas: cari via appointmentId (dibuat saat IN_PROGRESS), lalu via invoiceId
  let existingSession = null;

  if (invoice.appointmentId) {
    existingSession = await prisma.treatmentSession.findFirst({
      where: { appointmentId: invoice.appointmentId },
      include: { treatmentItems: { select: { id: true } } },
    });
  }

  if (!existingSession) {
    existingSession = await prisma.treatmentSession.findFirst({
      where: { invoiceId },
      include: { treatmentItems: { select: { id: true } } },
    });
  }

  // Idempotent: session sudah ada dan sudah punya items → return
  if (existingSession && existingSession.treatmentItems.length > 0) {
    // Pastikan invoiceId sudah terhubung (jika session dibuat sebelum invoice)
    if (!existingSession.invoiceId) {
      await prisma.treatmentSession.update({
        where: { id: existingSession.id },
        data:  { invoiceId },
      });
    }
    return existingSession;
  }

  // ── Buat atau update session + items dalam transaction ───────────────
  return prisma.$transaction(async (tx) => {
    let sessionId;

    if (existingSession) {
      // Session sudah ada (dari IN_PROGRESS) tapi belum punya items → link invoiceId
      await tx.treatmentSession.update({
        where: { id: existingSession.id },
        data:  { invoiceId },
      });
      sessionId = existingSession.id;
    } else {
      // Belum ada session → buat baru (walk-in atau edge case)
      const session = await tx.treatmentSession.create({
        data: {
          customerId:    invoice.customerId,
          branchId:      invoice.branchId,
          invoiceId,
          appointmentId: invoice.appointmentId ?? null,
          startedAt:     new Date(),
        },
      });
      sessionId = session.id;
    }

    // Hanya buat TreatmentItem dari layanan (isMaterial=false)
    // Bahan baku (isMaterial=true) tidak masuk treatment session
    const serviceItems = invoice.items.filter((i) => !i.isMaterial);

    for (const line of serviceItems) {
      // conversionSnapshot: fetch from item_units for the unit used on this invoice line
      const itemUnit = await tx.itemUnit.findFirst({
        where:  { itemId: line.itemId, unitId: line.unitId },
        select: { conversionFactor: true },
      });
      const conversionSnapshot = itemUnit ? Number(itemUnit.conversionFactor) : 1;

      await tx.treatmentItem.create({
        data: {
          treatmentSessionId: sessionId,
          itemId:             line.itemId,
          unitId:             line.unitId,
          qty:                line.qty,
          priceSnapshot:      line.price,
          conversionSnapshot,
        },
      });
    }

    return tx.treatmentSession.findUnique({
      where: { id: sessionId },
      include: {
        treatmentItems: {
          include: {
            item:        { select: { id: true, name: true, itemCode: true } },
            unit:        { select: { id: true, name: true } },
            assignments: {
              include: {
                employee: { select: { id: true, name: true, employeeCode: true } },
              },
            },
          },
        },
      },
    });
  });
};

// ── Cancel ────────────────────────────────────────────────────────────

const cancelInvoice = async (id, userId) => {
  const invoice = await findById(id);
  if (!invoice) throw new AppError("Invoice tidak ditemukan", StatusCodes.NOT_FOUND);

  if (invoice.status === "PAID") {
    throw new AppError("Invoice yang sudah lunas tidak bisa dibatalkan", StatusCodes.UNPROCESSABLE_ENTITY);
  }
  if (invoice.status === "CANCELLED") {
    throw new AppError("Invoice sudah dibatalkan", StatusCodes.UNPROCESSABLE_ENTITY);
  }
  await assertNoActiveReturn(id, "dibatalkan"); // FIN-042

  // Ikuti Accurate: invoice yang masih punya pembayaran tidak bisa dibatalkan (keputusan user 2026-10-17).
  // Deposit (DP) bukan pembayaran — batal dengan DP saja tetap boleh (DP dilepas).
  const paymentCount = await countPaymentsByInvoice(id);
  if (paymentCount > 0) {
    throw new AppError(
      "Invoice ini sudah ada pembayaran. Hapus pembayarannya dulu, baru batalkan invoice.",
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }

  await reverseInvoiceSaleMovements(invoice.invoiceNo);

  // Deposit yang terpakai dilepas & statusnya dihitung ulang dalam transaksi yang sama (G1-03).
  // Invoice batal tidak lagi menahan deposit → totalDeposit 0, sisa tagihan dihitung ulang.
  const grandTotal  = D(invoice.grandTotal ?? 0);
  const paidAmount  = D(invoice.paidAmount ?? 0);
  const outstanding = grandTotal.sub(paidAmount);
  const cancelled = await cancelWithTransaction({
    invoice,
    userId,
    invoiceData: {
      totalDeposit:      D("0"),
      outstandingAmount: outstanding.gt(D("0")) ? outstanding : D("0"),
    },
    resolveDepositStatus: resolveReleasedDepositStatus,
  });

  // Faktur yang sudah tersinkron dihapus juga di Accurate (G1-06) — jalur sama dengan deleteInvoice
  if (invoice.accurateInvoiceId) {
    const removed = await deleteInvoiceFromAccurate(invoice.accurateInvoiceId, "invoice cancel");
    if (removed) await markInvoiceAccurateRemoved(id);
  }

  return cancelled;
};

// ── Status deposit setelah dilepas dari invoice (cancel / delete) ────
// Sisa = amount − total terpakai di invoice lain.
//   belum terpakai → PAID, terpakai sebagian → PARTIAL_USED, habis → USED.
// Deposit REFUNDED / CANCELLED / UNPAID tidak diubah.
const resolveReleasedDepositStatus = (deposit) => {
  if (!["PAID", "PARTIAL_USED", "USED"].includes(deposit.status)) return null;
  const used = (deposit.invoiceDeposits ?? []).reduce((sum, d) => sum.add(D(d.amountApplied)), D("0"));
  if (used.lte(D("0"))) return "PAID";
  return D(deposit.amount).sub(used).gt(D("0")) ? "PARTIAL_USED" : "USED";
};

// Hapus faktur penjualan di Accurate. Gagal tidak menghentikan proses lokal (hanya dicatat).
// Return true bila Accurate mengonfirmasi penghapusan.
const deleteInvoiceFromAccurate = async (accurateInvoiceId, tag) => {
  try {
    const resp = await accurateRequest("/sales-invoice/delete.do", {
      method: "POST",
      body:   { id: accurateInvoiceId },
    });
    if (!resp.s) {
      logger.warn(`[${tag}] Accurate delete failed for accurateId=${accurateInvoiceId}:`, resp.d ?? resp);
      return false;
    }
    logger.info(`[${tag}] Accurate delete ok accurateId=${accurateInvoiceId}`);
    return true;
  } catch (err) {
    logger.warn(`[${tag}] Accurate delete error (continuing locally): ${err.message}`);
    return false;
  }
};

const deleteInvoice = async (id, userId = null, ipAddress = null) => {
  const invoice = await findById(id);
  if (!invoice) throw new AppError("Invoice tidak ditemukan", StatusCodes.NOT_FOUND);

  if (invoice.status === "PAID") {
    throw new AppError("Invoice yang sudah lunas tidak dapat dihapus", StatusCodes.UNPROCESSABLE_ENTITY);
  }
  await assertNoReturnHistory(id, "dihapus"); // FIN-042: baris invoice dirujuk riwayat retur

  const paymentCount = await countPaymentsByInvoice(id);
  if (paymentCount > 0) {
    throw new AppError(
      "Hapus semua pembayaran invoice terlebih dahulu sebelum menghapus invoice ini",
      StatusCodes.UNPROCESSABLE_ENTITY
    );
  }

  // Hapus dulu di Accurate — ditolak Accurate = error dan stok/data di aplikasi tidak diubah
  // (dulu penolakan diabaikan & dihapus setelah stok dibalik; temuan uji 2026-11-15)
  if (invoice.accurateInvoiceId) {
    await deleteAccurateDocument({ resource: "sales-invoice", id: invoice.accurateInvoiceId, label: "invoice" });
  }

  // Reverse SALE movements (invoice items) — restores inventory stock
  await reverseInvoiceSaleMovements(invoice.invoiceNo);

  // Reverse SERVICE_USAGE movements (treatment materials) — restores material stock
  await reverseInvoiceServiceMovements(id);

  // Lepas deposit & hitung ulang statusnya (G1-04)
  await deleteWithTransaction(id, { resolveDepositStatus: resolveReleasedDepositStatus });

  // #2: jejak hapus data transaksi (best-effort)
  await writeAuditLog({
    userId, ipAddress, module: "invoice", action: "DELETE", recordId: id,
    oldData: { invoiceNo: invoice.invoiceNo, grandTotal: String(invoice.grandTotal), status: invoice.status, customerId: invoice.customerId, branchId: invoice.branchId },
  });
};

// ── Daily Assignment ─────────────────────────────────────────────────

const getDailyAssignment = async ({ date, branchId }) => {
  if (!date) throw new AppError("Tanggal wajib diisi (format YYYY-MM-DD)", StatusCodes.BAD_REQUEST);

  // Build WIB (UTC+7) day boundaries
  const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
  const localDay = new Date(`${date}T00:00:00.000Z`);
  const start = new Date(localDay.getTime() - WIB_OFFSET_MS); // 00:00 WIB = 17:00 UTC prev day
  const end   = new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1); // 23:59:59.999 WIB

  const invoices = await findDailyAssignment({ start, end, branchId });

  const LIMIT = 100;
  const truncated = invoices.length >= LIMIT;

  return { data: invoices, truncated, date };
};

// ── Generate Commission List ──────────────────────────────────────────
// Returns PAID invoices with commission status for the Generate Komisi page.

const getCommissionGenerateList = async ({ page, limit, branchId, startDate, endDate }) => {
  const { skip, take, page: pageNum, limit: limitNum } = paginate(page, limit);

  const where = { status: "PAID" };
  if (branchId) where.branchId = branchId;

  if (startDate || endDate) {
    const WIB = 7 * 60 * 60 * 1000;
    where.invoiceDate = {};
    if (startDate) {
      const d = new Date(`${startDate}T00:00:00.000Z`);
      where.invoiceDate.gte = new Date(d.getTime() - WIB);
    }
    if (endDate) {
      const d = new Date(`${endDate}T00:00:00.000Z`);
      where.invoiceDate.lte = new Date(d.getTime() - WIB + 24 * 60 * 60 * 1000 - 1);
    }
  }

  const [invoices, total] = await Promise.all([
    findCommissionGenerateList({ skip, take, where }),
    prisma.invoice.count({ where }),
  ]);

  return { data: invoices, meta: paginationMeta(total, pageNum, limitNum) };
};

// ── Skip Commission ───────────────────────────────────────────────────

const resetCommissionSkip = async (invoiceId) => {
  const invoice = await prisma.invoice.findUnique({
    where:  { id: invoiceId },
    select: { id: true, status: true, commissionSkipped: true },
  });

  if (!invoice) throw new AppError("Invoice tidak ditemukan", StatusCodes.NOT_FOUND);
  if (!invoice.commissionSkipped) throw new AppError("Invoice tidak dalam status skip komisi", StatusCodes.UNPROCESSABLE_ENTITY);

  return prisma.invoice.update({
    where: { id: invoiceId },
    data:  { commissionSkipped: false },
    select: { id: true, commissionSkipped: true },
  });
};

const skipCommission = async (invoiceId) => {
  const invoice = await prisma.invoice.findUnique({
    where:  { id: invoiceId },
    select: { id: true, status: true, commissionSkipped: true, _count: { select: { commissions: true } } },
  });

  if (!invoice) throw new AppError("Invoice tidak ditemukan", StatusCodes.NOT_FOUND);
  if (invoice.status !== "PAID") throw new AppError("Invoice harus berstatus PAID", StatusCodes.UNPROCESSABLE_ENTITY);
  if (invoice._count.commissions > 0) throw new AppError("Invoice sudah memiliki komisi, tidak bisa di-skip", StatusCodes.UNPROCESSABLE_ENTITY);

  return prisma.invoice.update({
    where: { id: invoiceId },
    data:  { commissionSkipped: true },
    select: { id: true, commissionSkipped: true },
  });
};

// ── Job Assignment Invoices ────────────────────────────────────────────

const getJobAssignmentInvoices = async ({ branchId, startDate, endDate }) => {
  // Konversi string tanggal (YYYY-MM-DD) ke range UTC yang benar untuk WIB (UTC+7)
  const WIB = 7 * 60 * 60 * 1000;
  let gteDate, lteDate;
  if (startDate) {
    const d = new Date(`${startDate}T00:00:00.000Z`);
    gteDate = new Date(d.getTime() - WIB);                              // WIB midnight → UTC 17:00 prev day
  }
  if (endDate) {
    const d = new Date(`${endDate}T00:00:00.000Z`);
    lteDate = new Date(d.getTime() - WIB + 24 * 60 * 60 * 1000 - 1);  // WIB end-of-day → UTC 16:59:59 same day
  }
  const invoices = await findAllPaidForJobAssignment({ branchId, gteDate, lteDate });

  // Klien baru = invoice pertama pelanggan (aturan yang sama dengan halaman Catatan Klien);
  // dipakai Input Job untuk membuka form Catatan Klien lengkap / ringkas (COM-014)
  const firstMap = await buildFirstInvoiceMap([...new Set(invoices.map((i) => i.customerId))]);
  return invoices.map((i) => ({ ...i, isNewClient: firstMap.get(i.customerId) === i.id }));
};

// ── Submit Job Assignments + Auto-Generate Commission ─────────────────

const { upsertMany: upsertManyJobAssignments } = require("../treatment/treatmentJobAssignment.repository");
const {
  findByInvoiceId: findConsultationNoteByInvoiceId,
  buildFirstInvoiceMap,
} = require("../consultation/consultation.repository");

const submitJobAssignments = async (invoiceId, sessionsPayload) => {
  // COM-015: total qty job proporsional per item tidak boleh melebihi qty invoice
  const allAssignments = sessionsPayload.flatMap((sp) => sp.assignments ?? []);
  if (allAssignments.length > 0) {
    const tItems = await findTreatmentItemsForJobLimit(invoiceId);
    const violations = findJobQtyLimitViolations(
      tItems.map((ti) => ({
        treatmentItemId: ti.id,
        itemName:        ti.item?.name ?? "",
        itemQty:         ti.qty != null ? Math.round(Number(ti.qty) * Number(ti.conversionSnapshot ?? 1)) : null,
        jobs:            ti.item?.commissionCategory?.jobs ?? [],
      })),
      allAssignments,
    );
    if (violations.length > 0) {
      const v = violations[0];
      throw new AppError(
        `Total ${v.jobName} untuk ${v.itemName} (${v.total} ${v.unit}) melebihi qty invoice (${v.max} ${v.unit})`,
        StatusCodes.UNPROCESSABLE_ENTITY,
      );
    }
  }

  // Tx 1: validasi + hapus PENDING + simpan assignments
  let assignedCount = 0;
  await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where:  { id: invoiceId },
      select: { id: true, status: true, commissionSkipped: true },
    });
    if (!invoice)              throw new AppError("Invoice tidak ditemukan",   StatusCodes.NOT_FOUND);
    if (invoice.status !== "PAID") throw new AppError("Invoice harus berstatus PAID untuk generate komisi", StatusCodes.UNPROCESSABLE_ENTITY);
    // COM-019: invoice yang di-skip komisinya tidak diisi pengerjaan — batalkan skip dulu
    if (invoice.commissionSkipped) {
      throw new AppError("Komisi invoice ini sudah di-skip. Batalkan skip dulu untuk mengisi pengerjaan", StatusCodes.UNPROCESSABLE_ENTITY);
    }

    // COM-014: Catatan Klien wajib diisi sebelum Input Job
    const note = await findConsultationNoteByInvoiceId(invoiceId);
    if (!note) {
      throw new AppError("Isi Catatan Klien untuk invoice ini terlebih dahulu sebelum mengisi pengerjaan", StatusCodes.UNPROCESSABLE_ENTITY);
    }

    const existingCommissions = await tx.commission.findMany({
      where:  { invoiceId },
      select: { id: true, status: true },
    });
    const hasLocked = existingCommissions.some((c) => c.status === "APPROVED" || c.status === "PAID");
    if (hasLocked) {
      throw new AppError("Komisi sudah disetujui atau dibayar, tidak bisa diubah", StatusCodes.UNPROCESSABLE_ENTITY);
    }
    if (existingCommissions.length > 0) {
      await tx.commission.deleteMany({ where: { invoiceId, status: "PENDING" } });
    }

    for (const { assignments } of sessionsPayload) {
      if (!assignments?.length) continue;
      await upsertManyJobAssignments(assignments, tx);
      assignedCount += assignments.length;
    }
  });

  // Notifikasi Finance: invoice siap dihitung komisinya
  if (assignedCount > 0) await notification.jobsReadyForCalculation({ invoiceId });

  // Tidak auto-generate — user akan buka CommissionCalculatorPage untuk hitung & finalize
  return { assigned: assignedCount, commissionsCreated: 0, needsCalculator: true };
};

// ── Commission Worksheet ───────────────────────────────────────────────
//
// Perhitungan komisi sistem kategori-job berasal dari SATU sumber:
// commission.service.calculateCategoryItem → commission.calc.calcCategoryItem.
// Worksheet (GET), preview kalkulator (POST calculate), finalize, dan regenerate
// memakai fungsi yang sama sehingga angka selalu konsisten.

const { calculateCategoryItem, toCommissionData } = require("../commission/commission.service");

// Hitung seluruh treatment item invoice. qtyOverrides: { [tjaId]: qty }
const _calculateWorksheet = async (invoice, qtyOverrides = {}) => {
  const treatmentItems = [];

  for (const session of invoice.treatmentSessions ?? []) {
    for (const ti of session.treatmentItems ?? []) {
      const calc = await calculateCategoryItem({ invoice, treatmentItem: ti, qtyOverrides });
      if (!calc) continue;

      treatmentItems.push({
        treatmentItemId: ti.id,
        itemId:          ti.item?.id,
        itemName:        ti.item?.name ?? "",
        invoiceItemId:   calc.invoiceItemId,
        subtotal:        String(calc.subtotal),
        // qty item dalam satuan konversi (mis. 1 TEBAL × 180 = 180 helai)
        qty:             calc.itemQty,
        categoryId:      calc.category.id,
        categoryName:    calc.category.name,
        jobs:            calc.jobs,
      });
    }
  }

  return treatmentItems;
};

const _loadWorksheetInvoice = async (invoiceId) => {
  const invoice = await findByIdForWorksheet(invoiceId);
  if (!invoice) throw new AppError("Invoice tidak ditemukan", StatusCodes.NOT_FOUND);
  if (invoice.status !== "PAID") throw new AppError("Invoice harus berstatus PAID", StatusCodes.UNPROCESSABLE_ENTITY);
  return invoice;
};

const getCommissionWorksheet = async (invoiceId, { qtyOverrides } = {}) => {
  const invoice        = await _loadWorksheetInvoice(invoiceId);
  const treatmentItems = await _calculateWorksheet(invoice, qtyOverrides ?? {});

  return {
    invoiceId:   invoice.id,
    invoiceNo:   invoice.invoiceNo,
    grandTotal:  String(invoice.grandTotal),
    customer:    invoice.customer,
    treatmentItems,
    commissions: invoice.commissions ?? [],
  };
};

// ── Finalize Commission From Calculator ───────────────────────────────
//
// Payload: { qtyOverrides?: { [tjaId]: qty }, amountOverrides?: { [tjaId]: rupiah } }
//
// Backend menghitung ulang komisi dari data tersimpan + qtyOverrides (tidak percaya angka
// dari frontend). amountOverrides = koreksi nominal manual → dicatat sebagai manual override.
// qtyOverrides juga disimpan ke TreatmentJobAssignment.workQty agar Input Job konsisten.
//
// Koreksi nominal manual hanya untuk role yang boleh override komisi
// (sama dengan PATCH /commissions/:id/override). Role lain tetap bisa menyimpan hitungan sistem.

const { ROLES } = require("../../common/constants/role.constant");
const COMMISSION_OVERRIDE_ROLES = [ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.FINANCE];

const finalizeCommissionFromCalculator = async (invoiceId, { qtyOverrides = {}, amountOverrides = {} } = {}, { userId, roleCode } = {}) => {
  const invoice = await _loadWorksheetInvoice(invoiceId);

  if ((invoice.commissions ?? []).some((c) => c.status === "APPROVED" || c.status === "PAID")) {
    throw new AppError("Komisi sudah disetujui atau dibayar, tidak bisa diubah", StatusCodes.UNPROCESSABLE_ENTITY);
  }

  const treatmentItems = await _calculateWorksheet(invoice, qtyOverrides);

  // tjaId → { row, item } dari hasil kalkulasi
  const rowMap = new Map();
  for (const ti of treatmentItems) {
    for (const job of ti.jobs) {
      for (const row of job.rows) rowMap.set(row.treatmentJobAssignmentId, { row, ti });
    }
  }

  const unknown = [...Object.keys(qtyOverrides), ...Object.keys(amountOverrides)].filter((id) => !rowMap.has(id));
  if (unknown.length > 0) {
    throw new AppError(`Job assignment tidak milik invoice ini: ${[...new Set(unknown)].join(", ")}`, StatusCodes.UNPROCESSABLE_ENTITY);
  }

  const hasAmountCorrection = Object.entries(amountOverrides).some(
    ([tjaId, v]) => v !== undefined && v !== null && Number(v) !== rowMap.get(tjaId).row.amount,
  );
  if (hasAmountCorrection && !COMMISSION_OVERRIDE_ROLES.includes(roleCode)) {
    throw new AppError("Anda tidak memiliki izin untuk mengoreksi nominal komisi", StatusCodes.FORBIDDEN);
  }

  const now  = new Date();
  const data = [];
  for (const { row, ti } of rowMap.values()) {
    const override = amountOverrides[row.treatmentJobAssignmentId];
    const hasOverride = override !== undefined && override !== null && Number(override) !== row.amount;
    // Staf tanpa rule & tanpa koreksi manual tidak menghasilkan komisi
    if (!row.hasRule && !hasOverride) continue;

    data.push({
      ...toCommissionData({
        invoiceId,
        invoiceItemId:    ti.invoiceItemId,
        serviceItemId:    ti.itemId,
        row,
        commissionAmount: hasOverride ? Number(override) : row.amount,
      }),
      ...(hasOverride && {
        isManualOverride: true,
        overrideBy:       userId ?? null,
        overrideAt:       now,
        overrideNotes:    `Diubah di kalkulator (hitungan sistem ${row.amount})`,
      }),
    });
  }

  if (data.length === 0) throw new AppError("Tidak ada komisi yang bisa disimpan (cek rule komisi staf)", StatusCodes.UNPROCESSABLE_ENTITY);

  await prisma.$transaction(async (tx) => {
    for (const [tjaId, qty] of Object.entries(qtyOverrides)) {
      await tx.treatmentJobAssignment.update({ where: { id: tjaId }, data: { workQty: String(qty) } });
    }
    await tx.commission.deleteMany({ where: { invoiceId, status: "PENDING" } });
    await tx.commission.createMany({ data });
  });

  // Notifikasi Finance lain: komisi menunggu persetujuan
  await notification.commissionPending({ invoiceId, count: data.length, actorUserId: userId ?? null });

  return { created: data.length };
};

module.exports = {
  computeDocumentTax,
  listInvoices,
  getInvoiceById,
  getInvoiceDetail,
  createInvoice,
  updateInvoice,
  applyDepositToInvoice,
  cancelInvoice,
  deleteInvoice,
  setupTreatmentSession,
  getDailyAssignment,
  getCommissionGenerateList,
  skipCommission,
  resetCommissionSkip,
  getJobAssignmentInvoices,
  submitJobAssignments,
  getCommissionWorksheet,
  finalizeCommissionFromCalculator,
};
