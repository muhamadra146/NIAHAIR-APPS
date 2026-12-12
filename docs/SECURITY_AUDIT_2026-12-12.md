# Laporan Audit Keamanan — NIAHAIR ERP

- **Tanggal:** 2026-12-12
- **Cakupan:** Backend (Express 5 / Prisma 6 / PostgreSQL), Frontend (React 19 / Vite), konfigurasi & dependensi
- **Metode:** Telaah kode statis terfokus; tiap temuan diverifikasi langsung di sumber
- **Sifat:** Pengujian atas aplikasi milik sendiri (sah). Bukan pengujian target eksternal.

> Dokumen ini berisi detail kerentanan. Perlakukan sebagai **internal/rahasia** — jangan dibagikan ke luar organisasi.

---

## 1. Ringkasan Eksekutif

Basis kode NIAHAIR ERP **dibangun dengan kesadaran keamanan yang tinggi**. Mayoritas kontrol keamanan fundamental sudah benar: autentikasi, otorisasi per-peran, isolasi cabang (Model B), pencegahan SQL injection, validasi input, pengerasan upload, dan penanganan secret. Tidak ditemukan kerentanan kritikal.

Temuan dibagi tiga:
- **Diperbaiki pada sesi ini** (2 item kecil).
- **Perlu keputusan owner** (1 item — lingkup isolasi cabang; bukan bug, pertanyaan kebijakan).
- **Rekomendasi** (kebersihan dependensi & pengerasan tambahan).

---

## 2. Temuan yang Sudah Diperbaiki

### 2.1 [SEDANG→beres] Sesi lama tidak dicabut saat ganti/reset password
**Sebelum:** Reset password (lupa password), reset oleh admin, dan ganti password sendiri hanya memperbarui hash — refresh token lama (masa berlaku 30 hari) tetap valid. Bila akun diduga bocor, reset password tidak mengusir sesi penyerang.

**Perbaikan:** Panggil `deleteAllUserRefreshTokens(userId)` pada ketiga jalur:
- `auth.service.resetPassword` (alur lupa password)
- `user.service.resetPassword` (reset oleh admin)
- `user.service.changeOwnPassword` (ganti sendiri)

Access token yang sedang aktif tetap berlaku sampai kedaluwarsa (tidak langsung mengusir sesi aktif), tetapi semua refresh token dibatalkan sehingga perangkat lama tidak bisa memperpanjang sesi. Ditambahkan tes unit untuk perilaku ini.

### 2.2 [INFO→beres] Dependensi hashing ganda
**Sebelum:** `bcrypt` (native) dan `bcryptjs` sama-sama terpasang; kode hanya memakai `bcryptjs`.

**Perbaikan:** `bcrypt` dihapus dari `backend/package.json` (terverifikasi tidak diimpor di mana pun). Mengurangi permukaan serangan & menghapus modul native yang tidak perlu.

---

## 3. Perlu Keputusan Owner

### 3.1 [KEBIJAKAN] Lingkup isolasi cabang (Model B) sempit — data lain terbaca lintas-cabang

> **STATUS (keputusan owner 2026-12-12):** catatan klien & komplain **TIDAK boleh** dibaca lintas-cabang → isolasi Model B **sudah diperluas** ke modul `consultation` & `complaint` (lihat §8). Modul lain (production, inventory, stockOpname, purchase, treatment) **belum** — menunggu keputusan terpisah bila diperlukan.

Isolasi cabang **Model B** diimplementasikan **benar dan lengkap** untuk lingkup yang didokumentasikan di `docs/02_BUSINESS_RULES.md` §7940 (keputusan owner 2026-12-07): **invoice, booking, deposit (DP), pembayaran invoice, pembayaran DP, dan foto booking**. Enforcement per-record (`requireRecordBranch`) + daftar (`resolveListBranchId`) + relasi induk sudah dipasang, dengan regression test. **Tidak ada celah IDOR dalam lingkup ini.**

Namun data ber-cabang **di luar** lingkup Model B tetap **terbaca lintas-cabang** oleh peran terkunci-cabang (MANAGER, CASHIER, STAFF_OPERASIONAL, INVENTORY, OFFICE), karena filter `branchId` pada endpoint daftar bersifat **opsional dari query** (`if (branchId) where.branchId = branchId` — tanpa `branchId` ⇒ semua cabang):

| Modul | Peran baca terkunci-cabang | Catatan |
|---|---|---|
| **consultation** (catatan klien) | MANAGER, CASHIER, STAFF_OPERASIONAL, OFFICE | **Berisi PII/catatan klinis pelanggan** — paling perlu ditinjau |
| **complaint** (komplain) | MANAGER, CASHIER, OFFICE | Berisi data pelanggan & keluhan |
| **production** (produksi) | MANAGER, INVENTORY | Order produksi per-cabang |
| **inventory / stockOpname / purchase** | MANAGER, INVENTORY, OFFICE | Stok & pembelian per gudang/cabang |
| **treatment** (sesi treatment) | semua terautentikasi (baca tanpa `authorize`) | Daftar/baca tanpa filter cabang |

