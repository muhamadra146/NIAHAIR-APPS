# Runbook Deploy — NIAHAIR ERP

- **Dokumen operasional no. 10** (rencana produksi no. 8).
- **Tanggal:** 2026-12-13
- **Untuk:** developer / operator yang memasang & memperbarui aplikasi di server.
- **Sifat:** berisi nama variabel rahasia (bukan nilainya). Perlakukan sebagai **internal**.

> Dokumen ini = "cara menjalankan server". Keamanan server → no. 11, operasional harian → no. 12,
> dukungan pengguna → no. 13, pemulihan bencana (restore) → no. 14, pemantauan → no. 15.
> Keputusan produksi yang jadi dasar runbook ini ada di `CATATAN_PRODUCTION.md` (no. 1–13).

---

## 1. Arsitektur runtime

| Bagian | Teknologi | Catatan |
|---|---|---|
| Backend | Node.js + Express 5 | `backend/`, entry `src/app.js`, port **3000** |
| ORM / DB | Prisma 6 + PostgreSQL | migration di `backend/prisma/migrations` |
| Frontend | React 19 + Vite | `frontend/`, di-build jadi statis (`frontend/dist`) |
| File | Cloudflare R2 (S3 API) | bukti transfer, foto, dokumen — URL unduh sementara |
| Akuntansi | Accurate Online | integrasi lewat API (token di `.env`) |
| Worker latar | 2 worker in-process | Accurate sync (tiap 60 dtk) + kadaluarsa membership (tiap 24 jam); aktif bila `ENABLE_WORKER=true` |
| Package manager | **pnpm** | wajib (bukan npm/yarn) |

Permintaan masuk lewat **Nginx** (HTTPS) → backend `127.0.0.1:3000` untuk `/api`, dan file statis frontend untuk sisanya.

Spesifikasi server (keputusan no. 1): **VPS Jakarta, 2 vCPU, 4 GB RAM, SSD 60–80 GB, Ubuntu 24.04 LTS**. Alamat **app.niahair.id** (no. 2).

---

## 2. Prasyarat di server

Pasang sekali di awal (Ubuntu 24.04):

```bash
# Node.js LTS (v20/22) + pnpm
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo corepack enable && corepack prepare pnpm@latest --activate

# PostgreSQL (server + client tools; pg_dump/pg_restore dipakai skrip backup)
sudo apt-get install -y postgresql postgresql-client

# Nginx + Certbot (HTTPS)
sudo apt-get install -y nginx certbot python3-certbot-nginx
```

Buat user non-root untuk aplikasi (jangan jalankan sebagai root), pasang kunci publik SSH developer (no. tugas owner), dan nyalakan firewall (buka 22, 80, 443 saja — detail di no. 11 Keamanan).

---

## 3. Variabel lingkungan (`backend/.env`)

Isi di server, **jangan commit ke git**. Nilai rahasia tidak ada di dokumen ini.

**Wajib** (backend menolak start bila salah satu kosong — lihat `src/config/env.js`):

| Var | Fungsi |
|---|---|
| `DATABASE_URL` | Koneksi PostgreSQL server (DB baru yang kosong) |
| `JWT_SECRET` | Kunci tanda tangan token login (string acak panjang) |
| `ACCURATE_APP_KEY` / `ACCURATE_SECRET_KEY` / `ACCURATE_ACCESS_TOKEN` | Kredensial Accurate **baru** |
| `ACCURATE_BASE_URL` | Alamat API Accurate baru |

**Aplikasi & jaringan:**

| Var | Nilai server |
|---|---|
| `PORT` | `3000` (default) |
| `HOST` | **`127.0.0.1`** — backend hanya diakses lewat Nginx, bukan langsung dari internet |
| `TZ` | `Asia/Jakarta` (WIB; juga diset di kode) |
| `APP_URL` | `https://app.niahair.id` (untuk link di email, dll.) |
| `ENABLE_WORKER` | `true` — nyalakan worker latar. **Hanya di satu instance.** |
| `JWT_EXPIRES_IN` | opsional, default `7d` |

**File (R2) — token khusus server, terpisah dari laptop (no. 4):**

