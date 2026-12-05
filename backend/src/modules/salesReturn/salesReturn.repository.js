'use strict';

const prisma = require("../../config/prisma");
const { ELIGIBILITY_ITEM_SELECT, DISCOUNT_CATEGORIES_SELECT } = require("../membership/membership.discount");

const ACTIVE = ["PENDING", "POSTED"];

const RETURN_ITEM_SELECT = {
  id: true, invoiceItemId: true, qty: true, amount: true, taxAmount: true,
  isMaterial: true, goodsReturned: true, accurateCashDiscount: true,
};

const RETURN_INCLUDE = {
  invoice:             { select: { id: true, invoiceNo: true, invoiceDate: true, status: true, grandTotal: true } },
  customer:            { select: { id: true, name: true, customerNo: true } },
  branch:              { select: { id: true, code: true, name: true } },
  refundPaymentMethod: { select: { id: true, name: true, code: true } },
  createdByEmployee:   { select: { id: true, name: true, employeeCode: true } },
  items: {
    include: {
      item:        { select: { id: true, name: true, itemCode: true, itemType: true } },
      unit:        { select: { id: true, name: true } },
      invoiceItem: { select: { id: true, qty: true, accurateInvoiceDetailId: true, item: { select: { itemCode: true, itemType: true } } } },
    },
    orderBy: { createdAt: "asc" },
  },
};

// ── Invoice untuk retur: item, nilai, komisi, retur yang ada ──────────────────

const INVOICE_FOR_RETURN_SELECT = {
  id: true, invoiceNo: true, status: true, branchId: true, customerId: true,
  grandTotal: true, subtotal: true, totalTax: true, totalDeposit: true, paidAmount: true, outstandingAmount: true,
  returnTotal: true, refundTotal: true, membershipDiscountTotal: true,
  taxable: true, inclusiveTax: true, accurateInvoiceId: true,
  customer:   { select: { id: true, name: true, customerNo: true } },
  membership: { select: { id: true, discountType: true, discountValue: true, discountCategories: DISCOUNT_CATEGORIES_SELECT } },
  items: {
    select: {
      id: true, itemId: true, unitId: true, qty: true, price: true, discount: true, subtotal: true,
      taxable: true, isMaterial: true, lineGroup: true, accurateInvoiceDetailId: true,
      item: { select: { id: true, name: true, itemCode: true, itemType: true, commissionCategoryId: true, ...ELIGIBILITY_ITEM_SELECT } },
      unit: { select: { id: true, name: true } },
      commissions: { where: { status: { not: "REJECTED" } }, select: { id: true } },
    },
    orderBy: { createdAt: "asc" },
  },
  payments:     { select: { id: true, accurateReceiptId: true } },
  salesReturns: { select: { id: true, status: true, items: { select: RETURN_ITEM_SELECT } } },
};

const findInvoiceForReturn = (invoiceId, client = prisma) =>
  client.invoice.findUnique({ where: { id: invoiceId }, select: INVOICE_FOR_RETURN_SELECT });

/** Kunci baris invoice (serialisasi retur bersamaan pada invoice yang sama) */
const lockInvoice = (tx, invoiceId) =>
  tx.$queryRawUnsafe(`SELECT id FROM "invoices" WHERE id = $1 FOR UPDATE`, invoiceId);

const countActiveByInvoice = (invoiceId, client = prisma) =>
  client.salesReturn.count({ where: { invoiceId, status: { in: ACTIVE } } });

/** Semua retur invoice, termasuk yang dibatalkan (riwayat audit) */
const countAllByInvoice = (invoiceId) => prisma.salesReturn.count({ where: { invoiceId } });

const findPaymentMethodWithAccount = (id) =>
  prisma.paymentMethod.findUnique({
    where:  { id },
    select: { id: true, name: true, isActive: true, cashAccount: { select: { accurateAccountId: true } } },
  });

const findLastReturnNo = async (prefix) => {
  const row = await prisma.salesReturn.findFirst({
    where:   { returnNo: { startsWith: prefix } },
    orderBy: { returnNo: "desc" },
    select:  { returnNo: true },
  });
  return row?.returnNo ?? null;
};

// ── Retur ─────────────────────────────────────────────────────────────────────

const createPending = (tx, data) => {
  const { items, ...header } = data;
  return tx.salesReturn.create({ data: { ...header, items: { create: items } }, select: { id: true } });
};

const findById = (id, client = prisma) =>
  client.salesReturn.findUnique({ where: { id }, include: RETURN_INCLUDE });

/** Daftar retur per cabang & tanggal retur (hari WIB) — mis. omzet hari ini di halaman kasir */
const findByDateRange = ({ branchId, start, end, status }) =>
  prisma.salesReturn.findMany({
    where: {
      ...(branchId ? { branchId } : {}),
      ...(status ? { status } : {}),
      ...(start || end ? { returnDate: { ...(start ? { gte: start } : {}), ...(end ? { lte: end } : {}) } } : {}),
    },
    select: {
      id: true, returnNo: true, returnDate: true, status: true, returnAmount: true, refundAmount: true,
      invoice:  { select: { id: true, invoiceNo: true } },
      customer: { select: { id: true, name: true } },
    },
    orderBy: { returnDate: "desc" },
    take: 500,
  });

const findByInvoice = (invoiceId) =>
  prisma.salesReturn.findMany({ where: { invoiceId }, include: RETURN_INCLUDE, orderBy: { createdAt: "asc" } });

/** Retur lain pada invoice yang sama yang masih berlaku — dasar sisa diskon Accurate */
const findOtherActiveItems = (invoiceId, excludeId) =>
  prisma.salesReturnItem.findMany({
    where:  { salesReturn: { invoiceId, status: { in: ACTIVE }, id: { not: excludeId } } },
    select: { invoiceItemId: true, qty: true, accurateCashDiscount: true },
  });

