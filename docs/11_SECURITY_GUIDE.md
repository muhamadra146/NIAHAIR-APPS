# Panduan Keamanan — NIAHAIR ERP

- **Dokumen operasional no. 11** (rencana produksi no. 8).
- **Tanggal:** 2026-12-13
- **Untuk:** developer / operator server.
- **Sifat:** **internal/rahasia** — jangan dibagikan ke luar organisasi.

> Audit keamanan penuh terakhir: `docs/SECURITY_AUDIT_2026-12-12.md`. Dokumen ini = ringkasan kontrol +
> **daftar pengerasan server yang wajib dilakukan saat deploy**. Keputusan kebijakan isolasi cabang: ADR-104.

---

## 1. Keamanan aplikasi (sudah kuat)

Hasil audit 12 Des 2026: **tidak ada kerentanan kritikal**. Kontrol yang sudah benar:

- **Autentikasi:** JWT di-pin **HS256** (cegah serangan `alg:none`/confusion). Refresh token di DB; **dicabut saat ganti/reset password**.
- **Otorisasi per-peran** di setiap route (`authorize(...)`), 8 peran.
- **Isolasi cabang (Model B):** peran terkunci hanya melihat data cabangnya (invoice, booking, DP, pembayaran, catatan klien, komplain). ADR-104.
- **Anti SQL injection:** semua query lewat Prisma (parameterized); `$queryRaw` hanya di health check tanpa input user.
- **Validasi input** di setiap endpoint tulis (schema).
- **Pengerasan upload:** allowlist MIME + **cek magic byte** (`%PDF-`, re-encode gambar via sharp) di `fileStorage`; file di R2 privat, dibuka lewat link unduh sementara.
- **Penanganan secret:** semua kredensial di `.env` (tidak di kode); tidak ada password default di kode (seed pakai `.env`).

---

## 2. Pengerasan server (WAJIB saat deploy)

Checklist operator — kerjakan sekali saat memasang server:

**Akses & jaringan**
- [ ] Jalankan aplikasi sebagai **user non-root**.
- [ ] SSH **kunci publik saja**: di `/etc/ssh/sshd_config` set `PasswordAuthentication no`, `PermitRootLogin no`, lalu `sudo systemctl restart ssh`.
- [ ] Firewall: buka **22, 80, 443 saja**. `sudo ufw allow 22,80,443/tcp && sudo ufw enable`.
- [ ] (opsional) `fail2ban` untuk brute-force SSH.
- [ ] Backend `HOST=127.0.0.1` — tidak bisa diakses langsung dari internet, hanya lewat Nginx.

**HTTPS**
- [ ] HTTPS wajib via certbot (`certbot --nginx -d app.niahair.id`); perpanjangan otomatis (`systemctl status certbot.timer`).
- [ ] (disarankan) header keamanan di Nginx: `Strict-Transport-Security`, `X-Content-Type-Options nosniff`, `X-Frame-Options DENY`, `Referrer-Policy`.

**Secret & file `.env`**
- [ ] `backend/.env` **tidak** di git; izin `chmod 600` + milik user aplikasi.
- [ ] `JWT_SECRET` = string acak panjang (mis. `openssl rand -base64 48`), beda dari laptop.
- [ ] **Hapus `SEED_SUPER_ADMIN_PASSWORD`** dari `.env` setelah login pertama Super Admin.

**Token R2 (keputusan no. 4)**
- [ ] Server pakai **token R2 sendiri** (Object Read & Write **khusus bucket file**), terpisah dari laptop.
- [ ] Token backup **khusus bucket `niahair-backup`**; setelah server jalan, **cabut token backup laptop**.
- [ ] Cabut token lama **Admin Read & Write** di Cloudflare bila masih ada.
- [ ] `BACKUP_ENCRYPTION_PASSWORD` disimpan **di luar server & laptop**. Tanpa password ini, backup tidak bisa dibuka → pemulihan gagal.

**Pemeliharaan**
- [ ] `pnpm audit` berkala; perbarui dependensi ber-CVE (upgrade terakhir di ADR-104).

---

## 3. Residual yang diketahui (keputusan owner, bukan bug)

Dari audit §4 — diterima apa adanya untuk sekarang:

- **Token login di `localStorage`** (frontend) — rentan bila ada XSS; mitigasi utama = cegah XSS (React auto-escape). Pertimbangkan cookie `HttpOnly` di masa depan.
- **Umur access token 7 hari** — ganti password hanya mencabut refresh token; access token aktif tetap berlaku s/d kedaluwarsa. Perpendek bila perlu respons lebih cepat terhadap akun bocor.
- **Rate limit hanya di endpoint auth** — pertimbangkan rate limit global di Nginx.

---

## 4. Saat insiden (akun diduga bocor)

1. Reset password akun tersebut (admin) → mencabut semua refresh token-nya.
2. Bila perlu segera, **nonaktifkan akun** di Pengaturan → User.
3. Periksa log (lihat no. 15 Pemantauan) untuk aktivitas mencurigakan.
4. Bila kebocoran luas: ganti `JWT_SECRET` (memaksa semua user login ulang) lalu restart backend.

---

## 5. Rujukan
- `docs/SECURITY_AUDIT_2026-12-12.md` — audit penuh + daftar kontrol kuat (§6).
- `docs/03_ARCHITECTURE_DECISIONS.md` — ADR-104 (isolasi cabang, pengerasan auth/upload).
- No. 10 Runbook Deploy (env & Nginx) · No. 14 Pemulihan Bencana · No. 15 Pemantauan.
