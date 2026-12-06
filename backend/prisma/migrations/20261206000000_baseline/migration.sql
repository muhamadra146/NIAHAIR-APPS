-- Baseline database NIAHAIR ERP (6 Desember 2026, disetujui owner).
--
-- Menggantikan 116 migration lama (riwayatnya di git sebelum commit 127dbec; alasan: ADR-103).
-- Riwayat lama tidak bisa membangun database kosong: 5 migration berurutan salah (nama folder) dan ada
-- kolom yang dulu dibuat lewat "db push" tanpa migration. Isi bagian struktur = schema.prisma 6 Des 2026,
-- dibuat dengan "prisma migrate diff --from-empty --to-schema-datamodel" (database laptop uji: 0 selisih).
-- Baris CREATE SCHEMA "public" dibuang: skema public selalu ada, dan perintah itu butuh hak CREATE pada
-- database sehingga gagal bila user aplikasi bukan pemilik database.
--
-- Database baru (server):    pnpm exec prisma migrate deploy  →  pnpm seed
-- Database lama (laptop uji, atau hasil pulih backup sebelum 6 Des 2026):
--   pnpm exec prisma migrate resolve --applied 20261206000000_baseline   (struktur sudah sama, tidak dijalankan ulang)

-- ═════════════════════════════════════════════════════════════════════════════
-- STRUKTUR
-- ═════════════════════════════════════════════════════════════════════════════

-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');