const update = (id, data, client = prisma) => client.salesReturn.update({ where: { id }, data });

const updateItemCashDiscount = (itemId, accurateCashDiscount) =>
  prisma.salesReturnItem.update({ where: { id: itemId }, data: { accurateCashDiscount } });

const remove = (id) => prisma.salesReturn.delete({ where: { id } });

/** Ubah status bersyarat — 0 baris = sudah diproses permintaan lain */
const transitionStatus = (tx, id, from, data) =>
  tx.salesReturn.updateMany({ where: { id, status: from }, data });

// ── Tinjauan komisi (27f B) ───────────────────────────────────────────────────

const findCommissionReview = ({ status, branchId }) =>
  prisma.salesReturn.findMany({
    where: {
      status:           "POSTED",
      commissionReview: status,
      ...(branchId ? { branchId } : {}),
    },
    include: {
      invoice:  { select: { id: true, invoiceNo: true, invoiceDate: true } },
      customer: { select: { id: true, name: true } },
      branch:   { select: { id: true, name: true } },
      items: {
        where:   { isMaterial: false },
        include: {
          item:        { select: { id: true, name: true, itemCode: true, itemType: true } },
          invoiceItem: {
            select: {
              id: true, qty: true,
              commissions: {
                where:   { status: { not: "REJECTED" } },
                select:  {
                  id: true, commissionAmount: true, status: true, payrollId: true, isManualOverride: true,
                  employee: { select: { id: true, name: true, employeeCode: true } },
                },
              },
            },
          },
        },
      },
    },
    orderBy: { returnDate: "desc" },
    take: 200,
  });

// ── Stok ──────────────────────────────────────────────────────────────────────

/**
 * Gerakan stok retur (RETURN) — masuk (+) saat retur diposting, keluar (−) saat retur dibatalkan.
 * Stok boleh minus seperti gerakan SALE (Accurate sumber stok utama).
 * @returns {Promise<string>} id gerakan
 */
const applyStockMovement = async (tx, { warehouseId, itemId, qtyChange, unitCost, salesReturnId, returnNo, notes, createdBy, createdByEmployeeId }) => {
  const inventory = await tx.inventory.upsert({
    where:  { warehouseId_itemId: { warehouseId, itemId } },
    create: { warehouseId, itemId, qtyOnHand: 0, qtyReserved: 0, qtyAvailable: 0 },
    update: {},
    select: { id: true, qtyOnHand: true, qtyReserved: true },
  });
  const qtyBefore = inventory.qtyOnHand;
  const qtyAfter  = qtyBefore.add(qtyChange);
  const movement = await tx.inventoryMovement.create({
    data: {
      inventoryId:   inventory.id,
      movementType:  "RETURN",
      sourceModule:  "SALE",
      createdSource: "USER",
      warehouseId,
      qtyBefore,
      qtyChange,
      qtyAfter,
      unitCost:      unitCost ?? null,
      referenceType: "SALES_RETURN",
      referenceId:   salesReturnId,
      referenceNo:   returnNo,
      notes,
      createdBy:           createdBy ?? null,
      createdByEmployeeId: createdByEmployeeId ?? null,
    },
    select: { id: true },
  });
  await tx.inventory.update({
    where: { id: inventory.id },
    data:  { qtyOnHand: qtyAfter, qtyAvailable: qtyAfter.sub(inventory.qtyReserved) },
  });
  return movement.id;
};

const findMovement = (tx, id) =>
  tx.inventoryMovement.findUnique({
    where:  { id },
    select: { id: true, warehouseId: true, qtyChange: true, unitCost: true, inventory: { select: { itemId: true } } },
  });

const linkItemMovement = (tx, itemId, inventoryMovementId) =>
  tx.salesReturnItem.update({ where: { id: itemId }, data: { inventoryMovementId } });

// ── Invoice ───────────────────────────────────────────────────────────────────

const findInvoiceBalance = (tx, invoiceId) =>
  tx.invoice.findUnique({
    where:  { id: invoiceId },
    select: { id: true, status: true, grandTotal: true, totalDeposit: true, paidAmount: true, returnTotal: true, refundTotal: true },
  });

const updateInvoiceBalance = (tx, invoiceId, data) => tx.invoice.update({ where: { id: invoiceId }, data });

const createInvoiceStatusHistory = (tx, data) => tx.invoiceStatusHistory.create({ data });

/** Gudang aktif cabang (sama dengan invoice.sync & gerakan SALE) */
const findWarehouseForBranch = (tx, branchId) =>
  tx.warehouse.findFirst({ where: { branchId, isActive: true }, select: { id: true } });

/** Gerakan SALE baris invoice — gudang asal & harga pokok untuk gerakan retur */
const findSaleMovement = (tx, invoiceItemId) =>
  tx.inventoryMovement.findFirst({
    where:  { movementType: "SALE", referenceType: "INVOICE", referenceId: invoiceItemId },
    select: { warehouseId: true, unitCost: true },
  });

module.exports = {
  ACTIVE,
  findInvoiceForReturn,
  lockInvoice,
  countActiveByInvoice,
  countAllByInvoice,
  findPaymentMethodWithAccount,
  findLastReturnNo,
  createPending,
  findById,
  findByDateRange,
  findByInvoice,
  findOtherActiveItems,
  update,
  updateItemCashDiscount,
  remove,
  transitionStatus,
  findCommissionReview,
  findWarehouseForBranch,
  findSaleMovement,
  applyStockMovement,
  findMovement,
  linkItemMovement,
  findInvoiceBalance,
  updateInvoiceBalance,
  createInvoiceStatusHistory,
};