**report** dan **dashboard** juga lintas-cabang, tetapi itu **memang disengaja** — `docs/02_BUSINESS_RULES.md` §4272 menyatakan angka dashboard bisa dipilih "Semua cabang". Jadi **bukan temuan**.

**Mengapa tidak langsung ditambal:** Memperluas isolasi ke modul-modul di atas berarti **membuat Business Rule baru**, yang dilarang oleh aturan proyek (`CLAUDE.md`: "Jangan membuat Business Rule baru"; "jika ragu, berhenti dan tanya"). Lingkup Model B saat ini konsisten dengan dokumentasi.

**Pertanyaan untuk owner:** Apakah peran terkunci-cabang boleh melihat **catatan klien & komplain** cabang lain? Jika tidak, perluas Model B ke modul-modul tersebut memakai helper `branchAccess` yang sudah ada (pola sudah tersedia — estimasi perubahan kecil & terpola). Jika ya, tidak ada tindakan.

---

## 4. Rekomendasi (Pengerasan Tambahan)

### 4.1 [SEDANG] Token disimpan di `localStorage` (frontend)
`frontend/src/stores/authStore.ts` memakai zustand `persist` (default `localStorage`) untuk `token` + `refreshToken`. Satu celah XSS = pencurian token penuh (termasuk refresh 30 hari).
- *Diperkecil oleh:* React auto-escape; **tidak ada** `dangerouslySetInnerHTML`/`innerHTML` di seluruh frontend.
- *Opsi remediasi:* refresh token di cookie `httpOnly`+`Secure`+`SameSite`, access token hanya di memori. Untuk app LAN internal, menerima tradeoff ini sah selama disiplin anti-XSS dijaga.

### 4.2 [RINGAN] Umur access token 7 hari
`JWT_EXPIRES_IN` default `7d`, dengan role/cabang di-*bake* ke token. Perubahan role/cabang tidak berlaku sampai token kedaluwarsa (deaktivasi akun sudah dicek live tiap request). Pertimbangkan 15–60 menit karena mekanisme refresh sudah ada.

### 4.3 [RINGAN] Rate limit hanya di endpoint auth
Login/forgot/reset sudah dibatasi. Endpoint berat lain (report, bulk payroll) tanpa limit → potensi abuse. Pertimbangkan limiter global ringan.

### 4.4 [SEDANG→beres sebagian] Kebersihan dependensi — 21 "dependensi hantu"

> **STATUS (2026-12-12): SUDAH DIBERSIHKAN.** 21 dependensi langsung yang tak diimpor di backend dihapus dari `backend/package.json` (lihat §8). `prisma validate` tetap sukses & seluruh tes hijau. 8 paket fisik terhapus dari `node_modules`.

Yang dihapus (terverifikasi tak diimpor di `src/`, `scripts/`, `prisma/`, config):

```
c12, confbox, defu, destr, empathic, env-paths, exsolve, giget, grammex,
graphmatch, foreground-child, generate-function, get-port-please, graceful-fs,
fast-check, fast-uri, effect, cross-spawn, denque, deepmerge-ts, csstype
```

**Catatan:** jumlah flag `pnpm audit` **tidak banyak turun** karena paket rentan (effect, deepmerge-ts, fast-uri, hono, glob, minimatch, qs) tetap ada **secara transitif** lewat **Prisma CLI, jest, dan ajv** — bukan sebagai dep langsung lagi. Flag transitif ini hanya hilang bila tool induknya di-upgrade (prisma/jest major bump) → **tugas terpisah & berisiko**, disarankan saat memperbarui toolchain. Kandidat hantu lain yang belum dihapus (perlu verifikasi lanjutan): `hono`, `is-property`, `isexe`.

### 4.5 Pengingat konfigurasi deployment
- `TRUST_PROXY=1` **wajib** di-set di server di belakang Nginx, kalau tidak rate-limit login memakai IP Nginx (satu bucket untuk semua staf). Komentar di `app.js` sudah benar.
- Pastikan `JWT_SECRET` kuat & unik di produksi (sudah divalidasi wajib-ada oleh `config/env.js`).

---

## 5. Hasil `pnpm audit` (12 Des 2026)

**26 kerentanan** terdeteksi (backend + frontend gabungan). Kategori:

- **Dev/build tooling (mayoritas, tidak terekspos ke runtime):** `brace-expansion`, `minimatch`, `glob`, `cross-spawn` (salinan ber-nest lama), `vite`, `postcss`, `source-map-js`, `launch-editor`, `hono`, `unzipper`, `ip-address` — berasal dari jest, vite, dan CLI Prisma. Tidak dishipkan ke jalur yang bisa dijangkau penyerang. App juga hanya jalan di LAN lokal.
- **Runtime / dependensi langsung yang perlu ditindak:** `effect` (high, ReDoS), `deepmerge-ts` (high), `fast-uri` (moderate) → **teratasi dengan §4.4**; `morgan` (moderate, log forging) → dampak rendah untuk app internal, bisa di-upgrade saat nyaman.

**Tindak lanjut otoritatif:** jalankan §4.4 lalu `pnpm audit` ulang; sisa flag adalah transitif dev-tooling yang bisa diupgrade via `pnpm update` saat memperbarui jest/vite/prisma.

