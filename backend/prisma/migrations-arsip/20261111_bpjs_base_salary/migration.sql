-- PAY-039: Dasar upah BPJS per karyawan + simpanan BPJS perusahaan di slip.
-- Hanya menambah kolom (boleh kosong); data lama tidak berubah.

-- Setting Gaji: kosong = iuran BPJS dari gaji pokok penuh (perilaku lama)
ALTER TABLE "employee_salary_settings" ADD COLUMN "bpjsBaseSalary" DECIMAL(18,2);

-- Slip: dasar & iuran BPJS perusahaan saat slip dihitung
ALTER TABLE "payrolls" ADD COLUMN "bpjsBase" DECIMAL(18,2);
ALTER TABLE "payrolls" ADD COLUMN "bpjsJhtEmployer" DECIMAL(18,2);
ALTER TABLE "payrolls" ADD COLUMN "bpjsJpEmployer" DECIMAL(18,2);
ALTER TABLE "payrolls" ADD COLUMN "bpjsKesehatanEmployer" DECIMAL(18,2);
ALTER TABLE "payrolls" ADD COLUMN "bpjsJkkEmployer" DECIMAL(18,2);
ALTER TABLE "payrolls" ADD COLUMN "bpjsJkmEmployer" DECIMAL(18,2);
