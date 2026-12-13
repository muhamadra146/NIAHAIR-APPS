# Panduan Dukungan Pengguna — NIAHAIR ERP

- **Dokumen operasional no. 13** (rencana produksi no. 8).
- **Tanggal:** 2026-12-13
- **Untuk:** admin (Super Admin/Owner/Finance) yang membantu staf memakai aplikasi.

> Masalah teknis server → no. 10/12. Cara pakai fitur per peran → panduan staf (no. 30).

---

## 1. Keluhan umum & penyelesaian

### "Tidak bisa login"
- **Email/password salah** → sistem menjawab "Email atau password salah". Pastikan login pakai **email** (bukan nama).
- **Belum punya akun** → akun dibuat satu per satu di Pengaturan → User. Setiap karyawan wajib punya **email sendiri** (no. 5).
- **Akun dinonaktifkan** → aktifkan lagi di Pengaturan → User.
- **Lupa password** → pakai "Lupa password" di halaman login; link reset dikirim ke email (berlaku 1 jam). Setelah reset, semua sesi lama otomatis logout.

### "Reset password oleh admin"
Pengaturan → User → reset password user. Semua sesi lama user itu langsung dicabut.

### "Ganti password sendiri"
Semua peran bisa ganti password sendiri:
- Kasir / Staf Operasional / Inventory / akun tanpa data karyawan → halaman **Akun Saya** (`/akun-saya`).
- Peran lain → tab **Keamanan** di profil.
(EMP-038) Password lama salah → pesan jelas, **tidak** ter-logout.

### "Data cabang lain tidak kelihatan"
**Normal** untuk peran terkunci-cabang (Kasir, Staf Operasional, Manager, Inventory, Office) — mereka hanya melihat data cabangnya (isolasi Model B). Super Admin/Owner/Finance melihat semua cabang. Untuk daftar, peran terkunci **wajib memilih cabang** dulu.

### "Akses ditolak (403) / tombol tidak muncul"
Hak akses mengikuti **peran**. Bila fitur memang untuk peran lain, itu disengaja. Bila salah peran → ubah peran user di Pengaturan → User.

### "Invoice: Belum tersync ke Accurate"
Lihat alasannya di detail invoice / panel Antrean Sinkron. Biasanya: master item Accurate belum ber-PPN, pelanggan/unit/gudang belum ter-sync, atau token Accurate kedaluwarsa. Perbaiki di Accurate → **Retry** (no. 12 §3).

### "Tidak bisa unggah file"
Hanya **gambar (JPG/PNG/WEBP/HEIC)**, dan **PDF** untuk surat sakit; maksimal **10 MB**. Tipe lain ditolak dengan pesan jelas.

### "Unduh KTP/kontrak karyawan gagal / buka tab baru"
Sudah diperbaiki (no. 28): tombol memberi link unduh 5 menit. Pastikan peran berhak (lihat file karyawan). Kasir & Staf Operasional ditolak.

### "Absensi GPS tidak sesuai"
Absensi pakai lokasi HP staf. Pastikan izin lokasi aktif dan GPS menyala.

---

## 2. Yang HANYA bisa admin lakukan
- Buat/nonaktifkan akun, atur peran, reset password user.
- Buat cabang/gudang, isi pengaturan (komisi, cuti, dll.).
- Retry sinkron Accurate, Sync Stok, Tarik Saldo DP (Super Admin/Owner).
- Koreksi komponen slip gaji, tinjau komisi retur (Finance).

---

## 3. Eskalasi ke developer
Teruskan ke developer bila:
- Error server berulang / halaman blank (sertakan langkah, waktu, peran user, dan pesan error).
- Sinkron Accurate gagal padahal master item sudah benar.
- Data terlihat hilang/dobel (jangan hapus apa pun dulu; lihat no. 14 bila perlu restore).
- Backend mati total (cek no. 15 dulu).

---

## 4. Rujukan
- Panduan staf per peran (no. 30) — langkah detail tiap fitur.
- No. 12 Operasional (Retry sync, kelola akun) · No. 14 Pemulihan Bencana.