---

## 6. Konfirmasi Positif (Kontrol yang Sudah Kuat)

| Area | Status |
|---|---|
| **Autentikasi** | Login pesan generik + rate-limit (10/15mnt); refresh token di-hash SHA-256 + rotasi sekali-pakai; reset password self-invalidating (`JWT_SECRET:passwordHash`); bcrypt cost 12 |
| **Otorisasi** | **Semua** endpoint (selain auth publik) memasang `authenticate` — diverifikasi menyeluruh; role guard; isolasi cabang per-record (Model B); anti privilege-escalation (`assertCanManageRole`) |
| **IDOR** | `GET /users/:id` menegakkan "non-admin hanya dirinya"; `USER_SELECT` tak pernah ekspos `passwordHash` |
| **SQL Injection** | Semua `$queryRawUnsafe` **parameterized** (`$1`/`$2`); `orderBy` pakai **whitelist** `ORDER_MAP` |
| **Mass assignment** | valibot `object()` ketat (tak ada `looseObject`/`passthrough`) me-replace `req.body` dengan output ter-strip; semua route spread `...req.body` memasang `validate()` |
| **Upload file** | Key dibuat sistem (UUID + regex ketat → tak ada path traversal); gambar di-*re-encode* via sharp (EXIF/GPS dibuang, SVG-XSS mati); PDF dicek magic-byte; bucket privat + signed URL (TTL dibatasi); Content-Disposition disanitasi |
| **Secret** | Tak ada `.env` ter-commit (hanya `.env.example`); tak ada secret hardcoded; bundle frontend hanya `VITE_API_URL` |
| **Error handling** | Stack disembunyikan di produksi; error Prisma dipetakan rapi |
| **Injeksi lain** | Tak ada `eval`/`new Function`/prototype-pollution; backup `spawn` **hanya CLI**, tak terjangkau HTTP; SSRF Accurate rendah (URL dari env, endpoint internal) |
| **Dependensi inti** | Versi aman: jsonwebtoken ^9.0.3, multer ^2.5 (hindari 1.x ber-CVE), express ^5.3, helmet ^8.2, axios ^1.22, react 19 |

---

## 7. Perubahan pada Sesi Ini

**File diubah:**
- `backend/src/modules/auth/auth.service.js` — cabut semua refresh token di `resetPassword`
- `backend/src/modules/user/user.service.js` — impor `deleteAllUserRefreshTokens`; cabut sesi di `resetPassword` (admin) & `changeOwnPassword`
- `backend/package.json` — hapus dependensi `bcrypt` (native) yang tak terpakai
- `backend/pnpm-lock.yaml` — tersinkron (`pnpm install`)
- `backend/src/modules/auth/auth.service.test.js` — tes baru: revokasi sesi saat reset
- `backend/src/modules/user/user.service.test.js` — mock `auth.repository` + assertion revokasi

**Migration:** Tidak ada (schema tidak diubah).
**API:** Tidak ada perubahan kontrak endpoint (perilaku internal keamanan diperketat).
**Test:** Seluruh suite lulus — **244 suite / 2219 tes**.
**Dokumentasi:** File ini (`docs/SECURITY_AUDIT_2026-12-12.md`).

---

## 8. Pekerjaan Lanjutan (keputusan owner 2026-12-12)

### 8.1 Perluasan isolasi cabang ke catatan klien & komplain (§3.1)
Owner memutuskan peran terkunci-cabang **tidak boleh** melihat catatan klien & komplain cabang lain. Isolasi Model B diperluas:

- **complaint:** daftar (`getAll`, `getStats`) kini memakai `resolveListBranchId(req)`; by-id (`GET/PATCH/DELETE /:id`) dijaga `requireRecordBranch(recordBranchLoader("complaint"))`.
- **consultation:** daftar (`listNotes`, `unfilled-invoices`, `stats`) memakai `resolveListBranchId(req)`; by-id & by-invoice dijaga `requireRecordBranch` (via `clientConsultationNote`, dan `invoice` untuk `/invoice/:invoiceId`).

Perilaku: peran all-branch (SUPER_ADMIN/OWNER/FINANCE) tidak berubah; peran terkunci kini hanya cabang aktifnya (403 bila mengakses cabang lain). Tidak ada perubahan schema/migration (kolom `branchId` sudah ada di kedua model). Regresi: `backend/src/common/utils/branchAccess.regression-2.test.js`.

### 8.2 Pembersihan dependensi hantu (§4.4)
21 dependensi langsung yang tak terpakai dihapus dari `backend/package.json`; `pnpm install` + `prisma validate` sukses, seluruh tes hijau.

### 8.3 File diubah (sesi lanjutan)
- `backend/src/modules/complaint/complaint.controller.js`, `complaint.route.js`
- `backend/src/modules/consultation/consultation.controller.js`, `consultation.route.js`
- `backend/src/common/utils/branchAccess.regression-2.test.js` (baru)
- `backend/package.json`, `backend/pnpm-lock.yaml`

**Test (sesi lanjutan):** **245 suite / 2239 tes lulus.** Migration: tidak ada.
