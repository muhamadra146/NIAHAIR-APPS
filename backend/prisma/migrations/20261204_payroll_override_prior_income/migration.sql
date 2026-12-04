-- Persetujuan owner 2026-12-04 ("SETUJU MIGRATION"), rencana production no. 24. Hanya membuat tabel baru.
-- PAY-040: payroll_item_overrides — angka komponen otomatis (yang bergantung absensi) yang dikoreksi Finance
--          pada slip Draft; tetap berlaku saat slip dihitung ulang.
-- PAY-041: payroll_prior_incomes — "Gaji Sebelum Aplikasi": ringkasan gaji yang dibayar di luar aplikasi
--          per masa pajak (baris A1) untuk PPh 21 masa terakhir & bukti potong A1.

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

-- CreateIndex
CREATE UNIQUE INDEX "payroll_item_overrides_payrollId_category_key" ON "payroll_item_overrides"("payrollId", "category");

-- CreateIndex
CREATE INDEX "payroll_prior_incomes_taxPeriod_idx" ON "payroll_prior_incomes"("taxPeriod");

-- CreateIndex
CREATE UNIQUE INDEX "payroll_prior_incomes_employeeId_taxPeriod_key" ON "payroll_prior_incomes"("employeeId", "taxPeriod");

-- AddForeignKey
ALTER TABLE "payroll_item_overrides" ADD CONSTRAINT "payroll_item_overrides_payrollId_fkey" FOREIGN KEY ("payrollId") REFERENCES "payrolls"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_item_overrides" ADD CONSTRAINT "payroll_item_overrides_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_prior_incomes" ADD CONSTRAINT "payroll_prior_incomes_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_prior_incomes" ADD CONSTRAINT "payroll_prior_incomes_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
