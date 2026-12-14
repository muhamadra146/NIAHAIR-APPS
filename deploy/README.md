# Deploy NIAHAIR ERP ke VPS (HTTPS)

Panduan ringkas memasang aplikasi di VPS (contoh: Ubuntu) dengan **Nginx + HTTPS (Let's Encrypt)**.
Mengatasi temuan audit **#5** (aplikasi berjalan di HTTP polos / bisa disadap).

Prasyarat:
- VPS (mis. Ubuntu 22.04), akses `sudo`.
- Domain **app.niahair.id** sudah diarahkan (A record) ke IP VPS.
- Node.js LTS, `pnpm`, PostgreSQL, dan `nginx` + `certbot` terpasang.

---

## 1. Backend

```bash
cd /var/www/niahair           # folder repo di server
cd backend
pnpm install
cp .env.example .env          # lalu isi nilainya (lihat di bawah)

pnpm exec prisma migrate deploy
pnpm seed                     # buat Super Admin pertama dari SEED_SUPER_ADMIN_* di .env
```

**Wajib di `backend/.env` server (beda dari laptop):**
```
NODE_ENV=production
HOST=127.0.0.1               # backend TIDAK terbuka ke internet, hanya lewat Nginx
TRUST_PROXY=1                # rate-limit login pakai IP asli (X-Forwarded-For dari Nginx)
APP_URL=https://app.niahair.id
JWT_SECRET=...               # openssl rand -hex 48
# + ACCURATE_*, R2_*, SMTP_*, BACKUP_* sesuai kebutuhan
```

Jalankan backend sebagai layanan yang hidup terus (pilih salah satu):

**PM2 (paling simpel):**
```bash
npm i -g pm2
pm2 start src/app.js --name niahair-api --cwd /var/www/niahair/backend
pm2 save && pm2 startup       # auto-start saat reboot
```

(Alternatif: buat unit `systemd`.)

---

## 2. Frontend (SPA statis)

```bash
cd /var/www/niahair/frontend
pnpm install
# API satu domain dengan web → cukup path relatif:
echo 'VITE_API_URL=' > .env.production   # kosong = pakai origin yang sama (https://app.niahair.id)
pnpm build                                # hasil → frontend/dist
sudo mkdir -p /var/www/niahair/dist
sudo cp -r dist/* /var/www/niahair/dist/  # atau arahkan root Nginx ke frontend/dist langsung
```

> Catatan: axios menambahkan prefix `/api/v1` sendiri, dan Nginx meneruskan `/api/` ke backend.
> Jadi `VITE_API_URL` boleh dikosongkan (panggil origin yang sama) — lebih aman daripada IP.

---

## 3. Nginx + HTTPS

```bash
sudo cp deploy/nginx/app.niahair.id.conf /etc/nginx/sites-available/app.niahair.id
sudo ln -s /etc/nginx/sites-available/app.niahair.id /etc/nginx/sites-enabled/
sudo mkdir -p /var/www/certbot

# Terbitkan sertifikat (certbot akan menata blok HTTPS otomatis bila pakai plugin nginx)
sudo certbot --nginx -d app.niahair.id

sudo nginx -t && sudo systemctl reload nginx
```

Certbot memperbarui sertifikat otomatis (cek: `sudo systemctl list-timers | grep certbot`).

---

## 4. Verifikasi

- Buka **https://app.niahair.id** → gembok hijau, login jalan.
- `http://app.niahair.id` → otomatis dialihkan ke `https://`.
- Backend TIDAK bisa diakses langsung dari internet di port 3000 (karena `HOST=127.0.0.1`).
- (Opsional) nyalakan firewall: `sudo ufw allow 'Nginx Full' && sudo ufw allow OpenSSH && sudo ufw enable`.

---

## 5. Umur token (pengerasan tambahan)

Bawaan sudah diperketat (lihat `auth.service.js`):
- **Token akses: 15 menit** (`JWT_EXPIRES_IN`, kosong = 15m). Auto-refresh di frontend.
- **Token refresh: 7 hari, "sliding"** (`REFRESH_TOKEN_EXPIRY_DAYS`) — diperpanjang tiap dipakai & dirotasi
  sekali-pakai, jadi staf harian tidak login ulang; sesi mati bila aplikasi tidak dibuka 7 hari.

Boleh dioverride lewat `JWT_EXPIRES_IN` di `.env` server bila perlu.
