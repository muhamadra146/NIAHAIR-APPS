-- FIN-042: retur penjualan dari invoice (rencana production no. 27, persetujuan owner 2026-12-05).
-- Pola Accurate: Retur Penjualan "dari Faktur" + Penerimaan Penjualan minus. Hanya menambah tabel/kolom;
-- data lama tidak berubah (returnTotal / refundTotal invoice = 0).

-- CreateEnum
CREATE TYPE "SalesReturnStatus" AS ENUM ('PENDING', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SalesReturnGoodsStatus" AS ENUM ('RETURNED', 'NOT_RETURNED', 'PARTIALLY_RETURNED');

-- CreateEnum
CREATE TYPE "SalesReturnCommissionReview" AS ENUM ('NOT_NEEDED', 'PENDING', 'DONE');

-- AlterEnum
ALTER TYPE "InventoryReferenceType" ADD VALUE 'SALES_RETURN';

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "refundTotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "returnTotal" DECIMAL(18,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "sales_returns" (
    "id" TEXT NOT NULL,
    "returnNo" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "returnDate" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "goodsStatus" "SalesReturnGoodsStatus" NOT NULL,
    "status" "SalesReturnStatus" NOT NULL DEFAULT 'PENDING',
    "returnAmount" DECIMAL(18,2) NOT NULL,
    "taxAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "refundAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "refundPaymentMethodId" TEXT,
    "accurateReturnId" INTEGER,
    "accurateReturnNumber" TEXT,
    "accurateRefundReceiptId" INTEGER,
    "accurateRefundReceiptNumber" TEXT,
    "commissionReview" "SalesReturnCommissionReview" NOT NULL DEFAULT 'NOT_NEEDED',
    "commissionReviewedBy" TEXT,
    "commissionReviewedAt" TIMESTAMP(3),
    "commissionReviewNotes" TEXT,
    "createdByEmployeeId" TEXT,
    "createdBy" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledBy" TEXT,
    "cancelReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sales_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sales_return_items" (
    "id" TEXT NOT NULL,
    "salesReturnId" TEXT NOT NULL,
    "invoiceItemId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "qty" DECIMAL(18,4) NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "taxAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "isMaterial" BOOLEAN NOT NULL DEFAULT false,
    "goodsReturned" BOOLEAN NOT NULL DEFAULT false,
    "accurateCashDiscount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "inventoryMovementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_return_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sales_returns_returnNo_key" ON "sales_returns"("returnNo");

-- CreateIndex
CREATE UNIQUE INDEX "sales_returns_accurateReturnId_key" ON "sales_returns"("accurateReturnId");

-- CreateIndex
CREATE UNIQUE INDEX "sales_returns_accurateRefundReceiptId_key" ON "sales_returns"("accurateRefundReceiptId");

-- CreateIndex
CREATE INDEX "sales_returns_invoiceId_idx" ON "sales_returns"("invoiceId");

-- CreateIndex
CREATE INDEX "sales_returns_branchId_idx" ON "sales_returns"("branchId");

-- CreateIndex
CREATE INDEX "sales_returns_customerId_idx" ON "sales_returns"("customerId");

-- CreateIndex
CREATE INDEX "sales_returns_status_idx" ON "sales_returns"("status");

-- CreateIndex
CREATE INDEX "sales_returns_returnDate_idx" ON "sales_returns"("returnDate");

-- CreateIndex
CREATE INDEX "sales_returns_commissionReview_idx" ON "sales_returns"("commissionReview");

-- CreateIndex
CREATE UNIQUE INDEX "sales_return_items_inventoryMovementId_key" ON "sales_return_items"("inventoryMovementId");

-- CreateIndex
CREATE INDEX "sales_return_items_salesReturnId_idx" ON "sales_return_items"("salesReturnId");

-- CreateIndex
CREATE INDEX "sales_return_items_invoiceItemId_idx" ON "sales_return_items"("invoiceItemId");

-- CreateIndex
CREATE INDEX "sales_return_items_itemId_idx" ON "sales_return_items"("itemId");

-- AddForeignKey
ALTER TABLE "sales_returns" ADD CONSTRAINT "sales_returns_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_returns" ADD CONSTRAINT "sales_returns_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_returns" ADD CONSTRAINT "sales_returns_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_returns" ADD CONSTRAINT "sales_returns_refundPaymentMethodId_fkey" FOREIGN KEY ("refundPaymentMethodId") REFERENCES "payment_methods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_returns" ADD CONSTRAINT "sales_returns_createdByEmployeeId_fkey" FOREIGN KEY ("createdByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_return_items" ADD CONSTRAINT "sales_return_items_salesReturnId_fkey" FOREIGN KEY ("salesReturnId") REFERENCES "sales_returns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_return_items" ADD CONSTRAINT "sales_return_items_invoiceItemId_fkey" FOREIGN KEY ("invoiceItemId") REFERENCES "invoice_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_return_items" ADD CONSTRAINT "sales_return_items_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_return_items" ADD CONSTRAINT "sales_return_items_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sales_return_items" ADD CONSTRAINT "sales_return_items_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

