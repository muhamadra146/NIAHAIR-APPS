-- FIN-041: penanda deposit saldo awal yang ditarik dari Accurate (Faktur Uang Muka yang masih bersisa).
-- Deposit bertanda ini tidak dikirim ulang ke Accurate dan pembayarannya tidak bisa dihapus dari aplikasi.
-- Persetujuan owner 2026-12-04 (rencana production no. 13b). Hanya menambah kolom; data lama = false.

ALTER TABLE "deposits" ADD COLUMN "isOpeningBalance" BOOLEAN NOT NULL DEFAULT false;
