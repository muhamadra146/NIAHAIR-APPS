# Panduan Operasional — NIAHAIR ERP

- **Dokumen operasional no. 12** (rencana produksi no. 8).
- **Tanggal:** 2026-12-13
- **Untuk:** operator / admin server (operasional harian & mingguan).

> Pemasangan/deploy → no. 10. Keamanan → no. 11. Dukungan pengguna → no. 13.
> Restore → no. 14. Pemantauan & alert → no. 15. Panduan fitur per peran → no. 30 (panduan staf).

---

## 1. Kelola service backend (systemd)

```bash
sudo systemctl status niahair      # status + 10 baris log terakhir
sudo systemctl restart niahair     # restart (setelah ubah .env / redeploy)
sudo systemctl stop niahair        # hentikan (mis. sebelum restore timpa DB)
sudo systemctl start niahair
journalctl -u niahair -f           # ikuti log langsung
journalctl -u niahair --since "1 hour ago"
```

Saat sehat, log awal memuat: `Server running on 127.0.0.1:3000`, `[worker] Accurate sync worker started`, `[worker] Membership expiry worker started`. Bila muncul `ENABLE_WORKER != true` → worker **mati**, set `ENABLE_WORKER=true` di `.env` lalu restart.

Frontend statis dilayani Nginx; setelah build baru cukup `sudo systemctl reload nginx` (tidak perlu restart backend).

---

## 2. Worker latar

| Worker | Interval | Tugas |
|---|---|---|
| Accurate sync | 60 detik | memproses antrean sinkron ke/dari Accurate (invoice, pembayaran, stok, dll.) |
| Kadaluarsa membership | 24 jam | menonaktifkan membership yang habis |

Keduanya **in-process** di backend; jalan hanya bila `ENABLE_WORKER=true`, dan **hanya di satu instance**.

---

## 3. Antrean sinkron Accurate (paling sering diurus)

Sinkron ke Accurate berjalan otomatis lewat antrean. Bila sebuah dokumen gagal, invoice menampilkan penanda **"Belum tersync"** beserta alasannya (FIN-044).

- **Lihat antrean:** Pengaturan → Accurate → panel Antrean Sinkron (SyncQueuePanel).
- **Coba ulang yang gagal:** tombol **Retry** di panel, atau `POST /api/v1/sync-queue/:id/retry` (Super Admin/Owner) — mereset status job, worker mengambilnya lagi dalam ≤60 dtk.
- **Penyebab umum gagal:** master item di Accurate belum punya pajak (PPN), pelanggan/unit/gudang belum ter-sync, token Accurate kedaluwarsa. Perbaiki akar masalah di Accurate lalu Retry.
- Status job: `PENDING` (antre) → `SUCCESS` atau `FAILED` (setelah percobaan habis).

---

## 4. Tugas rutin

**Harian/otomatis**
- Backup DB 03.00 WIB (cron `pnpm backup:db`) — pastikan tidak ada email gagal ke Super Admin (no. 15).

**Saat dibutuhkan**
- **Buat akun login** (satu per satu): Pengaturan → User. Karyawan wajib punya email sendiri untuk login (no. 5).
- **Cabang & gudang:** Pengaturan — dibuat sesuai kebutuhan, dihubungkan ke Accurate.
- **Pengaturan** (komisi, membership, cuti, libur, shift, metode bayar, akun kas, divisi): diisi owner.
- **Penggajian, komisi, retur, dll.:** ikuti panduan staf per peran (no. 30).

**Bulanan**
- Uji pemulihan backup: `pnpm restore:db --uji` (atau lewat cron) — lihat no. 14.
- `pnpm audit` + tinjau update dependensi.

---

## 5. Lokasi log

| Apa | Di mana |
|---|---|
| Backend + worker | `journalctl -u niahair` |
| Backup harian | `/var/log/niahair-backup.log` (dari cron) + email alert bila gagal |
| Nginx akses/error | `/var/log/nginx/access.log`, `/var/log/nginx/error.log` |
| PostgreSQL | `/var/log/postgresql/` |

---

## 6. Rujukan
- No. 10 Runbook Deploy · No. 13 Dukungan Pengguna · No. 14 Pemulihan Bencana · No. 15 Pemantauan.
- `CATATAN_PRODUCTION.md` — urutan saldo awal & aturan tanggal mulai.
- Panduan staf (no. 30) — cara pakai fitur per peran.
