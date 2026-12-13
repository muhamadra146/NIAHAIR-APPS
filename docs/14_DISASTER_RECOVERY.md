# Pemulihan Bencana (Disaster Recovery) — NIAHAIR ERP

- **Dokumen operasional no. 14** (rencana produksi no. 8).
- **Tanggal:** 2026-12-13
- **Untuk:** developer / operator saat data hilang, DB rusak, atau server hilang.

> Strategi backup → ADR-102 / keputusan no. 6. Deploy server pengganti → no. 10.

---

## 1. Strategi backup (ringkas)

- **Jadwal:** tiap hari **03.00 WIB** (cron `pnpm backup:db`).
- **Isi:** `pg_dump` format custom (terkompresi), **dikunci AES-256-GCM** dengan `BACKUP_ENCRYPTION_PASSWORD`.
- **Lokasi:** bucket R2 **terpisah** `niahair-backup` — folder `harian/` (simpan **30 hari**) + `bulanan/` (backup sukses pertama tiap bulan, simpan **12 bulan**). Penghapusan oleh lifecycle bucket.
- **Alert:** gagal di langkah mana pun → email ke `BACKUP_ALERT_EMAIL` (Super Admin), kode keluar 1.
- **RPO** (kehilangan data maksimum): ~24 jam (sejak backup harian terakhir).
- **RTO** (target waktu pulih): DB saja ~menit; server hilang total ~1–2 jam (pasang ulang per no. 10 + restore).

> **PENTING:** tanpa `BACKUP_ENCRYPTION_PASSWORD`, backup **tidak bisa dibuka**. Simpan salinannya **di luar server & laptop** (mis. brankas password owner). Ini titik gagal tunggal yang paling kritikal.

---

## 2. Perintah restore (`pnpm restore:db`)

```bash
cd backend

# Lihat backup yang tersedia (terbaru dulu); pilih yang lama dengan --kunci <key>
pnpm restore:db --daftar

# Uji pemulihan (TIDAK menyentuh DB utama): pulihkan backup terbaru ke DB sementara,
# cek isinya, lalu hapus DB sementara. Jalankan rutin (bulanan).
pnpm restore:db --uji

# Pulihkan ke database BARU (dibuat skrip; ditolak bila sudah ada) — untuk memeriksa data lama
pnpm restore:db --ke salon_erp_pulih [--kunci <key backup>]

# Timpa database UTAMA (server pengganti / pemulihan sungguhan). HENTIKAN backend dulu.
# Semua dalam satu transaksi: kalau gagal, DB utama tidak berubah.
sudo systemctl stop niahair
pnpm restore:db --ke salon_erp --timpa-database-utama [--kunci <key backup>]
sudo systemctl start niahair
```

Butuh `BACKUP_ENCRYPTION_PASSWORD` yang benar di `.env` (untuk membuka backup).

---

## 3. Skenario & langkah

### A. Data terhapus / rusak sebagian (bukan seluruh DB)
1. **Jangan** panik-hapus lebih jauh.
2. `pnpm restore:db --daftar` → cari backup sebelum kejadian (pakai `--kunci`).
3. Pulihkan ke **DB baru** (`--ke salon_erp_pulih`) → periksa data yang hilang.
4. Putuskan: ambil data tertentu secara manual, atau (bila perlu) timpa DB utama. Keputusan timpa = butuh persetujuan owner (semua perubahan sejak backup itu akan hilang).

### B. Database utama rusak total
1. `sudo systemctl stop niahair`.
2. `pnpm restore:db --ke salon_erp --timpa-database-utama` (backup terbaru).
3. `sudo systemctl start niahair` → verifikasi (no. 10 §8).

### C. Server hilang total (VPS mati/terhapus)
1. Siapkan VPS baru + pasang ulang per **no. 10 §2–§4** (sampai `.env` terisi; **lewati `pnpm seed`** — data datang dari backup).
2. `pnpm restore:db --ke salon_erp --timpa-database-utama` (atau `--ke <db baru>` lalu arahkan `DATABASE_URL`).
3. Pasang service + Nginx + HTTPS (no. 10 §7–§8), arahkan DNS ke IP baru.
4. Verifikasi (no. 10 §8). File (R2) tidak perlu dipulihkan — tetap di R2.

### D. Bucket file R2 bermasalah
File ada di R2 (bukan di server). Bila token/akses bermasalah: buat token baru, perbarui `.env`, restart. Backup DB (bucket terpisah) tidak terpengaruh.

---

## 4. Uji pemulihan berkala (WAJIB)
- **Bulanan:** `pnpm restore:db --uji` (server: lewat cron). Membuktikan backup benar-benar bisa dibuka & dipulihkan. Gagal → email Super Admin → selidiki segera.
- Riwayat: di laptop (4 Des 2026) DB uji 32 MB → backup 1,4 MB → dipulihkan 101/101 tabel sama persis.

---

## 5. Rujukan
- `scripts/backup-database.js`, `scripts/restore-database.js` (ADR-102).
- No. 10 Runbook Deploy (pasang server pengganti) · No. 15 Pemantauan (alert backup).
