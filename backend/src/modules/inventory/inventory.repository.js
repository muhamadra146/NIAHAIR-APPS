const prisma = require("../../config/prisma");

const MOVEMENT_INCLUDE = {
  inventory: {
    select: {
      id:        true,
      item:      { select: { id: true, name: true, itemCode: true, itemType: true } },
      warehouse: { select: { id: true, name: true, branch: { select: { id: true, name: true, code: true } } } },
    },
  },
  createdByEmployee: { select: { id: true, name: true, employeeCode: true } },
};

const INVENTORY_INCLUDE = {
  item: {
    select: {
      id: true, name: true, itemCode: true, itemType: true,
      accurateItemId: true,   // dipakai production form: filter hanya item yg sudah terhubung ke Accurate
      category:    { select: { id: true, name: true } },
      defaultUnit: { select: { id: true, name: true } },
      itemUnits: {
        select: {
          conversionFactor: true,
          isDefault:        true,
          unit:             { select: { id: true, name: true } },
        },
        orderBy: { conversionFactor: "asc" },
      },
    },
  },
  warehouse: { select: { id: true, name: true, branch: { select: { id: true, name: true, code: true } } } },
};

// Fields exposed in inventory balance list (select object used when not using INVENTORY_INCLUDE)
const INVENTORY_BALANCE_SELECT = {
  id:           true,
  warehouseId:  true,
  itemId:       true,
  qtyOnHand:    true,
  qtyReserved:  true,
  qtyAvailable: true,
  minStock:     true,
  updatedAt:    true,
};

const MOVEMENT_GL_INCLUDE = {
  glAccount: { select: { id: true, number: true, name: true } },
};

// ── Inventory movements ────────────────────────────────────────────────

const findMovements = ({ skip, take, where }) =>
  prisma.inventoryMovement.findMany({
    skip, take, where,
    orderBy: { createdAt: "desc" },
    include: MOVEMENT_INCLUDE,
  });

const countMovements = (where) => prisma.inventoryMovement.count({ where });

// ── Inventory balances ─────────────────────────────────────────────────

const findInventories = ({ skip, take, where }) =>
  prisma.inventory.findMany({
    skip, take, where,
    orderBy: { updatedAt: "desc" },
    include: INVENTORY_INCLUDE,
  });

const countInventories = (where) => prisma.inventory.count({ where });

// ── Invoice fetch for sale movement generation ─────────────────────────

const findInvoiceForSaleMovement = (invoiceId) =>
  prisma.invoice.findUnique({
    where: { id: invoiceId },
    select: {
      id:        true,
      branchId:  true,
      invoiceNo: true,
      createdByEmployeeId: true,
      items: {
        select: {
          id:     true,
          itemId: true,
          unitId: true,
          qty:    true,
          price:  true,
          isMaterial: true,
          item:   { select: { id: true, name: true, itemType: true } },
        },
      },
    },
  });

// ── Treatment session fetch for service-usage movement generation ──────

const findTreatmentSessionForServiceMovement = (treatmentSessionId) =>
  prisma.treatmentSession.findUnique({
    where: { id: treatmentSessionId },
    select: {
      id:      true,
      branchId: true,
      invoice: { select: { id: true, invoiceNo: true } },
      treatmentItems: {
        select: {
          id: true,
          materialUsages: {
            select: {
              id: true,
              usageItems: {
                select: {
                  id:                 true,
                  materialItemId:     true,
                  unitId:             true,
                  qty:                true,
                  inventoryMovementId: true,
                  materialItem: { select: { id: true, name: true, itemType: true } },
                  unit:         { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      },
    },
  });

// ── Warehouse lookup ───────────────────────────────────────────────────

const findWarehouseByBranchId = (branchId) =>
  prisma.warehouse.findFirst({
    where:  { branchId, isActive: true },
    select: { id: true, branchId: true, accurateWarehouseId: true },
  });

module.exports = {
  findMovements,
  countMovements,
  findInventories,
  countInventories,
  findInvoiceForSaleMovement,
  findTreatmentSessionForServiceMovement,
  findWarehouseByBranchId,
  MOVEMENT_GL_INCLUDE,
};