-- CreateEnum
CREATE TYPE "ProductionStatus" AS ENUM ('DRAFT', 'RELEASED', 'IN_PROGRESS', 'QC', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ProductionQCStatus" AS ENUM ('PASS', 'REWORK', 'REJECT');

-- CreateEnum
CREATE TYPE "ProductionEmployeeRole" AS ENUM ('OPERATOR', 'SUPERVISOR', 'QC');

-- CreateEnum
CREATE TYPE "ProductionTimelineType" AS ENUM ('CREATED', 'RELEASED', 'STARTED', 'MATERIAL_ISSUED', 'QC_SUBMITTED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CustomerSyncSource" AS ENUM ('LOCAL', 'ACCURATE');

-- CreateEnum
CREATE TYPE "CustomerSyncStatus" AS ENUM ('PENDING', 'SYNCED', 'FAILED');

-- CreateEnum
CREATE TYPE "ItemType" AS ENUM ('INVENTORY', 'SERVICE');

-- CreateEnum
CREATE TYPE "InventoryReferenceType" AS ENUM ('INVOICE', 'PURCHASE_RECEIPT', 'PURCHASE_RETURN', 'SALES_RETURN', 'TRANSFER', 'TREATMENT', 'PRODUCTION', 'STOCK_OPNAME', 'OPENING_BALANCE', 'MANUAL', 'SYNC');

-- CreateEnum
CREATE TYPE "InventoryCreatedSource" AS ENUM ('USER', 'SYSTEM', 'SYNC', 'WORKER');

-- CreateEnum
CREATE TYPE "InventorySourceModule" AS ENUM ('SALE', 'SERVICE', 'PURCHASE', 'PRODUCTION', 'TRANSFER', 'ADJUSTMENT', 'OPNAME', 'SYNC', 'OPENING_BALANCE');

-- CreateEnum
CREATE TYPE "InventoryMovementType" AS ENUM ('PURCHASE', 'SALE', 'SERVICE_USAGE', 'PRODUCTION', 'TRANSFER_IN', 'TRANSFER_OUT', 'ADJUSTMENT', 'OPENING_BALANCE', 'RETURN', 'SYNC');

-- CreateEnum
CREATE TYPE "StockTransferStatus" AS ENUM ('PENDING', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "InventoryPeriodStatus" AS ENUM ('OPEN', 'CLOSED');

-- CreateEnum
CREATE TYPE "StockOpnameStatus" AS ENUM ('DRAFT', 'IN_PROGRESS', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('BOOKED', 'CONFIRMED', 'CHECK_IN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "AppointmentType" AS ENUM ('SALON', 'HOME_SERVICE');

-- CreateEnum
CREATE TYPE "AppointmentPhotoType" AS ENUM ('REFERENCE', 'HAIR_CURRENT');

-- CreateEnum
CREATE TYPE "DepositStatus" AS ENUM ('PENDING', 'UNPAID', 'PARTIAL', 'PAID', 'PARTIAL_USED', 'USED', 'REFUNDED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DRAFT', 'UNPAID', 'PARTIAL', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CommissionType" AS ENUM ('PERCENTAGE', 'FIXED');

-- CreateEnum
CREATE TYPE "CommissionSplitMode" AS ENUM ('BY_QTY', 'EQUAL', 'FULL');

-- CreateEnum
CREATE TYPE "CommissionDefaultQty" AS ENUM ('ITEM_QTY', 'ONE');

-- CreateEnum
CREATE TYPE "CommissionBase" AS ENUM ('BEFORE_DISCOUNT', 'AFTER_DISCOUNT', 'BEFORE_DISCOUNT_BEFORE_TAX', 'AFTER_DISCOUNT_BEFORE_TAX', 'BEFORE_DISCOUNT_AFTER_TAX', 'AFTER_DISCOUNT_AFTER_TAX');

-- CreateEnum
CREATE TYPE "CommissionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'PAID');

-- CreateEnum
CREATE TYPE "ColoristCondition" AS ENUM ('ANY', 'PRESENT', 'ABSENT');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'LATE', 'ABSENT', 'HALF_DAY', 'EARLY_LEAVE');

-- CreateEnum
CREATE TYPE "LeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "QuotaType" AS ENUM ('ANNUAL', 'EVENT_BASED', 'LIFETIME');

-- CreateEnum
CREATE TYPE "CorrectionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ScheduleType" AS ENUM ('WORK', 'OFF', 'LEAVE');

-- CreateEnum
CREATE TYPE "MediaType" AS ENUM ('BEFORE', 'AFTER');

-- CreateEnum
CREATE TYPE "SyncDirection" AS ENUM ('ACCURATE_TO_APP', 'APP_TO_ACCURATE');

-- CreateEnum
CREATE TYPE "SyncStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCESS', 'FAILED');

-- CreateEnum
CREATE TYPE "SyncEntityType" AS ENUM ('CUSTOMER', 'WAREHOUSE', 'ITEM', 'UNIT', 'ITEM_UNIT', 'ITEM_PRICE', 'INVENTORY', 'DEPOSIT', 'INVOICE', 'PAYMENT', 'DEPOSIT_PAYMENT', 'STOCK_TRANSFER', 'STOCK_TRANSFER_RECEIVE', 'PURCHASE_INVOICE', 'PURCHASE_RETURN', 'LOAN', 'PAYROLL');

-- CreateEnum
CREATE TYPE "SyncQueueStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCESS', 'FAILED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCESS', 'FAILED');

-- CreateEnum
CREATE TYPE "ScheduleStatus" AS ENUM ('WORKING', 'OFF', 'LEAVE', 'IZIN', 'SAKIT');

-- CreateEnum
CREATE TYPE "SickLeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PermissionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PermissionType" AS ENUM ('ABSENCE', 'LATE');

-- CreateEnum
CREATE TYPE "LoanStatus" AS ENUM ('ACTIVE', 'PAID_OFF', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PayrollStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PAID');

-- CreateEnum
CREATE TYPE "PayrollItemType" AS ENUM ('INCOME', 'DEDUCTION');

-- CreateEnum
CREATE TYPE "PtkpStatus" AS ENUM ('TK0', 'TK1', 'TK2', 'TK3', 'K0', 'K1', 'K2', 'K3');

-- CreateEnum
CREATE TYPE "TaxEmploymentType" AS ENUM ('PERMANENT', 'NON_PERMANENT');

-- CreateEnum
CREATE TYPE "Pph21Method" AS ENUM ('TER', 'ANNUAL');

-- CreateEnum
CREATE TYPE "PurchaseInvoiceStatus" AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PurchaseReturnStatus" AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SalesReturnStatus" AS ENUM ('PENDING', 'POSTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SalesReturnGoodsStatus" AS ENUM ('RETURNED', 'NOT_RETURNED', 'PARTIALLY_RETURNED');

-- CreateEnum
CREATE TYPE "SalesReturnCommissionReview" AS ENUM ('NOT_NEEDED', 'PENDING', 'DONE');

-- CreateEnum
CREATE TYPE "ComplaintStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "ComplaintCategory" AS ENUM ('HASIL_LAYANAN', 'SIKAP_KARYAWAN', 'WAKTU_TUNGGU', 'HARGA', 'FASILITAS', 'PRODUK', 'LAINNYA');

-- CreateEnum
CREATE TYPE "ComplaintSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateTable
CREATE TABLE "branches" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "city" TEXT,
    "province" TEXT,
    "phone" TEXT,
    "latitude" DECIMAL(10,8),
    "longitude" DECIMAL(11,8),
    "radiusMeters" INTEGER NOT NULL DEFAULT 100,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "accurateBranchId" INTEGER,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "userRoleId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "username" TEXT,
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_roles" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "divisions" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "divisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "homeBranchId" TEXT,
    "employeeCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "email" TEXT,
    "hireDate" TIMESTAMP(3),
    "birthDate" TIMESTAMP(3),
    "address" TEXT,
    "emergencyContact" TEXT,
    "nikKtp" TEXT,
    "ktpFileUrl" TEXT,
    "ktpFilePublicId" TEXT,
    "resignDate" TIMESTAMP(3),
    "contractFileUrl" TEXT,
    "contractFilePublicId" TEXT,
    "commissionEnabled" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "payDay" INTEGER,
    "divisionId" TEXT,
    "isDivisionManager" BOOLEAN NOT NULL DEFAULT false,
    "ptkpStatus" "PtkpStatus",
    "taxEmploymentType" "TaxEmploymentType" NOT NULL DEFAULT 'PERMANENT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_branch_histories" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_branch_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_branches" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_branches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memberships" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "price" DECIMAL(18,2) NOT NULL,
    "durationDays" INTEGER NOT NULL,
    "discountType" "DiscountType" NOT NULL,
    "discountValue" DECIMAL(18,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership_discount_categories" (
    "membershipId" TEXT NOT NULL,
    "categoryId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "membership_discount_categories_pkey" PRIMARY KEY ("membershipId","categoryId")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" TEXT NOT NULL,
    "accurateCustomerId" INTEGER,
    "customerNo" TEXT,
    "name" TEXT NOT NULL,
    "mobilePhone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "city" TEXT,
    "province" TEXT,
    "birthDate" TIMESTAMP(3),
    "gender" "Gender",
    "membershipId" TEXT,
    "notes" TEXT,
    "lastVisitAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "syncSource" "CustomerSyncSource" NOT NULL DEFAULT 'LOCAL',
    "syncStatus" "CustomerSyncStatus" NOT NULL DEFAULT 'PENDING',
    "syncError" TEXT,
    "lastSyncAttemptAt" TIMESTAMP(3),
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_memberships" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "status" "MembershipStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership_histories" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "membership_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_categories" (
    "id" TEXT NOT NULL,
    "accurateCategoryId" INTEGER,
    "name" TEXT NOT NULL,
    "parentId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "item_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "units" (
    "id" TEXT NOT NULL,
    "accurateUnitId" INTEGER,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "items" (
    "id" TEXT NOT NULL,
    "categoryId" TEXT,
    "defaultUnitId" TEXT,
    "purchaseUnitId" TEXT,
    "commissionCategoryId" TEXT,
    "accurateItemId" INTEGER,
    "accurateIsActive" BOOLEAN NOT NULL DEFAULT true,
    "itemCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "itemType" "ItemType" NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "excludeMemberDiscount" BOOLEAN NOT NULL DEFAULT false,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_units" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "conversionFactor" DECIMAL(18,6) NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "item_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_prices" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "branchId" TEXT,
    "sellingPrice" DECIMAL(18,2) NOT NULL,
    "costPrice" DECIMAL(18,2),
    "effectiveDate" TIMESTAMP(3) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "item_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "warehouses" (
    "id" TEXT NOT NULL,
    "branchId" TEXT,
    "accurateWarehouseId" INTEGER,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "warehouses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventories" (
    "id" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "qtyOnHand" DECIMAL(18,6) NOT NULL,
    "qtyReserved" DECIMAL(18,6) NOT NULL,
    "qtyAvailable" DECIMAL(18,6) NOT NULL,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "minStock" DECIMAL(18,6),

    CONSTRAINT "inventories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_movements" (
    "id" TEXT NOT NULL,
    "inventoryId" TEXT NOT NULL,
    "movementType" "InventoryMovementType" NOT NULL,
    "qtyBefore" DECIMAL(18,6) NOT NULL,
    "qtyChange" DECIMAL(18,6) NOT NULL,
    "qtyAfter" DECIMAL(18,6) NOT NULL,
    "referenceType" "InventoryReferenceType",
    "referenceId" TEXT,
    "referenceNo" TEXT,
    "notes" TEXT,
    "reason" TEXT,
    "sourceModule" "InventorySourceModule",
    "unitCost" DECIMAL(18,6),
    "createdSource" "InventoryCreatedSource",
    "warehouseId" TEXT,
    "createdBy" TEXT,
    "createdByEmployeeId" TEXT,
    "isLocked" BOOLEAN NOT NULL DEFAULT false,
    "accurateAdjustmentId" INTEGER,
    "glAccountId" TEXT,
    "purchaseInvoiceItemId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_periods" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "status" "InventoryPeriodStatus" NOT NULL DEFAULT 'OPEN',
    "closedAt" TIMESTAMP(3),
    "closedByEmployeeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inventory_periods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfers" (
    "id" TEXT NOT NULL,
    "sourceWarehouseId" TEXT NOT NULL,
    "destinationWarehouseId" TEXT NOT NULL,
    "transferNo" TEXT NOT NULL,
    "status" "StockTransferStatus" NOT NULL,
    "notes" TEXT,
    "transferDate" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "accurateTransferId" INTEGER,
    "accurateTransferNumber" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "accurateReceiveId" INTEGER,
    "accurateReceiveNumber" TEXT,
    "lastReceiveSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_transfer_items" (
    "id" TEXT NOT NULL,
    "transferId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "qty" DECIMAL(18,6) NOT NULL,
    "receivedQty" DECIMAL(18,6),
    "accurateDetailId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_transfer_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_opnames" (
    "id" TEXT NOT NULL,
    "opnameNo" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "status" "StockOpnameStatus" NOT NULL DEFAULT 'DRAFT',
    "notes" TEXT,
    "createdByEmployeeId" TEXT,
    "postedByEmployeeId" TEXT,
    "postedAt" TIMESTAMP(3),
    "accurateOrderId" INTEGER,
    "accurateOrderNumber" TEXT,
    "accurateResultId" INTEGER,
    "accurateResultNumber" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_opnames_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_opname_items" (
    "id" TEXT NOT NULL,
    "stockOpnameId" TEXT NOT NULL,
    "inventoryId" TEXT NOT NULL,
    "qtySystem" DECIMAL(18,6) NOT NULL,
    "qtyActual" DECIMAL(18,6),
    "qtyDifference" DECIMAL(18,6),
    "notes" TEXT,
    "inventoryMovementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_opname_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_materials" (
    "id" TEXT NOT NULL,
    "serviceItemId" TEXT NOT NULL,
    "materialItemId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "qty" DECIMAL(18,6) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "service_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_usages" (
    "id" TEXT NOT NULL,
    "treatmentItemId" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "material_usages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "material_usage_items" (
    "id" TEXT NOT NULL,
    "materialUsageId" TEXT NOT NULL,
    "materialItemId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "inventoryMovementId" TEXT,
    "qty" DECIMAL(18,6) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "material_usage_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "bookingNo" TEXT NOT NULL,
    "bookingDate" TIMESTAMP(3) NOT NULL,
    "visitDate" TIMESTAMP(3) NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "endTime" TIMESTAMP(3) NOT NULL,
    "status" "AppointmentStatus" NOT NULL,
    "type" "AppointmentType" NOT NULL DEFAULT 'SALON',
    "homeServiceAddress" TEXT,
    "notes" TEXT,
    "estimatedTotal" DECIMAL(18,2),
    "createdByEmployeeId" TEXT,
    "cancelReason" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_reschedule_histories" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "oldVisitDate" TIMESTAMP(3) NOT NULL,
    "oldStartTime" TIMESTAMP(3) NOT NULL,
    "oldEndTime" TIMESTAMP(3) NOT NULL,
    "newVisitDate" TIMESTAMP(3) NOT NULL,
    "newStartTime" TIMESTAMP(3) NOT NULL,
    "newEndTime" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "changedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_reschedule_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_photos" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "type" "AppointmentPhotoType" NOT NULL DEFAULT 'REFERENCE',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_services" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "serviceItemId" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "qty" DECIMAL(18,2) NOT NULL,
    "price" DECIMAL(18,2) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "appointment_services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_staffs" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "slotKey" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_staffs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deposits" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "branchId" TEXT NOT NULL,
    "createdByEmployeeId" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "status" "DepositStatus" NOT NULL,
    "paidAt" TIMESTAMP(3),
    "refundedAt" TIMESTAMP(3),
    "refundedAmount" DECIMAL(18,2),
    "refundReason" TEXT,
    "refundPaymentMethodId" TEXT,
    "accurateReturnId" INTEGER,
    "accurateReturnNumber" TEXT,
    "accurateRefundReceiptId" INTEGER,
    "accurateRefundReceiptNumber" TEXT,
    "accurateDepositId" INTEGER,
    "accurateDepositNumber" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "isOpeningBalance" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deposits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deposit_payments" (
    "id" TEXT NOT NULL,
    "depositId" TEXT NOT NULL,
    "paymentMethodId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "paymentNo" TEXT NOT NULL,
    "accurateReceiptId" INTEGER,
    "accurateReceiptNumber" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "referenceNo" TEXT,
    "notes" TEXT,
    "transferProofUrl" TEXT,
    "transferProofPublicId" TEXT,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deposit_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_status_histories" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "oldStatus" "AppointmentStatus",
    "newStatus" "AppointmentStatus" NOT NULL,
    "notes" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_status_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cash_accounts" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "accurateAccountId" INTEGER,
    "accurateAccountNo" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cash_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_methods" (
    "id" TEXT NOT NULL,
    "cashAccountId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_methods_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "accurateInvoiceId" INTEGER,
    "accurateInvoiceNumber" TEXT,
    "invoiceNo" TEXT NOT NULL,
    "invoiceDate" TIMESTAMP(3) NOT NULL,
    "subtotal" DECIMAL(18,2) NOT NULL,
    "totalDiscount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "totalDeposit" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "totalTax" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "grandTotal" DECIMAL(18,2) NOT NULL,
    "membershipDiscountTotal" DECIMAL(15,2) DEFAULT 0,
    "membershipId" TEXT,
    "paidAmount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "outstandingAmount" DECIMAL(18,2) NOT NULL,
    "status" "InvoiceStatus" NOT NULL,
    "notes" TEXT,
    "taxable" BOOLEAN NOT NULL DEFAULT false,
    "inclusiveTax" BOOLEAN NOT NULL DEFAULT false,
    "taxDate" TIMESTAMP(3),
    "lastSyncAt" TIMESTAMP(3),
    "commissionSkipped" BOOLEAN NOT NULL DEFAULT false,
    "returnTotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "refundTotal" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "createdByEmployeeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_items" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "accurateInvoiceDetailId" INTEGER,
    "qty" DECIMAL(18,2) NOT NULL,
    "price" DECIMAL(18,2) NOT NULL,
    "discount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "discountType" TEXT NOT NULL DEFAULT 'AMOUNT',
    "discountPercent" DECIMAL(5,2),
    "subtotal" DECIMAL(18,2) NOT NULL,
    "taxable" BOOLEAN NOT NULL DEFAULT false,
    "taxName" TEXT,
    "taxRate" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "isMaterial" BOOLEAN NOT NULL DEFAULT false,
    "lineGroup" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "paymentMethodId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "createdByEmployeeId" TEXT,
    "paymentNo" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "paymentDate" TIMESTAMP(3) NOT NULL,
    "referenceNo" TEXT,
    "notes" TEXT,
    "accurateReceiptId" INTEGER,
    "accurateReceiptNumber" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_deposits" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "depositId" TEXT NOT NULL,
    "amountApplied" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_deposits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoice_status_histories" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "oldStatus" "InvoiceStatus",
    "newStatus" "InvoiceStatus" NOT NULL,
    "notes" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoice_status_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatment_assignments" (
    "id" TEXT NOT NULL,
    "treatmentItemId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "slotKey" TEXT,
    "workQty" DECIMAL(18,2) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "treatment_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_categories" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "allowAnyStaff" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_jobs" (
    "id" TEXT NOT NULL,
    "commissionCategoryId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "jobKey" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deducts_from_job_id" TEXT,
    "price_per_unit" DECIMAL(15,2),
    "unit" TEXT NOT NULL DEFAULT 'helai',
    "split_mode" "CommissionSplitMode" NOT NULL DEFAULT 'BY_QTY',
    "default_qty" "CommissionDefaultQty" NOT NULL DEFAULT 'ITEM_QTY',
    "default_commission_type" "CommissionType",
    "default_commission_value" DECIMAL(15,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_job_rate_tiers" (
    "id" TEXT NOT NULL,
    "commission_job_id" TEXT NOT NULL,
    "max_staff" INTEGER,
    "value" DECIMAL(15,2) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commission_job_rate_tiers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commission_rules" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "commissionCategoryId" TEXT NOT NULL,
    "slotKey" TEXT,
    "commissionJobId" TEXT,
    "commissionType" "CommissionType" NOT NULL,
    "commissionValue" DECIMAL(18,2) NOT NULL,
    "commissionBase" "CommissionBase" NOT NULL DEFAULT 'AFTER_DISCOUNT',
    "coloristCondition" "ColoristCondition" NOT NULL DEFAULT 'ANY',
    "effectiveDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commission_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commissions" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "invoiceItemId" TEXT,
    "treatmentAssignmentId" TEXT,
    "treatmentJobAssignmentId" TEXT,
    "employeeId" TEXT NOT NULL,
    "serviceItemId" TEXT NOT NULL,
    "commissionRuleId" TEXT,
    "workQty" DECIMAL(18,2),
    "workRatio" DECIMAL(18,6),
    "commissionType" "CommissionType" NOT NULL,
    "commissionValue" DECIMAL(18,2) NOT NULL,
    "commissionBase" "CommissionBase" NOT NULL,
    "baseAmount" DECIMAL(18,2) NOT NULL,
    "commissionAmount" DECIMAL(18,2) NOT NULL,
    "status" "CommissionStatus" NOT NULL,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "paidBy" TEXT,
    "paidAt" TIMESTAMP(3),
    "payrollId" TEXT,
    "notes" TEXT,
    "isForfeit" BOOLEAN NOT NULL DEFAULT false,
    "forfeitReason" TEXT,
    "isManualOverride" BOOLEAN NOT NULL DEFAULT false,
    "overrideBy" TEXT,
    "overrideAt" TIMESTAMP(3),
    "overrideNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "overtime_charges" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "totalAmount" DECIMAL(18,2) NOT NULL,
    "companyAmount" DECIMAL(18,2) NOT NULL,
    "teamAmount" DECIMAL(18,2) NOT NULL,
    "splitMethod" TEXT NOT NULL DEFAULT 'EQUAL',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "overtime_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "overtime_charge_employees" (
    "id" TEXT NOT NULL,
    "overtimeChargeId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "overtime_charge_employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendances" (
    "id" TEXT NOT NULL,
    "staffScheduleId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "workDate" DATE NOT NULL,
    "checkInAt" TIMESTAMP(3),
    "checkOutAt" TIMESTAMP(3),
    "checkInLatitude" DECIMAL(10,7),
    "checkInLongitude" DECIMAL(10,7),
    "checkOutLatitude" DECIMAL(10,7),
    "checkOutLongitude" DECIMAL(10,7),
    "checkInPhotoUrl" TEXT,
    "checkOutPhotoUrl" TEXT,
    "status" "AttendanceStatus" NOT NULL DEFAULT 'ABSENT',
    "lateMinutes" INTEGER NOT NULL DEFAULT 0,
    "earlyLeaveMinutes" INTEGER NOT NULL DEFAULT 0,
    "overtimeMinutes" INTEGER NOT NULL DEFAULT 0,
    "isHolidayWork" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_correction_requests" (
    "id" TEXT NOT NULL,
    "staffScheduleId" TEXT NOT NULL,
    "attendanceId" TEXT,
    "employeeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "requestedCheckIn" TIMESTAMP(3),
    "requestedCheckOut" TIMESTAMP(3),
    "reason" TEXT NOT NULL,
    "status" "CorrectionStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_correction_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_schedules" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "scheduleDate" TIMESTAMP(3) NOT NULL,
    "startTime" TIMESTAMP(3),
    "endTime" TIMESTAMP(3),
    "scheduleType" "ScheduleType" NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leaves" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "leaveTypeId" TEXT,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "totalDays" INTEGER,
    "reason" TEXT,
    "status" "LeaveStatus" NOT NULL,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leaves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_types" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quotaType" "QuotaType" NOT NULL DEFAULT 'ANNUAL',
    "maxDaysPerYear" INTEGER NOT NULL DEFAULT 12,
    "isPaid" BOOLEAN NOT NULL DEFAULT true,
    "unusedDayPayoutRate" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leave_quotas" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "leaveTypeId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "totalDays" INTEGER NOT NULL,
    "usedDays" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leave_quotas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatment_sessions" (
    "id" TEXT NOT NULL,
    "appointmentId" TEXT,
    "customerId" TEXT NOT NULL,
    "invoiceId" TEXT,
    "branchId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "treatment_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatment_items" (
    "id" TEXT NOT NULL,
    "treatmentSessionId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "qty" DECIMAL(18,2) NOT NULL,
    "priceSnapshot" DECIMAL(18,2) NOT NULL,
    "conversionSnapshot" DECIMAL(18,6) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "treatment_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatment_job_assignments" (
    "id" TEXT NOT NULL,
    "treatmentItemId" TEXT NOT NULL,
    "commissionJobId" TEXT,
    "employeeId" TEXT,
    "workQty" DECIMAL(10,2),
    "commissionAmount" DECIMAL(18,2),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "treatment_job_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatment_media" (
    "id" TEXT NOT NULL,
    "treatmentSessionId" TEXT NOT NULL,
    "mediaType" "MediaType" NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "treatment_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_notes" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "module" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "recordId" TEXT,
    "oldData" JSONB,
    "newData" JSONB,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settings" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_queues" (
    "id" TEXT NOT NULL,
    "entityType" "SyncEntityType" NOT NULL,
    "entityId" TEXT,
    "direction" "SyncDirection" NOT NULL,
    "status" "SyncQueueStatus" NOT NULL DEFAULT 'PENDING',
    "payload" JSONB,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "maxAttempt" INTEGER NOT NULL DEFAULT 3,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sync_queues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_logs" (
    "id" TEXT NOT NULL,
    "queueId" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "requestPayload" JSONB,
    "responsePayload" JSONB,
    "status" "SyncStatus" NOT NULL,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "background_jobs" (
    "id" TEXT NOT NULL,
    "jobName" TEXT NOT NULL,
    "status" "JobStatus" NOT NULL,
    "payload" JSONB,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "background_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_logs" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "payload" JSONB,
    "processed" BOOLEAN NOT NULL DEFAULT false,
    "errorMessage" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accurate_credentials" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT,
    "databaseId" TEXT,
    "accessToken" TEXT,
    "refreshToken" TEXT,
    "expiredAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "accurate_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "accurate_mappings" (
    "id" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "localId" TEXT NOT NULL,
    "accurateId" INTEGER NOT NULL,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "accurate_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shifts" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startTime" TEXT,
    "endTime" TEXT,
    "color" TEXT,
    "isWorking" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_schedules" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "shiftId" TEXT,
    "workDate" TIMESTAMP(3) NOT NULL,
    "status" "ScheduleStatus" NOT NULL DEFAULT 'WORKING',
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permission_requests" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "type" "PermissionType" NOT NULL DEFAULT 'ABSENCE',
    "date" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "notes" TEXT,
    "estimatedArrival" TEXT,
    "status" "PermissionStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permission_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sick_leaves" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "totalDays" INTEGER NOT NULL,
    "hasLetter" BOOLEAN NOT NULL DEFAULT false,
    "letterDate" TIMESTAMP(3),
    "doctorName" TEXT,
    "diagnosis" TEXT,
    "clinicName" TEXT,
    "letterPhotoUrl" TEXT,
    "letterPhotoPublicId" TEXT,
    "status" "SickLeaveStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedBy" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sick_leaves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_salary_settings" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "baseSalary" DECIMAL(18,2) NOT NULL,
    "mealAllowancePerDay" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "tunjangan" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "transportAllowance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "overtimeRatePerHour" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "holidayRatePerDay" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "lateDeductionPerMinute" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "absentDeductionPerDay" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "earlyLeaveDeductionPerMinute" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "bpjsJhtPercent" DECIMAL(5,2) NOT NULL DEFAULT 2,
    "bpjsJhtEmployerPercent" DECIMAL(5,2) NOT NULL DEFAULT 3.7,
    "bpjsJpPercent" DECIMAL(5,2) NOT NULL DEFAULT 1,
    "bpjsJpEmployerPercent" DECIMAL(5,2) NOT NULL DEFAULT 2,
    "lateDeductionBracket1" DECIMAL(18,2) NOT NULL DEFAULT 25000,
    "lateDeductionBracket2" DECIMAL(18,2) NOT NULL DEFAULT 50000,
    "lateDeductionBracket3" DECIMAL(18,2) NOT NULL DEFAULT 75000,
    "bpjsKesehatanEmployeePercent" DECIMAL(5,2) NOT NULL DEFAULT 1,
    "bpjsKesehatanEmployerPercent" DECIMAL(5,2) NOT NULL DEFAULT 4,
    "bpjsJkkEmployerPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "bpjsJkmEmployerPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "bpjsJkpEmployerPercent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "bpjsBaseSalary" DECIMAL(18,2),
    "effectiveDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_salary_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_omset_bonus_tiers" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "minimumOmset" DECIMAL(18,2) NOT NULL,
    "percentage" DECIMAL(10,4) NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employee_omset_bonus_tiers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loans" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "loanNo" TEXT NOT NULL,
    "totalAmount" DECIMAL(18,2) NOT NULL,
    "remainingAmount" DECIMAL(18,2) NOT NULL,
    "monthlyDeduction" DECIMAL(18,2) NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "status" "LoanStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "accurateLoanId" TEXT,
    "accurateLoanNumber" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "loans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loan_repayments" (
    "id" TEXT NOT NULL,
    "loanId" TEXT NOT NULL,
    "payrollId" TEXT,
    "amount" DECIMAL(18,2) NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loan_repayments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payrolls" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "status" "PayrollStatus" NOT NULL DEFAULT 'DRAFT',
    "grossIncome" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "totalDeductions" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "netSalary" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "paidBy" TEXT,
    "submittedBy" TEXT,
    "submittedAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "lastRecalculatedBy" TEXT,
    "lastRecalculatedAt" TIMESTAMP(3),
    "notes" TEXT,
    "accurateJournalId" TEXT,
    "accurateJournalNumber" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "taxPeriod" TEXT,
    "taxPtkpStatus" "PtkpStatus",
    "taxGross" DECIMAL(18,2),
    "taxMethod" "Pph21Method",
    "taxTerRate" DECIMAL(5,2),
    "pph21" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "bpjsBase" DECIMAL(18,2),
    "bpjsJhtEmployer" DECIMAL(18,2),
    "bpjsJpEmployer" DECIMAL(18,2),
    "bpjsKesehatanEmployer" DECIMAL(18,2),
    "bpjsJkkEmployer" DECIMAL(18,2),
    "bpjsJkmEmployer" DECIMAL(18,2),
    "bpjsJkpEmployer" DECIMAL(18,2),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payrolls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_settings" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "ptkpSelf" DECIMAL(18,2) NOT NULL,
    "ptkpMarried" DECIMAL(18,2) NOT NULL,
    "ptkpDependent" DECIMAL(18,2) NOT NULL,
    "maxDependents" INTEGER NOT NULL DEFAULT 3,
    "positionCostPercent" DECIMAL(5,2) NOT NULL,
    "positionCostMonthlyMax" DECIMAL(18,2) NOT NULL,
    "pasal17Brackets" JSONB NOT NULL,
    "terA" JSONB NOT NULL,
    "terB" JSONB NOT NULL,
    "terC" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tax_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_items" (
    "id" TEXT NOT NULL,
    "payrollId" TEXT NOT NULL,
    "type" "PayrollItemType" NOT NULL,
    "category" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "quantity" DECIMAL(10,2),
    "rate" DECIMAL(18,2),
    "isAuto" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payroll_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_item_overrides" (
    "id" TEXT NOT NULL,
    "payrollId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "autoAmount" DECIMAL(18,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payroll_item_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_prior_incomes" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "taxPeriod" TEXT NOT NULL,
    "salary" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "otherAllowance" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "insurancePremium" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "bonus" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "pensionContribution" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "pph21Withheld" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payroll_prior_incomes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "holidays" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "name" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "holidays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "client_consultation_notes" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "filledByEmployeeId" TEXT,
    "profession" TEXT,
    "professionOther" TEXT,
    "ageRange" TEXT,
    "dailyStyling" TEXT[],
    "dailyStylingOther" TEXT,
    "discoveryChannel" TEXT,
    "discoveryChannelDetail" TEXT,
    "reasonForService" TEXT[],
    "reasonForServiceOther" TEXT,
    "hesitation" TEXT[],
    "hesitationOther" TEXT,
    "previousExpType" TEXT,
    "previousSalonName" TEXT,
    "reasonSwitchToNia" TEXT,
    "issuesDuringUse" TEXT,
    "changesAfterUse" TEXT,
    "interestingNote" TEXT NOT NULL,
    "additionalNotes" TEXT,
    "beforePhotoUrl" TEXT,
    "beforePhotoPublicId" TEXT,
    "afterPhotoUrl" TEXT,
    "afterPhotoPublicId" TEXT,
    "filledAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "client_consultation_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gl_accounts" (
    "id" TEXT NOT NULL,
    "accurateGlAccountId" INTEGER,
    "number" TEXT,
    "name" TEXT NOT NULL,
    "category" TEXT,
    "usage" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gl_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_gl_accounts" (
    "id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "glAccountId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payroll_gl_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suppliers" (
    "id" TEXT NOT NULL,
    "accurateVendorId" INTEGER,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "businessPhone" TEXT,
    "whatsapp" TEXT,
    "website" TEXT,
    "address" TEXT,
    "paymentTerms" TEXT,
    "purchaseDiscount" DECIMAL(5,2),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "suppliers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_invoices" (
    "id" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "warehouseId" TEXT,
    "invoiceNo" TEXT NOT NULL,
    "supplierInvoiceNo" TEXT,
    "invoiceDate" TIMESTAMP(3) NOT NULL,
    "dueDate" TIMESTAMP(3),
    "deliveryDate" TIMESTAMP(3),
    "subtotal" DECIMAL(18,2) NOT NULL,
    "totalDiscount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "totalTax" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "grandTotal" DECIMAL(18,2) NOT NULL,
    "taxable" BOOLEAN NOT NULL DEFAULT false,
    "inclusiveTax" BOOLEAN NOT NULL DEFAULT false,
    "taxInvoiceDate" TIMESTAMP(3),
    "taxTransactionType" TEXT,
    "taxInvoiceNo" TEXT,
    "paymentTerms" TEXT,
    "notes" TEXT,
    "status" "PurchaseInvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "createdByEmployeeId" TEXT,
    "accuratePurchaseInvoiceId" INTEGER,
    "accuratePurchaseInvoiceNumber" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_invoice_items" (
    "id" TEXT NOT NULL,
    "purchaseInvoiceId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "accurateDetailId" INTEGER,
    "qty" DECIMAL(18,6) NOT NULL,
    "price" DECIMAL(18,2) NOT NULL,
    "discount" DECIMAL(18,2) NOT NULL DEFAULT 0,
    "subtotal" DECIMAL(18,2) NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_invoice_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_returns" (
    "id" TEXT NOT NULL,
    "purchaseInvoiceId" TEXT NOT NULL,
    "returnNo" TEXT NOT NULL,
    "returnDate" DATE NOT NULL,
    "notes" TEXT,
    "status" "PurchaseReturnStatus" NOT NULL DEFAULT 'DRAFT',
    "subtotal" DECIMAL(18,4) NOT NULL,
    "grandTotal" DECIMAL(18,4) NOT NULL,
    "createdByEmployeeId" TEXT,
    "accuratePurchaseReturnId" INTEGER,
    "accurateReturnNo" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_returns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "purchase_return_items" (
    "id" TEXT NOT NULL,
    "purchaseReturnId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "qty" DECIMAL(18,4) NOT NULL,
    "price" DECIMAL(18,4) NOT NULL,
    "discount" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "subtotal" DECIMAL(18,4) NOT NULL,
    "notes" TEXT,
    "inventoryMovementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "purchase_return_items_pkey" PRIMARY KEY ("id")
);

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

-- CreateTable
CREATE TABLE "complaints" (
    "id" TEXT NOT NULL,
    "complaintNo" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "appointmentId" TEXT NOT NULL,
    "invoiceId" TEXT,
    "employeeId" TEXT,
    "category" "ComplaintCategory" NOT NULL,
    "severity" "ComplaintSeverity" NOT NULL DEFAULT 'MEDIUM',
    "description" TEXT NOT NULL,
    "status" "ComplaintStatus" NOT NULL DEFAULT 'OPEN',
    "handledBy" TEXT,
    "followUpDate" TIMESTAMP(3),
    "chatNotes" TEXT,
    "resolutionNotes" TEXT,
    "followUpAction" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "repairDate" TIMESTAMP(3),
    "repairNotes" TEXT,
    "repairStaff" TEXT,
    "repairAssistant" TEXT,
    "correctedStrands" INTEGER,
    "totalStrands" INTEGER,
    "commissionId" TEXT,
    "commissionDeductionAmount" DECIMAL(18,2),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "complaints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_orders" (
    "id" TEXT NOT NULL,
    "productionNo" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "status" "ProductionStatus" NOT NULL DEFAULT 'DRAFT',
    "productionDate" DATE NOT NULL,
    "plannedStartAt" TIMESTAMP(3),
    "plannedFinishAt" TIMESTAMP(3),
    "actualStartAt" TIMESTAMP(3),
    "actualFinishAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdByEmployeeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "accurate_pekerjaan_id" INTEGER,
    "accurate_pekerjaan_number" TEXT,
    "accurate_penyelesaian_id" INTEGER,
    "accurate_penyelesaian_number" TEXT,
    "last_sync_at" TIMESTAMP(3),

    CONSTRAINT "production_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_items" (
    "id" TEXT NOT NULL,
    "productionOrderId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "plannedQuantity" DECIMAL(18,6) NOT NULL,
    "producedQuantity" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "cost_allocation_percentage" DECIMAL(5,2) NOT NULL DEFAULT 100,
    "inventoryMovementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "production_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_materials" (
    "id" TEXT NOT NULL,
    "productionOrderId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "plannedQuantity" DECIMAL(18,6) NOT NULL,
    "actualQuantity" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "wasteQuantity" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "inventoryMovementId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "production_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_employees" (
    "id" TEXT NOT NULL,
    "productionOrderId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "role" "ProductionEmployeeRole" NOT NULL DEFAULT 'OPERATOR',
    "workingHours" DECIMAL(10,2),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_qc" (
    "id" TEXT NOT NULL,
    "productionOrderId" TEXT NOT NULL,
    "qcEmployeeId" TEXT,
    "inspectionDate" TIMESTAMP(3) NOT NULL,
    "status" "ProductionQCStatus" NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_qc_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_timelines" (
    "id" TEXT NOT NULL,
    "productionOrderId" TEXT NOT NULL,
    "timelineType" "ProductionTimelineType" NOT NULL,
    "description" TEXT,
    "createdByEmployeeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_timelines_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "branches_code_key" ON "branches"("code");

-- CreateIndex
CREATE UNIQUE INDEX "branches_accurateBranchId_key" ON "branches"("accurateBranchId");

-- CreateIndex
CREATE UNIQUE INDEX "user_roles_code_key" ON "user_roles"("code");

-- CreateIndex
CREATE UNIQUE INDEX "users_employeeId_key" ON "users"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_username_key" ON "users"("username");

-- CreateIndex
CREATE INDEX "users_userRoleId_idx" ON "users"("userRoleId");

-- CreateIndex
CREATE INDEX "users_employeeId_idx" ON "users"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_tokenHash_key" ON "refresh_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "refresh_tokens_userId_idx" ON "refresh_tokens"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "employee_roles_code_key" ON "employee_roles"("code");

-- CreateIndex
CREATE INDEX "notifications_userId_isRead_createdAt_idx" ON "notifications"("userId", "isRead", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "divisions_code_key" ON "divisions"("code");

-- CreateIndex
CREATE UNIQUE INDEX "employees_employeeCode_key" ON "employees"("employeeCode");

-- CreateIndex
CREATE UNIQUE INDEX "employees_email_key" ON "employees"("email");

-- CreateIndex
CREATE INDEX "employees_roleId_idx" ON "employees"("roleId");

-- CreateIndex
CREATE INDEX "employees_homeBranchId_idx" ON "employees"("homeBranchId");

-- CreateIndex
CREATE INDEX "employees_divisionId_idx" ON "employees"("divisionId");

-- CreateIndex
CREATE INDEX "employee_branch_histories_employeeId_idx" ON "employee_branch_histories"("employeeId");

-- CreateIndex
CREATE INDEX "employee_branch_histories_branchId_idx" ON "employee_branch_histories"("branchId");

-- CreateIndex
CREATE INDEX "employee_branches_employeeId_idx" ON "employee_branches"("employeeId");

-- CreateIndex
CREATE INDEX "employee_branches_branchId_idx" ON "employee_branches"("branchId");

-- CreateIndex
CREATE UNIQUE INDEX "employee_branches_employeeId_branchId_key" ON "employee_branches"("employeeId", "branchId");

-- CreateIndex
CREATE INDEX "membership_discount_categories_categoryId_idx" ON "membership_discount_categories"("categoryId");

-- CreateIndex
CREATE UNIQUE INDEX "customers_accurateCustomerId_key" ON "customers"("accurateCustomerId");

-- CreateIndex
CREATE UNIQUE INDEX "customers_customerNo_key" ON "customers"("customerNo");

-- CreateIndex
CREATE UNIQUE INDEX "customers_mobilePhone_key" ON "customers"("mobilePhone");

-- CreateIndex
CREATE INDEX "customers_membershipId_idx" ON "customers"("membershipId");

-- CreateIndex
CREATE INDEX "customers_name_idx" ON "customers"("name");

-- CreateIndex
CREATE INDEX "customer_memberships_customerId_idx" ON "customer_memberships"("customerId");

-- CreateIndex
CREATE INDEX "customer_memberships_membershipId_idx" ON "customer_memberships"("membershipId");

-- CreateIndex
CREATE INDEX "customer_memberships_customerId_status_endDate_idx" ON "customer_memberships"("customerId", "status", "endDate");

-- CreateIndex
CREATE INDEX "membership_histories_customerId_idx" ON "membership_histories"("customerId");

-- CreateIndex
CREATE INDEX "membership_histories_membershipId_idx" ON "membership_histories"("membershipId");

-- CreateIndex
CREATE UNIQUE INDEX "item_categories_accurateCategoryId_key" ON "item_categories"("accurateCategoryId");

-- CreateIndex
CREATE INDEX "item_categories_name_idx" ON "item_categories"("name");

-- CreateIndex
CREATE INDEX "item_categories_parentId_idx" ON "item_categories"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "units_accurateUnitId_key" ON "units"("accurateUnitId");

-- CreateIndex
CREATE INDEX "units_name_idx" ON "units"("name");

-- CreateIndex
CREATE UNIQUE INDEX "items_accurateItemId_key" ON "items"("accurateItemId");

-- CreateIndex
CREATE UNIQUE INDEX "items_itemCode_key" ON "items"("itemCode");

-- CreateIndex
CREATE INDEX "items_itemType_idx" ON "items"("itemType");

-- CreateIndex
CREATE INDEX "items_categoryId_idx" ON "items"("categoryId");

-- CreateIndex
CREATE INDEX "items_defaultUnitId_idx" ON "items"("defaultUnitId");

-- CreateIndex
CREATE INDEX "items_purchaseUnitId_idx" ON "items"("purchaseUnitId");

-- CreateIndex
CREATE INDEX "items_commissionCategoryId_idx" ON "items"("commissionCategoryId");

-- CreateIndex
CREATE INDEX "items_name_idx" ON "items"("name");

-- CreateIndex
CREATE INDEX "item_units_itemId_idx" ON "item_units"("itemId");

-- CreateIndex
CREATE INDEX "item_units_unitId_idx" ON "item_units"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "item_units_itemId_unitId_key" ON "item_units"("itemId", "unitId");

-- CreateIndex
CREATE INDEX "item_prices_itemId_idx" ON "item_prices"("itemId");

-- CreateIndex
CREATE INDEX "item_prices_unitId_idx" ON "item_prices"("unitId");

-- CreateIndex
CREATE INDEX "item_prices_branchId_idx" ON "item_prices"("branchId");

-- CreateIndex
CREATE UNIQUE INDEX "warehouses_accurateWarehouseId_key" ON "warehouses"("accurateWarehouseId");

-- CreateIndex
CREATE INDEX "warehouses_branchId_idx" ON "warehouses"("branchId");

-- CreateIndex
CREATE INDEX "inventories_warehouseId_idx" ON "inventories"("warehouseId");

-- CreateIndex
CREATE INDEX "inventories_itemId_idx" ON "inventories"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "inventories_warehouseId_itemId_key" ON "inventories"("warehouseId", "itemId");

-- CreateIndex
CREATE INDEX "inventory_movements_inventoryId_idx" ON "inventory_movements"("inventoryId");

-- CreateIndex
CREATE INDEX "inventory_movements_referenceType_referenceId_idx" ON "inventory_movements"("referenceType", "referenceId");

-- CreateIndex
CREATE INDEX "inventory_movements_movementType_idx" ON "inventory_movements"("movementType");

-- CreateIndex
CREATE INDEX "inventory_movements_sourceModule_idx" ON "inventory_movements"("sourceModule");

-- CreateIndex
CREATE INDEX "inventory_movements_referenceNo_idx" ON "inventory_movements"("referenceNo");

-- CreateIndex
CREATE INDEX "inventory_movements_warehouseId_idx" ON "inventory_movements"("warehouseId");

-- CreateIndex
CREATE INDEX "inventory_movements_createdSource_idx" ON "inventory_movements"("createdSource");

-- CreateIndex
CREATE INDEX "inventory_movements_createdAt_idx" ON "inventory_movements"("createdAt");

-- CreateIndex
CREATE INDEX "inventory_movements_createdByEmployeeId_idx" ON "inventory_movements"("createdByEmployeeId");

-- CreateIndex
CREATE INDEX "inventory_movements_isLocked_idx" ON "inventory_movements"("isLocked");

-- CreateIndex
CREATE INDEX "inventory_movements_glAccountId_idx" ON "inventory_movements"("glAccountId");

-- CreateIndex
CREATE INDEX "inventory_movements_purchaseInvoiceItemId_idx" ON "inventory_movements"("purchaseInvoiceItemId");

-- CreateIndex
CREATE INDEX "inventory_periods_status_idx" ON "inventory_periods"("status");

-- CreateIndex
CREATE UNIQUE INDEX "inventory_periods_year_month_key" ON "inventory_periods"("year", "month");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfers_transferNo_key" ON "stock_transfers"("transferNo");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfers_accurateTransferId_key" ON "stock_transfers"("accurateTransferId");

-- CreateIndex
CREATE UNIQUE INDEX "stock_transfers_accurateReceiveId_key" ON "stock_transfers"("accurateReceiveId");

-- CreateIndex
CREATE INDEX "stock_transfers_sourceWarehouseId_idx" ON "stock_transfers"("sourceWarehouseId");

-- CreateIndex
CREATE INDEX "stock_transfers_destinationWarehouseId_idx" ON "stock_transfers"("destinationWarehouseId");

-- CreateIndex
CREATE INDEX "stock_transfer_items_transferId_idx" ON "stock_transfer_items"("transferId");

-- CreateIndex
CREATE INDEX "stock_transfer_items_itemId_idx" ON "stock_transfer_items"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "stock_opnames_opnameNo_key" ON "stock_opnames"("opnameNo");

-- CreateIndex
CREATE INDEX "stock_opnames_warehouseId_idx" ON "stock_opnames"("warehouseId");

-- CreateIndex
CREATE INDEX "stock_opnames_status_idx" ON "stock_opnames"("status");

-- CreateIndex
CREATE UNIQUE INDEX "stock_opname_items_inventoryMovementId_key" ON "stock_opname_items"("inventoryMovementId");

-- CreateIndex
CREATE INDEX "stock_opname_items_stockOpnameId_idx" ON "stock_opname_items"("stockOpnameId");

-- CreateIndex
CREATE INDEX "stock_opname_items_inventoryId_idx" ON "stock_opname_items"("inventoryId");

-- CreateIndex
CREATE UNIQUE INDEX "stock_opname_items_stockOpnameId_inventoryId_key" ON "stock_opname_items"("stockOpnameId", "inventoryId");

-- CreateIndex
CREATE INDEX "service_materials_serviceItemId_idx" ON "service_materials"("serviceItemId");

-- CreateIndex
CREATE INDEX "service_materials_materialItemId_idx" ON "service_materials"("materialItemId");

-- CreateIndex
CREATE UNIQUE INDEX "service_materials_serviceItemId_materialItemId_key" ON "service_materials"("serviceItemId", "materialItemId");

-- CreateIndex
CREATE INDEX "material_usages_treatmentItemId_idx" ON "material_usages"("treatmentItemId");

-- CreateIndex
CREATE INDEX "material_usage_items_materialUsageId_idx" ON "material_usage_items"("materialUsageId");

-- CreateIndex
CREATE INDEX "material_usage_items_materialItemId_idx" ON "material_usage_items"("materialItemId");

-- CreateIndex
CREATE INDEX "material_usage_items_inventoryMovementId_idx" ON "material_usage_items"("inventoryMovementId");

-- CreateIndex
CREATE UNIQUE INDEX "appointments_bookingNo_key" ON "appointments"("bookingNo");

-- CreateIndex
CREATE INDEX "appointments_customerId_idx" ON "appointments"("customerId");

-- CreateIndex
CREATE INDEX "appointments_branchId_idx" ON "appointments"("branchId");

-- CreateIndex
CREATE INDEX "appointments_visitDate_idx" ON "appointments"("visitDate");

-- CreateIndex
CREATE INDEX "appointments_createdByEmployeeId_idx" ON "appointments"("createdByEmployeeId");

-- CreateIndex
CREATE INDEX "appointment_reschedule_histories_appointmentId_idx" ON "appointment_reschedule_histories"("appointmentId");

-- CreateIndex
CREATE INDEX "appointment_photos_appointmentId_idx" ON "appointment_photos"("appointmentId");

-- CreateIndex
CREATE INDEX "appointment_services_appointmentId_idx" ON "appointment_services"("appointmentId");

-- CreateIndex
CREATE INDEX "appointment_services_serviceItemId_idx" ON "appointment_services"("serviceItemId");

-- CreateIndex
CREATE INDEX "appointment_staffs_appointmentId_idx" ON "appointment_staffs"("appointmentId");

-- CreateIndex
CREATE INDEX "appointment_staffs_employeeId_idx" ON "appointment_staffs"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "appointment_staffs_appointmentId_employeeId_slotKey_key" ON "appointment_staffs"("appointmentId", "employeeId", "slotKey");

-- CreateIndex
CREATE UNIQUE INDEX "deposits_accurateReturnId_key" ON "deposits"("accurateReturnId");

-- CreateIndex
CREATE UNIQUE INDEX "deposits_accurateRefundReceiptId_key" ON "deposits"("accurateRefundReceiptId");

-- CreateIndex
CREATE UNIQUE INDEX "deposits_accurateDepositId_key" ON "deposits"("accurateDepositId");

-- CreateIndex
CREATE INDEX "deposits_customerId_idx" ON "deposits"("customerId");

-- CreateIndex
CREATE INDEX "deposits_appointmentId_idx" ON "deposits"("appointmentId");

-- CreateIndex
CREATE INDEX "deposits_branchId_idx" ON "deposits"("branchId");

-- CreateIndex
CREATE INDEX "deposits_createdByEmployeeId_idx" ON "deposits"("createdByEmployeeId");

-- CreateIndex
CREATE UNIQUE INDEX "deposit_payments_paymentNo_key" ON "deposit_payments"("paymentNo");

-- CreateIndex
CREATE UNIQUE INDEX "deposit_payments_accurateReceiptId_key" ON "deposit_payments"("accurateReceiptId");

-- CreateIndex
CREATE INDEX "deposit_payments_depositId_idx" ON "deposit_payments"("depositId");

-- CreateIndex
CREATE INDEX "deposit_payments_paymentMethodId_idx" ON "deposit_payments"("paymentMethodId");

-- CreateIndex
CREATE INDEX "appointment_status_histories_appointmentId_idx" ON "appointment_status_histories"("appointmentId");

-- CreateIndex
CREATE UNIQUE INDEX "cash_accounts_code_key" ON "cash_accounts"("code");

-- CreateIndex
CREATE UNIQUE INDEX "cash_accounts_accurateAccountId_key" ON "cash_accounts"("accurateAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "payment_methods_code_key" ON "payment_methods"("code");

-- CreateIndex
CREATE INDEX "payment_methods_cashAccountId_idx" ON "payment_methods"("cashAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_accurateInvoiceId_key" ON "invoices"("accurateInvoiceId");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_invoiceNo_key" ON "invoices"("invoiceNo");

-- CreateIndex
CREATE INDEX "invoices_customerId_idx" ON "invoices"("customerId");

-- CreateIndex
CREATE INDEX "invoices_branchId_idx" ON "invoices"("branchId");

-- CreateIndex
CREATE INDEX "invoices_appointmentId_idx" ON "invoices"("appointmentId");

-- CreateIndex
CREATE INDEX "invoices_createdByEmployeeId_idx" ON "invoices"("createdByEmployeeId");

-- CreateIndex
CREATE INDEX "invoices_membershipId_idx" ON "invoices"("membershipId");

-- CreateIndex
CREATE INDEX "invoice_items_invoiceId_idx" ON "invoice_items"("invoiceId");

-- CreateIndex
CREATE INDEX "invoice_items_itemId_idx" ON "invoice_items"("itemId");

-- CreateIndex
CREATE INDEX "invoice_items_unitId_idx" ON "invoice_items"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "payments_paymentNo_key" ON "payments"("paymentNo");

-- CreateIndex
CREATE UNIQUE INDEX "payments_accurateReceiptId_key" ON "payments"("accurateReceiptId");

-- CreateIndex
CREATE INDEX "payments_invoiceId_idx" ON "payments"("invoiceId");

-- CreateIndex
CREATE INDEX "payments_paymentMethodId_idx" ON "payments"("paymentMethodId");

-- CreateIndex
CREATE INDEX "payments_branchId_idx" ON "payments"("branchId");

-- CreateIndex
CREATE INDEX "payments_createdByEmployeeId_idx" ON "payments"("createdByEmployeeId");

-- CreateIndex
CREATE INDEX "invoice_deposits_invoiceId_idx" ON "invoice_deposits"("invoiceId");

-- CreateIndex
CREATE INDEX "invoice_deposits_depositId_idx" ON "invoice_deposits"("depositId");

-- CreateIndex
CREATE UNIQUE INDEX "invoice_deposits_invoiceId_depositId_key" ON "invoice_deposits"("invoiceId", "depositId");

-- CreateIndex
CREATE INDEX "invoice_status_histories_invoiceId_idx" ON "invoice_status_histories"("invoiceId");

-- CreateIndex
CREATE INDEX "treatment_assignments_treatmentItemId_idx" ON "treatment_assignments"("treatmentItemId");

-- CreateIndex
CREATE INDEX "treatment_assignments_employeeId_idx" ON "treatment_assignments"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "commission_categories_code_key" ON "commission_categories"("code");

-- CreateIndex
CREATE INDEX "commission_jobs_commissionCategoryId_idx" ON "commission_jobs"("commissionCategoryId");

-- CreateIndex
CREATE UNIQUE INDEX "commission_jobs_commissionCategoryId_jobKey_key" ON "commission_jobs"("commissionCategoryId", "jobKey");

-- CreateIndex
CREATE INDEX "commission_job_rate_tiers_commission_job_id_idx" ON "commission_job_rate_tiers"("commission_job_id");

-- CreateIndex
CREATE INDEX "commission_rules_employeeId_idx" ON "commission_rules"("employeeId");

-- CreateIndex
CREATE INDEX "commission_rules_commissionCategoryId_idx" ON "commission_rules"("commissionCategoryId");

-- CreateIndex
CREATE INDEX "commission_rules_commissionJobId_idx" ON "commission_rules"("commissionJobId");

-- CreateIndex
CREATE UNIQUE INDEX "commission_rules_employeeId_commissionCategoryId_slotKey_co_key" ON "commission_rules"("employeeId", "commissionCategoryId", "slotKey", "commissionJobId", "coloristCondition", "effectiveDate");

-- CreateIndex
CREATE INDEX "commissions_invoiceId_idx" ON "commissions"("invoiceId");

-- CreateIndex
CREATE INDEX "commissions_employeeId_idx" ON "commissions"("employeeId");

-- CreateIndex
CREATE INDEX "commissions_status_idx" ON "commissions"("status");

-- CreateIndex
CREATE INDEX "commissions_commissionRuleId_idx" ON "commissions"("commissionRuleId");

-- CreateIndex
CREATE INDEX "commissions_payrollId_idx" ON "commissions"("payrollId");

-- CreateIndex
CREATE UNIQUE INDEX "commissions_treatmentAssignmentId_key" ON "commissions"("treatmentAssignmentId");

-- CreateIndex
CREATE UNIQUE INDEX "commissions_treatmentJobAssignmentId_key" ON "commissions"("treatmentJobAssignmentId");

-- CreateIndex
CREATE INDEX "overtime_charges_invoiceId_idx" ON "overtime_charges"("invoiceId");

-- CreateIndex
CREATE INDEX "overtime_charge_employees_overtimeChargeId_idx" ON "overtime_charge_employees"("overtimeChargeId");

-- CreateIndex
CREATE INDEX "overtime_charge_employees_employeeId_idx" ON "overtime_charge_employees"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "attendances_staffScheduleId_key" ON "attendances"("staffScheduleId");

-- CreateIndex
CREATE INDEX "attendances_employeeId_idx" ON "attendances"("employeeId");

-- CreateIndex
CREATE INDEX "attendances_branchId_workDate_idx" ON "attendances"("branchId", "workDate");

-- CreateIndex
CREATE INDEX "attendances_workDate_idx" ON "attendances"("workDate");

-- CreateIndex
CREATE INDEX "attendance_correction_requests_employeeId_idx" ON "attendance_correction_requests"("employeeId");

-- CreateIndex
CREATE INDEX "attendance_correction_requests_staffScheduleId_idx" ON "attendance_correction_requests"("staffScheduleId");

-- CreateIndex
CREATE INDEX "attendance_correction_requests_status_idx" ON "attendance_correction_requests"("status");

-- CreateIndex
CREATE INDEX "employee_schedules_employeeId_idx" ON "employee_schedules"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "employee_schedules_employeeId_scheduleDate_key" ON "employee_schedules"("employeeId", "scheduleDate");

-- CreateIndex
CREATE INDEX "leaves_employeeId_idx" ON "leaves"("employeeId");

-- CreateIndex
CREATE INDEX "leaves_leaveTypeId_idx" ON "leaves"("leaveTypeId");

-- CreateIndex
CREATE INDEX "leaves_status_idx" ON "leaves"("status");

-- CreateIndex
CREATE UNIQUE INDEX "leave_types_code_key" ON "leave_types"("code");

-- CreateIndex
CREATE INDEX "leave_quotas_employeeId_idx" ON "leave_quotas"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "leave_quotas_employeeId_leaveTypeId_year_key" ON "leave_quotas"("employeeId", "leaveTypeId", "year");

-- CreateIndex
CREATE INDEX "treatment_sessions_appointmentId_idx" ON "treatment_sessions"("appointmentId");

-- CreateIndex
CREATE INDEX "treatment_sessions_customerId_idx" ON "treatment_sessions"("customerId");

-- CreateIndex
CREATE INDEX "treatment_items_treatmentSessionId_idx" ON "treatment_items"("treatmentSessionId");

-- CreateIndex
CREATE INDEX "treatment_items_itemId_idx" ON "treatment_items"("itemId");

-- CreateIndex
CREATE INDEX "treatment_items_unitId_idx" ON "treatment_items"("unitId");

-- CreateIndex
CREATE INDEX "treatment_job_assignments_treatmentItemId_idx" ON "treatment_job_assignments"("treatmentItemId");

-- CreateIndex
CREATE INDEX "treatment_job_assignments_commissionJobId_idx" ON "treatment_job_assignments"("commissionJobId");

-- CreateIndex
CREATE INDEX "treatment_job_assignments_employeeId_idx" ON "treatment_job_assignments"("employeeId");

-- CreateIndex
CREATE INDEX "treatment_media_treatmentSessionId_idx" ON "treatment_media"("treatmentSessionId");

-- CreateIndex
CREATE INDEX "customer_notes_customerId_idx" ON "customer_notes"("customerId");

-- CreateIndex
CREATE INDEX "audit_logs_module_idx" ON "audit_logs"("module");

-- CreateIndex
CREATE INDEX "audit_logs_recordId_idx" ON "audit_logs"("recordId");

-- CreateIndex
CREATE UNIQUE INDEX "settings_key_key" ON "settings"("key");

-- CreateIndex
CREATE INDEX "sync_queues_status_idx" ON "sync_queues"("status");

-- CreateIndex
CREATE INDEX "sync_queues_entityType_entityId_idx" ON "sync_queues"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "sync_queues_createdAt_idx" ON "sync_queues"("createdAt");

-- CreateIndex
CREATE INDEX "sync_logs_entityType_idx" ON "sync_logs"("entityType");

-- CreateIndex
CREATE INDEX "background_jobs_jobName_idx" ON "background_jobs"("jobName");

-- CreateIndex
CREATE INDEX "background_jobs_status_idx" ON "background_jobs"("status");

-- CreateIndex
CREATE INDEX "webhook_logs_source_idx" ON "webhook_logs"("source");

-- CreateIndex
CREATE INDEX "webhook_logs_event_idx" ON "webhook_logs"("event");

-- CreateIndex
CREATE INDEX "accurate_mappings_accurateId_idx" ON "accurate_mappings"("accurateId");

-- CreateIndex
CREATE UNIQUE INDEX "accurate_mappings_entityType_localId_key" ON "accurate_mappings"("entityType", "localId");

-- CreateIndex
CREATE UNIQUE INDEX "shifts_code_key" ON "shifts"("code");

-- CreateIndex
CREATE INDEX "staff_schedules_branchId_workDate_idx" ON "staff_schedules"("branchId", "workDate");

-- CreateIndex
CREATE UNIQUE INDEX "staff_schedules_employeeId_branchId_workDate_key" ON "staff_schedules"("employeeId", "branchId", "workDate");

-- CreateIndex
CREATE INDEX "permission_requests_employeeId_idx" ON "permission_requests"("employeeId");

-- CreateIndex
CREATE INDEX "permission_requests_branchId_date_idx" ON "permission_requests"("branchId", "date");

-- CreateIndex
CREATE INDEX "permission_requests_status_idx" ON "permission_requests"("status");

-- CreateIndex
CREATE INDEX "sick_leaves_employeeId_idx" ON "sick_leaves"("employeeId");

-- CreateIndex
CREATE INDEX "sick_leaves_branchId_startDate_idx" ON "sick_leaves"("branchId", "startDate");

-- CreateIndex
CREATE INDEX "sick_leaves_status_idx" ON "sick_leaves"("status");

-- CreateIndex
CREATE INDEX "employee_salary_settings_employeeId_idx" ON "employee_salary_settings"("employeeId");

-- CreateIndex
CREATE INDEX "employee_salary_settings_effectiveDate_idx" ON "employee_salary_settings"("effectiveDate");

-- CreateIndex
CREATE INDEX "employee_omset_bonus_tiers_employeeId_idx" ON "employee_omset_bonus_tiers"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "loans_loanNo_key" ON "loans"("loanNo");

-- CreateIndex
CREATE INDEX "loans_employeeId_idx" ON "loans"("employeeId");

-- CreateIndex
CREATE INDEX "loans_branchId_idx" ON "loans"("branchId");

-- CreateIndex
CREATE INDEX "loans_status_idx" ON "loans"("status");

-- CreateIndex
CREATE INDEX "loan_repayments_loanId_idx" ON "loan_repayments"("loanId");

-- CreateIndex
CREATE INDEX "loan_repayments_payrollId_idx" ON "loan_repayments"("payrollId");

-- CreateIndex
CREATE INDEX "payrolls_employeeId_idx" ON "payrolls"("employeeId");

-- CreateIndex
CREATE INDEX "payrolls_branchId_idx" ON "payrolls"("branchId");

-- CreateIndex
CREATE INDEX "payrolls_status_idx" ON "payrolls"("status");

-- CreateIndex
CREATE INDEX "payrolls_employeeId_taxPeriod_idx" ON "payrolls"("employeeId", "taxPeriod");

-- CreateIndex
CREATE UNIQUE INDEX "payrolls_employeeId_periodStart_key" ON "payrolls"("employeeId", "periodStart");

-- CreateIndex
CREATE UNIQUE INDEX "tax_settings_year_key" ON "tax_settings"("year");

-- CreateIndex
CREATE INDEX "payroll_items_payrollId_idx" ON "payroll_items"("payrollId");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_item_overrides_payrollId_category_key" ON "payroll_item_overrides"("payrollId", "category");

-- CreateIndex
CREATE INDEX "payroll_prior_incomes_taxPeriod_idx" ON "payroll_prior_incomes"("taxPeriod");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_prior_incomes_employeeId_taxPeriod_key" ON "payroll_prior_incomes"("employeeId", "taxPeriod");

-- CreateIndex
CREATE INDEX "holidays_year_idx" ON "holidays"("year");

-- CreateIndex
CREATE UNIQUE INDEX "holidays_date_key" ON "holidays"("date");

-- CreateIndex
CREATE UNIQUE INDEX "client_consultation_notes_invoiceId_key" ON "client_consultation_notes"("invoiceId");

-- CreateIndex
CREATE INDEX "client_consultation_notes_customerId_idx" ON "client_consultation_notes"("customerId");

-- CreateIndex
CREATE INDEX "client_consultation_notes_branchId_idx" ON "client_consultation_notes"("branchId");

-- CreateIndex
CREATE INDEX "client_consultation_notes_filledByEmployeeId_idx" ON "client_consultation_notes"("filledByEmployeeId");

-- CreateIndex
CREATE UNIQUE INDEX "gl_accounts_accurateGlAccountId_key" ON "gl_accounts"("accurateGlAccountId");

-- CreateIndex
CREATE INDEX "gl_accounts_number_idx" ON "gl_accounts"("number");

-- CreateIndex
CREATE INDEX "gl_accounts_name_idx" ON "gl_accounts"("name");

-- CreateIndex
CREATE INDEX "gl_accounts_category_idx" ON "gl_accounts"("category");

-- CreateIndex
CREATE INDEX "gl_accounts_usage_idx" ON "gl_accounts"("usage");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_gl_accounts_category_key" ON "payroll_gl_accounts"("category");

-- CreateIndex
CREATE INDEX "payroll_gl_accounts_glAccountId_idx" ON "payroll_gl_accounts"("glAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "suppliers_accurateVendorId_key" ON "suppliers"("accurateVendorId");

-- CreateIndex
CREATE INDEX "suppliers_name_idx" ON "suppliers"("name");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_invoices_invoiceNo_key" ON "purchase_invoices"("invoiceNo");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_invoices_accuratePurchaseInvoiceId_key" ON "purchase_invoices"("accuratePurchaseInvoiceId");

-- CreateIndex
CREATE INDEX "purchase_invoices_supplierId_idx" ON "purchase_invoices"("supplierId");

-- CreateIndex
CREATE INDEX "purchase_invoices_warehouseId_idx" ON "purchase_invoices"("warehouseId");

-- CreateIndex
CREATE INDEX "purchase_invoices_status_idx" ON "purchase_invoices"("status");

-- CreateIndex
CREATE INDEX "purchase_invoices_invoiceDate_idx" ON "purchase_invoices"("invoiceDate");

-- CreateIndex
CREATE INDEX "purchase_invoices_createdByEmployeeId_idx" ON "purchase_invoices"("createdByEmployeeId");

-- CreateIndex
CREATE INDEX "purchase_invoice_items_purchaseInvoiceId_idx" ON "purchase_invoice_items"("purchaseInvoiceId");

-- CreateIndex
CREATE INDEX "purchase_invoice_items_itemId_idx" ON "purchase_invoice_items"("itemId");

-- CreateIndex
CREATE INDEX "purchase_invoice_items_unitId_idx" ON "purchase_invoice_items"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_returns_returnNo_key" ON "purchase_returns"("returnNo");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_returns_accuratePurchaseReturnId_key" ON "purchase_returns"("accuratePurchaseReturnId");

-- CreateIndex
CREATE INDEX "purchase_returns_purchaseInvoiceId_idx" ON "purchase_returns"("purchaseInvoiceId");

-- CreateIndex
CREATE INDEX "purchase_returns_status_idx" ON "purchase_returns"("status");

-- CreateIndex
CREATE INDEX "purchase_returns_returnDate_idx" ON "purchase_returns"("returnDate");

-- CreateIndex
CREATE UNIQUE INDEX "purchase_return_items_inventoryMovementId_key" ON "purchase_return_items"("inventoryMovementId");

-- CreateIndex
CREATE INDEX "purchase_return_items_purchaseReturnId_idx" ON "purchase_return_items"("purchaseReturnId");

-- CreateIndex
CREATE INDEX "purchase_return_items_itemId_idx" ON "purchase_return_items"("itemId");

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

-- CreateIndex
CREATE UNIQUE INDEX "complaints_complaintNo_key" ON "complaints"("complaintNo");

-- CreateIndex
CREATE INDEX "complaints_branchId_idx" ON "complaints"("branchId");

-- CreateIndex
CREATE INDEX "complaints_appointmentId_idx" ON "complaints"("appointmentId");

-- CreateIndex
CREATE INDEX "complaints_invoiceId_idx" ON "complaints"("invoiceId");

-- CreateIndex
CREATE INDEX "complaints_employeeId_idx" ON "complaints"("employeeId");

-- CreateIndex
CREATE INDEX "complaints_status_idx" ON "complaints"("status");

-- CreateIndex
CREATE UNIQUE INDEX "production_orders_productionNo_key" ON "production_orders"("productionNo");

-- CreateIndex
CREATE INDEX "production_orders_branchId_idx" ON "production_orders"("branchId");

-- CreateIndex
CREATE INDEX "production_orders_warehouseId_idx" ON "production_orders"("warehouseId");

-- CreateIndex
CREATE INDEX "production_orders_status_idx" ON "production_orders"("status");

-- CreateIndex
CREATE INDEX "production_orders_productionDate_idx" ON "production_orders"("productionDate");

-- CreateIndex
CREATE INDEX "production_orders_createdByEmployeeId_idx" ON "production_orders"("createdByEmployeeId");

-- CreateIndex
CREATE UNIQUE INDEX "production_items_inventoryMovementId_key" ON "production_items"("inventoryMovementId");

-- CreateIndex
CREATE INDEX "production_items_productionOrderId_idx" ON "production_items"("productionOrderId");

-- CreateIndex
CREATE INDEX "production_items_itemId_idx" ON "production_items"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "production_materials_inventoryMovementId_key" ON "production_materials"("inventoryMovementId");

-- CreateIndex
CREATE INDEX "production_materials_productionOrderId_idx" ON "production_materials"("productionOrderId");

-- CreateIndex
CREATE INDEX "production_materials_itemId_idx" ON "production_materials"("itemId");

-- CreateIndex
CREATE INDEX "production_materials_warehouseId_idx" ON "production_materials"("warehouseId");

-- CreateIndex
CREATE INDEX "production_employees_productionOrderId_idx" ON "production_employees"("productionOrderId");

-- CreateIndex
CREATE INDEX "production_employees_employeeId_idx" ON "production_employees"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "production_employees_productionOrderId_employeeId_key" ON "production_employees"("productionOrderId", "employeeId");

-- CreateIndex
CREATE INDEX "production_qc_productionOrderId_idx" ON "production_qc"("productionOrderId");

-- CreateIndex
CREATE INDEX "production_qc_qcEmployeeId_idx" ON "production_qc"("qcEmployeeId");

-- CreateIndex
CREATE INDEX "production_qc_status_idx" ON "production_qc"("status");

-- CreateIndex
CREATE INDEX "production_timelines_productionOrderId_idx" ON "production_timelines"("productionOrderId");

-- CreateIndex
CREATE INDEX "production_timelines_timelineType_idx" ON "production_timelines"("timelineType");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_userRoleId_fkey" FOREIGN KEY ("userRoleId") REFERENCES "user_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "employee_roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_homeBranchId_fkey" FOREIGN KEY ("homeBranchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_divisionId_fkey" FOREIGN KEY ("divisionId") REFERENCES "divisions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_branch_histories" ADD CONSTRAINT "employee_branch_histories_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_branch_histories" ADD CONSTRAINT "employee_branch_histories_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_branches" ADD CONSTRAINT "employee_branches_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_branches" ADD CONSTRAINT "employee_branches_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_discount_categories" ADD CONSTRAINT "membership_discount_categories_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_discount_categories" ADD CONSTRAINT "membership_discount_categories_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "item_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_memberships" ADD CONSTRAINT "customer_memberships_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_memberships" ADD CONSTRAINT "customer_memberships_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_histories" ADD CONSTRAINT "membership_histories_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_histories" ADD CONSTRAINT "membership_histories_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_categories" ADD CONSTRAINT "item_categories_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "item_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "item_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_defaultUnitId_fkey" FOREIGN KEY ("defaultUnitId") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_purchaseUnitId_fkey" FOREIGN KEY ("purchaseUnitId") REFERENCES "units"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "items" ADD CONSTRAINT "items_commissionCategoryId_fkey" FOREIGN KEY ("commissionCategoryId") REFERENCES "commission_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_units" ADD CONSTRAINT "item_units_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_units" ADD CONSTRAINT "item_units_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_prices" ADD CONSTRAINT "item_prices_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_prices" ADD CONSTRAINT "item_prices_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "item_prices" ADD CONSTRAINT "item_prices_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "warehouses" ADD CONSTRAINT "warehouses_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventories" ADD CONSTRAINT "inventories_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventories" ADD CONSTRAINT "inventories_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_inventoryId_fkey" FOREIGN KEY ("inventoryId") REFERENCES "inventories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_createdByEmployeeId_fkey" FOREIGN KEY ("createdByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_glAccountId_fkey" FOREIGN KEY ("glAccountId") REFERENCES "gl_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_movements" ADD CONSTRAINT "inventory_movements_purchaseInvoiceItemId_fkey" FOREIGN KEY ("purchaseInvoiceItemId") REFERENCES "purchase_invoice_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_periods" ADD CONSTRAINT "inventory_periods_closedByEmployeeId_fkey" FOREIGN KEY ("closedByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_sourceWarehouseId_fkey" FOREIGN KEY ("sourceWarehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfers" ADD CONSTRAINT "stock_transfers_destinationWarehouseId_fkey" FOREIGN KEY ("destinationWarehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_transferId_fkey" FOREIGN KEY ("transferId") REFERENCES "stock_transfers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transfer_items" ADD CONSTRAINT "stock_transfer_items_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_opnames" ADD CONSTRAINT "stock_opnames_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_opnames" ADD CONSTRAINT "stock_opnames_createdByEmployeeId_fkey" FOREIGN KEY ("createdByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_opnames" ADD CONSTRAINT "stock_opnames_postedByEmployeeId_fkey" FOREIGN KEY ("postedByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_opname_items" ADD CONSTRAINT "stock_opname_items_stockOpnameId_fkey" FOREIGN KEY ("stockOpnameId") REFERENCES "stock_opnames"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_opname_items" ADD CONSTRAINT "stock_opname_items_inventoryId_fkey" FOREIGN KEY ("inventoryId") REFERENCES "inventories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_opname_items" ADD CONSTRAINT "stock_opname_items_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_materials" ADD CONSTRAINT "service_materials_serviceItemId_fkey" FOREIGN KEY ("serviceItemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_materials" ADD CONSTRAINT "service_materials_materialItemId_fkey" FOREIGN KEY ("materialItemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_materials" ADD CONSTRAINT "service_materials_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_usages" ADD CONSTRAINT "material_usages_treatmentItemId_fkey" FOREIGN KEY ("treatmentItemId") REFERENCES "treatment_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_usage_items" ADD CONSTRAINT "material_usage_items_materialUsageId_fkey" FOREIGN KEY ("materialUsageId") REFERENCES "material_usages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_usage_items" ADD CONSTRAINT "material_usage_items_materialItemId_fkey" FOREIGN KEY ("materialItemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_usage_items" ADD CONSTRAINT "material_usage_items_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "material_usage_items" ADD CONSTRAINT "material_usage_items_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_createdByEmployeeId_fkey" FOREIGN KEY ("createdByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_reschedule_histories" ADD CONSTRAINT "appointment_reschedule_histories_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_photos" ADD CONSTRAINT "appointment_photos_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_services" ADD CONSTRAINT "appointment_services_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_services" ADD CONSTRAINT "appointment_services_serviceItemId_fkey" FOREIGN KEY ("serviceItemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_staffs" ADD CONSTRAINT "appointment_staffs_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_staffs" ADD CONSTRAINT "appointment_staffs_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_createdByEmployeeId_fkey" FOREIGN KEY ("createdByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposits" ADD CONSTRAINT "deposits_refundPaymentMethodId_fkey" FOREIGN KEY ("refundPaymentMethodId") REFERENCES "payment_methods"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_payments" ADD CONSTRAINT "deposit_payments_depositId_fkey" FOREIGN KEY ("depositId") REFERENCES "deposits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_payments" ADD CONSTRAINT "deposit_payments_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_status_histories" ADD CONSTRAINT "appointment_status_histories_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_methods" ADD CONSTRAINT "payment_methods_cashAccountId_fkey" FOREIGN KEY ("cashAccountId") REFERENCES "cash_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_membershipId_fkey" FOREIGN KEY ("membershipId") REFERENCES "memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_createdByEmployeeId_fkey" FOREIGN KEY ("createdByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_paymentMethodId_fkey" FOREIGN KEY ("paymentMethodId") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_createdByEmployeeId_fkey" FOREIGN KEY ("createdByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_deposits" ADD CONSTRAINT "invoice_deposits_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_deposits" ADD CONSTRAINT "invoice_deposits_depositId_fkey" FOREIGN KEY ("depositId") REFERENCES "deposits"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invoice_status_histories" ADD CONSTRAINT "invoice_status_histories_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_assignments" ADD CONSTRAINT "treatment_assignments_treatmentItemId_fkey" FOREIGN KEY ("treatmentItemId") REFERENCES "treatment_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_assignments" ADD CONSTRAINT "treatment_assignments_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_jobs" ADD CONSTRAINT "commission_jobs_commissionCategoryId_fkey" FOREIGN KEY ("commissionCategoryId") REFERENCES "commission_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_jobs" ADD CONSTRAINT "commission_jobs_deducts_from_job_id_fkey" FOREIGN KEY ("deducts_from_job_id") REFERENCES "commission_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_job_rate_tiers" ADD CONSTRAINT "commission_job_rate_tiers_commission_job_id_fkey" FOREIGN KEY ("commission_job_id") REFERENCES "commission_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_commissionCategoryId_fkey" FOREIGN KEY ("commissionCategoryId") REFERENCES "commission_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_rules" ADD CONSTRAINT "commission_rules_commissionJobId_fkey" FOREIGN KEY ("commissionJobId") REFERENCES "commission_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_invoiceItemId_fkey" FOREIGN KEY ("invoiceItemId") REFERENCES "invoice_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_treatmentAssignmentId_fkey" FOREIGN KEY ("treatmentAssignmentId") REFERENCES "treatment_assignments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_treatmentJobAssignmentId_fkey" FOREIGN KEY ("treatmentJobAssignmentId") REFERENCES "treatment_job_assignments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_serviceItemId_fkey" FOREIGN KEY ("serviceItemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_commissionRuleId_fkey" FOREIGN KEY ("commissionRuleId") REFERENCES "commission_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commissions" ADD CONSTRAINT "commissions_payrollId_fkey" FOREIGN KEY ("payrollId") REFERENCES "payrolls"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overtime_charges" ADD CONSTRAINT "overtime_charges_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overtime_charge_employees" ADD CONSTRAINT "overtime_charge_employees_overtimeChargeId_fkey" FOREIGN KEY ("overtimeChargeId") REFERENCES "overtime_charges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "overtime_charge_employees" ADD CONSTRAINT "overtime_charge_employees_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_staffScheduleId_fkey" FOREIGN KEY ("staffScheduleId") REFERENCES "staff_schedules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_staffScheduleId_fkey" FOREIGN KEY ("staffScheduleId") REFERENCES "staff_schedules"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "attendances"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_correction_requests" ADD CONSTRAINT "attendance_correction_requests_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_schedules" ADD CONSTRAINT "employee_schedules_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leaves" ADD CONSTRAINT "leaves_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leaves" ADD CONSTRAINT "leaves_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "leave_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_quotas" ADD CONSTRAINT "leave_quotas_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leave_quotas" ADD CONSTRAINT "leave_quotas_leaveTypeId_fkey" FOREIGN KEY ("leaveTypeId") REFERENCES "leave_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_sessions" ADD CONSTRAINT "treatment_sessions_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_sessions" ADD CONSTRAINT "treatment_sessions_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_sessions" ADD CONSTRAINT "treatment_sessions_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_sessions" ADD CONSTRAINT "treatment_sessions_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_items" ADD CONSTRAINT "treatment_items_treatmentSessionId_fkey" FOREIGN KEY ("treatmentSessionId") REFERENCES "treatment_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_items" ADD CONSTRAINT "treatment_items_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_items" ADD CONSTRAINT "treatment_items_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_job_assignments" ADD CONSTRAINT "treatment_job_assignments_treatmentItemId_fkey" FOREIGN KEY ("treatmentItemId") REFERENCES "treatment_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_job_assignments" ADD CONSTRAINT "treatment_job_assignments_commissionJobId_fkey" FOREIGN KEY ("commissionJobId") REFERENCES "commission_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_job_assignments" ADD CONSTRAINT "treatment_job_assignments_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "treatment_media" ADD CONSTRAINT "treatment_media_treatmentSessionId_fkey" FOREIGN KEY ("treatmentSessionId") REFERENCES "treatment_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_notes" ADD CONSTRAINT "customer_notes_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_schedules" ADD CONSTRAINT "staff_schedules_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_schedules" ADD CONSTRAINT "staff_schedules_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_schedules" ADD CONSTRAINT "staff_schedules_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "shifts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permission_requests" ADD CONSTRAINT "permission_requests_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permission_requests" ADD CONSTRAINT "permission_requests_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "permission_requests" ADD CONSTRAINT "permission_requests_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sick_leaves" ADD CONSTRAINT "sick_leaves_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sick_leaves" ADD CONSTRAINT "sick_leaves_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sick_leaves" ADD CONSTRAINT "sick_leaves_reviewedBy_fkey" FOREIGN KEY ("reviewedBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_salary_settings" ADD CONSTRAINT "employee_salary_settings_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_omset_bonus_tiers" ADD CONSTRAINT "employee_omset_bonus_tiers_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loans" ADD CONSTRAINT "loans_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loans" ADD CONSTRAINT "loans_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_repayments" ADD CONSTRAINT "loan_repayments_loanId_fkey" FOREIGN KEY ("loanId") REFERENCES "loans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_repayments" ADD CONSTRAINT "loan_repayments_payrollId_fkey" FOREIGN KEY ("payrollId") REFERENCES "payrolls"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payrolls" ADD CONSTRAINT "payrolls_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payrolls" ADD CONSTRAINT "payrolls_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_payrollId_fkey" FOREIGN KEY ("payrollId") REFERENCES "payrolls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_items" ADD CONSTRAINT "payroll_items_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_item_overrides" ADD CONSTRAINT "payroll_item_overrides_payrollId_fkey" FOREIGN KEY ("payrollId") REFERENCES "payrolls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_item_overrides" ADD CONSTRAINT "payroll_item_overrides_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_prior_incomes" ADD CONSTRAINT "payroll_prior_incomes_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_prior_incomes" ADD CONSTRAINT "payroll_prior_incomes_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_consultation_notes" ADD CONSTRAINT "client_consultation_notes_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_consultation_notes" ADD CONSTRAINT "client_consultation_notes_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_consultation_notes" ADD CONSTRAINT "client_consultation_notes_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "client_consultation_notes" ADD CONSTRAINT "client_consultation_notes_filledByEmployeeId_fkey" FOREIGN KEY ("filledByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_gl_accounts" ADD CONSTRAINT "payroll_gl_accounts_glAccountId_fkey" FOREIGN KEY ("glAccountId") REFERENCES "gl_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_invoices" ADD CONSTRAINT "purchase_invoices_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_invoices" ADD CONSTRAINT "purchase_invoices_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_invoices" ADD CONSTRAINT "purchase_invoices_createdByEmployeeId_fkey" FOREIGN KEY ("createdByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_invoice_items" ADD CONSTRAINT "purchase_invoice_items_purchaseInvoiceId_fkey" FOREIGN KEY ("purchaseInvoiceId") REFERENCES "purchase_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_invoice_items" ADD CONSTRAINT "purchase_invoice_items_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_invoice_items" ADD CONSTRAINT "purchase_invoice_items_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_purchaseInvoiceId_fkey" FOREIGN KEY ("purchaseInvoiceId") REFERENCES "purchase_invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_returns" ADD CONSTRAINT "purchase_returns_createdByEmployeeId_fkey" FOREIGN KEY ("createdByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_return_items" ADD CONSTRAINT "purchase_return_items_purchaseReturnId_fkey" FOREIGN KEY ("purchaseReturnId") REFERENCES "purchase_returns"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_return_items" ADD CONSTRAINT "purchase_return_items_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_return_items" ADD CONSTRAINT "purchase_return_items_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_return_items" ADD CONSTRAINT "purchase_return_items_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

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

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "appointments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_orders" ADD CONSTRAINT "production_orders_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_orders" ADD CONSTRAINT "production_orders_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_orders" ADD CONSTRAINT "production_orders_createdByEmployeeId_fkey" FOREIGN KEY ("createdByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_items" ADD CONSTRAINT "production_items_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "production_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_items" ADD CONSTRAINT "production_items_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_items" ADD CONSTRAINT "production_items_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_items" ADD CONSTRAINT "production_items_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_materials" ADD CONSTRAINT "production_materials_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "production_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_materials" ADD CONSTRAINT "production_materials_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_materials" ADD CONSTRAINT "production_materials_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "warehouses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_materials" ADD CONSTRAINT "production_materials_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_materials" ADD CONSTRAINT "production_materials_inventoryMovementId_fkey" FOREIGN KEY ("inventoryMovementId") REFERENCES "inventory_movements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_employees" ADD CONSTRAINT "production_employees_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "production_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_employees" ADD CONSTRAINT "production_employees_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_qc" ADD CONSTRAINT "production_qc_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "production_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_qc" ADD CONSTRAINT "production_qc_qcEmployeeId_fkey" FOREIGN KEY ("qcEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_timelines" ADD CONSTRAINT "production_timelines_productionOrderId_fkey" FOREIGN KEY ("productionOrderId") REFERENCES "production_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_timelines" ADD CONSTRAINT "production_timelines_createdByEmployeeId_fkey" FOREIGN KEY ("createdByEmployeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ═════════════════════════════════════════════════════════════════════════════
-- DATA SISTEM BAWAAN — sama dengan hasil migration lama di database kosong.
-- Shift & divisi contoh TIDAK ikut: di server pengaturan mulai kosong (keputusan production no. 12).
-- Data uji / pengisian ulang data lama (UPDATE, INSERT … SELECT) tidak berlaku di database kosong.
-- ═════════════════════════════════════════════════════════════════════════════

-- Jabatan OWNER: dipakai data karyawan akun Super Admin pertama (prisma/seed.js).
-- Asal: 20260606_user_identity_cleanup
INSERT INTO "employee_roles" (id, code, name, "isActive", "createdAt", "updatedAt")
VALUES (gen_random_uuid()::text, 'OWNER', 'Owner', true, NOW(), NOW())
ON CONFLICT (code) DO NOTHING;

-- Kode item penentu pendapatan bersih Dashboard Keuangan (FIN-039). Kode dari Accurate lama:
-- cek ulang setelah pindah ke Accurate baru. Asal: 20261014_finance_dashboard
INSERT INTO "settings" ("id", "key", "value", "description", "createdAt", "updatedAt") VALUES
  (gen_random_uuid()::text, 'finance_ongkos_pp_item_codes',      '["101313"]', 'Kode item Ongkos PP — dikeluarkan penuh dari pendapatan bersih', NOW(), NOW()),
  (gen_random_uuid()::text, 'finance_charge_lembur_item_codes',  '["101271"]', 'Kode item Charge Lembur — 50% bagian tim dikeluarkan dari pendapatan bersih', NOW(), NOW()),
  (gen_random_uuid()::text, 'finance_home_service_item_codes',   '["101312"]', 'Kode item Service Charge Home Service — komisi tim HS dikeluarkan dari pendapatan bersih', NOW(), NOW())
ON CONFLICT ("key") DO NOTHING;

-- Batas upah iuran JKP (PAY-039). Asal: 20261111_bpjs_jkp
INSERT INTO "settings" ("id", "key", "value", "description", "createdAt", "updatedAt")
VALUES (gen_random_uuid()::text, 'bpjs_jkp_wage_cap', '5000000',
        'Batas upah iuran JKP (Rp). Upah di atas batas: bagian JKP sisanya ikut JKK (PAY-039)',
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

-- Tarif PPh 21 sejak tahun pajak 2024 (PP 58/2023, PMK 168/2023). Asal: 20261106_pph21_setup,
-- sudah termasuk koreksi 20261107_fix_ter_c_row30 (TER C baris 30 = 95.600.000).
INSERT INTO "tax_settings" (
  "id", "year", "ptkpSelf", "ptkpMarried", "ptkpDependent", "maxDependents",
  "positionCostPercent", "positionCostMonthlyMax",
  "pasal17Brackets", "terA", "terB", "terC", "updatedAt"
) VALUES (
  'a1f2c3d4-0000-4000-8000-000000002024', 2024, 54000000, 4500000, 4500000, 3,
  5, 500000,
  '[{"upTo":60000000,"rate":5},{"upTo":250000000,"rate":15},{"upTo":500000000,"rate":25},{"upTo":5000000000,"rate":30},{"upTo":null,"rate":35}]',
  '[{"upTo":5400000,"rate":0},{"upTo":5650000,"rate":0.25},{"upTo":5950000,"rate":0.5},{"upTo":6300000,"rate":0.75},{"upTo":6750000,"rate":1},{"upTo":7500000,"rate":1.25},{"upTo":8550000,"rate":1.5},{"upTo":9650000,"rate":1.75},{"upTo":10050000,"rate":2},{"upTo":10350000,"rate":2.25},{"upTo":10700000,"rate":2.5},{"upTo":11050000,"rate":3},{"upTo":11600000,"rate":3.5},{"upTo":12500000,"rate":4},{"upTo":13750000,"rate":5},{"upTo":15100000,"rate":6},{"upTo":16950000,"rate":7},{"upTo":19750000,"rate":8},{"upTo":24150000,"rate":9},{"upTo":26450000,"rate":10},{"upTo":28000000,"rate":11},{"upTo":30050000,"rate":12},{"upTo":32400000,"rate":13},{"upTo":35400000,"rate":14},{"upTo":39100000,"rate":15},{"upTo":43850000,"rate":16},{"upTo":47800000,"rate":17},{"upTo":51400000,"rate":18},{"upTo":56300000,"rate":19},{"upTo":62200000,"rate":20},{"upTo":68600000,"rate":21},{"upTo":77500000,"rate":22},{"upTo":89000000,"rate":23},{"upTo":103000000,"rate":24},{"upTo":125000000,"rate":25},{"upTo":157000000,"rate":26},{"upTo":206000000,"rate":27},{"upTo":337000000,"rate":28},{"upTo":454000000,"rate":29},{"upTo":550000000,"rate":30},{"upTo":695000000,"rate":31},{"upTo":910000000,"rate":32},{"upTo":1400000000,"rate":33},{"upTo":null,"rate":34}]',
  '[{"upTo":6200000,"rate":0},{"upTo":6500000,"rate":0.25},{"upTo":6850000,"rate":0.5},{"upTo":7300000,"rate":0.75},{"upTo":9200000,"rate":1},{"upTo":10750000,"rate":1.5},{"upTo":11250000,"rate":2},{"upTo":11600000,"rate":2.5},{"upTo":12600000,"rate":3},{"upTo":13600000,"rate":4},{"upTo":14950000,"rate":5},{"upTo":16400000,"rate":6},{"upTo":18450000,"rate":7},{"upTo":21850000,"rate":8},{"upTo":26000000,"rate":9},{"upTo":27700000,"rate":10},{"upTo":29350000,"rate":11},{"upTo":31450000,"rate":12},{"upTo":33950000,"rate":13},{"upTo":37100000,"rate":14},{"upTo":41100000,"rate":15},{"upTo":45800000,"rate":16},{"upTo":49500000,"rate":17},{"upTo":53800000,"rate":18},{"upTo":58500000,"rate":19},{"upTo":64000000,"rate":20},{"upTo":71000000,"rate":21},{"upTo":80000000,"rate":22},{"upTo":93000000,"rate":23},{"upTo":109000000,"rate":24},{"upTo":129000000,"rate":25},{"upTo":163000000,"rate":26},{"upTo":211000000,"rate":27},{"upTo":374000000,"rate":28},{"upTo":459000000,"rate":29},{"upTo":555000000,"rate":30},{"upTo":704000000,"rate":31},{"upTo":957000000,"rate":32},{"upTo":1405000000,"rate":33},{"upTo":null,"rate":34}]',
  '[{"upTo":6600000,"rate":0},{"upTo":6950000,"rate":0.25},{"upTo":7350000,"rate":0.5},{"upTo":7800000,"rate":0.75},{"upTo":8850000,"rate":1},{"upTo":9800000,"rate":1.25},{"upTo":10950000,"rate":1.5},{"upTo":11200000,"rate":1.75},{"upTo":12050000,"rate":2},{"upTo":12950000,"rate":3},{"upTo":14150000,"rate":4},{"upTo":15550000,"rate":5},{"upTo":17050000,"rate":6},{"upTo":19500000,"rate":7},{"upTo":22700000,"rate":8},{"upTo":26600000,"rate":9},{"upTo":28100000,"rate":10},{"upTo":30100000,"rate":11},{"upTo":32600000,"rate":12},{"upTo":35400000,"rate":13},{"upTo":38900000,"rate":14},{"upTo":43000000,"rate":15},{"upTo":47400000,"rate":16},{"upTo":51200000,"rate":17},{"upTo":55800000,"rate":18},{"upTo":60400000,"rate":19},{"upTo":66700000,"rate":20},{"upTo":74500000,"rate":21},{"upTo":83200000,"rate":22},{"upTo":95600000,"rate":23},{"upTo":110000000,"rate":24},{"upTo":134000000,"rate":25},{"upTo":169000000,"rate":26},{"upTo":221000000,"rate":27},{"upTo":390000000,"rate":28},{"upTo":463000000,"rate":29},{"upTo":561000000,"rate":30},{"upTo":709000000,"rate":31},{"upTo":965000000,"rate":32},{"upTo":1419000000,"rate":33},{"upTo":null,"rate":34}]',
  CURRENT_TIMESTAMP
);