`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `R2_URL_TTL_SECONDS`, dan `R2_KEY_PREFIX` **dikosongkan** di server (laptop memakai `uji/`).

**Backup (R2 bucket terpisah `niahair-backup`, no. 6):**

`BACKUP_R2_BUCKET`, `BACKUP_R2_ACCESS_KEY_ID`, `BACKUP_R2_SECRET_ACCESS_KEY`, `BACKUP_ENCRYPTION_PASSWORD` (password pengunci — simpan salinannya **di luar server**), `BACKUP_ALERT_EMAIL` (Super Admin).

**Seed akun pertama (lihat §5):** `SEED_SUPER_ADMIN_EMAIL`, `SEED_SUPER_ADMIN_PASSWORD`, opsional `SEED_SUPER_ADMIN_NAME`, `SEED_SUPER_ADMIN_USERNAME`.

**Email pengirim (SMTP):** `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.

---

## 4. Deploy pertama (server baru, DB kosong)

```bash
# 1. Ambil kode
git clone <repo> niahair && cd niahair
git checkout production

# 2. Pasang dependensi
cd backend  && pnpm install --frozen-lockfile && cd ..
cd frontend && pnpm install --frozen-lockfile && cd ..

# 3. Buat database kosong di PostgreSQL (mis. salon_erp) lalu isi backend/.env (§3)

# 4. Migrasi struktur DB — jalankan baseline + migration sesudahnya
cd backend
pnpm exec prisma migrate deploy      # bukan 'migrate dev' (lihat §9)
pnpm exec prisma generate

# 5. Isi awal: 8 peran login + akun Super Admin pertama dari .env (ADR-103)
pnpm seed
```

Sesudah login pertama Super Admin berhasil, **hapus `SEED_SUPER_ADMIN_PASSWORD` dari `.env`** (keamanan).

```bash
# 6. Build frontend jadi statis
cd ../frontend && pnpm build        # hasil: frontend/dist
```

**7. Jalankan backend sebagai service** agar otomatis menyala setelah server restart (no. produksi, baris "backend otomatis menyala"). Pakai **systemd** atau **PM2**. Contoh unit systemd (`/etc/systemd/system/niahair.service`, sesuaikan path & user):

```ini
[Unit]
Description=NIAHAIR ERP backend
After=network.target postgresql.service

[Service]
WorkingDirectory=/home/niahair/niahair/backend
ExecStart=/usr/bin/node src/app.js
Restart=always
User=niahair
EnvironmentFile=/home/niahair/niahair/backend/.env

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now niahair
sudo systemctl status niahair     # cek "Server running on 127.0.0.1:3000" + worker started
```

**8. Nginx reverse proxy + HTTPS.** Template awal (sesuaikan), simpan di `/etc/nginx/sites-available/niahair`:

```nginx
server {
  server_name app.niahair.id;

  # Frontend statis (SPA)
  root /home/niahair/niahair/frontend/dist;
  index index.html;
  location / { try_files $uri /index.html; }

  # API → backend
  location /api/ {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 12m;          # unggah file maks 10 MB + margin
  }

  # Tarik Saldo DP: prosesnya 1–3 menit, naikkan batas waktu
  location = /api/v1/deposits/opening-balance {
    proxy_pass http://127.0.0.1:3000;
    proxy_read_timeout 300s;
    proxy_send_timeout 300s;
  }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/niahair /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d app.niahair.id      # pasang HTTPS
```

Arahkan DNS `app.niahair.id` ke IP VPS sebelum menjalankan certbot.

---

## 5. Isi saldo awal (sesudah aplikasi hidup)

Lakukan **berurutan** (keputusan no. 13; detail penuh di `CATATAN_PRODUCTION.md`):

1. **Sync Pelanggan & Barang** dari Accurate baru.
2. Hubungkan **cabang & gudang** ke Accurate; atur **Metode Pembayaran & akun kas**.
3. **Sync Stok** (stok per gudang saat ditekan).
4. **Tarik Saldo DP** — Pratinjau dulu, lalu Tarik (hanya DP Lunas bersisa; aman diulang).
5. Isi sisa **kasbon**, **jatah cuti**, **membership lama** (pakai tanggal mulai), **booking** terjadwal.
6. Isi **Akun Gaji** (termasuk Utang PPh 21) **sebelum** jurnal gaji Januari 2027.

