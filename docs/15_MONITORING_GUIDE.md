# Panduan Pemantauan — NIAHAIR ERP

- **Dokumen operasional no. 15** (rencana produksi no. 8).
- **Tanggal:** 2026-12-13
- **Untuk:** operator server — memastikan aplikasi sehat & tahu lebih dulu bila ada masalah.

> Tindak lanjut masalah → no. 12 (operasional) / no. 14 (pemulihan).

---

## 1. Yang dipantau & caranya

| Apa | Cara cek | Sehat bila |
|---|---|---|
| Backend hidup | `curl http://127.0.0.1:3000/` (di server) | `{"success":true,"message":"Salon ERP API Running"}` |
| Koneksi DB | `GET /health/db` (butuh token admin) | `{"database":"CONNECTED",...}` |
| Service aktif | `systemctl status niahair` | `active (running)`, ada "Server running" + 2 worker started |
| Worker jalan | `journalctl -u niahair | grep "\[worker\]"` | "Accurate sync worker started" & "Membership expiry worker started" |
| Backup harian | email `BACKUP_ALERT_EMAIL` + `/var/log/niahair-backup.log` | **tidak ada** email gagal; log menunjukkan unggah sukses |
| Antrean sinkron | Pengaturan → Accurate → panel Antrean | tidak menumpuk job `FAILED` yang belum ditangani |
| Ruang disk | `df -h` | partisi utama < ~80% |
| Memori/CPU | `htop` / `free -h` | tidak terus-menerus mentok (VPS 4 GB) |
| HTTPS | `curl -I https://app.niahair.id` | 200/301, sertifikat valid |
| Sertifikat auto-renew | `systemctl status certbot.timer` | aktif |

---

## 2. Alert yang sudah ada

- **Backup gagal** → email otomatis ke `BACKUP_ALERT_EMAIL` (Super Admin). Ini alert terpenting; **tanggapi di hari yang sama** (lihat no. 14).
- **Uji restore bulanan gagal** → email Super Admin.
- **Backend crash** → systemd `Restart=always` otomatis menghidupkan ulang; tetap periksa `journalctl` untuk akar masalahnya.

---

## 3. Pemantauan eksternal (disarankan)

- **Cek uptime dari luar:** daftarkan `https://app.niahair.id` di layanan gratis (mis. UptimeRobot) → notifikasi bila situs mati. Ini menangkap kasus yang pemantauan di dalam server tak bisa (server mati total, Nginx mati, HTTPS kedaluwarsa).
- **Ruang disk:** pasang alert sederhana bila disk > 85% (cron + email), karena DB & log tumbuh perlahan.

---

## 4. Rutin pemantauan

**Harian (cepat)**
- Tidak ada email gagal backup.
- `systemctl status niahair` = running.
- Uptime eksternal hijau.

**Mingguan**
- Tinjau antrean sinkron Accurate — bersihkan/retry job `FAILED`.
- `df -h` (disk) & `journalctl -u niahair --since "7 days ago" | grep -i error`.

**Bulanan**
- Uji restore (`pnpm restore:db --uji`) sukses.
- `pnpm audit` & tinjau update.

---

## 5. Tanda bahaya → tindakan

| Gejala | Kemungkinan | Tindakan |
|---|---|---|
| Situs tak bisa dibuka | backend/Nginx mati, HTTPS kedaluwarsa | `systemctl status niahair nginx`; `journalctl`; perpanjang cert |
| Login semua gagal / 500 | DB mati, `JWT_SECRET` berubah | cek PostgreSQL, `/health/db`, `.env` |
| Email backup gagal | R2/password/pg_dump bermasalah | lihat `/var/log/niahair-backup.log`; no. 14 |
| Banyak invoice "Belum tersync" | token Accurate / master item | perbaiki di Accurate, Retry (no. 12 §3) |
| Disk hampir penuh | log/DB tumbuh | bersihkan log lama, perbesar disk |

---

## 6. Rujukan
- No. 10 Runbook Deploy (health check §8) · No. 12 Operasional · No. 14 Pemulihan Bencana.
