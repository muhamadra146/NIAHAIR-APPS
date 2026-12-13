-- Drop fitur Material Usage & Service BOM (service_materials) yang tidak terpakai (2026-12-13).
-- Tabel kosong saat di-drop; fitur sudah dihapus dari kode. Lihat commit cleanup terkait.

-- DropForeignKey
ALTER TABLE "material_usage_items" DROP CONSTRAINT "material_usage_items_inventoryMovementId_fkey";

-- DropForeignKey
ALTER TABLE "material_usage_items" DROP CONSTRAINT "material_usage_items_materialItemId_fkey";

-- DropForeignKey
ALTER TABLE "material_usage_items" DROP CONSTRAINT "material_usage_items_materialUsageId_fkey";

-- DropForeignKey
ALTER TABLE "material_usage_items" DROP CONSTRAINT "material_usage_items_unitId_fkey";

-- DropForeignKey
ALTER TABLE "material_usages" DROP CONSTRAINT "material_usages_treatmentItemId_fkey";

-- DropForeignKey
ALTER TABLE "service_materials" DROP CONSTRAINT "service_materials_materialItemId_fkey";

-- DropForeignKey
ALTER TABLE "service_materials" DROP CONSTRAINT "service_materials_serviceItemId_fkey";

-- DropForeignKey
ALTER TABLE "service_materials" DROP CONSTRAINT "service_materials_unitId_fkey";

-- DropTable
DROP TABLE "material_usage_items";

-- DropTable
DROP TABLE "material_usages";

-- DropTable
DROP TABLE "service_materials";