> **Jangan klik "Tarik" di laptop uji** selama laptop masih tersambung ke Accurate lama. Jangan input ulang invoice lama di aplikasi (stok/penjualan/komisi jadi dobel) — lihat aturan "batas tanggal mulai" di CATATAN.

---

## 6. Backup otomatis

Skrip: `pnpm backup:db` (`scripts/backup-database.js`, ADR-102) → `pg_dump` custom → dikunci `BACKUP_ENCRYPTION_PASSWORD` (AES-256-GCM) → unggah ke `BACKUP_R2_BUCKET` folder `harian/`; backup sukses pertama tiap bulan disalin ke `bulanan/`. Gagal → email ke `BACKUP_ALERT_EMAIL`. Penghapusan otomatis oleh **lifecycle bucket** (harian 30 hari, bulanan 365 hari), bukan oleh skrip.

Pasang cron **03:00 WIB** (server TZ sudah WIB):

```bash
crontab -e
# m h dom mon dow
0 3 * * *  cd /home/niahair/niahair/backend && /usr/bin/pnpm backup:db >> /var/log/niahair-backup.log 2>&1
```

Uji pemulihan sebulan sekali (prosedur restore → no. 14 Pemulihan Bencana).

---

## 7. Update / redeploy (versi baru)

```bash
cd /home/niahair/niahair
git pull origin production
cd backend  && pnpm install --frozen-lockfile && pnpm exec prisma migrate deploy && pnpm exec prisma generate && cd ..
cd frontend && pnpm install --frozen-lockfile && pnpm build && cd ..
sudo systemctl restart niahair
```

Bila tidak ada migration baru, langkah `migrate deploy` aman (tanpa efek). Selalu pastikan ada backup terbaru sebelum update yang menyentuh DB.

---

## 8. Verifikasi pasca-deploy

```bash
# 1. Backend hidup — DI SERVER (lokal). Rute '/' & '/health/db' ada di root backend,
#    bukan di /api, jadi Nginx tidak mem-proxy-nya; hanya terjangkau dari dalam server.
curl -s http://127.0.0.1:3000/
#   harapan: {"success":true,"message":"Salon ERP API Running"}  (HTTP 200)

# 2. Jalur DB lewat HTTP (kredensial palsu → 401, BUKAN 500). '/api/...' di-proxy Nginx,
#    jadi bisa dari publik maupun lokal.
curl -s -X POST -H "Content-Type: application/json" \
  -d '{"identifier":"cek@tidak-ada.invalid","password":"xxxxxxxx"}' \
  https://app.niahair.id/api/v1/auth/login
#   harapan: {"success":false,"message":"Email atau password salah"}  (HTTP 401)
```

- Login Super Admin asli di UI berhasil.
- `sudo systemctl status niahair` menampilkan "Server running" + **kedua worker started** (Accurate sync, membership) **tanpa error Prisma**.
- `pnpm exec prisma validate` bersih dan `prisma migrate status` tidak ada migration tertunda.

---

## 9. Catatan migration PENTING

- Folder `prisma/migrations` sudah **di-baseline** (`20261206000000_baseline`) + migration sesudahnya (mis. `20261213044102_drop_material_usage_service_materials`).
- **Server (DB kosong):** `prisma migrate deploy` — menerapkan semua migration berurutan. Benar.
- **JANGAN `prisma migrate dev` pada DB yang sudah berisi data.** Ia bisa minta **reset (hapus semua data)** bila riwayat DB tidak persis sama dengan folder migration. Untuk perubahan skema di DB berisi data, pakai `prisma migrate diff` → tinjau SQL → `prisma db execute` (apply manual), lalu `prisma generate`.
- Perubahan skema **wajib persetujuan owner** (aturan proyek) sebelum dibuat.

---

## 10. Rujukan

- `CATATAN_PRODUCTION.md` — keputusan produksi no. 1–30 (sumber kebenaran).
- `docs/03_ARCHITECTURE_DECISIONS.md` — ADR-101 (R2), ADR-102 (backup), ADR-103 (instalasi/seed/baseline), ADR-104 (keamanan/isolasi cabang).
- No. 11 Keamanan · No. 12 Operasional · No. 13 Dukungan Pengguna · No. 14 Pemulihan Bencana · No. 15 Pemantauan.
