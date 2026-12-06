-- PAY-039: JKP (Jaminan Kehilangan Pekerjaan) bagian pemberi kerja.
-- Hanya menambah kolom; slip & laporan lama tidak berubah.

-- Setting Gaji: persen JKP perusahaan (default 0 = tidak ikut JKP)
ALTER TABLE "employee_salary_settings" ADD COLUMN "bpjsJkpEmployerPercent" DECIMAL(5,2) NOT NULL DEFAULT 0;

-- Slip: iuran JKP perusahaan saat slip dihitung
ALTER TABLE "payrolls" ADD COLUMN "bpjsJkpEmployer" DECIMAL(18,2);

-- Batas upah JKP (Formulir 2a BPJS Ketenagakerjaan: JKP dari upah maks Rp5.000.000)
INSERT INTO "settings" ("id", "key", "value", "description", "createdAt", "updatedAt")
VALUES (gen_random_uuid()::text, 'bpjs_jkp_wage_cap', '5000000',
        'Batas upah iuran JKP (Rp). Upah di atas batas: bagian JKP sisanya ikut JKK (PAY-039)',
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
