# CHAPTER 1 — GENERAL BUSINESS RULES

---

# 1.1 Purpose

Chapter ini mendefinisikan aturan bisnis global yang berlaku untuk seluruh modul NIAHAIR ERP.

Seluruh module wajib mengikuti aturan pada chapter ini tanpa pengecualian kecuali disebutkan secara eksplisit.

Apabila terdapat konflik antara aturan modul dengan General Rules, maka General Rules memiliki prioritas lebih tinggi.

---

# GEN-001
## Business First

### Purpose

Seluruh keputusan sistem harus mengutamakan kebutuhan operasional bisnis.

### Rule

Business Process selalu lebih penting daripada implementasi teknis.

### Applies To

Semua Module

---

# GEN-002
## Single Source of Truth

### Purpose

Menghindari inkonsistensi data.

### Rule

Setiap jenis data hanya memiliki satu sumber utama.

### Examples

Customer → Customer Module

Employee → Employee Module

Inventory → Inventory Module

Invoice → Finance Module

Treatment → Treatment Module

### Validation

Tidak boleh ada tabel lain yang menjadi sumber utama data yang sama.

---

# GEN-003
## Immutable Transaction

### Purpose

Menjamin audit trail.

### Rule

Transaction berikut tidak boleh diedit.

- Inventory Movement
- Payment
- Commission
- Payroll
- Audit Log
- Sync Log

Jika terjadi kesalahan.

Harus dibuat transaksi koreksi.

Tidak boleh UPDATE data historis.

---

# GEN-004
## Audit Required

### Rule

Seluruh transaksi penting wajib memiliki audit.

Minimal.

- Created By
- Created At

Jika data dapat diubah.

Tambahkan.

- Updated By
- Updated At

Jika transaksi kritikal.

Tambahkan.

- Reason

---

# GEN-005
## Branch Ownership

### Rule

Seluruh transaksi operasional wajib memiliki Branch.

Contoh.

Appointment

Treatment

Invoice

Payment

Attendance

Inventory

Exception.

Master Data Global.

---

# GEN-006
## UUID Standard

### Rule

Seluruh Primary Key menggunakan UUID.

Tidak menggunakan Auto Increment.

---

# GEN-007
## Soft Delete Policy

### Rule

Master Data tidak boleh Hard Delete.

Gunakan.

isActive

atau

deletedAt

Hard Delete hanya diperbolehkan untuk.

- Temporary File
- Cache
- Failed Queue
- Testing Data

---

# GEN-008
## Status Workflow

### Rule

Status tidak boleh melompati workflow.

Contoh.

BOOKED

↓

CHECK_IN

↓

IN_PROGRESS

↓

COMPLETED

Tidak boleh.

BOOKED

↓

COMPLETED

langsung.

---

# GEN-009
## Business Validation

### Rule

Semua Business Validation dilakukan di Backend.

Frontend hanya membantu UX.

Backend tetap menjadi sumber validasi.

---

# GEN-010
## Transaction Safety

### Rule

Semua operasi multi tabel wajib menggunakan Database Transaction.

Jika satu proses gagal.

Seluruh transaksi dibatalkan.

---

# GEN-011
## Multi Branch Ready

### Rule

Seluruh fitur baru harus mempertimbangkan Multi Branch.

Developer tidak boleh membuat fitur yang hanya bekerja pada satu branch.

---

# GEN-012
## Multi Warehouse Ready

### Rule

Seluruh fitur Inventory harus mendukung Multi Warehouse.

Warehouse tidak sama dengan Branch.

---

# GEN-013
## Permission Required

### Rule

Seluruh endpoint harus memiliki validasi Permission.

Frontend tidak boleh menjadi satu-satunya validasi.

---

# GEN-014
## Authentication Required

### Rule

Seluruh endpoint bisnis memerlukan Authentication.

Exception.

Login.

Health Check.

Public API tertentu.

---

# GEN-015
## Branch Access Validation

### Rule

User hanya dapat mengakses Branch yang dimiliki.

SUPER_ADMIN dapat mengakses seluruh Branch.

---

# GEN-016
## ERP Workflow

### Rule

Seluruh transaksi mengikuti workflow ERP.

Customer

↓

Appointment

↓

Treatment

↓

Inventory

↓

Invoice

↓

Payment

↓

Commission

↓

Payroll

Tidak boleh dibalik.

---

# GEN-017
## Event Driven

### Rule

Perubahan besar menghasilkan Business Event.

Contoh.

Treatment Completed.

↓

Inventory Movement.

↓

Commission.

↓

Customer Timeline.

---

# GEN-018
## Inventory Integrity

### Rule

Inventory tidak boleh berubah secara langsung.

Seluruh perubahan Inventory berasal dari Inventory Movement.

---

# GEN-019
## Financial Integrity

### Rule

Invoice.

Payment.

Deposit.

Commission.

Payroll.

Harus selalu dapat ditelusuri asal transaksinya.

---

# GEN-020
## No Duplicate Transaction

### Rule

Seluruh transaksi harus bersifat Idempotent jika memungkinkan.

Contoh.

Inventory Generation.

Commission Generation.

Sync Accurate.

Payment Callback.

---

# GEN-021
## Time Standard

### Rule

Semua waktu menggunakan UTC di database.

Frontend melakukan konversi ke timezone pengguna.

---

# GEN-022
## Currency Standard

### Rule

Seluruh transaksi menggunakan mata uang dasar perusahaan.

Future.

Multi Currency.

---

# GEN-023
## Decimal Precision

### Rule

Seluruh Quantity.

Weight.

Price.

Cost.

Menggunakan Decimal.

Tidak menggunakan Float.

---

# GEN-024
## Read vs Write

### Rule

Data Reporting tidak boleh mengubah transaksi.

Reporting hanya membaca.

---

# GEN-025
## Configuration Driven

### Rule

Nilai yang sering berubah harus berasal dari Configuration.

Bukan Hardcoded.

---

# GEN-026
## Responsive Required

### Rule

Seluruh halaman wajib dapat digunakan pada.

Desktop.

Tablet.

Mobile.

---

# GEN-027
## Accessibility

### Rule

Seluruh halaman minimal memenuhi.

Keyboard Navigation.

Focus Ring.

Contrast.

---

# GEN-028
## Performance Target

### Rule

Operasional harian.

Search.

Save.

Update.

Harus terasa instan.

Target.

<500ms.

---

# GEN-029
## Documentation Required

### Rule

Perubahan Business Rule wajib memperbarui.

Business Rules.

Blueprint.

Architecture Decision.

Jika diperlukan.

---

# GEN-030
## Blueprint Compliance

### Rule

Seluruh implementasi harus mengikuti.

ERP Blueprint.

Business Rules.

Architecture Decisions.

Jika implementasi berbeda.

Blueprint harus diperbarui terlebih dahulu.

---

# CHAPTER 1 SUMMARY

Chapter ini berlaku untuk seluruh domain:

- CRM
- Customer
- Employee
- Appointment
- Schedule
- Treatment
- Inventory
- Finance
- HR
- Production
- Administration
- Platform Services

Tidak ada modul yang boleh melanggar General Business Rules kecuali disebutkan secara eksplisit dalam dokumentasi.

# CHAPTER 2 — CUSTOMER BUSINESS RULES

---

# 2.1 Purpose

Customer merupakan pusat seluruh aktivitas bisnis NIAHAIR ERP.

Seluruh transaksi bisnis harus selalu berhubungan dengan Customer.

Customer bukan hanya identitas, tetapi merupakan sumber riwayat layanan, transaksi, pembayaran, dan hubungan bisnis jangka panjang.

---

# CRM-001
## Customer Identity

### Purpose

Menjamin setiap customer memiliki identitas tunggal.

### Business Rule

Satu customer hanya boleh memiliki satu identitas dalam sistem.

Tidak boleh membuat customer baru apabila customer yang sama sudah ada.

### Validation

Backend wajib melakukan pencarian berdasarkan:

- Mobile Phone
- WhatsApp
- Email (jika tersedia)

### Exception

SUPER_ADMIN tetap tidak diperbolehkan membuat customer duplikat.

### Related

Appointment

Invoice

Deposit

Treatment

---

# CRM-002
## Customer Number

### Purpose

Seluruh customer memiliki nomor unik.

### Rule

Customer Number dibuat otomatis oleh sistem.

Format mengikuti konfigurasi perusahaan.

Contoh.

```
CUS-000001
```

Nomor customer tidak boleh berubah setelah dibuat.

**Nomor final mengikuti Accurate (keputusan owner 2026-10-18).** Nomor `CUS-xxxxxx` hanya nomor sementara selama pelanggan belum tersinkron. Setelah berhasil dikirim ke Accurate, nomor diganti satu kali dengan nomor pelanggan Accurate (`C.xxxxx`) dan sejak itu tidak berubah lagi. Perubahan data pelanggan (nama, HP, email, alamat, kota, provinsi, catatan) ikut dikirim ke Accurate tanpa mengubah nomornya.

---

# CRM-003
## Customer Status

Customer memiliki status.

ACTIVE

INACTIVE

BLACKLIST (Future)

DELETED (Soft Delete)

Customer INACTIVE tidak dapat membuat Appointment baru.

History tetap dapat dilihat.

---

# CRM-004
## Customer Cannot Be Hard Deleted

Customer tidak boleh dihapus secara permanen.

Gunakan:

isActive = false

atau

deletedAt

Karena Customer memiliki relasi dengan transaksi bisnis.

---

# CRM-005
## Customer Phone Number

Nomor telepon merupakan identitas utama customer.

Nomor telepon harus unik.

Format mengikuti standar Indonesia.

Contoh.

```
08xxxxxxxxxx

atau

628xxxxxxxxxx
```

Keunikan dicek pada bentuk baku: `08xx`, `628xx`, dan `+62 8xx` (spasi/tanda hubung diabaikan) dianggap nomor yang sama; nomor baru disimpan sebagai `628xx`. Email pelanggan dibandingkan tanpa beda huruf besar/kecil (CRM-001).

---

# CRM-006
## Customer Timeline

Setiap aktivitas customer harus masuk Timeline.

Minimal.

- Customer Created
- Appointment Created
- Appointment Cancelled
- Check In
- Treatment Started
- Treatment Completed
- Invoice Created
- Deposit Applied
- Payment Received

Timeline tidak boleh diedit.

---

# CRM-007
## Customer 360

Customer Detail harus menampilkan.

Overview

Appointment

Treatment

Invoice

Payment

Deposit

Photos

Timeline

Notes

Semua berasal dari data transaksi.

Tidak boleh disimpan secara duplikat.

### Susunan halaman detail pelanggan (keputusan owner 2026-11-24)

Informasi di atas ditampilkan dalam **5 tab** agar mudah dipakai, tanpa ada data yang hilang:

- **Kartu ringkasan di atas:** Kunjungan, Kunjungan Terakhir, Total Belanja, Saldo Deposit, Tagihan Terbuka. **Kunjungan dihitung dari invoice yang tidak dibatalkan** (bukan booking selesai) supaya pelanggan walk-in tanpa booking ikut terhitung; dua invoice di hari yang sama (WIB) = satu kunjungan.
- **Ringkasan:** data pelanggan yang terisi (termasuk kolom **Catatan** dari kartu pelanggan Accurate) + satu baris "Belum diisi: …", dan kartu **Membership** (tetapkan / ganti / batalkan untuk peran yang berwenang).
- **Riwayat Treatment** (Treatment + Invoice + Payment): satu kartu per invoice — tanggal, cabang, treatment beserta jumlah & satuan, staf yang mengerjakan (dari Input Pekerjaan), total & status bayar; bahan baku tidak ditampilkan.
- **Booking** (Appointment + Photos): booking beserta layanan, staf yang dijadwalkan, alamat home service, dan foto booking.
- **Catatan** (Notes): Catatan Klien (konsultasi + foto before/after) dan catatan umum dalam satu tab.
- **Deposit**.

Tab **Timeline**, **Treatment** (sesi internal tanpa nama treatment), **Foto**, dan **Membership** dihapus/digabung karena isinya dobel; kartu **Preferensi** dihapus karena tidak pernah diisi. Tombol **+ Booking / + Invoice / + Deposit** membuka formulir dengan pelanggan ini sudah terisi.

---

# CRM-008
## Customer Notes

Customer dapat memiliki banyak Notes.

Setiap Note memiliki.

- Author
- Created At
- Content

Note tidak boleh diubah tanpa audit.

### Catatan Klien (Consultation Note) — hak akses (keputusan owner 2026-10-17)

- Buat: SUPER_ADMIN, OWNER, MANAGER, CASHIER; staf lain hanya untuk invoice yang ia tangani (pembuat invoice / staf booking / Input Job).
- Ubah & hapus (termasuk foto before/after): penulis catatan, atau SUPER_ADMIN / OWNER / MANAGER.
- FINANCE dan OFFICE: hanya lihat. INVENTORY: tidak punya akses.
- Saat diedit, penulis asli (Diisi oleh) dan tanggal isi tidak boleh berubah. Tidak ada kolom editor terpisah; waktu perubahan terakhir tercatat di Updated At.
- Pilihan "Lainnya" wajib disertai keterangan.

---

# CRM-009
## Customer Photos

Customer dapat memiliki banyak foto.

Jenis.

Profile

Reference Hair

Hair Condition

Before

After

Semua media disimpan di Cloudflare R2.

---

# CRM-010
## Customer Appointment History

Seluruh Appointment menjadi bagian dari riwayat Customer.

Appointment tidak boleh dipindahkan ke Customer lain.

---

# CRM-011
## Customer Treatment History

Seluruh Treatment menjadi bagian permanen Customer History.

Treatment tidak boleh dihapus.

---

# CRM-012
## Customer Financial History

Customer memiliki histori.

Invoice

Deposit

Payment

Refund (Future)

Semua histori bersifat immutable.

---

# CRM-013
## Customer Merge (Future)

Jika terdapat Customer duplikat.

Gunakan Merge.

Bukan Delete.

Seluruh transaksi dipindahkan.

Customer lama menjadi.

MERGED

---

# CRM-014
## Customer Membership

Satu Customer hanya memiliki satu Membership aktif.

Membership mempengaruhi.

Harga

Benefit

Promo

### Diskon Membership (keputusan user 2026-10-14)

- Setiap paket punya **satu** diskon: persen atau nominal (Rp).
- Setiap paket menentukan sendiri **kategori item yang dapat diskon** (Pengaturan → Membership → "Diskon Berlaku Untuk Kategori"). Mencentang kategori induk (mis. RAMBUT) mencakup seluruh sub-kategorinya, termasuk sub-kategori baru. Contoh: GOLD = JASA (semua treatment); PLATINUM = JASA + RAMBUT.
- Item bertanda **"Tidak kena diskon member"** tidak pernah didiskon walaupun kategorinya dicentang. Tanda diatur per item di Komisi → Master Item. Awalnya ditandai: Ongkos PP, Service Charge, semua jenis Charge (termasuk Charge Lembur), dan Cancel Hairstylist.
- Bahan baku yang dipakai saat treatment tidak pernah kena diskon membership.
- Diskon persen dihitung per item yang dapat diskon. Diskon nominal dipotong dari total invoice dan dibatasi total item yang dapat diskon; saat dikirim ke Accurate dibagi proporsional ke item tersebut.
- Paket baru default mencentang kategori JASA. Paket tanpa kategori tidak memberi diskon apa pun.
- Hanya Super Admin, Owner, Manager, dan Finance yang dapat mengubah data item (kategori komisi & tanda diskon member).
- **Diskon manual vs diskon membership persen (keputusan owner 2026-10-23):** pada item yang dapat diskon member, bila kasir memberi diskon manual (persen atau nominal), baris memakai **yang nominalnya lebih besar** — diskon membership (harga × qty × persen paket, dibulatkan ke rupiah) atau diskon manual. Tidak pernah ditumpuk; bila sama besar dihitung sebagai diskon membership. Yang dipakai dicatat sesuai jenisnya (diskon membership atau diskon item) di invoice, struk, dan laporan. Contoh Gold 10%, layanan Rp 500.000: manual 20% → diskon item Rp 100.000; manual 5% → diskon membership Rp 50.000; manual Rp 30.000 → diskon membership Rp 50.000; manual Rp 80.000 → diskon item Rp 80.000. Item yang tidak dapat diskon member hanya memakai diskon manual.
- Mengedit invoice member setelah membership pelanggan berakhir/dibatalkan tetap memakai paket membership asal invoice.
- **Masa berlaku (keputusan owner 2026-10-23):** membership berlaku sampai **akhir hari WIB (23:59:59 WIB)** pada tanggal kedaluwarsa = tanggal penetapan/perpanjangan (WIB) + durasi hari paket. Contoh: ditetapkan 23 Okt 2026, 365 hari → berlaku sepanjang 23 Okt 2027, tidak berlaku mulai 24 Okt 2027 00:00 WIB.
- **Tanggal mulai untuk member lama (keputusan owner 2026-12-04, rencana production no. 13):** saat menetapkan membership, **Owner / Super Admin** boleh mengisi **tanggal mulai** (tanggal beli asli) agar member yang sudah ada sebelum aplikasi dipakai tidak mendapat masa berlaku penuh lagi. Kedaluwarsa = tanggal mulai + durasi paket (aturan akhir hari WIB di atas). Tanggal mulai tidak boleh di masa depan; bila masa berlakunya sudah habis, penetapan ditolak. Manager & peran lain tidak bisa mengisi tanggal mulai (selalu mulai hari ini).

### Paket Membership (keputusan owner 2026-10-18)

- Nama paket wajib diisi dan unik (tanpa beda huruf besar/kecil).
- Paket yang **pernah dipakai** pelanggan (ada riwayat langganan apa pun statusnya) **tidak boleh dihapus** agar riwayat tetap tersimpan. Paket yang belum pernah dipakai boleh dihapus.
- Paket bisa **dinonaktifkan / diaktifkan kembali** (tombol Nonaktifkan / Aktifkan di Pengaturan → Membership; Super Admin, Owner, Manager). Paket nonaktif tidak bisa dipilih saat menetapkan atau mengganti membership pelanggan; membership pelanggan yang sedang berjalan pada paket itu tetap berlaku sampai habis. Daftar paket di Pengaturan default menampilkan yang Aktif dengan filter Aktif / Nonaktif / Semua (keputusan user 2026-10-19).

---

# CRM-015
## Customer Loyalty

Future.

Point hanya bertambah melalui transaksi valid.

Point tidak boleh diinput manual.

---

# CRM-016
## Customer Blacklist

Future.

Customer dapat diblokir.

Customer BLACKLIST tidak dapat.

Booking

Treatment

Invoice

Sebelum status dicabut.

---

# CRM-017
## Customer Search

Customer dapat dicari berdasarkan.

Customer Number

Nama

Nomor HP

WhatsApp

Email

Search harus cepat.

Target.

<300ms

---

# CRM-018
## Customer Ownership

Customer bersifat Global.

Tidak dimiliki oleh satu Branch.

Seluruh Branch dapat melayani Customer yang sama.

History tetap menunjukkan Branch asal transaksi.

---

# CRM-019
## Customer Branch History

Customer tidak memiliki Home Branch.

Customer dapat bertransaksi di banyak Branch.

Seluruh transaksi tetap menyimpan Branch masing-masing.

---

# CRM-020
## Customer Birth Date

Tanggal lahir bersifat opsional.

Jika tersedia.

Digunakan untuk.

Birthday Reminder

Birthday Promotion

Customer Analytics

---

# CRM-021
## Customer Gender

Gender digunakan untuk.

Reporting

Marketing

Analytics

Tidak mempengaruhi workflow bisnis.

---

# CRM-022
## Customer Contact Information

Customer dapat memiliki.

Phone

WhatsApp

Email

Address

City

Province

Semua bersifat editable.

Perubahan harus memiliki Updated At.

---

# CRM-023
## Customer Active Validation

Appointment baru hanya dapat dibuat untuk Customer ACTIVE.

Jika Customer INACTIVE.

Return.

422 Validation Error.

---

# CRM-024
## Customer Transaction Integrity

Customer tidak boleh diganti setelah transaksi selesai.

Contoh.

Invoice.

Treatment.

Payment.

Mengubah Customer harus melalui proses koreksi bisnis.

---

# CRM-025
## Customer Analytics

Customer Analytics dihitung dari transaksi.

Contoh.

Last Visit

Visit Count

Total Spending

Average Spending

Favorite Service

Favorite Stylist

Semua dihitung.

Tidak disimpan manual.

---

# CRM-026
## Customer Privacy

Data customer hanya dapat diakses oleh Role yang memiliki permission.

Contoh.

Reception.

Manager.

Owner.

Salary dan Payroll tidak boleh terlihat dari Customer Module.

### Staff Operasional — lihat data pelanggan tanpa data penting (keputusan owner 2026-11-24)

Tujuan: staf perlu tahu riwayat klien (treatment sebelumnya) sebelum mengerjakan.

- STAFF_OPERASIONAL dapat membuka menu **Pelanggan** (daftar & detail) **hanya lihat**: tidak bisa menambah, mengubah, atau menambah catatan.
- Yang terlihat: nama, nomor pelanggan (C.xxxxx), jenis kelamin, **Catatan pelanggan** (kolom Catatan di tab Lain-lain kartu pelanggan Accurate), membership (tanpa harga paket), riwayat booking, riwayat treatment, foto, Catatan Klien, catatan umum (baca saja), dan **invoice tanpa harga** — nomor, tanggal, cabang, serta treatment/barang beserta jumlah & satuannya (bahan baku tidak ditampilkan).
- Yang tidak terlihat: No. HP, email, alamat, kota, provinsi, tanggal lahir, pesan gagal sinkron Accurate; harga, diskon, total, status bayar, dan pembayaran invoice; Total Belanja; harga paket membership; deposit (tab Deposit, saldo, dan filter deposit).
- Data kontak pelanggan **dibuang dari respons server** untuk STAFF_OPERASIONAL di **semua halaman** yang memuat pelanggan (Booking Harian, detail booking, Catatan Klien, Input Pekerjaan, dll.), bukan sekadar disembunyikan di layar.
- **Pengecualian — alamat home service tetap terlihat** (keputusan owner 2026-11-24): tim perlu tahu alamat tujuan. Yang terlihat adalah **Alamat HS di booking** home service (diisi otomatis dari alamat pelanggan saat booking dibuat, bisa diubah kasir), di Booking Harian dan detail booking. Alamat di data pelanggan tetap tersembunyi.
- Pencarian pelanggan oleh STAFF_OPERASIONAL hanya lewat **nama dan nomor pelanggan** (bukan nomor HP/email), agar nomor HP tidak bisa ditebak pemiliknya. Peran lain tetap bisa mencari lewat HP & email (CRM-017).

---

# CRM-027
## Customer Import

Future.

Import Customer hanya diperbolehkan melalui template resmi.

Sistem wajib mendeteksi.

Duplicate Phone

Duplicate Email

Duplicate Customer Number

---

# CRM-028
## Customer Sync

Jika Accurate digunakan sebagai sinkronisasi Customer.

ERP tetap menjadi sumber operasional.

Sinkronisasi tidak boleh menghapus Customer lokal.

Perubahan data pelanggan di ERP dikirim ulang ke Accurate (lihat CRM-002). Bila Accurate menolak, status pelanggan menjadi "Gagal sinkron" dengan pesan dari Accurate dan dapat dikirim ulang ("Coba lagi").

---

# CRM-029
## Customer Audit

Perubahan Customer wajib mencatat.

Created By

Updated By

Created At

Updated At

---

# CRM-030
## Customer Completion Checklist

Customer dianggap valid apabila memiliki minimal.

✓ Nama

✓ Nomor HP

Opsional.

Alamat

Email

Tanggal Lahir

Gender

Catatan

Foto

---

# CHAPTER 2 SUMMARY

Customer merupakan Aggregate Root bagi seluruh modul CRM.

Seluruh aktivitas bisnis berikut harus selalu terhubung dengan Customer:

- Appointment
- Treatment
- Deposit
- Invoice
- Payment
- Customer Timeline
- Customer Photos
- Customer Notes
- Membership (Future)
- Loyalty (Future)

Customer tidak boleh diperlakukan sebagai data master biasa, tetapi sebagai pusat hubungan bisnis jangka panjang antara perusahaan dan pelanggan.

# CHAPTER 3 — APPOINTMENT BUSINESS RULES

---

# 3.1 Purpose

Appointment merupakan titik awal seluruh operasional salon.

Semua layanan yang dilakukan kepada customer harus diawali dengan Appointment.

Appointment menjadi penghubung antara Customer, Schedule, Treatment, Invoice, Payment, Commission, dan Payroll.

Appointment bukan sekadar booking, tetapi merupakan awal lifecycle layanan customer.

---

# APT-001
## Appointment Ownership

### Purpose

Menjamin seluruh layanan memiliki customer yang jelas.

### Business Rule

Satu Appointment hanya dimiliki oleh satu Customer.

Satu Customer dapat memiliki banyak Appointment.

Appointment tidak boleh dipindahkan ke Customer lain setelah Treatment dimulai.

---

# APT-002
## Appointment Number

Setiap Appointment memiliki nomor unik.

Contoh.

```
APT-20260628-0001
```

Nomor dibuat otomatis.

Tidak boleh berubah.

---

# APT-003
## Appointment Status

Appointment memiliki lifecycle berikut.

```
BOOKED

↓

CONFIRMED

↓

CHECK_IN

↓

IN_PROGRESS

↓

COMPLETED
```

Workflow alternatif.

```
BOOKED

↓

CANCELLED
```

atau

```
BOOKED

↓

NO_SHOW
```

Status tidak boleh melompati workflow.

---

# APT-004
## Booking Validation

Appointment hanya dapat dibuat apabila.

✓ Customer aktif

✓ Branch aktif

✓ Minimal satu Service dipilih

✓ Tanggal valid

✓ Jam valid

---

# APT-005
## Appointment Date

Appointment hanya boleh dibuat pada tanggal yang valid.

Appointment tidak boleh dibuat pada tanggal lampau.

Exception.

SUPER_ADMIN.

**Status: sengaja TIDAK diterapkan (fleksibel)** — keputusan owner 2026-10-17: booking boleh dibuat/di-reschedule ke tanggal lampau (mis. input susulan). Backend tidak menolak tanggal lampau.

---

# APT-006
## Branch Required

Appointment wajib memiliki Branch.

Appointment tidak boleh berpindah Branch setelah CHECK_IN.

---

# APT-007
## Service Required

Appointment minimal memiliki satu Service.

Appointment tanpa Service tidak boleh disimpan.

**Status: sengaja TIDAK diterapkan (fleksibel)** — keputusan owner 2026-10-17: booking boleh disimpan tanpa layanan; layanan dapat dilengkapi kemudian / saat invoice dibuat.

---

# APT-008
## Staff Assignment

Staff bersifat opsional saat BOOKED.

Namun wajib sebelum Treatment dimulai.

---

# APT-009
## Staff Availability

Staff hanya dapat dipilih apabila.

- Shift tersedia
- Tidak sedang memiliki Appointment lain
- Memiliki akses ke Branch tersebut
- Status aktif

Backend menjadi validator utama.

---

# APT-010
## Appointment Duration

Durasi Appointment dihitung dari total Service.

Durasi digunakan untuk.

- Schedule
- Staff Availability
- Daily Board

---

# APT-011
## Double Booking Prevention

Seorang Staff tidak boleh memiliki dua Appointment yang waktunya bertabrakan.

Overlap sekecil apa pun dianggap konflik.

Backend wajib melakukan pengecekan.

**Status: sengaja TIDAK diterapkan (fleksibel)** — keputusan owner 2026-10-17: staf boleh dijadwalkan di dua booking yang waktunya bertabrakan; backend tidak menolak (pengaturan diserahkan ke manager/kasir).

---

# APT-012
## Multi Staff

Satu Appointment dapat memiliki lebih dari satu Staff.

Contoh.

Stylist

Assistant

Colorist

Semua Assignment disimpan pada AppointmentStaff.

---

# APT-013
## Appointment Services

Satu Appointment dapat memiliki banyak Service.

Contoh.

Hair Spa

Hair Cut

Keratin

Hair Coloring

Urutan Service harus disimpan.

---

# APT-014
## Check In

CHECK_IN hanya dapat dilakukan apabila.

Customer hadir.

Appointment belum Cancel.

Appointment belum No Show.

---

# APT-015
## Treatment Creation

Treatment hanya dapat dibuat dari Appointment.

Tidak boleh membuat Treatment tanpa Appointment.

---

# APT-016
## Appointment Completion

Appointment hanya dapat COMPLETED apabila.

Treatment telah selesai.

Semua Service selesai.

---

# APT-017
## Cancellation

Appointment dapat dibatalkan sebelum CHECK_IN.

Setelah CHECK_IN.

Gunakan workflow bisnis.

Bukan Cancel.

---

# APT-018
## No Show

Appointment dapat menjadi NO_SHOW apabila.

Customer tidak hadir.

Staff tidak memulai Treatment.

NO_SHOW tidak dapat diubah menjadi COMPLETED.

---

# APT-019
## Reschedule

Reschedule tidak membuat Appointment baru.

Appointment yang sama dipindahkan ke tanggal dan jam baru.

History wajib disimpan.

Yang boleh reschedule: Super Admin, Owner, Manager, Kasir. Office hanya melihat booking (keputusan user 2026-10-18).

---

# APT-020
## Deposit

Appointment dapat memiliki Deposit.

Deposit bersifat opsional.

Deposit belum menjadi pendapatan.

Deposit baru dianggap digunakan saat Invoice dibuat.

Tanggal deposit adalah tanggal yang diisi user (tidak boleh setelah hari ini, WIB) dan dipakai sebagai tanggal Faktur DP di Accurate. Tanggal pembayaran DP **tidak boleh sebelum tanggal deposit** — ditolak (422), tidak disesuaikan otomatis. Tanggal deposit tidak berubah saat DP dibayar atau pembayarannya dihapus (keputusan user 2026-10-23).

---

# APT-021
## Appointment Notes

Appointment dapat memiliki Notes.

Notes digunakan untuk.

- Permintaan Customer

- Alergi

- Kondisi Rambut

- Catatan Staff

---

# APT-022
## Appointment Photos

Appointment dapat memiliki foto.

Jenis.

REFERENCE

HAIR_CURRENT

Foto disimpan di Cloudflare R2.

---

# APT-023
## Reminder

Future.

Appointment menghasilkan Reminder.

- H-1

- H-0

Melalui.

WhatsApp.

Telegram.

Email.

---

# APT-024
## Daily Board

Semua Appointment aktif muncul pada Daily Board.

Status.

BOOKED

CONFIRMED

CHECK_IN

IN_PROGRESS

COMPLETED

CANCELLED dan NO_SHOW tidak ditampilkan pada board utama.

Tetapi tetap dapat dicari melalui filter.

---

# APT-025
## Timeline

Seluruh perubahan status menghasilkan Timeline.

Contoh.

Appointment Created

↓

Confirmed

↓

Check In

↓

Treatment Started

↓

Completed

Timeline bersifat immutable.

---

# APT-026
## Branch Security

User hanya dapat melihat Appointment pada Branch yang dimiliki.

SUPER_ADMIN dapat melihat seluruh Branch.

---

# APT-027
## Conflict Detection

Backend wajib mendeteksi.

- Staff bentrok

- Shift tidak sesuai

- Appointment overlap

- Branch tidak sesuai

Frontend hanya membantu menampilkan informasi.

---

# APT-028
## Financial Relation

Appointment dapat menghasilkan.

Treatment

↓

Invoice

↓

Payment

↓

Commission

↓

Payroll

Appointment tidak boleh langsung menghasilkan Payment.

---

# APT-029
## Audit

Appointment wajib memiliki.

Created By

Updated By

Created At

Updated At

Semua perubahan status dicatat pada Timeline.

---

# APT-030
## Appointment Completion Checklist

Appointment dianggap valid apabila.

✓ Customer

✓ Branch

✓ Minimal satu Service

✓ Tanggal

✓ Jam

✓ Status valid

Opsional.

Staff

Deposit

Notes

Photos

---

# CHAPTER 3 SUMMARY

Appointment merupakan pusat operasional harian salon.

Appointment menghubungkan:

Customer

↓

Schedule

↓

Treatment

↓

Inventory

↓

Invoice

↓

Payment

↓

Commission

↓

Payroll

Appointment menjadi titik awal seluruh proses layanan dan harus selalu menjadi sumber utama aktivitas operasional salon.

# CHAPTER 4 — STAFF SCHEDULE BUSINESS RULES

---

# 4.1 Purpose

Staff Schedule mengatur ketersediaan tenaga kerja pada setiap Branch.

Schedule bukan hanya kalender kerja, tetapi menjadi dasar bagi:

- Appointment Booking
- Staff Availability
- Daily Board
- Attendance
- Payroll
- Commission
- Reporting

Seluruh modul operasional harus menggunakan Staff Schedule sebagai sumber kebenaran (Source of Truth) untuk ketersediaan karyawan.

---

# SCH-001
## Schedule Ownership

### Purpose

Menjamin setiap jadwal dimiliki oleh satu karyawan.

### Business Rule

Satu Schedule hanya dimiliki oleh satu Employee.

Satu Employee dapat memiliki banyak Schedule.

Schedule disimpan per tanggal.

---

# SCH-002
## Shift Required

Setiap Schedule wajib memiliki Shift.

Shift menentukan:

- Jam Masuk
- Jam Pulang
- Working / Off
- Warna pada Roster

Shift tidak boleh kosong apabila status adalah WORKING.

Jadwal WORKING tanpa shift, atau dengan shift non-kerja, ditolak (422). Jam pulang shift harus setelah jam masuk; shift lintas tengah malam tidak didukung (keputusan user 2026-10-19).

---

# SCH-003
## One Schedule Per Day

Satu Employee hanya boleh memiliki satu Schedule pada tanggal yang sama.

Validation.

```
employeeId + workDate

UNIQUE
```

---

# SCH-004
## Home Branch

Employee memiliki satu Home Branch.

Home Branch digunakan untuk:

- Payroll
- Attendance
- Reporting

Schedule tidak wajib berada di Home Branch.

---

# SCH-005
## Branch Access

Employee hanya dapat dijadwalkan pada Branch yang terdapat pada Employee Branch Access.

Jika Branch tidak termasuk access.

Return.

```
422 Validation Error
```

---

# SCH-006
## Working Branch

Working Branch adalah Branch tempat Employee bekerja pada tanggal tertentu.

Working Branch dapat berbeda dengan Home Branch.

Contoh.

```
Home Branch

↓

Cipete

Hari Senin

↓

Kemang

Hari Selasa

↓

Kelapa Gading
```

---

# SCH-007
## Shift Working Hours

Shift menentukan jam kerja resmi.

Contoh.

```
S1

09:00

↓

18:00

S2

10:00

↓

19:00

OFF

Tidak bekerja
```

Jam kerja berasal dari Shift.

Bukan dari Schedule.

---

# SCH-008
## OFF Shift

Shift OFF berarti.

Employee tidak tersedia.

Employee tidak dapat menerima Appointment.

---

# SCH-009
## Leave Schedule

Status LEAVE berarti.

Employee tidak bekerja.

Tidak dapat menerima Appointment.

Payroll mengikuti aturan Leave.

Status CUTI (LEAVE), IZIN, dan SAKIT **hanya berasal dari pengajuan yang disetujui** — tidak bisa diatur manual di roster (validasi & UI); roster tetap menampilkannya dengan label masing-masing (keputusan user 2026-10-19).

---

# SCH-010
## Available Staff

Employee dianggap Available apabila memenuhi seluruh syarat berikut.

✓ Employee Active

✓ Branch Access

✓ Memiliki Schedule

✓ Shift Working

✓ Jam Appointment berada di dalam Shift

✓ Tidak memiliki Appointment overlap

---

# SCH-011
## Shift Coverage

Appointment harus berada di dalam jam Shift.

Contoh.

Shift.

```
09:00

↓

18:00
```

Appointment.

```
10:00

↓

12:00

✓
```

Appointment.

```
17:30

↓

19:00

✗
```

Karena melewati Shift.

---

# SCH-012
## Appointment Conflict

Employee tidak boleh memiliki Appointment yang bertabrakan.

Overlap sekecil apa pun dianggap konflik.

Backend menjadi validator utama.

---

# SCH-013
## Multi Staff

Satu Appointment dapat menggunakan banyak Employee.

Namun setiap Employee tetap diperiksa Availability secara individual.

---

# SCH-014
## Roster

Roster menampilkan Schedule seluruh Employee.

Grid.

```
Employee

↓

Date

↓

Shift
```

Roster bukan Attendance.

---

# SCH-015
## Shift Master

Shift merupakan Master Data.

Shift dapat diubah.

Namun apabila sudah digunakan.

Field berikut terkunci.

- Code
- Start Time
- End Time
- Working Flag

Yang masih boleh diubah.

- Name
- Color
- Active Status

---

# SCH-016
## Shift History

Perubahan Shift tidak mengubah Schedule lama.

Schedule selalu menyimpan referensi ke Shift yang berlaku saat itu.

---

# SCH-017
## Shift Deactivation

Shift yang sudah digunakan.

Tidak boleh dihapus.

Hanya boleh.

```
isActive = false
```

---

# SCH-018
## Schedule Generation

Future.

Schedule dapat dibuat otomatis.

Contoh.

```
Senin

↓

Jumat

↓

Shift Pagi

Sabtu

↓

Shift Siang
```

---

# SCH-019
## Schedule Copy

Future.

Schedule dapat disalin.

Hari ini.

↓

Minggu depan.

"Salin Minggu Lalu" tidak menyalin hari Cuti / Izin / Sakit dan tidak menimpa hari Cuti / Izin / Sakit minggu tujuan; jumlah hari yang dilewati dilaporkan (keputusan user 2026-10-19).

---

# SCH-020
## Holiday

Future.

Hari Libur Nasional.

Employee tidak otomatis OFF.

Manager tetap menentukan Schedule.

Daftar Hari Libur dikelola oleh Super Admin, Owner, dan Manager (keputusan user 2026-10-15).

---

# SCH-021
## Attendance Relation

Attendance berasal dari Schedule.

Schedule.

↓

Clock In

↓

Clock Out

↓

Attendance

Attendance tidak boleh dibuat tanpa Schedule.

---

# SCH-022
## Payroll Relation

Payroll menggunakan Schedule sebagai dasar.

Bukan Appointment.

Komponen.

Hari Kerja.

Jam Kerja.

Lembur.

Leave.

---

# SCH-023
## Commission Relation

Schedule tidak menentukan Commission.

Namun Employee harus memiliki Schedule valid agar dapat menerima Assignment Treatment.

---

# SCH-024
## Schedule Audit

Semua perubahan Schedule mencatat.

- Created By
- Updated By
- Created At
- Updated At

---

# SCH-025
## Schedule Completion Checklist

Schedule dianggap valid apabila memiliki.

✓ Employee

✓ Work Date

✓ Branch

✓ Shift

✓ Status

Opsional.

Notes

---

# CHAPTER 4 SUMMARY

Staff Schedule merupakan sumber utama ketersediaan tenaga kerja.

Schedule digunakan oleh:

- Appointment
- Daily Board
- Available Staff
- Attendance
- Payroll
- Reporting

Schedule bukan Attendance.

Schedule bukan Payroll.

Schedule merupakan fondasi Workforce Planning pada NIAHAIR ERP.

# CHAPTER 5 — TREATMENT BUSINESS RULES

---

# 5.1 Purpose

Treatment merupakan proses utama layanan kepada Customer.

Treatment dimulai setelah Appointment melakukan Check In dan berakhir ketika seluruh layanan selesai dilakukan.

Treatment menjadi dasar bagi:

- Customer History
- Material Usage
- Inventory Movement
- Commission
- Payroll
- Analytics

Treatment bukan hanya aktivitas pelayanan, tetapi merupakan proses operasional yang harus dapat diaudit secara penuh.

---

# TRT-001
## Treatment Source

### Purpose

Menjamin seluruh Treatment memiliki asal yang jelas.

### Business Rule

Treatment hanya dapat dibuat dari Appointment.

Tidak boleh membuat Treatment secara manual tanpa Appointment.

---

# TRT-002
## One Treatment Session

Satu Appointment hanya memiliki satu Treatment Session aktif.

Treatment Session menjadi induk seluruh aktivitas treatment.

---

# TRT-003
## Treatment Lifecycle

Treatment memiliki workflow berikut.

```
PENDING

↓

READY

↓

IN_PROGRESS

↓

COMPLETED
```

Workflow alternatif.

```
PENDING

↓

CANCELLED
```

Status tidak boleh melompati tahapan.

---

# TRT-004
## Treatment Start

Treatment hanya dapat dimulai apabila.

✓ Appointment CHECK_IN

✓ Customer hadir

✓ Branch valid

---

# TRT-005
## Staff Assignment Required

Treatment wajib memiliki minimal satu Staff sebelum dapat dimulai.

Jenis Staff dapat berupa.

- Stylist
- Assistant
- Colorist

Jika tidak ada Staff.

Return.

```
422 Validation Error
```

---

# TRT-006
## Staff Availability

Staff yang ditugaskan harus.

✓ Active

✓ Memiliki Schedule

✓ Memiliki Branch Access

✓ Tidak bentrok Appointment

---

# TRT-007
## Multiple Staff

Satu Treatment dapat memiliki banyak Staff.

Contoh.

```
Stylist

Assistant

Colorist
```

Semua Assignment dicatat.

---

# TRT-008
## Assignment History

Perubahan Assignment tidak menghapus histori.

Tambah.

Ganti.

Hapus.

Semua dicatat pada Timeline.

---

# TRT-009
## Treatment Services

Treatment memiliki satu atau lebih Service.

Contoh.

Hair Spa

Hair Cut

Keratin

Hair Coloring

Hair Extension

---

# TRT-010
## Service Sequence

Urutan Service harus dipertahankan.

Contoh.

```
Clarifying Shampoo

↓

Keratin

↓

Blow Dry

↓

Flat Iron
```

Sequence digunakan untuk SOP.

---

# TRT-011
## Material Usage

> ⚠️ **DIHAPUS 2026-12-13 (berlaku TRT-011 s/d TRT-014).** Fitur Material Usage sudah tidak dipakai dan kodenya dihapus: endpoint `/treatment-sessions/:id/material-usages`, `/material-usage-items`, tab Materials di UI, serta gerakan stok `SERVICE_USAGE` tidak ada lagi. Tabel `MaterialUsage`/`MaterialUsageItem` masih ada di skema tapi dormant. Biaya bahan baku kini dicatat lewat baris invoice `isMaterial` (harga Rp 0, lihat FIN-043). Teks di bawah = desain historis.

Setiap Service dapat menggunakan Material.

Material berasal dari Service BOM.

Contoh.

Keratin.

↓

Keratin Liquid

↓

Hair Serum

↓

Mask

↓

Shampoo

---

# TRT-012
## Manual Material

Staff dapat menambah Material tambahan.

Contoh.

Extra Serum.

Extra Color.

Semua tambahan dicatat.

---

# TRT-013
## Material Validation

Material tidak boleh melebihi stok tersedia.

Jika stok tidak cukup.

Treatment tetap dapat berlangsung.

Namun Inventory Movement gagal dan menghasilkan Warning (configurable).

---

# TRT-014
## Material Usage Audit

Setiap Material Usage mencatat.

- Item

- Qty

- Unit

- Employee

- Timestamp

Material tidak boleh dihapus setelah Treatment selesai.

---

# TRT-015
## Treatment Notes

Treatment dapat memiliki Notes.

Contoh.

Hair Condition.

Allergy.

Special Request.

Recommendation.

---

# TRT-016
## Treatment Photos

Treatment dapat memiliki banyak Photo.

Kategori.

BEFORE

PROCESS

AFTER

REFERENCE

DETAIL

Semua foto disimpan di Cloudflare R2.

---

# TRT-017
## Timeline

Seluruh aktivitas menghasilkan Timeline.

Contoh.

Treatment Created

↓

Started

↓

Staff Assigned

↓

Material Added

↓

Photo Uploaded

↓

Completed

Timeline bersifat immutable.

---

# TRT-018
## Elapsed Time

Treatment menyimpan.

Started At

Completed At

Duration dihitung otomatis.

---

# TRT-019
## Pause (Future)

Treatment dapat di Pause.

Status.

```
IN_PROGRESS

↓

PAUSED

↓

IN_PROGRESS
```

Seluruh Pause dicatat.

---

# TRT-020
## Treatment Completion Validation

Treatment hanya dapat COMPLETED apabila.

✓ Minimal satu Staff

✓ Semua Service selesai

✓ Tidak ada Material Pending

✓ Appointment IN_PROGRESS

---

# TRT-021
## Inventory Generation

Treatment COMPLETED menghasilkan.

Material Usage

↓

Inventory Movement

Inventory tidak dikurangi sebelum Treatment selesai.

---

# TRT-022
## Commission Generation

Commission baru dibuat setelah Treatment COMPLETED.

Bukan saat Appointment dibuat.

---

# TRT-023
## Payroll Relation

Payroll menggunakan Assignment Treatment sebagai salah satu dasar perhitungan.

---

# TRT-024
## Customer History

Treatment otomatis masuk Customer History.

History tidak boleh dihapus.

---

# TRT-025
## Treatment Reopen

Treatment COMPLETED tidak boleh diedit.

Jika terjadi kesalahan.

Gunakan proses Reopen (future, permission khusus).

---

# TRT-026
## Cancellation

Treatment hanya dapat dibatalkan sebelum IN_PROGRESS.

Setelah dimulai.

Gunakan workflow bisnis.

---

# TRT-027
## Branch Integrity

Treatment tidak boleh berpindah Branch.

Branch mengikuti Appointment.

---

# TRT-028
## Photo Security

Photo hanya boleh.

JPG

PNG

WEBP

Ukuran maksimum mengikuti konfigurasi sistem.

---

# TRT-029
## Treatment Audit

Treatment mencatat.

Created By

Updated By

Started By

Completed By

Created At

Started At

Completed At

---

# TRT-030
## Treatment Analytics

Analytics dihitung dari Treatment.

Contoh.

- Total Treatment

- Average Duration

- Favorite Service

- Favorite Stylist

- Material Consumption

- Revenue per Treatment

Analytics tidak menjadi sumber transaksi.

---

# TRT-031
## Inventory Consistency

Material Usage tidak boleh langsung mengurangi Inventory.

Seluruh perubahan stok harus melalui Inventory Movement.

---

# TRT-032
## Financial Relation

Treatment tidak menghasilkan Payment.

Treatment menghasilkan Invoice.

Invoice menghasilkan Payment.

---

# TRT-033
## Service Cost

Biaya Material dihitung berdasarkan Inventory Cost.

Tidak berdasarkan harga jual.

---

# TRT-034
## Quality Control (Future)

Treatment dapat memiliki hasil QC.

Status.

PASS

REWORK

FAILED

---

# TRT-035
## Treatment Completion Checklist

Treatment dianggap valid apabila memiliki.

✓ Appointment

✓ Customer

✓ Branch

✓ Minimal satu Staff

✓ Minimal satu Service

✓ Status valid

Opsional.

Notes

Photos

Material tambahan

---

# CHAPTER 5 SUMMARY

Treatment merupakan inti operasional NIAHAIR ERP.

Treatment menghubungkan:

Customer

↓

Appointment

↓

Staff

↓

Material Usage

↓

Inventory Movement

↓

Commission

↓

Payroll

↓

Customer History

Seluruh aktivitas layanan harus melalui Treatment agar data operasional, inventori, dan keuangan tetap konsisten.

# CHAPTER 6 — INVENTORY BUSINESS RULES

---

# 6.1 Purpose

Inventory merupakan sistem yang mengelola seluruh persediaan barang pada NIAHAIR ERP.

Inventory menjadi sumber utama informasi stok untuk:

- Retail
- Treatment
- Production
- Warehouse
- Transfer
- Purchasing
- Reporting

Inventory harus selalu dapat diaudit.

Tidak boleh ada perubahan stok tanpa jejak transaksi.

---

# INV-001
## Inventory Ownership

### Purpose

Menjamin setiap stok memiliki lokasi yang jelas.

### Business Rule

Inventory dimiliki oleh Warehouse.

Bukan oleh Branch.

Relasi.

```

Warehouse

↓

Inventory

↓

Item

```

Satu Item dapat memiliki banyak Inventory.

---

# INV-002
## Inventory Quantity

Inventory memiliki tiga quantity.

```

Qty On Hand

Qty Reserved

Qty Available

```

Formula.

```

Qty Available

=

Qty On Hand

-

Qty Reserved

```

Frontend tidak boleh menghitung sendiri.

Backend menjadi sumber kebenaran.

---

# INV-003
## Inventory Movement

Seluruh perubahan stok harus berasal dari Inventory Movement.

Tidak boleh mengubah Qty secara langsung.

Contoh salah.

```

inventory.qtyOnHand -= 10

```

Contoh benar.

```

InventoryMovement

↓

Inventory Updated

```

---

# INV-004
## Immutable Movement

Inventory Movement bersifat immutable.

Tidak boleh.

UPDATE.

DELETE.

Jika terjadi kesalahan.

Buat Movement baru.

Jenis.

ADJUSTMENT.

---

# INV-005
## Movement Types

Movement Type resmi.

```

OPENING_BALANCE

PURCHASE

SALE

SERVICE_USAGE

PRODUCTION

TRANSFER_IN

TRANSFER_OUT

RETURN

ADJUSTMENT

SYNC

```

Tidak boleh membuat tipe bebas.

---

# INV-006
## Reference Type

Setiap Movement wajib memiliki Reference Type.

Contoh.

```

INVOICE

PURCHASE_RECEIPT

TRANSFER

TREATMENT

OPENING_BALANCE

MANUAL

SYNC

```

---

# INV-007
## Source Module

Movement juga menyimpan Source Module.

Contoh.

SALE

SERVICE

PURCHASE

TRANSFER

SYNC

PRODUCTION

OPNAME

---

# INV-008
## Inventory Integrity

Qty On Hand tidak boleh negatif.

Jika Movement menyebabkan stok negatif.

Return.

422 Validation Error.

Exception.

Konfigurasi perusahaan mengizinkan Negative Inventory.

---

# INV-009
## Reservation

Qty Reserved digunakan untuk.

Booking.

Production.

Future Reservation.

Qty Reserved tidak mengurangi Qty On Hand.

---

# INV-010
## Available Quantity

Qty Available digunakan.

Sales.

Treatment.

Production.

Validasi selalu menggunakan Qty Available.

---

# INV-011
## Warehouse Transfer

Transfer selalu menghasilkan dua Movement.

```

TRANSFER_OUT

↓

TRANSFER_IN

```

Qty diterima tidak boleh melebihi qty dikirim. Bila diterima sebagian, sisanya otomatis kembali ke gudang asal (TRANSFER_IN ke gudang asal) (keputusan user 2026-10-15).

Di Accurate, qty dokumen pengiriman (TRANSFER_OUT) disamakan dengan qty yang diterima sebelum penerimaan dikirim, sehingga sisa tidak tertahan di gudang transit dan stok Accurate sama dengan ERP. Batal terima mengembalikan qty pengiriman ke qty kirim (keputusan user 2026-10-17).

Harus berada pada Transaction yang sama.

---

# INV-012
## Opening Balance

Opening Balance hanya boleh dilakukan.

Saat implementasi.

Atau.

Stock Opname.

Dengan Permission khusus.

Opening Balance ditolak bila item di gudang tersebut sudah punya pergerakan stok; koreksi berikutnya lewat Stock Adjustment / Stock Opname (keputusan user 2026-10-15).

---

# INV-013
## Stock Adjustment

Adjustment digunakan untuk.

Selisih stok.

Barang rusak.

Barang hilang.

Correction.

Adjustment wajib memiliki Reason.

---

# INV-014
## Stock Opname

Future.

Stock Opname menghasilkan.

Adjustment Movement.

Tidak mengubah Inventory langsung.

Selisih hasil opname dikirim ke Accurate sebagai satu dokumen Penyesuaian Persediaan (Item Adjustment; lebih = penambahan, kurang = pengurangan) dengan akun penyesuaian pilihan user — tidak pernah membuat Perintah Stok Opname (mengunci seluruh gudang di Accurate). Opname tanpa selisih tidak membuat dokumen Accurate (keputusan owner 2026-10-19).

---

# INV-015
## Closing Period

Inventory Period memiliki status.

OPEN.

CLOSED.

Movement baru tidak boleh dibuat pada Period CLOSED.

Exception.

SUPER_ADMIN.

---

# INV-016
## Locked Movement

Movement yang sudah Locked.

Tidak boleh diubah.

Tidak boleh dihapus.

---

# INV-017
## Warehouse Snapshot

Movement menyimpan Warehouse Snapshot.

Walaupun Inventory berpindah.

History tetap valid.

---

# INV-018
## Costing

Movement menyimpan.

Unit Cost.

Total Cost dihitung.

Tidak disimpan.

Future.

Average Cost.

FIFO.

---

# INV-019
## Service Usage

Treatment menghasilkan.

SERVICE_USAGE Movement.

Movement dibuat setelah Treatment COMPLETED.

---

# INV-020
## Sales Movement

Invoice Paid.

↓

SALE Movement.

Movement tidak dibuat saat Draft Invoice.

---

# INV-021
## Purchase Movement

Future.

Receiving PO.

↓

PURCHASE Movement.

---

# INV-022
## Production Movement

Future.

Production.

↓

Raw Material OUT.

↓

Finished Goods IN.

Pembatalan produksi yang sudah IN_PROGRESS / QC (material sudah dikonsumsi) wajib dikonfirmasi user dan mengembalikan material ke stok dengan movement pembalik; dokumen Accurate produksi baru ada setelah COMPLETED, jadi tidak ada yang dibalik di Accurate. Hapus produksi membalik stok lalu menghapus dokumen Accurate dalam satu transaksi — gagal di Accurate = ERP tidak berubah (keputusan owner 2026-10-19).

---

# INV-023
## Return Movement

Return menghasilkan Movement.

RETURN.

Reference tetap mengarah ke transaksi asal.

Retur penjualan (FIN-042): barang / bahan baku yang dikembalikan masuk ke gudang asal penjualan (gudang gerakan SALE baris invoice), referenceType `SALES_RETURN`, harga pokok = harga pokok penjualannya. Batal retur membuat gerakan RETURN kebalikannya. Stok boleh minus seperti gerakan SALE.

Label di tab **Mutasi** (keputusan owner 2026-12-06, no. 30f) dibedakan menurut asal dokumen. Ini hanya tampilan; tipe gerakan tetap `RETURN`.

| Asal (referenceType) | Label |
|---|---|
| `SALES_RETURN` masuk / keluar | Retur Penjualan / Batal Retur Penjualan |
| `INVOICE` | Batal Penjualan (barang invoice kembali ke stok saat invoice diubah, dibatalkan, atau dihapus) |
| `TREATMENT` | Batal Pemakaian (bahan baku treatment kembali ke stok) |
| `PURCHASE_RETURN`, dokumen `PR-…` | Retur Pembelian |
| `PURCHASE_RETURN`, faktur `PI-…` | Batal Pembelian (faktur pembelian dibatalkan atau dihapus) |

---

# INV-024
## Sync Movement

Sync Accurate.

↓

SYNC Movement.

SYNC tidak boleh menghapus histori sebelumnya.

---

# INV-025
## Inventory Sync

ERP tetap menjadi Operational Inventory.

Accurate hanya Accounting Inventory.

Jika terjadi selisih.

Gunakan Adjustment.

Bukan overwrite.

---

# INV-026
## Inventory Audit

Movement wajib mencatat.

Created By Employee.

Created Source.

Timestamp.

Warehouse.

Reference.

Reason.

---

# INV-027
## Inventory Search

Inventory dapat dicari berdasarkan.

Item.

SKU.

Barcode.

Warehouse.

Category.

---

# INV-028
## Inventory Reporting

Report dihitung dari Movement.

Saldo berasal dari Inventory.

History berasal dari Inventory Movement.

---

# INV-029
## Inventory Analytics

Analytics.

Fast Moving.

Slow Moving.

Dead Stock.

Consumption.

Stock Turnover.

Tidak menjadi sumber transaksi.

---

# INV-030
## Inventory Security

Warehouse hanya dapat diakses.

User yang memiliki Branch Access.

Warehouse Permission.

---

# INV-031
## Inventory Reservation Future

Booking.

↓

Reserve Inventory.

↓

Treatment.

↓

Release Reservation.

↓

Generate Service Usage.

---

# INV-032
## Inventory Cost Future

Future Costing.

Average Cost.

FIFO.

LIFO tidak digunakan.

---

# INV-033
## Inventory Expiry Future

Item tertentu dapat memiliki.

Batch Number.

Expiry Date.

Digunakan untuk Chemical.

---

# INV-034
## Inventory Batch Future

Inventory dapat dipisahkan.

Per Batch.

Per Lot.

Per Supplier.

---

# INV-035
## Inventory Completion Checklist

Inventory dianggap valid apabila memiliki.

✓ Warehouse

✓ Item

✓ Qty On Hand

✓ Qty Reserved

✓ Qty Available

✓ Audit

✓ Movement History

---

# CHAPTER 6 SUMMARY

Inventory merupakan sumber utama data stok pada NIAHAIR ERP.

Seluruh perubahan stok harus melalui Inventory Movement.

Inventory mendukung:

- Retail
- Treatment
- Production
- Purchasing
- Warehouse
- Transfer
- Reporting
- Accurate Sync

Tidak ada proses bisnis yang boleh mengubah stok secara langsung tanpa menghasilkan Inventory Movement.

# CHAPTER 7 — FINANCE BUSINESS RULES

---

# 7.1 Purpose

Finance Module mengelola seluruh transaksi keuangan operasional pada NIAHAIR ERP.

ERP bertanggung jawab terhadap:

- Deposit
- Invoice
- Payment
- Refund (Future)
- Cash Flow (Operational)
- Accurate Synchronization

ERP bukan Accounting System.

Accounting tetap dikelola oleh Accurate.

---

# FIN-001
## Financial Source of Truth

### Purpose

Menentukan sumber utama transaksi keuangan.

### Business Rule

ERP menjadi sumber utama transaksi operasional.

Accurate menjadi sumber utama akuntansi.

ERP tidak membuat jurnal akuntansi.

---

# FIN-002
## Invoice Source

Invoice hanya dapat dibuat dari Appointment atau Treatment.

Tidak boleh membuat Invoice tanpa transaksi bisnis.

Future.

Retail Sales.

Production.

Purchase.

---

# FIN-003
## One Invoice Rule

Satu Appointment hanya memiliki satu Invoice utama.

Invoice menjadi pusat transaksi pembayaran.

---

# FIN-004
## Invoice Number

Invoice Number dibuat otomatis.

Contoh.

```
INV-20260628-0001
```

Nomor tidak boleh berubah.

---

# FIN-005
## Invoice Status

Invoice memiliki status.

```
DRAFT

↓

ISSUED

↓

PARTIALLY_PAID

↓

PAID
```

Workflow alternatif.

```
DRAFT

↓

VOID
```

Status tidak boleh melompati tahapan.

**Batal invoice yang sudah ada pembayaran (ikuti Accurate):** invoice yang masih punya pembayaran tidak bisa dibatalkan (`422` "Invoice ini sudah ada pembayaran. Hapus pembayarannya dulu, baru batalkan invoice."). Hapus pembayarannya dulu (pembayaran di Accurate ikut terhapus), baru invoice bisa dibatalkan atau dihapus. Deposit (DP) yang terpasang bukan pembayaran — invoice yang hanya memakai DP tetap bisa dibatalkan dan DP-nya dilepas (keputusan user 2026-10-17).

---

# FIN-006
## Invoice Integrity

Invoice tidak boleh dihapus setelah diterbitkan.

Jika salah.

Gunakan.

VOID.

Credit Note (Future).

---

# FIN-007
## Deposit

Deposit merupakan uang muka.

Deposit bukan pendapatan.

Deposit hanya menjadi saldo customer.

---

# FIN-008
## Deposit Creation

Deposit dapat dibuat.

Sebelum Appointment.

Saat Booking.

Saat Check In.

Deposit tidak wajib.

---

# FIN-009
## Deposit Application

Deposit hanya dapat digunakan pada Invoice Customer yang sama.

Tidak boleh dipindahkan ke Customer lain.

---

# FIN-010
## Deposit Validation

Nilai Deposit Applied.

Tidak boleh melebihi.

Outstanding Invoice.

---

# FIN-011
## Deposit Remaining

Jika Deposit lebih besar dari Invoice.

Sisa Deposit tetap menjadi saldo Customer.

---

# FIN-012
## Payment

Payment merupakan penerimaan uang.

Payment selalu mengacu pada Invoice.

Tidak boleh ada Payment tanpa Invoice.

Yang boleh mencatat pembayaran, pembayaran DP, refund, dan pembatalan: Super Admin, Owner, Manager, Kasir (keputusan user 2026-10-15).

---

# FIN-013
## Payment Number

Payment Number dibuat otomatis.

Contoh.

```
PAY-20260628-0001
```

---

# FIN-014
## Payment Method

Payment wajib memiliki Payment Method.

Contoh.

Cash.

Debit.

Credit Card.

Transfer.

QRIS.

E-Wallet.

---

# FIN-015
## Partial Payment

Invoice dapat dibayar beberapa kali.

Contoh.

```
Invoice

1.500.000

↓

Payment

500.000

↓

Outstanding

1.000.000
```

Status invoice mengikuti uang yang sudah masuk (deposit + pembayaran):

- `UNPAID` (Belum Bayar) — belum ada uang masuk.
- `PARTIAL` (Sebagian) — sudah ada uang masuk, masih ada sisa tagihan.
- `PAID` (Lunas) — sisa tagihan = 0 (FIN-016).

Invoice `PARTIAL` diperlakukan sama dengan `UNPAID`: masih bisa dibayar, diedit, dan tampil di "Perlu Dibayar".

Status ini hanya di ERP. Accurate menghitung status pelunasan sendiri dari penerimaan yang di-sync; status ERP tidak dikirim ke Accurate.

---

# FIN-016
## Full Payment

Invoice menjadi PAID apabila.

Outstanding = 0.

---

# FIN-017
## Over Payment

Total Payment.

Tidak boleh melebihi.

Invoice Total.

**Edit invoice (keputusan owner 2026-10-17):** total baru tidak boleh lebih kecil dari uang yang sudah diterima (DP terpasang + pembayaran). Ditolak `422` "Total baru (Rp X) lebih kecil dari uang yang sudah diterima (Rp Y). Hapus pembayaran / lepas DP dulu." — invoice tidak boleh diam-diam menjadi Lunas dengan kelebihan bayar.

---

# FIN-018
## Payment Void

Payment tidak boleh dihapus.

Jika salah.

Gunakan.

Void.

Refund (Future).

---

# FIN-019
## Refund

Refund menghasilkan transaksi baru.

Refund tidak menghapus Payment.

Refund invoice dilakukan lewat **Retur Penjualan** (FIN-042); refund DP lewat Deposit (FIN-040).

---

# FIN-020
## Invoice Items

Invoice terdiri dari.

Service.

Retail Product.

Discount.

Deposit Applied.

Tax (Future).

---

# FIN-021
## Discount

Discount memiliki.

Reason.

Approved By (Future).

Audit.

---

# FIN-022
## Tax

Future.

PPN.

Service Tax.

Tax dihitung pada Invoice.

PPN dibulatkan ke rupiah penuh mengikuti Accurate (keputusan user 2026-10-17).

---

# FIN-023
## Invoice Total

Formula.

```
Subtotal

-

Discount

+

Tax

-

Deposit Applied

=

Grand Total
```

---

# FIN-024
## Outstanding

Formula.

```
Grand Total

-

Payment

=

Outstanding
```

Backend menjadi sumber perhitungan.

---

# FIN-025
## Accurate Sync

Invoice PAID.

↓

Sync ke Accurate.

Jika Sync gagal.

Invoice tetap PAID.

Sync masuk Queue.

---

# FIN-026
## Payment Sync

Payment berhasil.

↓

Queue.

↓

Accurate.

Operasional tidak boleh menunggu Accurate.

---

# FIN-027
## Branch Ownership

Invoice dimiliki Branch.

Payment dimiliki Branch.

Deposit mengikuti Branch transaksi.

Customer tetap Global.

---

# FIN-028
## Cash Register (Future)

Payment dapat memiliki.

Cash Register.

Shift Kasir.

Closing Kasir.

---

# FIN-029
## Daily Closing (Future)

Kasir melakukan.

Open Cash.

↓

Transaction.

↓

Closing.

↓

Reconciliation.

---

# FIN-030
## Financial Audit

Invoice.

Payment.

Deposit.

Mencatat.

Created By.

Updated By.

Timestamp.

Reason.

---

# FIN-031
## Invoice Relation

Invoice dapat menghasilkan.

Inventory Movement.

Commission.

Customer History.

Reporting.

---

# FIN-032
## Payment Relation

Payment tidak menghasilkan Inventory.

Payment hanya mengurangi Outstanding Invoice.

---

# FIN-033
## Customer Relation

Seluruh Invoice.

Deposit.

Payment.

Harus mengacu ke Customer.

---

# FIN-034
## Financial Reporting

ERP menyediakan.

Operational Sales.

Daily Sales.

Outstanding.

Deposit Balance.

Accounting berasal dari Accurate.

---

# FIN-035
## Financial Security

Role berikut dapat mengakses Finance.

Reception.

Finance.

Manager.

Owner.

Permission lebih rinci diatur pada Role.

---

# FIN-036
## Financial Analytics

Analytics.

Revenue.

Average Transaction.

Deposit Usage.

Payment Method.

Sales by Branch.

Top Customer.

---

# FIN-037
## Financial Completion Checklist

Finance dianggap valid apabila.

✓ Customer

✓ Invoice

✓ Payment

✓ Branch

✓ Audit

✓ Accurate Sync

✓ Outstanding benar

✓ Deposit benar

---

# FIN-038
## Dashboard Keuangan: Invoice Terbit dan Arus Kas

**Invoice Belum Lunas** = sisa tagihan invoice (UNPAID / PARTIAL / PAID) menurut tanggal invoice.

**Arus Kas Bersih** = Pendapatan Kotor (FIN-039) − pembelian gudang − gaji dibayar. Komisi tidak dikurangkan terpisah karena komisi dibayar di dalam gaji (COM-017) (keputusan owner 2026-10-15).

**Gaji Dibayar** = gaji bersih payroll PAID menurut **tanggal bayar** (paidAt, hari WIB), bukan periode kerja (keputusan owner 2026-10-18). Kartu membuka Rincian Gaji Dibayar untuk Super Admin, Owner, dan Finance; untuk Manager kartu tidak bisa diklik karena Manager tidak boleh melihat gaji per karyawan (PAY-001, PAY-032).

Filter tanggal "Dari" sesudah "Sampai" ditolak (400) dan diberi peringatan di layar.

Semua angka dashboard **per cabang** (cabang aktif di header, bisa diganti ke cabang lain atau "Semua cabang"). Setiap kartu bisa diklik ke data di baliknya.

**Finance** dapat membuka Daftar Invoice, detail invoice, dan Pembayaran Invoice dalam mode **lihat saja** (tanpa buat/ubah/bayar/deposit/hapus), supaya kartu dan rincian dashboard bisa ditelusuri ke invoice-nya (keputusan user 2026-10-15). Ubah, batal, pasang DP, dan setup treatment invoice hanya untuk SA, Owner, Manager, dan Kasir.

(Keputusan user 2026-10-13, diperbarui 2026-10-14: "Kas Masuk" digantikan Pendapatan Kotor.)

---

# FIN-039
## Pendapatan Kotor & Pendapatan Bersih

(Keputusan user & tim Finance 2026-10-14.)

### Pendapatan Kotor
Uang yang dibayar client **pada tanggal bayar**: pembayaran invoice + pembayaran DP − uang DP yang dikembalikan − uang retur penjualan yang dikembalikan (FIN-042).

- Isinya semua yang ada di invoice **setelah diskon** (termasuk diskon membership): treatment, ongkos PP, service charge, charge lembur, dan PPN.
- Bagian invoice yang dibayar memakai DP **tidak dihitung lagi** (uangnya sudah masuk saat DP dibayar).
- **Refund DP** dan **pembatalan DP yang sudah dibayar** mengurangi pendapatan pada tanggal refund/batal sebesar uang yang dikembalikan (DP dibayar − yang sudah dipakai di invoice). Tanggal & jumlahnya disimpan di deposit (`refundedAt`, `refundedAmount`).
- **Retur penjualan** (FIN-042): uang yang dikembalikan mengurangi pendapatan pada **tanggal retur**. Potongan PPN, Ongkos PP, dan 50% Charge Lembur dari baris yang diretur ikut kembali, sebanding uang yang dikembalikan ÷ nilai retur. Komisi tidak ikut kembali otomatis — potongan komisi diputuskan Finance dan tercermin di data komisi invoice.

### Pendapatan Bersih — 2 versi
| | Rumus |
|---|---|
| **Bersih sebelum komisi** | Kotor − **PPN** − **Ongkos PP** − **50% Charge Lembur** (bagian tim) − **komisi tim Home Service** |
| **Bersih setelah komisi** | Bersih sebelum komisi − **komisi staf lainnya** |

- Komisi yang dihitung: semua status **kecuali Ditolak** (menunggu, disetujui, dibayar). Komisi Charge Lembur tidak dihitung lagi karena bagian tim (50%) sudah dipotong dari nilai item.
- Komisi tim Home Service mengikuti komisi yang dibuat dari Input Pekerjaan (COM-016). Selama Input Pekerjaan belum diisi, komisinya belum ikut dipotong; dashboard menampilkan peringatan jumlah invoice tersebut.
- Item Ongkos PP, Charge Lembur, dan Service Charge Home Service ditentukan lewat pengaturan (`finance_ongkos_pp_item_codes`, `finance_charge_lembur_item_codes`, `finance_home_service_item_codes`, berisi daftar kode item), bukan ditulis di kode.

### Pembayaran sebagian
Potongan melekat di invoice, sedangkan uangnya bisa masuk bertahap. Potongan dihitung **sebanding** dengan uang yang masuk (pembayaran ÷ grand total invoice), sehingga angka harian masuk akal dan total sebulan selalu sama dengan hitungan per invoice.

Contoh invoice kotor Rp 1.550.000 (bersih sebelum komisi Rp 1.075.000, setelah komisi Rp 985.000) dibayar 30% lalu 70%:

| Tanggal | Kotor | Bersih sebelum komisi | Bersih setelah komisi |
|---|---|---|---|
| 1 Okt | Rp 465.000 | Rp 322.500 | Rp 295.500 |
| 10 Okt | Rp 1.085.000 | Rp 752.500 | Rp 689.500 |

### DP dari menu Deposit
Saat DP dibayar, isi invoice belum diketahui: DP masuk **kotor dan bersih penuh** pada tanggal bayar. Potongannya dihitung **saat DP dipakai di invoice** (baris "DP dipakai": kotor Rp 0, bersih dikurangi potongan untuk porsi DP). Totalnya tetap sama, hanya bergeser hari.

### Pembelian Gudang
Faktur pembelian berstatus **diposting**, menurut tanggal faktur, untuk **gudang yang terhubung ke cabang** terpilih (cabang NIAHAIR = NIAHAIR GUDANG). Gudang yang belum dihubungkan ke cabang hanya muncul di "Semua cabang".

---

# FIN-040
## Refund & Batal DP di Accurate

(Keputusan owner 2026-11-16 — mengikuti cara manual tim di Accurate, contoh SRT.2026.08.00001 + 1109.2026.08.00339.)

Accurate tidak punya "batal" atau "refund uang muka". Aplikasi mengirim dokumen yang sama dengan yang selama ini dibuat tim secara manual:

| Kejadian | Dikirim ke Accurate |
|---|---|
| **Batal, DP belum dibayar** | Faktur DP **dihapus** |
| **Batal, DP sudah dibayar** | **Retur Penjualan** "dari Faktur Uang Muka" sebesar DP + **Penerimaan Penjualan minus** sebesar uang yang sudah dibayar |
| **Refund** (DP Aktif / Sebagian Terpakai) | **Retur Penjualan** uang muka sebesar DP yang belum terpakai + **Penerimaan Penjualan minus** sebesar uang yang dikembalikan (dibayar − terpakai) |

- Retur: jurnal Debit Uang Muka Penjualan (210102) / Kredit Piutang. Penerimaan minus: uang keluar dari kas/bank; faktur DP kembali **Lunas, sisa 0**.
- **Alasan wajib diisi** kasir; menjadi keterangan Retur & Penerimaan di Accurate apa adanya (`refundReason`).
- Penerimaan minus memakai cara bayar **Tunai/Lainnya**, sama persis dengan penerimaan minus manual tim.
- **Dikembalikan lewat** dipilih kasir; awalnya terisi cara bayar DP terakhir (`refundPaymentMethodId`). Metode harus punya akun kas/bank Accurate.
- **Accurate dulu, status kemudian:** bila Accurate menolak, status deposit tidak berubah dan muncul pesan untuk mencoba lagi. Bila penerimaan minus ditolak, retur yang baru dibuat dihapus lagi. Nomor dokumen disimpan setelah tiap langkah (`accurateReturnId/Number`, `accurateRefundReceiptId/Number`) sehingga percobaan ulang tidak membuat dokumen ganda.
- Faktur DP dan semua pembayaran DP harus sudah terkirim ke Accurate; bila belum, refund/batal ditolak sampai sinkron selesai.
- Deposit yang dibatalkan sebelum faktur DP terkirim tidak dikirim lagi ke Accurate.
- Hak akses tetap: Super Admin, Owner, Manager, Kasir.

---

# FIN-041
## Saldo Awal DP dari Accurate

(Keputusan owner 2026-12-04, rencana production no. 13b.)

Saat aplikasi mulai dipakai, sisa DP pelanggan yang sudah ada di Accurate dipindahkan lewat tombol **Tarik Saldo DP dari Accurate** di halaman Deposit (Super Admin & Owner).

- Yang ditarik hanya **Faktur Uang Muka** yang **sudah Lunas** dan **masih bersisa**. DP yang sudah habis tidak diambil (riwayatnya tetap di Accurate). DP **Belum Lunas** hanya ditampilkan untuk diselesaikan dulu di Accurate.
- Dicatat sebagai deposit **saldo awal** (`isOpeningBalance`) berstatus Aktif sebesar **sisa** DP, tersambung ke faktur DP & penerimaan aslinya di Accurate. Keterangan berisi nilai DP asli, yang sudah terpakai/dikembalikan, dan sisanya.
- **Tidak dikirim ulang ke Accurate.** Tombol Sinkron ulang ditolak (akan menimpa nominal faktur DP asli) dan pembayarannya tidak bisa dihapus dari aplikasi (akan menghapus penerimaan asli). Perubahan atas DP ini diurus di Accurate.
- Pemakaian di invoice, refund, dan batal berjalan seperti deposit biasa dan memakai faktur DP yang sama di Accurate.
- Selalu **Pratinjau** dulu (hanya membaca Accurate), baru **Tarik**. Aman dijalankan ulang: faktur DP yang sudah ada di aplikasi dilewati.
- Syarat sebelum menarik: pelanggan sudah disinkron dari Accurate, cabang aplikasi terhubung ke cabang Accurate, dan setiap akun kas/bank penerimaan DP dipakai di Metode Pembayaran. Yang belum memenuhi ditampilkan sebagai "bermasalah" beserta alasannya.

---

# FIN-042
## Retur Penjualan dari Invoice

(Keputusan owner 2026-12-05, rencana production no. 27 — dibuat seperti di Accurate agar satu pola dan tidak salah masuk Accurate.)

Barang **dan** jasa dari invoice **Lunas** atau **Sebagian** bisa diretur dari detail invoice (tombol **Retur**). Aplikasi mengirim dokumen yang sama dengan cara tim di Accurate (contoh SRT.2025.08.00004):

| Langkah | Dikirim ke Accurate |
|---|---|
| Retur | **Retur Penjualan** "Retur dari: Faktur" atas faktur invoice. Baris diambil dari baris faktur di Accurate (harga & diskon faktur), termasuk baris bahan baku layanan. |
| Uang kembali | **Penerimaan Penjualan minus** atas faktur yang sama (Tunai/Lainnya), dari kas/bank yang dipilih. Faktur kembali Lunas, sisa 0. |

- **Yang membuat:** Super Admin, Owner, Manager. Kasir tidak (uang keluar). **Alasan wajib** (3–300 karakter), menjadi keterangan Retur & Penerimaan di Accurate.
- **Yang tidak dibuat:** "Retur dari Pengiriman" (tidak ada di aplikasi), "Tanpa Faktur" (tanpa acuan, rawan salah), "Uang Muka" (sudah lewat Deposit, FIN-040). Tukar barang = retur + invoice baru.
- **Qty:** boleh sebagian dan boleh beberapa kali; total tidak melebihi qty di invoice. Bahan baku tidak dipilih sendiri — ikut layanannya, sebanding qty layanan.
- **Nilai retur** = harga yang dibayar client untuk bagian yang diretur (setelah diskon baris & diskon membership, termasuk PPN). Retur yang menghabiskan sisa qty sebuah baris mengambil sisa nilainya. Nilai dicocokkan dengan Accurate sebelum dan sesudah dikirim: beda lebih dari Rp 2 → retur tidak dikirim / dihapus lagi; beda pembulatan ≤ Rp 2 → angka Accurate dipakai agar faktur kembali tepat Rp 0.
- **Uang dikembalikan** = nilai retur − sisa tagihan. Invoice Lunas → seluruh nilai retur dikembalikan. Invoice Sebagian → retur menutup sisa tagihan dulu, kelebihannya dikembalikan, invoice menjadi Lunas. Retur yang lebih kecil dari sisa tagihan ditolak — ubah invoice-nya saja. Invoice Belum Bayar tidak diretur (ubah / batalkan).
- **Pengembalian Barang** (seperti Accurate): **Barang Dikembalikan** / **Barang TIDAK Dikembalikan** / **Sebagian Barang Dikembalikan** (dipilih per baris). Awalnya barang kembali, bahan baku layanan tidak (sudah terpakai). Barang yang kembali masuk ke gudang asal penjualan (INV-023). Barang rusak dicatat lewat Penyesuaian Stok seperti biasa.
- **Accurate dulu, data aplikasi kemudian.** Syarat: faktur invoice dan semua pembayarannya sudah terkirim ke Accurate. Retur disimpan "Belum selesai" (qty ditahan) → dikirim ke Accurate → "Selesai" (stok & sisa tagihan berubah). Accurate menolak tanpa dokumen tertinggal → retur dibuang, tidak ada yang berubah. Ada dokumen yang tertinggal (gagal dihapus) → retur tetap "Belum selesai" dengan tombol **Kirim ulang** / **Batalkan**. Nomor dokumen disimpan setiap langkah sehingga percobaan ulang tidak membuat dokumen ganda.
- **Invoice yang punya retur** (belum dibatalkan) tidak bisa diubah, dibatalkan, dihapus, dibayar, dipasang DP, dihapus pembayarannya, atau dikirim ulang ke Accurate. Invoice yang **pernah** diretur (termasuk retur yang sudah dibatalkan) tetap tidak bisa diubah atau dihapus, karena barisnya dirujuk riwayat retur yang disimpan untuk audit — bila perlu, invoice itu **dibatalkan** (tombol Batalkan, setelah pembayarannya dihapus; FIN-005).
- **Batalkan retur:** Super Admin & Owner, alasan wajib. Penerimaan minus lalu Retur dihapus di Accurate (ditolak = tidak ada yang berubah), barang yang sudah masuk stok dikeluarkan lagi, sisa tagihan dihitung ulang. Data retur tetap tersimpan berstatus Dibatalkan. Uang yang sudah diberikan ke client tidak ditarik otomatis; koreksi komisi yang sudah dibuat Finance dikembalikan manual.
- **Pendapatan** (FIN-039): uang yang dikembalikan mengurangi Pendapatan Kotor pada tanggal retur.
- **Omset bonus Manager:** nilai retur cabang mengurangi omset periode menurut tanggal retur.
- **Laporan & omzet** (keputusan owner 2026-12-05 — "retur mengurangi omzet"): retur yang selesai mengurangi angka pada **tanggal retur** di menu Laporan — Ringkasan & Dashboard (Pendapatan), Pendapatan Harian (kolom Retur), Analitik Pelanggan (belanja pelanggan), Penjualan per item (qty & nilai baris sebanding qty diretur; item yang hanya diretur pada periode tampil minus) — dan kartu **Omzet Hari Ini** di halaman kasir. Retur yang dibatalkan tidak dihitung.
- **Komisi:** tidak dipotong otomatis — satu client bisa punya beberapa treatment / barang dan yang dipotong hanya yang dikomplain. Retur item berkomisi masuk **Komisi → Approval → Perlu Ditinjau karena Retur** (Super Admin, Owner, Finance) beserta usulan potongan per staf (komisi × bagian yang diretur). Finance memotong lewat cara yang sudah ada — belum masuk slip gaji: Override di Kalkulator Komisi; sudah dibayar: Item Gaji Manual "Koreksi Kelebihan Bayar" (PAY-038) — lalu menandai **Sudah ditinjau** dengan catatan wajib.

---

# FIN-043
## HPP Bahan Baku di Invoice

(Keputusan owner 2026-12-09, direvisi owner 2026-12-10.)

Bahan baku yang dipakai layanan di invoice tidak ditagih ke client. **Harganya selalu Rp 0** — di invoice ERP maupun di faktur Accurate. Harga layanan **tidak dipotong**.

- **HPP dicatat Accurate.** Baris bahan baku Rp 0 di faktur membuat Accurate mengurangi stok dan mencatat HPP dari **nilai rata-rata persediaan** (harga beli), bukan dari harga yang dikirim aplikasi. Laba invoice = pendapatan layanan − HPP bahan baku.
- **Tidak diisi kasir.** Form Buat / Edit Invoice hanya berisi bahan baku, satuan, dan qty. Harga atau diskon bahan baku yang dikirim dari aplikasi diabaikan server. Bahan baku tidak kena PPN.
- **Akibat yang diterima:** di laporan laba per barang Accurate, bahan baku tampil dengan penjualan Rp 0 dan HPP > 0 (terlihat "rugi" per baris). Laba-rugi total tetap benar.
- **Invoice lama** (sebelum revisi) yang menyimpan HPP: saat dikirim ulang / diedit, bahan baku tetap dikirim Rp 0 dan harga layanan tidak dipotong. Edit invoice menyimpan bahan baku Rp 0.
- **Yang boleh melihat HPP invoice lama:** Super Admin, Owner, Finance. Peran lain, termasuk **Manager** dan **Kasir**, melihat "—". HPP tidak dikirim server ke peran lain (bukan hanya disembunyikan di layar).
- **Laporan Penjualan per Item** tidak memuat bahan baku (bukan barang yang dijual ke client).

---

# FIN-044
## Penanda "Belum tersync" di Invoice

(Permintaan owner 2026-12-09.)

Di samping nomor & status invoice (dialog invoice dan halaman Detail Invoice) tampil penanda **Belum tersync** bila invoice atau salah satu pembayarannya belum berhasil masuk Accurate. Dilihat dari job Antrian Sync **terakhir** setiap dokumen:

- **Menunggu** (job masih antre / diproses): penanda abu-abu, tooltip "menunggu dikirim ke Accurate". Halaman memeriksa ulang tiap 30 detik dan penanda hilang sendiri setelah berhasil.
- **Gagal** (3 percobaan habis): penanda kuning, tooltip berisi alasan dari Accurate / aplikasi dan cara kirim ulang — Owner / Super Admin membereskan penyebabnya lalu **Retry** di Pengaturan → Accurate → Antrian Sync.
- Invoice yang belum punya faktur Accurate dan tidak punya job sama sekali juga dianggap gagal ("belum masuk antrean"). Invoice dibatalkan tanpa job, atau invoice lama yang sudah punya faktur Accurate, dianggap tersync.
- Tampil untuk semua peran yang bisa membuka invoice, agar kasir bisa melapor ke Owner / Super Admin.

---

# CHAPTER 7 SUMMARY

Finance Module merupakan pusat transaksi operasional.

Finance menghubungkan.

Customer

↓

Appointment

↓

Treatment

↓

Invoice

↓

Deposit

↓

Payment

↓

Accurate

ERP mengelola transaksi operasional.

Accurate mengelola akuntansi.

Kedua sistem harus selalu sinkron tanpa mengganggu operasional salon.

# CHAPTER 8 — EMPLOYEE & HUMAN RESOURCE BUSINESS RULES

---

# 8.1 Purpose

Employee merupakan sumber utama seluruh aktivitas tenaga kerja pada NIAHAIR ERP.

Employee menjadi dasar bagi:

- Authentication
- Branch Access
- Schedule
- Attendance
- Treatment Assignment
- Commission
- Payroll
- Approval
- Audit

Employee bukan hanya data karyawan, tetapi representasi seluruh sumber daya manusia dalam perusahaan.

---

# EMP-001
## Employee Identity

### Purpose

Menjamin setiap karyawan memiliki identitas tunggal.

### Business Rule

Satu Employee hanya boleh memiliki satu Employee Code.

Employee Code bersifat unik.

Tidak boleh berubah setelah dibuat.

---

# EMP-002
## Employee Status

Employee memiliki status.

ACTIVE

INACTIVE

SUSPENDED (Future)

RESIGNED (Future)

TERMINATED (Future)

Employee selain ACTIVE tidak dapat menerima Assignment.

---

# EMP-003
## Employee Role

Employee wajib memiliki satu Role.

Role menentukan.

- Permission
- Menu
- API Access

Role bukan Position.

---

# EMP-004
## Position

Position merupakan jabatan operasional.

Contoh.

Stylist

Senior Stylist

Assistant

Colorist

Receptionist

Warehouse

Manager

Owner

Position tidak menentukan Permission.

---

# EMP-005
## Home Branch

Employee memiliki satu Home Branch.

Home Branch digunakan untuk.

Payroll.

Attendance.

Reporting.

Home Branch tidak membatasi lokasi kerja.

Home Branch selalu ditampilkan sebagai cabang **Utama** di daftar Branch Access, dan otomatis termasuk Branch Access karyawan (QA 2026-10-19).

Akses cabang ("Bisa Bekerja Di") diatur oleh Super Admin dan Owner (keputusan user 2026-10-19).

---

# EMP-006
## Branch Access

Employee dapat memiliki banyak Branch Access.

Branch Access menentukan.

Employee boleh bekerja di Branch mana.

---

# EMP-007
## Working Branch

Working Branch ditentukan oleh Schedule.

Working Branch dapat berbeda dengan Home Branch.

---

# EMP-008
## Employee Assignment

Employee dapat ditugaskan pada.

Appointment.

Treatment.

Inventory.

Approval.

Semua Assignment harus tercatat.

---

# EMP-009
## Employee Availability

Employee dianggap Available apabila.

✓ ACTIVE

✓ Memiliki Schedule

✓ Shift Working

✓ Branch Access

✓ Tidak bentrok Appointment

---

# EMP-010
## Employee Schedule

Schedule merupakan sumber utama ketersediaan Employee.

Attendance.

Appointment.

Payroll.

Menggunakan Schedule.

---

# EMP-011
## Employee Attendance

Attendance hanya dapat dibuat apabila.

Employee memiliki Schedule.

Attendance tidak boleh dibuat manual tanpa alasan.

### Absen Masuk / Keluar (keputusan user 2026-10-19)

- Absen masuk **dan absen keluar** hanya untuk jadwal sendiri, **pada tanggal jadwal (WIB)**, dan wajib GPS di dalam **radius cabang yang sama**. Karyawan di daftar pengecualian geofence (Pengaturan) dikecualikan untuk keduanya.
- Lupa absen keluar di hari jadwal → lewat **Koreksi Jam Kerja**.
- Hari **cuti / izin tidak masuk / sakit yang sudah disetujui** (status jadwal LEAVE / IZIN / SAKIT) tidak bisa absen; tombol absen disembunyikan.

### Absensi Manual (keputusan user 2026-10-19)

- Hanya **manager divisi karyawan** (EMP-033: staf satu divisi & cabang, bukan dirinya / sesama manager) atau **Owner / Super Admin**. Role lain (termasuk Office yang bukan manager divisi) ditolak.
- Tidak untuk **tanggal yang akan datang** dan tidak untuk hari **cuti / izin / sakit yang disetujui**.
- Jam masuk / keluar harus **pada tanggal jadwal (WIB)**; jam keluar setelah jam masuk.
- Status **dihitung otomatis** dari jam & shift (Hadir / Terlambat / Pulang Cepat / Setengah Hari). Yang dipilih manual hanya **Absen** (tanpa jam).
- Persetujuan Koreksi Jam Kerja menerapkan jam yang dikoreksi saja (jam lain tetap) dengan catatan "Koreksi disetujui: alasan"; aturan tanggal di atas tetap berlaku.

### Kehadiran Tim & Laporan Kehadiran

- Owner, Super Admin & Finance melihat semua karyawan (Finance untuk keperluan gaji — dikonfirmasi user 2026-10-23); lainnya (termasuk manager divisi) hanya rekan **satu divisi di cabangnya**.
- Hari kerja **setelah hari ini (WIB)** tanpa absensi belum dihitung Absen maupun hari terjadwal. Hari ini tanpa absensi tampil **Belum absen** di Kehadiran Tim; cuti / izin / sakit dihitung terpisah.

---

# EMP-012
## Leave

Employee dapat memiliki Leave.

Jenis.

Annual Leave.

Sick Leave.

Special Leave.

Leave membuat Employee tidak Available.

### Pengajuan Cuti & Sisa Jatah (keputusan user 2026-10-15)

- **Jenis cuti wajib dipilih** saat mengajukan cuti; jatah cuti selalu terpotong dari jenis tersebut.
- **Sisa jatah = jatah − terpakai (disetujui) − pengajuan yang masih menunggu persetujuan**, per jenis cuti per tahun. Pengajuan yang melebihi sisa ditolak.
- Form pengajuan menampilkan sisa jatah, hari terpakai, dan hari yang masih menunggu; tombol Ajukan nonaktif bila jenis belum dipilih, jatah belum ditetapkan, atau durasi melebihi sisa.
- Jenis cuti yang jatahnya belum ditetapkan untuk karyawan tidak bisa diajukan ("Hubungi HRD").

### Hari Kerja, Tanggal Mundur & Pembatalan (keputusan user 2026-10-19)

- **Durasi cuti = hari kerja.** Satu tanggal di rentang cuti memakai jatah **kecuali** jadwal karyawan pada tanggal itu OFF (status OFF atau shift tanpa jam) atau tanggal itu **hari libur nasional** (Pengaturan → Hari Libur). Tanggal **tanpa jadwal tetap dihitung** (sama dengan payroll: hari tanpa jadwal = hari kerja). Berlaku untuk cek sisa jatah, jumlah menunggu, penambahan / pengembalian hari terpakai, dan pratinjau "N hari kerja" di form. Rentang yang seluruhnya OFF / libur ditolak.
- Hari kerja **dihitung ulang saat disetujui** (jadwal bisa berubah sejak diajukan); nilai itu yang menambah hari terpakai. Saat disetujui, hari OFF tetap OFF; hari lain di jadwal menjadi CUTI (LEAVE).
- **Tanggal mundur:** izin dan sakit boleh diajukan paling lama **7 hari ke belakang** (WIB); cuti harus mulai **hari ini atau sesudahnya**. Selain itu ditolak (422).
- Tanggal yang tidak ada di kalender (mis. 30 Februari) ditolak "Tanggal tidak valid" (400) — tidak digeser ke tanggal lain.
- **Pembatalan cuti yang sudah disetujui:** oleh Owner / Super Admin / manager divisi (sesuai EMP-033), hanya bila cuti **belum dimulai** (tanggal mulai ≥ hari ini WIB). Status menjadi Dibatalkan, jatah dikembalikan (terpakai − hari kerja cuti tsb), jadwal CUTI dipulihkan: baris yang punya shift kembali ke shift itu (MASUK, atau OFF bila shift tanpa jam); baris tanpa shift (dibuat oleh persetujuan cuti) dihapus — tanggal kembali "belum dijadwalkan" dan manager mengisinya ulang. Karyawan diberi notifikasi. Cuti yang **sudah berjalan** (sebagian tanggal lewat) tidak bisa dibatalkan, termasuk untuk sisa harinya; izin / sakit yang sudah disetujui juga tidak bisa dibatalkan (keputusan user 2026-10-23).
- Pengajuan yang dibatalkan karyawan memperbarui notifikasi penyetuju menjadi "dibatalkan — tidak perlu tindakan". Notifikasi pengajuan & keputusan menyebut tanggalnya.

### Sisa Cuti Akhir Tahun (keputusan owner 2026-11-06)

- Sisa cuti tahunan yang tidak diambil sampai pergantian tahun **hangus** — tidak dibayar (payout) dan tidak dibawa ke tahun berikutnya.
- Karena itu tarif payout sisa cuti (`unusedDayPayoutRate`) di semua jenis cuti tetap **Rp0**; item "Payout Cuti" tidak muncul di payroll.

---

# EMP-013
## Employee Documents (Future)

Employee dapat memiliki.

KTP.

NPWP.

BPJS.

Kontrak.

Sertifikat.

Semua dokumen disimpan pada Document Module.

---

# EMP-014
## Employee Skills

Future.

Employee memiliki Skill.

Contoh.

Keratin.

Hair Coloring.

Hair Extension.

Hair Spa.

Skill digunakan untuk.

Appointment Recommendation.

---

# EMP-015
## Employee Assignment History

Seluruh Assignment disimpan.

Appointment.

Treatment.

Commission.

Payroll.

Tidak boleh hilang.

---

# EMP-016
## Employee Photo

Employee memiliki satu Photo Profile.

Disimpan pada Cloudflare R2.

---

# EMP-017
## Employee Contact

Employee memiliki.

Phone.

Email.

Address.

Emergency Contact.

Semua dapat diperbarui.

---

# EMP-018
## Employee Resignation

Employee RESIGNED.

Tidak boleh menerima Assignment baru.

History tetap disimpan.

---

# EMP-019
## Employee Reactivation

Employee dapat diaktifkan kembali.

History tidak boleh hilang.

---

# EMP-020
## Employee Soft Delete

Employee yang sudah punya riwayat (absensi, jadwal, cuti/izin/sakit/koreksi, payroll, komisi, kasbon, setting gaji, dll.) tidak boleh Hard Delete — ditolak dengan pesan "Karyawan sudah punya riwayat; nonaktifkan saja".

Gunakan.

isActive = false

Hard Delete hanya boleh untuk Employee tanpa riwayat sama sekali (mis. salah input), dan menghapus akses cabang serta akun login-nya (keputusan user 2026-10-15).

---

# EMP-021
## User Account

Employee dapat memiliki User Account.

Tidak semua Employee wajib memiliki Login.

Contoh.

Cleaning Service.

Driver.

---

# EMP-022
## Login Permission

Login hanya diberikan kepada Employee yang membutuhkan akses sistem.

---

# EMP-023
## Authentication

Employee Login menggunakan User.

Bukan Employee langsung.

Relasi.

Employee

↓

User

↓

JWT

---

# EMP-024
## Employee Timeline (Future)

Employee memiliki Timeline.

Created.

Role Changed.

Branch Changed.

Leave.

Promotion.

Resignation.

---

# EMP-025
## Branch Transfer

Employee dapat dipindahkan Home Branch.

Transfer harus dicatat.

History tidak boleh hilang.

---

# EMP-026
## Employee Performance (Future)

Performance dihitung dari.

Treatment.

Revenue.

Attendance.

Customer Rating.

Commission.

---

# EMP-027
## Employee Commission

Employee dapat menerima Commission.

Commission dihitung berdasarkan.

Treatment Assignment.

Rule.

Branch.

---

# EMP-028
## Employee Payroll

Payroll dihitung berdasarkan.

Attendance.

Schedule.

Commission.

Adjustment.

Allowance.

Deduction.

---

# EMP-029
## Employee Security

Employee hanya dapat melihat data sesuai Permission.

Stylist tidak dapat melihat Payroll.

Reception tidak dapat melihat Salary.

Warehouse tidak dapat melihat Commission.

---

# EMP-030
## Employee Audit

Semua perubahan Employee mencatat.

Created By.

Updated By.

Timestamp.

Reason (jika diperlukan).

---

# EMP-031
## Employee Analytics

Analytics.

Treatment Count.

Revenue.

Attendance.

Working Hours.

Commission.

Performance.

---

# EMP-032
## Employee Completion Checklist

Employee dianggap valid apabila memiliki.

✓ Employee Code

✓ Name

✓ Role

✓ Home Branch

✓ Branch Access

✓ Status

Opsional.

Photo.

Emergency Contact.

Address.

---

# EMP-033
## Divisi & Manager Divisi

(Keputusan user 2026-10-14.)

- **Divisi** = kelompok karyawan (awal: Operasional, Finance, Office). Divisi dapat ditambah, diubah, dan dinonaktifkan di **Pengaturan → Divisi**.
- Satu karyawan **hanya satu divisi**; satu divisi boleh punya banyak karyawan dan **banyak manager**.
- **Manager divisi** = karyawan dengan tanda "Manager Divisi" (role apa pun: MANAGER, FINANCE, OFFICE, …). Wewenangnya: staf yang **satu divisi dan satu cabang utama** dengannya.
- Divisi, tanda manager, dan divisi karyawan **hanya diatur Owner / Super Admin**.

### Wewenang

| Siapa | Jadwal (lihat) | Jadwal (ubah) & persetujuan cuti / izin / sakit / koreksi |
| --- | --- | --- |
| Owner, Super Admin | Semua | Semua karyawan |
| Manager divisi | Rekan satu divisi di cabangnya | Staf satu divisi & cabang, **bukan dirinya dan bukan sesama manager** |
| Karyawan lain | Rekan satu divisi di cabangnya | — |
| Karyawan tanpa divisi | Hanya jadwalnya sendiri | Diurus Owner / Super Admin |

Pengajuan milik manager divisi disetujui **Owner / Super Admin**. Role MANAGER yang bukan manager divisi tidak lagi mengurus jadwal & persetujuan staf. Bila ada beberapa manager untuk staf yang sama, persetujuan pertama yang berlaku dan nama penyetuju tercatat.


### Notifikasi

Notifikasi muncul di **lonceng** aplikasi (diperbarui tiap 1 menit, ada tanda belum dibaca) dan dikirim lewat **email** bila SMTP aktif. Kegagalan email tidak membatalkan proses.

| Peristiwa | Penerima |
| --- | --- |
| Pengajuan cuti / izin / sakit / koreksi baru | Manager divisi karyawan di cabangnya; bila pengaju adalah manager, tanpa divisi, atau divisinya tanpa manager → Owner & Super Admin |
| Pengajuan disetujui / ditolak | Karyawan yang mengajukan |
| Pekerjaan invoice selesai diisi (siap dihitung komisi) | Finance |
| Komisi tersimpan, menunggu persetujuan | Finance (kecuali yang menyimpan) |
| Payroll diajukan untuk persetujuan | Owner, Super Admin & Finance (kecuali yang mengajukan) |
| Kasbon baru | Owner, Super Admin & Finance (kecuali yang membuat) |

Menu **Pengajuan** menampilkan jumlah pengajuan yang menunggu persetujuan si penyetuju.
---

# EMP-034
## Satu Email per Orang

### Rule

Email login (akun user) **sama dengan** email di data karyawan (keputusan user 2026-10-15). Email ini dipakai untuk login, notifikasi email, dan reset password.

- Email bisa diubah dari **Pengaturan → User** atau dari **form Karyawan**; yang satu otomatis ikut berubah.
- Saat membuat akun user, email karyawan terisi otomatis dan disimpan juga di data karyawan.
- Email yang sudah dipakai orang lain (sebagai email login maupun email karyawan) ditolak.
- Karyawan yang punya akun tidak boleh mengosongkan email.

---

# EMP-035
## Pengelola User, Pembayaran, GL Akun & Accurate

(Keputusan owner 2026-11-15.)

- **Super Admin dan Owner** dapat mengelola: User (buat, ubah, reset password, nonaktifkan, hapus), Metode Pembayaran & Akun Kas, GL Akun (sinkron & penggunaan), Antrian Sync, serta tombol Sync master dari Accurate (pelanggan, item, satuan, stok).
- **Akun Super Admin hanya dikelola Super Admin**: Owner tidak bisa membuat akun Super Admin, menaikkan user menjadi Super Admin, atau mengubah / mereset / menonaktifkan / menghapus akun Super Admin.
- Tetap khusus Super Admin: perbaikan nomor pelanggan, debug item Accurate, tutup / buka periode stok.
- **Instalasi baru (belum ada cabang sama sekali)** (keputusan owner 2026-12-06): Super Admin dan Owner tetap bisa membuka **Pengaturan** dan **Akun Saya** untuk membuat / sinkron cabang dari Accurate, lalu menekan **Muat Ulang Daftar Cabang** untuk mulai memakai aplikasi. Halaman lain dan peran lain menampilkan layar "belum ada cabang" sampai cabang tersedia (ADR-103).

---

# EMP-036
## Pengelola Data Karyawan

(Keputusan owner 2026-12-04.)

- **Tambah, ubah, unggah KTP/kontrak, dan impor karyawan**: Super Admin, Owner, Manager, **Finance**.
- **Office hanya melihat** halaman Karyawan (di salon, Office = tim marketing & media).
- Tetap berlaku: nonaktifkan / hapus karyawan dan akses cabang hanya Super Admin & Owner; divisi & manager divisi hanya Owner / Super Admin (EMP-033); setting gaji hanya Super Admin, Owner, Finance (PAY-001, Hak Akses Setting Gaji).

---

# EMP-037
## Impor Karyawan & Setting Gaji dari Excel

(Keputusan owner 2026-12-04, rencana production no. 9. Melaksanakan ADM-027 Import Master Data.)

- Di halaman **Karyawan** ada tombol **Impor Karyawan** (Super Admin, Owner, Manager, Finance) dan **Impor Setting Gaji** (Super Admin, Owner, Finance). Keduanya **template terpisah** karena data gaji lebih sensitif.
- **Unduh Contoh Excel** dari dialog impor: lembar isian berisi baris CONTOH, lembar **Petunjuk**, dan lembar **Daftar** (pilihan dropdown jabatan, cabang, divisi, kode karyawan, dll. diambil dari aplikasi saat diunduh). Baris CONTOH yang lupa dihapus ditolak.
- **Hanya menambah data baru**: karyawan yang **kode, email, atau NIK**-nya sudah terdaftar (termasuk email akun login) ditolak — data lama tidak ditimpa. Setting gaji hanya untuk karyawan **aktif** yang **belum punya setting gaji aktif**; perubahan gaji tetap lewat halaman karyawan.
- **Semua atau tidak sama sekali**: ada satu kesalahan → tidak ada yang disimpan, dan semua kesalahan ditampilkan per **nomor baris & kolom** Excel. Isian yang sama di dua baris file (kode / email / NIK) juga ditolak.
- Kolom **Divisi** & **Manager Divisi** hanya diproses bila pengimpor Owner / Super Admin (EMP-033); selain itu baris ditolak. Manager divisi wajib punya divisi dan cabang utama.
- Kode karyawan kosong → dibuat otomatis berurutan (EMP…). Cabang utama langsung tercatat sebagai cabang Utama (EMP-005).
- **Akun login tidak dibuat otomatis** — dibuat satu per satu di Pengaturan → User. File KTP / kontrak diunggah per karyawan.
- Setting gaji: sel kosong memakai nilai bawaan yang sama dengan form Setting Gaji. Angka boleh ditulis "Rp 1.500.000" atau "3,7".
- Maksimal 500 baris sekali impor. NIK yang tersimpan sebagai angka di Excel (digit terakhir bisa berubah) ditolak sebelum dikirim.

---

# EMP-038
## Ganti Password Sendiri

(Keputusan owner 2026-12-06, rencana production no. 30e.)

- **Semua peran** bisa mengganti password sendiri: isi **Password Lama**, **Password Baru** (minimal 6 karakter), dan **Konfirmasi Password Baru**, lalu **Simpan Password**.
- Tempatnya: tekan nama / avatar di pojok kanan atas.
  - Super Admin, Owner, Manager, Office, Finance → profil karyawan sendiri, tab **Keamanan**.
  - Kasir, Staf Operasional, Inventory, dan akun tanpa data karyawan → halaman **Akun Saya** (data akun hanya dilihat + ganti password).
- Password lama salah → ditolak dengan pesan "Password lama tidak sesuai" (HTTP 422, bukan 401) dan user **tetap login**.
- Tetap berlaku: lupa password lewat **Lupa password?** di halaman masuk; reset password oleh Super Admin / Owner (EMP-035).

---

# CHAPTER 8 SUMMARY

Employee merupakan pusat seluruh Human Resource pada NIAHAIR ERP.

Employee berhubungan dengan:

Authentication

↓

Branch Access

↓

Schedule

↓

Attendance

↓

Treatment Assignment

↓

Commission

↓

Payroll

↓

Performance

Employee bukan hanya data master, tetapi fondasi seluruh operasional SDM pada perusahaan.

# CHAPTER 9 — PAYROLL & COMMISSION BUSINESS RULES

---

# 9.1 Purpose

Payroll & Commission mengelola seluruh kompensasi yang diterima Employee.

Kompensasi terdiri dari.

- Salary
- Commission
- Bonus
- Allowance
- Deduction
- Overtime (Future)

Payroll merupakan hasil akhir dari seluruh aktivitas operasional Employee.

---

# PAY-001
## Payroll Period

### Purpose

Menentukan periode perhitungan payroll.

### Business Rule

Payroll dihitung berdasarkan Payroll Period.

Contoh.

```
Gaji Juni 2026 (bulan kerja Juni)
```

Periode mengikuti tanggal gajian karyawan; lihat COM-017.

Payroll Period memiliki status.

OPEN

PROCESSING

CLOSED


### Masuk / Keluar di Tengah Periode

Karyawan yang mulai bekerja (Tanggal Masuk) atau resign di tengah periode dibayar sesuai hari kerja selama bekerja.

Hari kerja = hari periode − hari libur (OFF) di jadwal (sama dengan pembagi transport).

- Gaji pokok = gaji pokok ÷ hari kerja periode × hari kerja sejak masuk (s/d tanggal resign).
- Tunjangan (tetap bulanan) dihitung dengan cara yang sama.
- Tunjangan transport dihitung dengan cara yang sama; hari sebelum masuk / sesudah resign tidak dihitung tidak hadir.
- BPJS tetap dari gaji pokok penuh (atau Dasar Upah BPJS bila diisi, PAY-039).

Contoh: periode 1–31 Okt, OFF 4 hari (27 hari kerja), masuk 15 Okt (15 hari kerja) → gaji pokok 3.000.000 ÷ 27 × 15 = 1.666.667.

Periode yang **seluruhnya** sebelum Tanggal Masuk atau sesudah tanggal resign tidak bisa di-generate / dihitung ulang: ditolak dengan pesan "Periode di luar masa kerja karyawan" (keputusan owner 2026-10-18).

### Mode Rentang Tanggal

Payroll mode **Rentang Tanggal** (periode transisi / kasus khusus, COM-017) tidak dibayar sebulan penuh. Gaji pokok, tunjangan tetap bulanan, dan tunjangan transport diproporsikan **hari kalender**: hari dalam rentang selama bekerja (sejak Tanggal Masuk s/d tanggal resign) ÷ jumlah hari bulan kalender tersebut. Rentang yang melewati dua bulan dihitung per bagian bulan dengan panjang bulannya masing-masing (keputusan user 2026-10-18).

- Contoh: rentang 2–5 Nov, gaji pokok 3.000.000 → 3.000.000 × 4/30 = 400.000 (bukan 3.000.000).
- Contoh: rentang 28 Okt – 3 Nov → gaji pokok × (4/31 + 3/30).
- Tunjangan transport hasil proporsi dibagi rata ke hari kerja rentang (hari − OFF); hari tidak hadir dipotong sebesar bagian harian itu (PAY-018).
- Uang makan, potongan alpha, lembur, dan kerja hari libur tetap per hari (PAY-018, PAY-019). BPJS tetap dari gaji pokok penuh (atau Dasar Upah BPJS bila diisi, PAY-039) dan dipotong penuh sebulan; cicilan kasbon juga penuh sebulan (keputusan user 2026-10-23).
- Rentang yang persis sama dengan satu periode gaji penuh (tanggal gajian s/d sehari sebelum tanggal gajian bulan berikutnya) dihitung seperti mode Per Bulan. Mode Per Bulan tidak berubah.

### Hak Akses Setting Gaji

Setting Gaji karyawan (gaji pokok, tunjangan, potongan, BPJS) hanya dapat dilihat dan diubah oleh SUPER_ADMIN, OWNER, dan FINANCE. MANAGER dan role lain tidak dapat melihat gaji karyawan.
---

# PAY-002
## Payroll Source

Payroll tidak boleh diinput manual.

Payroll dihasilkan dari.

Attendance.

↓

Treatment.

↓

Commission.

↓

Adjustment.

↓

Payroll.

**Penyesuaian yang diizinkan** (keputusan owner 2026-12-04 — aplikasi mulai dipakai di tengah periode gaji, tanggal gajian karyawan berbeda 1 / 7 / 14):
- Slip tetap dibuat otomatis dari data di atas; tidak ada slip yang diketik dari nol.
- Finance, Owner, Super Admin boleh **mengoreksi angka komponen yang bergantung absensi** di slip **Draft** — alasan wajib, tercatat siapa & kapan, angka otomatis aslinya tetap terlihat, dan bisa dikembalikan ke otomatis (PAY-040).
- Penghasilan sekali bayar lewat **item manual** (PAY-038), termasuk **Komisi sebelum aplikasi** untuk slip transisi.
- Gaji yang sudah dibayar **di luar aplikasi** pada tahun pajak yang sama dicatat di **Gaji Sebelum Aplikasi** (PAY-041) — bukan slip, tidak dibayar, hanya bahan PPh 21 masa terakhir & A1.

---

# PAY-003
## Payroll Employee

Satu Payroll hanya dimiliki satu Employee.

Satu Employee memiliki banyak Payroll.

---

# PAY-004
## Payroll Status

Payroll memiliki lifecycle.

```
DRAFT

↓

CALCULATED

↓

APPROVED

↓

PAID
```

Workflow alternatif.

```
DRAFT

↓

VOID
```

Gaji bersih minus (potongan > pendapatan) boleh dibuat dan diajukan, tetapi ditandai peringatan merah di daftar & detail payroll dan **tidak bisa disetujui** sampai absen / potongan diperiksa dan payroll dihitung ulang. Angka tidak dipotong otomatis ke Rp 0 (keputusan user 2026-10-17).

**Kembalikan ke Draft**: payroll yang menunggu persetujuan (PENDING_APPROVAL) dapat dikembalikan ke DRAFT oleh yang boleh mengajukan payroll (Super Admin, Owner, Finance), lalu dihitung ulang dan diajukan lagi. Payroll APPROVED / PAID tetap terkunci (PAY-005). **Setujui** dan **Tandai Dibayar** selalu meminta konfirmasi karena tidak bisa dibatalkan (keputusan owner 2026-10-18).

---

# PAY-005
## Payroll Lock

Payroll dengan status.

APPROVED.

PAID.

Tidak boleh diubah.

Jika terjadi kesalahan.

Gunakan Payroll Adjustment.

---

# PAY-006
## Salary

Salary merupakan Fixed Income.

Salary berasal dari kontrak kerja.

Tidak dihitung dari Treatment.

---

# PAY-007
## Commission Source

Commission hanya berasal dari Treatment COMPLETED.

Appointment tidak menghasilkan Commission.

---

# PAY-008
## Commission Rule

Commission dihitung menggunakan Commission Rule.

Rule dapat berbeda berdasarkan.

Service.

Employee.

Branch.

Effective Date.

---

# PAY-009
## Commission Calculation

Commission dihitung berdasarkan.

Treatment Assignment.

Bukan Appointment.

---

# PAY-010
## Multiple Staff Commission

Satu Treatment dapat menghasilkan Commission untuk banyak Employee.

Contoh.

Stylist.

Assistant.

Colorist.

Semua dihitung terpisah.

---

# PAY-011
## Branch Commission Rule

Branch dapat memiliki Rule Commission berbeda.

Rule Branch memiliki prioritas lebih tinggi.

---

# PAY-012
## Commission Effective Date

Commission Rule menggunakan Effective Date.

Rule lama tidak boleh berubah.

History tetap digunakan.

---

# PAY-013
## Commission Snapshot

Commission menyimpan Snapshot.

- Service
- Employee
- Percentage
- Fixed Amount

Perubahan Rule tidak mengubah Commission lama.

---

# PAY-014
## Commission Status

Commission memiliki status.

PENDING

APPROVED

PAID

VOID

---

# PAY-015
## Commission Approval

Future.

Commission dapat memerlukan Approval.

Manager.

↓

Finance.

↓

Payroll.

---

# PAY-016
## Commission Adjustment

Kesalahan Commission.

Tidak boleh UPDATE.

Gunakan Adjustment.

---

# PAY-017
## Payroll Components

Payroll terdiri dari.

Salary.

Commission.

Allowance.

Bonus.

Deduction.

Tax (Future).

---

# PAY-018
## Allowance

Allowance dapat berupa.

Transport.

Meal.

Phone.

Housing.

Allowance bersifat configurable.

### Uang Makan (per hari)

Diberikan per hari **masuk kerja** (absensi PRESENT / LATE / EARLY_LEAVE / HALF_DAY). Tidak diberikan saat libur, cuti, sakit, izin tidak masuk, atau tidak masuk.

Batas setengah hari = (jam kerja shift − 1 jam istirahat) ÷ 2. Shift 10 jam → 4,5 jam; shift 9 jam → 4 jam.

- Lama kerja (absen pulang − absen masuk) ≥ batas → uang makan **penuh** (termasuk izin pulang setelah batas).
- Lama kerja < batas → **setengah** (50% uang makan harian di Setting Gaji).
- Tidak ada absen pulang atau jam shift tidak diketahui → penuh (dapat dikoreksi lewat Koreksi Jam Kerja).

### Tunjangan Transport (per bulan)

Pembagi = jumlah hari periode gaji − hari libur (OFF) di jadwal karyawan. Tarif harian = tunjangan ÷ pembagi.

Contoh: periode 31 hari, libur 4 → pembagi 27; tunjangan Rp 500.000 → Rp 18.519 per hari.

Setiap hari **tidak hadir** dipotong tarif harian: cuti, sakit, izin tidak masuk, dan tidak masuk tanpa keterangan. Hari libur (OFF) dan libur nasional tidak dipotong.

Contoh: periode 30 hari, libur 4, sakit 1 hari → Rp 500.000 ÷ 26 × 25.

Hari tanpa jadwal dianggap hari kerja, sehingga jadwal (termasuk hari OFF) harus diisi lengkap. Sebelum generate, sistem memperingatkan bila jadwal belum lengkap atau periode belum selesai.

### Kerja Hari Libur (per hari)

Dibayar **tarif kerja hari libur** (Setting Gaji) untuk setiap hari libur nasional yang **dijadwalkan kerja oleh manager** (permintaan masuk lewat jadwal) **dan benar-benar dihadiri** (ada absensi hadir: PRESENT / LATE / EARLY_LEAVE / HALF_DAY). Dibayar penuh walaupun pulang cepat.

- Dijadwalkan kerja tapi tidak hadir → tidak dibayar.
- Jadwal OFF tapi datang sendiri → tidak dibayar.

Daftar hari libur diambil dari Pengaturan → Hari Libur.

---

# PAY-019
## Deduction

Deduction dapat berupa.

Late.

Leave.

Loan.

Penalty.

Manual Adjustment.

Semua Deduction wajib memiliki Reason.

### Potongan Absen (alpha)

Di aplikasi dan slip gaji disebut **Potongan Alpha**.

Potongan Absen = hari alpha × potongan absen per hari di Setting Gaji.

Hari alpha = hari kerja dalam masa kerja tanpa absensi hadir. Tidak dihitung alpha: hari libur (OFF), libur nasional, Cuti / Izin / Sakit (status jadwal), dan hari sebelum tanggal masuk / sesudah tanggal resign. Hari tanpa jadwal dihitung hari kerja (sama dengan transport, PAY-018).

Cuti, sakit, dan izin tidak masuk tidak kena Potongan Absen (sudah memengaruhi transport dan uang makan).

### Potongan Kasbon

Kasbon aktif dipotong di payroll hanya bila **tanggal mulai kasbon ≤ akhir periode**; kasbon yang mulai sesudah periode ikut payroll berikutnya (keputusan owner 2026-10-18).

Cicilan kasbon dipotong **penuh per bulan**, juga pada payroll mode Rentang Tanggal (tidak diproporsikan) (keputusan user 2026-10-23).

Tanggal kasbon (mulai, selesai, angsuran) harus tanggal yang ada di kalender (mis. 31 Februari ditolak, tidak digeser). Tanggal angsuran tidak boleh di masa depan (WIB) dan tidak boleh sebelum tanggal mulai kasbon. Cicilan per bulan > 0 dan tidak melebihi total kasbon (keputusan user 2026-10-23).

### Pulang Cepat

Pulang cepat **tidak dipotong per menit**. Dampaknya hanya ke uang makan: lama kerja di bawah batas setengah hari → uang makan 50% (PAY-018). Kolom potongan pulang cepat di Setting Gaji tidak dipakai lagi. (Keputusan user 2026-10-13.)

---

# PAY-020
## Bonus

Bonus bersifat opsional.

Bonus tidak mempengaruhi Commission Rule.

---

# PAY-021
## Attendance Relation

Attendance mempengaruhi Payroll.

Contoh.

Working Day.

Late.

Leave.

Overtime.

---

# PAY-022
## Schedule Relation

Schedule digunakan untuk menghitung.

Working Day.

Expected Hours.

---

# PAY-023
## Treatment Relation

Treatment menjadi dasar Commission.

Treatment tidak langsung membuat Payroll.

---

# PAY-024
## Invoice Relation

Invoice tidak mempengaruhi Commission.

Commission hanya bergantung pada Treatment.

Future.

Dapat dikonfigurasi.

---

# PAY-025
## Payment Relation

Payroll menghasilkan Payroll Payment.

Terpisah dari Customer Payment.

### Jurnal Penggajian ke Accurate

Payroll yang ditandai dibayar dikirim ke Accurate sebagai **Journal Voucher** (Jurnal Umum), satu jurnal per slip, tanggal = tanggal bayar (WIB). Akun diambil dari Settings → Akun Gaji (8 kategori). Kasbon tidak disinkron tersendiri; potongan kasbon hanya tercatat di jurnal ini.

| | Akun (kategori Akun Gaji) | Jumlah |
|---|---|---|
| Debit | Beban Gaji Pokok (gaji) | gaji pokok |
| Debit | Beban Tunjangan Makan | uang makan |
| Debit | Beban Tunjangan Transport | tunjangan transport |
| Debit | Beban Tunjangan Lainnya | tunjangan, komisi, lembur, kerja hari libur, bonus omset, payout cuti |
| Debit | Beban BPJS Perusahaan | BPJS bagian perusahaan yang disimpan di slip (PAY-039; sama dengan Laporan BPJS) |
| Kredit | Beban Gaji Pokok (gaji) | potongan alpha + terlambat (gaji yang tidak dibayar) |
| Kredit | Hutang BPJS | BPJS bagian karyawan + bagian perusahaan |
| Kredit | Piutang Kasbon Karyawan | potongan kasbon |
| Kredit | Kas/Bank | gaji bersih yang dibayar |

Setiap baris dibulatkan ke rupiah; debit = kredit persis (selisih pembulatan masuk baris Kas/Bank). Item payroll yang belum punya pasangan akun, atau akun induk di Accurate, membuat sinkronisasi gagal; halaman Penggajian menampilkan "Gagal sinkron" beserta alasannya dan tombol "Coba lagi" (keputusan owner 2026-10-18).

---

# PAY-026
## Payroll Closing

Payroll Period CLOSED.

↓

Tidak boleh.

Tambah Commission.

Tambah Bonus.

Tambah Adjustment.

---

# PAY-027
## Payroll Reopen

Future.

Payroll Period dapat dibuka kembali.

Permission.

SUPER_ADMIN.

---

# PAY-028
## Employee Transfer

Home Branch berubah.

Tidak mengubah Payroll periode sebelumnya.

---

# PAY-029
## Branch Payroll

Payroll mengikuti Home Branch Employee.

Bukan Working Branch.

---

# PAY-030
## Multi Branch Commission

Treatment di Branch lain.

Commission tetap milik Employee.

Payroll tetap mengikuti Home Branch.

---

# PAY-031
## Payroll Audit

Payroll mencatat.

Created By.

Approved By.

Paid By.

Created At.

Approved At.

Paid At.

---

# PAY-032
## Payroll Security

Payroll hanya dapat diakses.

Owner.

Finance.

HR.

Manager (sesuai permission).

Stylist tidak dapat melihat Salary Employee lain.

---

# PAY-033
## Payroll Analytics

Analytics.

Salary Cost.

Commission Cost.

Average Commission.

Revenue per Employee.

Payroll per Branch.

---

# PAY-034
## Payroll Export

Payroll dapat diexport.

Excel.

PDF.

Future.

Accounting Export.

---

# PAY-035
## Payroll Completion Checklist

Payroll dianggap valid apabila.

✓ Employee.

✓ Payroll Period.

✓ Salary.

✓ Commission.

✓ Audit.

✓ Status.

Opsional.

Bonus.

Allowance.

Deduction.

---

# PAY-036
## Rekap Penghasilan (bahan PPh 21)

Keputusan user 2026-11-04: PPh 21 nanti dihitung penuh di aplikasi; tahap pertama hanya rekap.

Laporan Keuangan → Rekap Penghasilan (SA, Owner, Finance).

Sumber: slip gaji berstatus Disetujui / Dibayar. Slip masuk ke bulan sesuai tanggal mulai periodenya (sama dengan Laporan BPJS).

Mode Bulanan (satu bulan) dan Tahunan (Januari–Desember). Satu baris per karyawan; slip-slip dalam periode dijumlahkan.

Kolom: NIK, Gaji Pokok, Tunjangan, Transport, Uang Makan, Komisi, Lembur & Kerja Hari Libur, Bonus Omset, Payout Cuti, Lainnya (item manual), Total Penghasilan, Potongan Alpha & Terlambat, BPJS Karyawan (JHT, JP, Kesehatan), BPJS Perusahaan (JHT, JP, Kesehatan — simpanan slip, PAY-039, sama dengan Laporan BPJS), Gaji Bersih.

Kasbon tidak direkap (bukan penghasilan).

Rekap tidak menentukan komponen mana yang kena PPh 21 dan tidak menghitung pajak. Aturan perhitungan PPh 21 belum diputuskan — lihat `docs/23_PPH21_PLANNING.md`.

Export CSV untuk Finance / konsultan pajak.

---

# PAY-037
## PPh 21 (Pajak Penghasilan Karyawan)

Disetujui owner 2026-11-06. Detail rumus, contoh uji, dan tabel TER: `docs/23_PPH21_PLANNING.md` Bagian 3, 4, 6.

Dasar: PP 58/2023, PMK 168/2023, tarif Pasal 17 UU HPP.

**Ruang lingkup.** Slip dengan tanggal gajian ≥ 1 Januari 2027. Skema **gross**: PPh 21 dipotong dari gaji karyawan (item potongan `pph21`).

**Data karyawan.** Status PTKP (TK/0–TK/3, K/0–K/3, keadaan per 1 Januari) dan jenis pegawai (Tetap / Tidak Tetap). Karyawan kontrak bulanan = Tetap. Tidak ada karyawan dibayar harian di luar payroll (keputusan owner 2026-11-06). Payroll karyawan tanpa status PTKP tidak bisa disetujui.

**Masa pajak** = bulan tanggal gajian slip (sehari setelah akhir periode).

**Bruto slip** = semua item penghasilan − potongan alpha − potongan terlambat + BPJS Kesehatan perusahaan + JKK + JKM + JKP perusahaan (JKP: keputusan owner 2026-11-11, PAY-039). JHT & JP perusahaan tidak menambah bruto; iuran BPJS karyawan dan kasbon tidak mengurangi bruto.

**JKK & JKM** dibayar perusahaan; persen diisi di Setting Gaji (dasar = Dasar Upah BPJS, atau gaji pokok penuh bila kosong — PAY-039).

**Pegawai tetap, masa biasa:** PPh = bruto × TER bulanan (kategori A: TK/0, TK/1, K/0 · B: TK/2, TK/3, K/1, K/2 · C: K/3).

**Pegawai tetap, masa terakhir** (Desember atau slip terakhir karyawan resign): bruto setahun − biaya jabatan (5%, maks Rp500.000 × bulan bekerja, maks Rp6.000.000) − iuran JHT & JP karyawan = neto; − PTKP = PKP (bulat ke bawah ribuan); × tarif Pasal 17; − PPh yang sudah dipotong tahun itu. Iuran BPJS Kesehatan karyawan tidak dikurangkan. Masuk tengah tahun tidak disetahunkan. Lebih potong dikembalikan di slip masa terakhir.

**Pegawai tidak tetap** (dibayar lewat payroll bulanan): bruto × TER bulanan, tanpa hitung ulang masa terakhir.

**Pembulatan:** PPh per slip dibulatkan ke bawah ke rupiah.

**Jurnal Penggajian (PAY-025):** Kredit Utang PPh 21 (akun dipilih di Akun Gaji); Kas = gaji bersih.

**Pengaturan:** tabel TER, tarif Pasal 17, PTKP, dan batas biaya jabatan disimpan per tahun pajak di database (bukan di kode). Diubah di Pengaturan → Tarif PPh 21 oleh Super Admin & Owner; Finance hanya melihat (sama dengan Akun Gaji). Payroll memakai tahun terbesar ≤ tahun masa pajak. Tabel harus urut (batas atas naik, tarif tidak turun, baris terakhir tanpa batas). Perubahan hanya berlaku untuk payroll yang dibuat/dihitung ulang sesudahnya.

**Laporan PPh 21** (Keuangan → Laporan PPh 21, SA/Owner/Finance), bahan e-Bupot Coretax dari slip disetujui/dibayar:
- Bulanan per masa pajak: BPMP (pegawai tetap, kode objek 21-100-01) dan BP21 (tidak tetap, 21-100-35 = upah pegawai tidak tetap dibayar bulanan, sesuai daftar referensi converter DJP; sebelumnya tertulis 21-100-03 yang tidak ada di daftar Coretax). Slip masa terakhir dilaporkan lewat A1.
- Tahunan: A1 untuk karyawan dengan slip masa terakhir — rincian gaji, tunjangan lainnya, premi BPJS perusahaan, bonus, biaya jabatan, iuran JHT/JP, neto, PTKP, PKP, PPh setahun, PPh dipotong sebelumnya, PPh masa terakhir.
- Masa sebelum Januari 2027: tidak ada PPh 21 (laporan kosong). Mode uji coba (2026-11-06) dihapus atas keputusan owner 2026-11-14 — perhitungan sudah final.
- **File XML impor Coretax** (keputusan owner 2026-12-04): XML BPMP / BP21 per masa dan BPA1 per tahun, dibuat dari slip disetujui/dibayar sesuai filter cabang. Format mengikuti template & converter resmi DJP (pajak.go.id → Kenali Coretax → Template XML dan Konverter Excel ke XML: BPMP v.3, BP21 v.4, BPA1 — diperbarui 20 Nov 2026). Excel berisi data yang sama untuk dicek (kolom sama dengan converter DJP + kolom cek). Finance mengunggah file di Coretax.
- Isian tetap di file: WNI (Resident), tanpa fasilitas (N/A). A1: FullYear bila masa 1–12, selain itu PartialYear (tidak disetahunkan); bekerja di satu pemberi kerja (No); tanpa gross up; PPh yang sudah dipotong diisi 0 (petunjuk converter DJP — Coretax mengambilnya dari BPMP). BP21: ID TKU penerima = NIK + 000000, norma 100%, dokumen dasar = bukti pembayaran (nomor GAJI-kode karyawan-masa).
- **ID TKU pemotong** (22 digit = NPWP perusahaan 16 digit + kode TKU 6 digit, kantor pusat 000000) diisi Owner/Super Admin di Pengaturan → Tarif PPh 21; berlaku untuk semua pengguna. 16 digit pertama dipakai sebagai NPWP pemotong.
- File tidak dibuat bila ada karyawan tanpa NIK 16 digit, tanpa status PTKP, atau tanpa jabatan — daftar namanya ditampilkan. Karyawan dengan bruto Rp0 dilewati (tidak ada bukti potong).
- Template DJP bisa berubah: bila Coretax menolak file, cocokkan ulang dengan converter terbaru.

Insentif PPh 21 DTP 2027 ditangani setelah PMK terbit.

---

# PAY-038
## Item Gaji Manual (penyesuaian sekali bayar)

Keputusan owner 2026-11-06.

Perubahan permanen (mis. tunjangan turun dari 1,5 jt ke 1,3 jt) dilakukan lewat **Setting Gaji** baru — sudah bisa oleh Finance, Owner, Super Admin. Item manual untuk penyesuaian **satu slip** saja.

**Jenis item** (nominal diketik manual, tidak dihitung otomatis):

| Jenis | Tipe | PPh 21 | Akun Gaji (Accurate) |
|---|---|---|---|
| THR | Penghasilan | Menambah bruto | Beban THR (debit) |
| Bonus / Insentif | Penghasilan | Menambah bruto | Beban Bonus / Insentif (debit) |
| Rapel / Kekurangan Gaji | Penghasilan | Menambah bruto | Beban Rapel Gaji (debit) |
| Komisi sebelum aplikasi | Penghasilan | Menambah bruto (A1: tunjangan lainnya, sama dengan komisi) | Beban Tunjangan Lainnya (debit, sama dengan komisi) |
| Koreksi Kelebihan Bayar | Potongan | Mengurangi bruto | Koreksi Kelebihan Bayar Gaji (kredit) |
| Potongan Lainnya | Potongan | Tidak memengaruhi bruto (seperti kasbon) | Potongan Lain Karyawan (kredit) |

**Aturan:**
- Ditambah, diubah, atau dihapus oleh Finance, Owner, Super Admin, hanya saat payroll **Draft**. Slip tetap harus disetujui Owner / Super Admin (PAY-005).
- **Keterangan wajib** (mis. "THR Idul Fitri 2027"); tercatat siapa yang menambahkan dan kapan.
- Setiap perubahan item manual menghitung ulang payroll (total, PPh 21). Item manual tetap ada saat payroll dihitung ulang.
- Item manual masuk masa pajak slip itu (bulan tanggal gajian) — THR/bonus membuat PPh bulan itu lebih besar sesuai TER.
- Reimburse (penggantian biaya) dan pesangon **tidak** lewat item ini.
- **Komisi sebelum aplikasi** (keputusan owner 2026-12-04): komisi treatment yang dikerjakan sebelum aplikasi dipakai, dihitung dari catatan lama dan dibayar di slip transisi. Hanya uang: **tidak** memotong stok, **tidak** membuat data komisi / penjualan / invoice.

---

# PAY-039
## Dasar Upah BPJS per Karyawan

Keputusan owner 2026-11-11.

**Setting Gaji** punya kolom **Dasar Upah BPJS** (Rp per bulan, boleh kosong):
- **Kosong** → semua iuran BPJS dihitung dari **gaji pokok penuh** (perilaku sebelumnya).
- **Diisi** (mis. 3.500.000 untuk gaji pokok 5.000.000) → **semua** iuran BPJS dihitung dari angka ini: JHT, JP, Kesehatan bagian karyawan (potongan slip) dan JHT, JP, Kesehatan, JKK, JKM, JKP bagian perusahaan. Gaji pokok di slip tidak berubah.
- Dasar Upah BPJS tidak ikut proporsional saat karyawan masuk / resign di tengah periode (sama seperti gaji pokok penuh untuk BPJS).
- Bila diisi harus lebih dari 0; untuk tanpa BPJS, isi persen BPJS 0.

**Simpanan di slip:** saat slip dibuat atau dihitung ulang, dasar upah dan iuran BPJS perusahaan (JHT, JP, Kesehatan, JKK, JKM, JKP) disimpan di slip. Laporan BPJS, Rekap Penghasilan, laporan PPh 21, dan jurnal penggajian Accurate memakai angka simpanan ini, sehingga mengganti Setting Gaji tidak mengubah laporan bulan yang sudah lewat. Slip yang dibuat sebelum PAY-039 (tanpa simpanan) tetap dihitung seperti sebelumnya (gaji pokok penuh, persen Setting Gaji aktif, tanpa JKP).

**JKP (Jaminan Kehilangan Pekerjaan) bagian pemberi kerja** (keputusan owner 2026-11-11, sesuai Formulir 2a BPJS Ketenagakerjaan):
- Persen **JKP Perusahaan** per karyawan di Setting Gaji (umumnya 0,14%; 0 = tidak ikut JKP). Tarif owner: JKK 0,10%, JKM 0,30%, JKP 0,14%, JHT 3,7%, JP 2% (perusahaan); JHT 2%, JP 1% (karyawan). Karyawan tidak ikut JKP: JKP 0, JKK 0,24%.
- JKP = JKP% × min(Dasar Upah BPJS, **Batas Upah JKP**). Batas Upah JKP diatur di Pengaturan → Gaji Karyawan (default Rp5.000.000; diubah Super Admin / Owner).
- Upah di atas batas: bagian JKP dari selisihnya ikut JKK — JKK = JKK% × upah + JKP% × (upah − batas). Contoh upah 7.200.000: JKP 7.000, JKK 10.280.
- JKP ikut Laporan BPJS, Rekap Penghasilan, jurnal Accurate (Beban BPJS Perusahaan / Hutang BPJS), dan **bruto PPh 21**.

**PPh 21:** JKK, JKM, JKP, dan BPJS Kesehatan perusahaan yang masuk bruto (PAY-037) ikut dihitung dari Dasar Upah BPJS.

---

# PAY-040
## Koreksi Komponen Otomatis di Slip Draft

Keputusan owner 2026-12-04. Untuk slip transisi saat aplikasi mulai dipakai di tengah periode gaji: absensi sebelum tanggal mulai tidak ada di aplikasi, sehingga hitungan otomatis (mis. alpha, uang makan) tidak sesuai kenyataan. Absensi di aplikasi tetap dipakai sejak tanggal mulai.

**Komponen yang boleh dikoreksi** (hanya yang bergantung absensi): Uang Makan, Tunjangan Transport, Lembur, Kerja di Hari Libur, Potongan Alpha, Potongan Terlambat.

**Tidak bisa dikoreksi:** gaji pokok & tunjangan tetap (lewat Setting Gaji), komisi (lewat item manual **Komisi sebelum aplikasi**, PAY-038), BPJS, PPh 21, cicilan kasbon.

**Aturan:**
- Oleh Finance, Owner, Super Admin; hanya saat payroll **Draft**. Slip tetap harus disetujui Owner / Super Admin (PAY-005).
- **Alasan wajib** (3–300 karakter). Tercatat siapa yang mengoreksi, kapan, dan **angka otomatis** sebelum dikoreksi; slip menampilkan tanda "Dikoreksi" beserta angka otomatisnya.
- Angka koreksi boleh 0 (mis. alpha yang keliru dihapus); komponen yang otomatisnya 0 boleh diisi.
- Koreksi **tetap berlaku saat Hitung Ulang** sampai dikembalikan ke otomatis ("Kembalikan ke otomatis"). Angka otomatis yang ditampilkan ikut diperbarui setiap hitung ulang.
- Setiap koreksi menghitung ulang slip (total, PPh 21). Angka koreksi masuk bruto PPh 21, jurnal Accurate, Rekap Penghasilan, dan A1 sama seperti angka otomatis.
- Catatan koreksi hanya tampil di detail payroll (admin), tidak di slip "Gaji Saya" karyawan.

---

# PAY-041
## Gaji Sebelum Aplikasi

Keputusan owner 2026-12-04. Tanggal mulai pemakaian aplikasi belum pasti; gaji yang sudah dibayar **di luar aplikasi** pada tahun pajak yang sama harus ikut PPh 21 masa terakhir dan bukti potong A1 agar perhitungan setahun benar.

**Isi:** satu baris per karyawan per **masa pajak** (bulan gaji **dibayar**, PAY-037), kolom mengikuti A1:
- Gaji (sudah dikurangi potongan alpha / terlambat)
- Tunjangan Lainnya (tunjangan, makan, transport, lembur, komisi)
- Premi BPJS Perusahaan (BPJS Kesehatan, JKK, JKM, JKP bagian perusahaan)
- Bonus / THR
- Iuran JHT + JP (dipotong dari karyawan — pengurang neto A1)
- PPh 21 Dipotong (yang sudah dipotong & disetor untuk masa itu)
- Catatan

Bruto masa itu = Gaji + Tunjangan Lainnya + Premi + Bonus / THR.

**Aturan:**
- Diisi Finance, Owner, Super Admin — satu per satu atau **impor Excel** (template bisa diunduh; semua atau tidak sama sekali, kesalahan dilaporkan per baris & kolom).
- Hanya masa mulai **Januari 2027** (PPh 21 di aplikasi, PAY-037) dan tidak di masa depan.
- Satu karyawan satu masa hanya satu baris.
- **Masa yang sudah ada slip gajinya di aplikasi** (keputusan owner 2026-12-04, pilihan A): boleh diisi **hanya untuk pembayaran terpisah** yang dibayar di luar aplikasi pada masa itu (mis. THR), dan wajib dicentang **"Pembayaran terpisah"**; tanpa centang ditolak (gaji yang sama tidak boleh dobel). Lewat impor Excel ditolak — diisi satu per satu dengan tombol Tambah.
  - PPh 21 slip aplikasi masa itu dihitung dari **total** masa: tarif TER dari total bruto (slip + pembayaran terpisah) × total − PPh yang sudah dipotong di luar aplikasi. Di masa terakhir (Desember / resign) keduanya ikut hitung ulang setahun.
  - Setelah menambah / mengubah / menghapus baris seperti ini, aplikasi mengingatkan: slip Draft → Hitung Ulang; slip Menunggu Persetujuan → Kembalikan ke Draft lalu Hitung Ulang; slip yang sudah disetujui → selisih PPh dibetulkan otomatis di PPh 21 tahunan (masa terakhir).
  - Saat slip dibuat di masa yang sudah ada Gaji Sebelum Aplikasi, muncul peringatan agar tidak dobel; detail slip menampilkan bruto & PPh pembayaran terpisah tersebut.
- Setelah slip masa terakhir (PPh 21 tahunan) karyawan itu **disetujui / dibayar**, data tahun itu terkunci (tambah, ubah, hapus ditolak) — kembalikan slip ke Draft dulu.
- Dipakai **hanya** untuk: hitung ulang PPh 21 masa terakhir (Desember / resign) dan Laporan PPh 21 tab A1 (rincian, masa awal, PPh dipotong sebelumnya). **Tidak** dibayar ulang, **tidak** dijurnal ke Accurate, **tidak** masuk Rekap Penghasilan atau Laporan BPJS. Laporan PPh 21 bulanan: masa tanpa slip aplikasi **tidak** ikut (bukti potong bulanannya sudah dilaporkan di luar aplikasi); masa yang juga punya slip aplikasi → bruto & PPh pembayaran terpisah **digabung** ke baris karyawan itu (satu bukti potong per karyawan per masa).

**Contoh (panduan owner):** Sari, TK/0, tanggal gajian 1, aplikasi dipakai mulai 10 Januari 2027.
- Gaji Desember 2026 dibayar 1 Januari 2027 di luar aplikasi → isi Gaji Sebelum Aplikasi masa **Januari 2027**: Gaji 4.500.000, Tunjangan Lainnya 2.650.000, Premi 180.000, Iuran JHT + JP 135.000, PPh 21 Dipotong 91.625.
- Gaji Januari 2027 (periode 1–31 Jan, dibayar 1 Feb) dibuat di aplikasi: 1–9 Jan tanpa absensi → koreksi Uang Makan, Transport, Potongan Alpha (PAY-040) dan tambah item **Komisi sebelum aplikasi** untuk komisi 1–9 Jan (PAY-038).
- Desember 2027: PPh 21 tahunan menghitung 12 masa (Januari dari Gaji Sebelum Aplikasi + 11 slip aplikasi).

**Contoh mulai di tengah tahun:** aplikasi dipakai mulai 10 Maret 2027.
- Gajian tgl 1 & 7: masa Januari, Februari, Maret → Gaji Sebelum Aplikasi (gaji bulan sebelumnya dibayar 1 / 7 Maret di luar aplikasi). Slip transisi = Gaji Maret (masa April).
- Gajian tgl 14: masa Januari & Februari → Gaji Sebelum Aplikasi. Slip transisi = Gaji Februari (14 Feb – 13 Mar, dibayar 14 Maret = masa Maret); 14 Feb – 9 Mar dikoreksi (PAY-040).
- THR yang dibayar di luar aplikasi awal Maret: gajian tgl 1 & 7 → kolom Bonus / THR baris masa Maret; gajian tgl 14 → baris masa Maret dengan centang **Pembayaran terpisah** (masa itu ada slip aplikasi).
- Karyawan yang keluar **sebelum** aplikasi dipakai tidak punya slip aplikasi → A1-nya dibuat di luar aplikasi.

---

# COM-001
## Commission Integrity

Commission tidak boleh dibuat dua kali untuk Treatment yang sama.

Gunakan.

Treatment Assignment.

Sebagai Reference.

---

# COM-002
## Commission Idempotency

Generate Commission.

Harus bersifat Idempotent.

Request berulang.

Tidak boleh menghasilkan Commission ganda.

---

# COM-003
## Commission Traceability

Setiap Commission dapat ditelusuri hingga.

Treatment.

↓

Appointment.

↓

Customer.

↓

Employee.

↓

Payroll.

---

# COM-004
## Commission Reporting

Report.

Commission by Employee.

Commission by Branch.

Commission by Service.

Commission by Month.

---

# COM-005
## Compensation Philosophy

Seluruh kompensasi Employee harus dapat dijelaskan.

Tidak boleh ada Salary.

Commission.

Bonus.

Yang tidak memiliki sumber transaksi.

---

# COM-006
## Commission Job Configuration

### Purpose

Cara hitung komisi ditentukan oleh konfigurasi Job, bukan hardcode.

### Rule

Setiap Commission Category memiliki satu atau lebih Commission Job.

Kode Commission Category dirapikan otomatis (spasi di tepi dibuang, huruf besar, spasi di tengah menjadi `_`) dan hanya boleh berisi huruf besar, angka, dan `_` (`^[A-Z0-9_]+$`). Kategori yang masih dipakai job tidak bisa dihapus; job harus dihapus / dipindah dulu (keputusan user 2026-10-23).

Setiap Commission Job memiliki:

| Field | Keterangan |
|---|---|
| Satuan (`unit`) | Label tampilan saja (helai, kepala, sesi, …). Tidak mempengaruhi perhitungan. |
| Potong dari (`deductsFromJobId`) | Kosong = Job Utama (Primary). Diisi = Job Helper yang memotong Job Utama. |
| Harga per unit (`pricePerUnit`) | Hanya untuk Job Helper. Diisi = Helper per unit; kosong = Helper flat. |
| Cara Bagi (`splitMode`) | Hanya untuk Job Utama. Lihat COM-008. |
| Qty Default (`defaultQty`) | Qty otomatis saat staf mencentang Job di Input Job. Lihat COM-007. |

Komisi per staf mengikuti Commission Rule staf tersebut (PERCENTAGE atau FIXED) untuk kombinasi Employee + Category + Job yang aktif pada tanggal invoice.

Staf tanpa Commission Rule tidak mendapat komisi untuk Job tersebut.

---

# COM-007
## Default Work Quantity

### Rule

| Qty Default | Nilai otomatis |
|---|---|
| `ITEM_QTY` — Dari qty item | qty item × konversi satuan (contoh: 1 TEBAL × 180 = 180 helai) |
| `ONE` — 1 | 1 (per kepala / per sesi) |

Qty otomatis dapat dikoreksi staf di Input Job atau di Kalkulator Komisi.

---

# COM-008
## Commission Split Between Staff

### Purpose

Menentukan porsi komisi Job Utama jika dikerjakan lebih dari satu staf.

### Rule

| Cara Bagi | Porsi staf |
|---|---|
| `BY_QTY` — Proporsional qty | qty dikerjakan staf ÷ qty item |
| `EQUAL` — Bagi rata per staf | 1 ÷ jumlah staf yang mengerjakan Job tersebut |
| `FULL` — Penuh per staf | 1 (setiap staf mendapat komisi penuh) |

`BY_QTY`: pembagi adalah qty item, bukan total qty yang diisi staf. Qty yang tidak diisi tidak dibagikan ke siapa pun.

Jika qty item tidak tersedia, porsi = qty staf ÷ total qty staf; jika semua qty 0, dibagi rata.

### Examples

Pasang rambut (`BY_QTY`), subtotal Rp 3.000.000, 180 helai, rate 10%:

- Staf A 120 helai → 3.000.000 × 120/180 × 10% = Rp 200.000
- Staf B 60 helai → 3.000.000 × 60/180 × 10% = Rp 100.000

Color (`EQUAL`), sisa base Rp 938.500, 2 staf, rate 10%:

- Masing-masing → 938.500 × 1/2 × 10% = Rp 46.925

---

# COM-009
## Helper Job Deduction

### Rule

Job Helper memotong Job Utama yang ditunjuk pada item yang sama.

Helper persen (rule PERCENTAGE, harga per unit diisi):

- Base helper = qty × harga per unit.
- Komisi helper = base helper × rate%.
- Base helper memotong **base** Job Utama **hanya bila komisi helper > 0**. Staf helper tanpa tarif (tidak ada Commission Rule maupun tarif bawaan job) atau bertarif 0 tidak mengurangi komisi Job Utama (keputusan user 2026-10-18). Berlaku untuk perhitungan baru; komisi yang sudah APPROVED / PAID tidak dihitung ulang.

Helper bernilai flat (rule FIXED, dengan atau tanpa harga per unit):

- Komisi helper = nominal rule, dibayar **sekali per staf** (tidak dikali qty).
- Nominal tersebut memotong **komisi akhir** Job Utama, bukan base / total invoice.
- Total komisi item tidak bertambah: bagian helper diambil dari komisi Job Utama.

### Formula Job Utama

Base item staf mengikuti `commissionBase` pada Commission Rule staf tersebut (sebelum/sesudah diskon, sebelum/sesudah pajak, termasuk PPN inclusive). Tanpa rule: subtotal item.

Sisa base staf = base item staf − Σ base helper per unit.

PERCENTAGE: komisi = sisa base × porsi × rate% − (potongan helper flat × porsi).

FIXED: komisi = nominal rule − (potongan helper flat × porsi).

Komisi dibulatkan ke rupiah (half-up) dan minimal Rp 0.

### Example

Color 10% + cuci rambut (rule FIXED Rp 5.000), subtotal Rp 943.500:

- Komisi color sebelum potongan = 943.500 × 10% = Rp 94.350.
- Cuci rambut = Rp 5.000, diambil dari komisi color → color Rp 89.350.
- Total komisi item = Rp 94.350.

---

# COM-010
## Single Calculation Source

### Rule

Perhitungan komisi sistem kategori-job hanya dilakukan di backend Service, dalam satu fungsi.

Kalkulator Komisi (preview dan simpan) serta Regenerate wajib memakai fungsi yang sama.

Saat menyimpan, backend menghitung ulang dari data tersimpan + koreksi qty. Angka dari frontend tidak dipercaya.

Koreksi nominal manual di Kalkulator dicatat sebagai Manual Override (siapa, kapan, hitungan sistem).

Kalkulasi komisi (Kalkulator, generate, regenerate) hanya boleh dilakukan SUPER_ADMIN, OWNER, dan FINANCE, termasuk koreksi nominal manual (sama dengan izin override komisi).

Staf (STAFF_OPERASIONAL) hanya mengisi pengerjaan di Input Job dan tidak boleh menghitung komisinya sendiri.

---

# COM-011
## Commission Transparency

### Rule

Rincian perhitungan setiap komisi wajib dapat dilihat oleh:

- Admin (Kalkulator Komisi dan daftar Komisi).
- Staf pemilik komisi (Komisi Saya) — Kasir & Staf Operasional. Manager tidak mendapat komisi (mendapat bonus omset), sehingga tidak membuka Komisi Saya (keputusan owner 2026-11-15).

Rincian menampilkan: cara bagi, base, porsi, rate, potongan helper, dan hasil akhir.

Contoh: `Rp 938.500 × 1/2 staf × 10% = Rp 46.925`.

Staf hanya dapat melihat komisi miliknya sendiri; identitas staf diambil dari user yang login.

---

# COM-012
## No Automatic Forfeit

### Rule

Komisi tidak pernah dihanguskan otomatis oleh sistem.

Tidak ada pengecekan tanggal selesai treatment terhadap tanggal invoice.

Pengurangan komisi hanya melalui mekanisme yang tercatat: potongan Job Helper (COM-009), potongan Komplain, atau Manual Override.

Retur penjualan item berkomisi (FIN-042) juga tidak memotong komisi otomatis — masuk daftar **Perlu Ditinjau karena Retur** untuk diputuskan Finance.

---

# COM-013
## Job Default Rate & Rate by Staff Count

### Rule

Setiap Job dapat memiliki **Tarif Bawaan**: jenis (Nominal / Persen) dan nilai, berlaku untuk semua staf yang **tidak** memiliki Commission Rule sendiri untuk job tersebut.

Tarif bawaan dapat memiliki **Tingkatan per Jumlah Staf** ("sampai N staf → nilai"; satu tingkatan tanpa batas = "lebih dari itu"). Jumlah staf = staf unik di kategori yang sama pada invoice. Dipilih tingkatan dengan batas terkecil yang ≥ jumlah staf; jika tidak ada, tingkatan "lebih dari itu"; jika tidak ada, nilai tarif bawaan.

Urutan sumber tarif per staf:

1. Commission Rule karyawan untuk job tersebut (pengecualian per orang).
2. Tarif bawaan job (dengan tingkatan).
3. Tidak ada keduanya → komisi 0 dan ditandai "belum ada tarif".

Tarif bawaan memakai base `AFTER_DISCOUNT_BEFORE_TAX` untuk jenis Persen.

Kalkulator Komisi menampilkan sumber tarif tiap staf ("rule karyawan" / "tarif job").

---

# COM-014
## Client Note Before Job Input

### Rule

Catatan Klien (Client Consultation Note) wajib diisi untuk sebuah invoice sebelum pengerjaan (Input Job) invoice tersebut dapat disimpan.

Selama Catatan Klien belum ada, aksi di Input Job adalah "Isi Catatan Klien"; setelah tersimpan, aksi berubah menjadi "Isi Sekarang".

Backend menolak penyimpanan pengerjaan tanpa Catatan Klien (422), sehingga aturan ini tidak dapat dilewati.

Invoice yang komisinya sudah disetujui/dibayar hanya dapat dilihat dan tidak terkena aturan ini.

---

# COM-015
## Job Quantity Limit

### Rule

Untuk Job Utama dengan Cara Bagi `BY_QTY`, total qty yang diisi seluruh staf pada satu item tidak boleh melebihi qty item di invoice (qty × konversi, contoh: 1 MEDIUM = 120 helai).

Berlaku di Input Job (peringatan + tombol simpan dikunci) dan di backend (penyimpanan ditolak, 422). Kalkulator Komisi menampilkan peringatan yang sama.

Saat staf mencentang job tersebut, qty otomatis diisi sisa qty item (qty item − qty staf lain).

Job bagi rata (`EQUAL`), penuh (`FULL`), dan Job Helper tidak terkena batas ini.

---

# COM-016
## Home Service Paid via Commission

### Rule

Uang jasa Home Service dibayarkan lewat **komisi** kategori Home Service, bukan dihitung otomatis di payroll. Payroll tidak lagi memiliki komponen "Service Charge Home Service".

Tidak ada tarif yang di-hardcode. Semuanya diatur lewat konfigurasi:

- **Item** biaya Home Service di invoice (contoh: SERVICE CHARGE) memakai Kategori Komisi Home Service.
- **Satu Job** Home Service di kategori tersebut (Cara Bagi `FULL`, Qty default `ONE`) dengan Tarif Bawaan Nominal dan Tingkatan per Jumlah Staf (COM-013), contoh: sampai 3 staf → Rp 75.000, lebih dari itu → Rp 50.000 per staf.
- **Commission Rule per karyawan** tidak diperlukan; hanya dibuat jika seorang staf mendapat tarif berbeda.

Staf yang ikut Home Service mencentang job Home Service di Input Job; komisi dihitung dan disetujui seperti komisi lainnya.

Komisi Home Service hanya muncul jika item biaya Home Service ditagihkan di invoice.

---

# COM-017
## Commission & Payroll Pay Period

### Rule

**Nama gaji = bulan kerja.** "Gaji Oktober" = periode kerja yang dimulai di bulan Oktober, dibayar pada tanggal gajian bulan berikutnya.

Periode mengikuti tanggal gajian karyawan (`payDay`, default 1): mulai tanggal gajian bulan kerja s/d sehari sebelum tanggal gajian bulan berikutnya.

- Tanggal gajian 1: Gaji Oktober = kerja 1–31 Okt, dibayar 1 Nov.
- Tanggal gajian 7: Gaji Oktober = kerja 7 Okt – 6 Nov, dibayar 7 Nov.
- Tanggal gajian 29–31: bila bulan tidak punya tanggal tsb, dipakai hari terakhir bulan itu (tanggal gajian 31 → Gaji Januari 2026 = 31 Jan – 27 Feb, dibayar 28 Feb). Periode selalu menyambung tanpa celah/tumpang tindih.

Generate per karyawan (mode Per Bulan), Bulk Generate, daftar payroll, slip gaji, dan Komisi Saya memakai aturan yang sama. Mode **Rentang Tanggal** untuk periode transisi/kasus khusus.

**Komisi masuk gaji berdasarkan tanggal disetujui** (`approvedAt`). Saat payroll dibuat, payroll mengambil **semua komisi APPROVED yang belum masuk payroll lain dan disetujui s/d akhir periode** (termasuk sisa periode sebelumnya) dan mencatatnya ke slip (`commission.payrollId`). Saat payroll dibayar, hanya komisi yang tercatat di slip itu yang menjadi PAID. Payroll dihapus → komisinya dilepas dan ikut payroll berikutnya. Hitung ulang payroll DRAFT memasukkan komisi yang baru disetujui. Filter tanggal di halaman Komisi (admin/finance) juga memakai tanggal disetujui; komisi PENDING memakai tanggal dibuat. Komisi yang sudah tercatat di slip payroll tidak bisa di-override atau dihapus (termasuk reset komisi invoice oleh SUPER_ADMIN); hapus payroll-nya dulu agar komisi dilepas. Bila dua payroll dibuat bersamaan dan memperebutkan komisi yang sama, yang kalah dibatalkan dan harus di-generate ulang.

**Kontinuitas periode:** payroll yang tumpang tindih (berbagi satu hari pun) ditolak. Celah dari payroll sebelumnya (mis. payroll bulan sebelumnya belum dibuat atau tanggal gajian diubah) ditampilkan sebagai peringatan sebelum generate.

**Halaman Komisi Saya** default ke periode gaji yang sedang berjalan:

- **Menunggu Persetujuan** — semua komisi PENDING.
- **Siap Dibayar** — slip periode ini sudah dibuat: komisi APPROVED yang tercatat di slip; belum dibuat: komisi APPROVED yang belum masuk slip mana pun dan disetujui s/d akhir periode (termasuk sisa periode lalu).
- **Sudah Dibayar** — komisi PAID yang tercatat di slip periode ini.
- **Total Komisi** = Menunggu Persetujuan + Siap Dibayar + Sudah Dibayar.
- Bila slip periode ini sudah dibuat dan ada komisi disetujui yang belum masuk slip mana pun, tampil pengingat "akan ikut gaji berikutnya".

Komisi dibayar hanya lewat payroll.

---

# COM-018
## Charge Lembur & Free Staff Selection

### Rule

Charge Lembur (item 101271) dibagi seperti komisi (keputusan user 2026-10-14):

- **50% untuk perusahaan, 50% untuk tim yang lembur.** Item memakai Kategori Komisi **Charge Lembur** dengan satu Job "Lembur": Tarif Bawaan Persentase 50% dari subtotal item (setelah diskon, sebelum PPN), Cara Bagi `EQUAL` (dibagi rata), Qty default `ONE`.
- **Semua staf yang ikut mendapat bagian sama rata**, termasuk CS/kasir yang tidak ada di booking.
- **Staf Operasional** yang mencentang siapa saja yang ikut lembur di Input Pekerjaan.

Kategori Komisi punya pengaturan **Staf bisa dipilih bebas** (`allowAnyStaff`, default mati). Bila aktif, daftar staf di Input Pekerjaan untuk item kategori itu = **karyawan aktif yang absen hadir** (Hadir, Terlambat, Pulang Cepat, Setengah Hari) **di cabang invoice pada tanggal invoice**, bukan staf booking. Kategori lain tetap memakai staf booking (atau semua karyawan bila invoice tanpa booking).

Hanya Owner / Super Admin yang mengubah pengaturan ini (menu Komisi → Pengaturan → Kategori Komisi).

---

# COM-019
## Skip Commission

### Rule

Invoice PAID yang tidak menghasilkan komisi (contoh: hanya beli produk, pengerjaan tidak perlu dicatat) dapat ditandai **Skip komisi** (keputusan owner 2026-11-16).

- Skip adalah keputusan komisi, bukan pengisian pengerjaan. Tombol ada di **Komisi → tab Approval**, bagian **Belum Diisi Pengerjaan** (invoice tanpa komisi, belum diisi tim, belum di-skip). Pembatalan di bagian **Di-skip** (tombol **Batalkan skip**).
- Hanya **Super Admin, Owner, Finance** (sama dengan yang menghitung komisi). Input Pekerjaan tetap hanya untuk tim yang mengerjakan dan tidak punya tombol Skip. Invoice yang sudah punya komisi tidak bisa di-skip (422).
- Invoice yang di-skip tidak muncul di tab **Belum Diisi** Input Pekerjaan; di tab **Per Tanggal** tampil berstatus "Di-skip" (tanpa aksi), dan tidak masuk "Siap Kalkulasi".
- Pengerjaan tidak dapat disimpan untuk invoice yang di-skip (422) sampai skip dibatalkan.

---

# CHAPTER 9 SUMMARY

Payroll & Commission merupakan modul Compensation Management.

Workflow.

Attendance

↓

Treatment

↓

Commission

↓

Payroll

↓

Payroll Payment

Payroll tidak menghitung transaksi bisnis.

Payroll hanya mengompilasi hasil aktivitas Employee selama satu Payroll Period.

Seluruh komponen Payroll harus dapat diaudit, ditelusuri, dan direproduksi kembali kapan pun diperlukan.

# CHAPTER 10 — PRODUCTION BUSINESS RULES

---

# 10.1 Purpose

Production Module mengelola seluruh proses manufaktur pada NIAHAIR ERP.

Production mengubah Raw Material menjadi Finished Goods melalui proses yang terdokumentasi, dapat diaudit, dan terintegrasi dengan Inventory.

Production menjadi dasar bagi:

- Inventory
- Material Consumption
- Cost Calculation
- Quality Control
- Finished Goods
- Reporting

Production tidak boleh mengubah Inventory secara langsung.

Seluruh perubahan stok harus melalui Inventory Movement.

---

# PRD-001
## Production Order

### Purpose

Production hanya dapat dilakukan melalui Production Order.

### Business Rule

Seluruh proses produksi wajib memiliki Production Order.

Tidak boleh melakukan produksi tanpa dokumen.

---

# PRD-002
## Production Number

Production Order memiliki nomor unik.

Contoh.

```
PROD-20260628-0001
```

Nomor dibuat otomatis.

Tidak boleh berubah.

---

# PRD-003
## Production Status

Production memiliki workflow.

```
DRAFT

↓

RELEASED

↓

IN_PROGRESS

↓

QC

↓

COMPLETED
```

Workflow alternatif.

```
DRAFT

↓

CANCELLED
```

Status tidak boleh melompati tahapan.

---

# PRD-004
## Finished Goods

Satu Production Order menghasilkan satu atau lebih Finished Goods.

Contoh.

Hair Extension 18"

Hair Extension 20"

Tape Hair

Weft

---

# PRD-005
## Bill of Material (BOM)

Setiap Finished Goods memiliki BOM.

BOM terdiri dari.

Raw Material.

Quantity.

Unit.

Waste Allowance.

BOM menjadi standar konsumsi material.

---

# PRD-006
## Material Validation

Sebelum Production dimulai.

Seluruh material harus tersedia.

Validasi menggunakan.

Qty Available.

Jika stok tidak mencukupi.

Production tidak dapat dimulai.

---

# PRD-007
## Material Consumption

Raw Material tidak langsung mengurangi Inventory.

Material Consumption menghasilkan.

SERVICE_USAGE atau PRODUCTION Movement sesuai jenis proses.

---

# PRD-008
## Production Output

Finished Goods masuk Inventory melalui.

PRODUCTION Movement.

Tidak boleh menambah Inventory secara manual.

---

# PRD-009
## Waste Recording

Material yang terbuang wajib dicatat.

Waste tidak boleh menghilang tanpa jejak.

Waste digunakan untuk analisis efisiensi produksi.

---

# PRD-010
## Scrap

Barang gagal produksi dicatat sebagai Scrap.

Scrap tidak menjadi Finished Goods.

Jika masih dapat digunakan.

Harus melalui proses Rework.

---

# PRD-011
## Rework

Barang gagal dapat diproses ulang.

Rework menghasilkan histori baru.

Tidak mengubah histori Production sebelumnya.

---

# PRD-012
## Production Employee

Production memiliki Employee yang bertanggung jawab.

Future.

Dapat memiliki banyak Employee.

Operator.

Supervisor.

QC.

---

# PRD-013
## Production Time

Production menyimpan.

Started At.

Completed At.

Duration dihitung otomatis.

---

# PRD-014
## Quality Control

Seluruh Finished Goods wajib melewati QC.

Status.

PASS.

REWORK.

REJECT.

Finished Goods tidak boleh masuk Inventory sebelum QC PASS.

---

# PRD-015
## QC Checklist

Future.

QC memiliki Checklist.

Contoh.

Hair Length.

Hair Weight.

Hair Direction.

Hair Color.

Keratin Bond.

Packaging.

---

# PRD-016
## Batch Number

Finished Goods memiliki Batch Number.

Batch digunakan untuk.

Traceability.

Recall.

Quality Investigation.

---

# PRD-017
## Lot Number

Future.

Production mendukung Lot Number.

Lot tidak boleh berubah.

---

# PRD-018
## Production Cost

Production Cost dihitung dari.

Raw Material.

Labor.

Overhead (Future).

Total Cost dihitung oleh backend.

---

# PRD-019
## Average Cost

Future.

Finished Goods menggunakan Average Cost.

FIFO dapat digunakan sebagai alternatif.

---

# PRD-020
## Inventory Relation

Production menghasilkan dua kelompok Movement.

Material OUT.

Finished Goods IN.

Keduanya berada pada Transaction yang sama.

---

# PRD-021
## Warehouse Relation

Raw Material dan Finished Goods dapat berada pada Warehouse berbeda.

Transfer mengikuti Inventory Movement.

---

# PRD-022
## Production Notes

Production dapat memiliki Notes.

Notes digunakan untuk.

Kendala Produksi.

Perbaikan.

Instruksi.

---

# PRD-023
## Production Photos

Future.

Production dapat memiliki dokumentasi foto.

Before.

Process.

After.

QC.

---

# PRD-024
## Production Audit

Production mencatat.

Created By.

Started By.

Completed By.

Approved By.

Timestamp.

---

# PRD-025
## Production Analytics

Analytics.

Production Quantity.

Material Consumption.

Waste Percentage.

Average Duration.

Production Cost.

QC Pass Rate.

---

# PRD-026
## Production Planning (Future)

Production dapat direncanakan.

Daily.

Weekly.

Monthly.

---

# PRD-027
## Production Reservation

Material dapat di-reserve sebelum Production dimulai.

Reservation mengurangi Qty Available.

Tidak mengurangi Qty On Hand.

---

# PRD-028
## Production Closing

Production yang COMPLETED tidak boleh diubah.

Jika terjadi kesalahan.

Gunakan Adjustment Production.

---

# PRD-029
## Production Security

Production hanya dapat diakses oleh.

Production Staff.

Warehouse.

Manager.

Owner.

Permission diatur melalui Role.

---

# PRD-030
## Production Completion Checklist

Production dianggap valid apabila memiliki.

✓ Production Order.

✓ BOM.

✓ Raw Material.

✓ Finished Goods.

✓ QC.

✓ Inventory Movement.

✓ Audit.

---

# CHAPTER 10 SUMMARY

Production merupakan inti proses manufaktur NIAHAIR.

Workflow.

Production Order

↓

Material Validation

↓

Material Consumption

↓

Production Process

↓

Quality Control

↓

Finished Goods

↓

Inventory

Seluruh aktivitas produksi harus dapat ditelusuri dari Finished Goods kembali ke Raw Material yang digunakan.

Production menjadi penghubung antara Inventory, Quality Control, Costing, dan Reporting.

# CHAPTER 11 — PURCHASING & SUPPLIER BUSINESS RULES

---

# 11.1 Purpose

Purchasing Module mengelola seluruh proses pengadaan barang dari Supplier.

Purchasing memastikan seluruh material yang digunakan oleh Production, Treatment, dan Retail berasal dari proses pembelian yang terdokumentasi, dapat diaudit, dan terintegrasi dengan Inventory.

Purchasing bukan Inventory.

Purchasing menghasilkan Inventory.

---

# PUR-001
## Supplier Master

### Purpose

Supplier merupakan sumber resmi pembelian barang.

### Business Rule

Seluruh Purchase Order wajib memiliki Supplier.

Supplier harus berstatus ACTIVE.

---

# PUR-002
## Supplier Identity

Supplier memiliki.

- Supplier Code
- Supplier Name
- Contact Person
- Phone
- Email
- Address
- Payment Term
- Status

Supplier Code bersifat unik.

---

# PUR-003
## Supplier Status

Supplier memiliki status.

ACTIVE

INACTIVE

BLACKLIST (Future)

Supplier INACTIVE tidak dapat digunakan pada Purchase Order baru.

---

# PUR-004
## Purchase Order

Seluruh pembelian dilakukan melalui Purchase Order.

Tidak boleh menerima barang tanpa Purchase Order.

Exception.

Opening Stock.

Emergency Purchase (Future).

---

# PUR-005
## Purchase Order Number

Purchase Order memiliki nomor unik.

Contoh.

```
PO-20260628-0001
```

Nomor dibuat otomatis.

Tidak boleh berubah.

---

# PUR-006
## Purchase Order Status

Purchase Order memiliki workflow.

```
DRAFT

↓

APPROVED

↓

ORDERED

↓

PARTIALLY_RECEIVED

↓

RECEIVED

↓

CLOSED
```

Workflow alternatif.

```
DRAFT

↓

CANCELLED
```

---

# PUR-007
## Purchase Items

Purchase Order memiliki satu atau lebih Item.

Item harus merupakan Inventory Item.

Service tidak dapat dibeli melalui Purchase Order.

---

# PUR-008
## Receiving

Barang hanya boleh masuk Inventory melalui Receiving.

Receiving menghasilkan.

PURCHASE Inventory Movement.

---

# PUR-009
## Partial Receiving

Purchase Order dapat diterima sebagian.

Contoh.

PO.

100 pcs.

↓

Receiving.

40 pcs.

↓

Remaining.

60 pcs.

---

# PUR-010
## Full Receiving

Purchase Order menjadi RECEIVED apabila seluruh Item telah diterima.

---

# PUR-011
## Inventory Relation

Receiving menghasilkan.

Inventory Movement.

Movement Type.

PURCHASE.

Inventory tidak boleh bertambah tanpa Receiving.

---

# PUR-012
## Purchase Return

Barang dapat dikembalikan kepada Supplier.

Purchase Return menghasilkan.

RETURN Movement.

Tidak menghapus Receiving sebelumnya.

Retur dibuat dari faktur pembelian yang sudah POSTED (tombol "Buat Retur" di detail faktur).

Setelah di-posting, retur masuk antrean sync dan dikirim ke Accurate sebagai Retur Pembelian dengan "Retur dari: Faktur" (`returnType = INVOICE`, faktur induk lewat `invoiceId`). Syarat: faktur induk, pemasok, dan barang sudah tersinkron ke Accurate. Accurate menolak qty retur yang melebihi qty faktur.

Retur POSTED tidak dapat dibatalkan.

---

# PUR-013
## Purchase Price

Harga beli berasal dari Purchase Order.

Harga tidak boleh berubah setelah Receiving selesai.

---

# PUR-014
## Supplier Price History

Future.

Sistem menyimpan histori harga beli.

Digunakan untuk.

Cost Analysis.

Forecast.

Negotiation.

---

# PUR-015
## Payment Term

Supplier memiliki Payment Term.

Contoh.

Cash.

7 Hari.

30 Hari.

60 Hari.

Digunakan untuk Hutang (Future).

---

# PUR-016
## Purchase Approval

Future.

Purchase Order dapat memerlukan Approval.

Contoh.

```
Draft

↓

Manager

↓

Owner

↓

Approved
```

---

# PUR-017
## Warehouse Receiving

Receiving wajib menentukan Warehouse tujuan.

Barang tidak boleh diterima tanpa Warehouse.

---

# PUR-018
## Batch Receiving

Future.

Receiving dapat menyimpan.

Batch Number.

Lot Number.

Expiry Date.

---

# PUR-019
## Purchase Audit

Purchase Order mencatat.

Created By.

Approved By.

Received By.

Created At.

Approved At.

Received At.

---

# PUR-020
## Purchase Analytics

Analytics.

Top Supplier.

Purchase Value.

Average Purchase Cost.

Lead Time.

Supplier Performance.

Purchase Frequency.

---

# PUR-021
## Supplier Performance

Future.

Supplier memiliki KPI.

On Time Delivery.

Quality.

Price Stability.

Return Rate.

---

# PUR-022
## Purchase Security

Purchasing hanya dapat diakses oleh.

Purchasing.

Warehouse.

Manager.

Owner.

Permission ditentukan melalui Role.

---

# PUR-023
## Purchase Completion Checklist

Purchase dianggap valid apabila memiliki.

✓ Supplier

✓ Purchase Order

✓ Item

✓ Warehouse

✓ Receiving

✓ Inventory Movement

✓ Audit

---

# PUR-024
## Purchasing Integration

Purchasing terhubung dengan.

Inventory.

↓

Production.

↓

Finance.

↓

Reporting.

Purchasing tidak boleh mengubah Inventory secara langsung.

---

# PUR-025
## Supplier History

Supplier memiliki histori.

Purchase Order.

Receiving.

Purchase Return.

Total Purchase.

Last Purchase.

Seluruh histori dihitung dari transaksi.

---

# CHAPTER 11 SUMMARY

Purchasing merupakan proses resmi pengadaan barang pada NIAHAIR ERP.

Workflow.

Supplier

↓

Purchase Order

↓

Approval

↓

Receiving

↓

Inventory Movement

↓

Inventory

↓

Production

Purchasing menjadi penghubung antara Supplier, Inventory, Production, dan Finance.

Seluruh barang yang masuk ke perusahaan harus memiliki jejak transaksi Purchasing yang dapat diaudit.

# CHAPTER 12 — SYSTEM ADMINISTRATION & GOVERNANCE BUSINESS RULES

---

# 12.1 Purpose

Administration Module mengelola seluruh konfigurasi dan master data yang digunakan oleh NIAHAIR ERP.

Administration tidak menghasilkan transaksi bisnis.

Administration menyediakan konfigurasi yang digunakan oleh seluruh modul operasional.

Master Data harus stabil, konsisten, dan dapat diaudit.

---

# ADM-001
## Master Data Philosophy

### Purpose

Menjamin seluruh transaksi menggunakan referensi yang sama.

### Business Rule

Seluruh transaksi harus menggunakan Master Data.

Tidak diperbolehkan membuat nilai bebas pada transaksi apabila Master Data sudah tersedia.

---

# ADM-002
## Branch Master

Branch merupakan unit operasional perusahaan.

Branch memiliki.

- Code
- Name
- Address
- Phone
- Status

Branch tidak boleh Hard Delete.

---

# ADM-003
## Warehouse Master

Warehouse merupakan lokasi penyimpanan Inventory.

Warehouse tidak sama dengan Branch.

Satu Branch dapat memiliki banyak Warehouse.

---

# ADM-004
## Item Category

Seluruh Item memiliki Category.

Category digunakan untuk.

Reporting.

Searching.

Filtering.

Analytics.

---

# ADM-005
## Unit Master

Seluruh Inventory Item wajib memiliki Unit.

Contoh.

PCS

Bottle

Pack

Box

Gram

Kilogram

Liter

Milliliter

Unit tidak boleh dihapus apabila sudah digunakan.

---

# ADM-006
## Payment Method

Payment Method merupakan Master Data.

Contoh.

Cash

Transfer

QRIS

Debit Card

Credit Card

E-Wallet

Payment Method tidak boleh dihapus apabila memiliki transaksi.

---

# ADM-007
## Shift Master

Shift merupakan Master Data.

Shift menentukan.

Jam Masuk.

Jam Pulang.

Working Flag.

Color.

Shift yang telah digunakan.

Tidak boleh dihapus.

---

# ADM-008
## Role Master

Role menentukan hak akses sistem.

Role digunakan oleh User.

Role tidak boleh digunakan langsung oleh Employee Position.

---

# ADM-009
## Permission Master

Permission menggunakan format.

```
module.action
```

Contoh.

```
customer.read

customer.create

inventory.adjust

invoice.void
```

Permission tidak boleh Hardcoded di Frontend.

---

# ADM-010
## Employee Position

Position merupakan Master Data.

Contoh.

Stylist.

Assistant.

Receptionist.

Manager.

Warehouse.

Position tidak menentukan Permission.

---

# ADM-011
## Commission Rule

Commission Rule merupakan Master Data.

Commission Rule menggunakan.

Effective Date.

Rule lama tidak boleh berubah.

---

# ADM-012
## Branch Commission Rule

Branch dapat memiliki Commission Rule sendiri.

Rule Branch lebih tinggi prioritasnya dibanding Rule Global.

---

# ADM-013
## Settings

System Settings disimpan sebagai Configuration.

Tidak boleh Hardcode.

Contoh.

Business Name.

Timezone.

Currency.

Upload Size.

Default Tax.

---

# ADM-014
## Currency

Saat ini sistem menggunakan satu Currency.

Future.

Multi Currency.

---

# ADM-015
## Timezone

Seluruh perusahaan menggunakan satu Timezone.

Database tetap menggunakan UTC.

Frontend melakukan konversi.

---

# ADM-016
## Numbering Format

Nomor transaksi menggunakan format yang dapat dikonfigurasi.

Contoh.

```
INV-{YYYY}-{000001}
```

---

# ADM-017
## Business Calendar

Future.

Business Calendar menyimpan.

Holiday.

Special Working Day.

Maintenance Day.

---

# ADM-018
## Business Hours

Branch memiliki Jam Operasional.

Booking hanya dapat dibuat pada Jam Operasional.

Exception.

SUPER_ADMIN.

---

# ADM-019
## Upload Configuration

Jenis file yang diperbolehkan.

JPG.

PNG.

WEBP.

PDF (Future).

Ukuran maksimum berasal dari Configuration.

---

# ADM-020
## Notification Settings

Future.

Pengguna dapat mengatur.

WhatsApp.

Telegram.

Email.

Push Notification.

---

# ADM-021
## Feature Flags

Future.

Fitur baru dapat diaktifkan melalui Feature Flag.

Tanpa deploy ulang aplikasi.

---

# ADM-022
## Audit Configuration

Perubahan Configuration wajib dicatat.

Created By.

Updated By.

Reason.

Timestamp.

---

# ADM-023
## Master Data Deactivation

Master Data yang telah digunakan.

Tidak boleh Hard Delete.

Gunakan.

```
isActive = false
```

---

# ADM-024
## Master Data Versioning

Future.

Perubahan Master Data penting.

Contoh.

Commission Rule.

Tax.

Configuration.

Menggunakan Versioning.

---

# ADM-025
## Administration Security

Administration hanya dapat diakses oleh.

SUPER_ADMIN.

OWNER.

Manager (sesuai Permission).

---

# ADM-026
## Backup Configuration

Configuration menjadi bagian dari Backup.

Restore Configuration harus dapat dilakukan tanpa mengubah transaksi.

---

# ADM-027
## Import Master Data

Master Data dapat diimport.

Sistem wajib melakukan validasi.

Duplicate.

Required Field.

Reference.

---

# ADM-028
## Export Master Data

Master Data dapat diexport.

Excel.

CSV.

JSON (Future).

---

# ADM-029
## System Health

Future.

Administration memiliki Dashboard.

API Status.

Worker.

Queue.

Database.

Cloudflare R2.

Accurate.

---

# ADM-030
## Governance Principle

Seluruh perubahan Master Data harus memenuhi.

✓ Audit.

✓ Permission.

✓ Validation.

✓ Backward Compatibility.

Master Data menjadi fondasi seluruh transaksi ERP.

---

## Isolasi Data Operasional Antar-Cabang (Model B)

Keputusan owner 2026-12-07. Data operasional per-cabang — invoice, booking, deposit (DP), pembayaran invoice, pembayaran DP, dan foto booking — hanya boleh diakses sesuai cabang:

- **Melihat & mengakses semua cabang:** SUPER_ADMIN, OWNER, FINANCE.
- **Hanya cabang keanggotaannya (EmployeeBranch aktif):** MANAGER, CASHIER, STAFF_OPERASIONAL, INVENTORY, OFFICE.

Peran terkunci yang mencoba membuka, mengubah, atau menghapus data cabang lain ditolak (403). Saat membuka daftar, peran terkunci hanya melihat data **satu** cabang miliknya: cabang yang dipilih di filter, atau bila filter cabang kosong, **cabang aktif** yang sedang dipilih di aplikasi — termasuk daftar yang dibuka dari detail booking, detail pelanggan, dashboard, Booking Harian, buat invoice, dan komplain (revisi 2026-12-09). Cabang aktif di luar keanggotaannya ditolak (403); tanpa cabang aktif sama sekali → diminta memilih cabang. Ditegakkan di backend (bukan hanya UI). Detail teknis di ADR-104.

**Perluasan 2026-12-12 (keputusan owner):** isolasi yang sama ditegakkan untuk **Catatan Klien (consultation)** dan **Komplain (complaint)** — daftar, baca by-id, ubah, dan hapus. Peran terkunci hanya cabang aktifnya; peran all-branch tetap bebas. Alasan: catatan klien & komplain memuat data pribadi pelanggan yang tidak boleh terlihat lintas-cabang. Regresi: `backend/src/common/utils/branchAccess.regression-2.test.js`.

# CHAPTER 12 SUMMARY

Administration Module merupakan pusat konfigurasi NIAHAIR ERP.

Administration mengelola.

Branch.

Warehouse.

Role.

Permission.

Shift.

Payment Method.

Settings.

Commission Rule.

Configuration.

Administration tidak menghasilkan transaksi bisnis.

Administration menyediakan fondasi yang digunakan oleh seluruh modul operasional.

# CHAPTER 13 — INTEGRATION & SYNCHRONIZATION BUSINESS RULES

---

# 13.1 Purpose

Integration Module mengatur seluruh komunikasi antara NIAHAIR ERP dengan sistem eksternal.

Tujuan utama Integration adalah.

- Data Consistency
- Reliability
- Auditability
- Idempotency
- Asynchronous Processing

Operasional salon tidak boleh bergantung pada ketersediaan sistem eksternal.

---

# INT-001
## ERP Source of Truth

### Purpose

Menentukan sumber utama data.

### Business Rule

ERP merupakan Source of Truth untuk seluruh transaksi operasional.

Accurate merupakan Source of Truth untuk Accounting.

Cloudflare R2 merupakan Source of Truth untuk media.

Tidak boleh ada dua sistem yang menjadi sumber utama data yang sama.

---

# INT-002
## Integration Philosophy

Semua integrasi menggunakan.

```
ERP

↓

Queue

↓

Worker

↓

External System
```

Frontend tidak boleh berkomunikasi langsung dengan sistem eksternal.

---

# INT-003
## Queue First

Seluruh integrasi menggunakan Queue.

Contoh.

Invoice.

↓

Queue.

↓

Worker.

↓

Accurate.

Operasional tidak boleh menunggu proses sinkronisasi selesai.

---

# INT-004
## Idempotency

Seluruh proses Sync harus bersifat Idempotent.

Request yang sama.

Tidak boleh menghasilkan transaksi ganda.

---

# INT-005
## Retry Policy

Jika Sync gagal.

Status.

```
FAILED

↓

RETRY

↓

SUCCESS
```

Retry mengikuti konfigurasi sistem.

---

# INT-006
## Sync Status

Setiap transaksi memiliki Sync Status.

PENDING

PROCESSING

SUCCESS

FAILED

SKIPPED

---

# INT-007
## Sync Audit

Seluruh Sync mencatat.

Started At.

Finished At.

Retry Count.

Error Message.

External Reference.

---

# INT-008
## Customer Sync

Customer dibuat di ERP.

↓

Queue.

↓

Accurate.

Jika gagal.

Customer tetap dapat digunakan.

---

# INT-009
## Item Sync

Master Item berasal dari ERP.

Sinkronisasi ke Accurate mengikuti konfigurasi.

Jika Accurate menjadi Master.

ERP hanya melakukan Read Sync.

---

# INT-010
## Inventory Sync

Inventory merupakan data operasional ERP.

Sync ke Accurate hanya dilakukan sesuai kebutuhan akuntansi.

ERP tidak melakukan overwrite Inventory karena hasil Sync.

---

# INT-011
## Invoice Sync

Invoice yang memenuhi syarat.

↓

Queue.

↓

Accurate.

Invoice tetap valid walaupun Sync gagal.

---

# INT-012
## Payment Sync

Payment berhasil.

↓

Queue.

↓

Accurate.

Payment Customer tidak boleh menunggu Accurate.

---

# INT-013
## Media Storage (Cloudflare R2)

Semua media disimpan pada Cloudflare R2 (keputusan owner 2026-11-29, menggantikan Cloudinary — ADR-101).

Database hanya menyimpan.

Public ID (kunci file).

URL (referensi file).

Metadata.

Penyimpanan media bersifat privat.

File hanya dapat dibuka melalui link sementara yang dibuat sistem untuk pengguna yang berhak melihat data tersebut.

Link sementara kedaluwarsa (bawaan 1 jam).

**Unduh file** (rencana production no. 28, 2026-12-05): halaman tidak boleh mengambil file langsung dari R2 (bucket tidak mengizinkan CORS). Tombol Download meminta **link unduhan** ke backend — link sementara 5 menit dengan perintah simpan (`attachment`) dan nama file yang rapi, mis. `KTP_EMP021_Nama.pdf`. Hak akses sama dengan melihat file (file karyawan: EMP-029 — Super Admin, Owner, Manager, Office, Finance, atau karyawan itu sendiri).

---

# INT-014
## Media Delete

Menghapus media harus.

Delete Cloudflare R2.

↓

Delete Database.

↓

Create Audit.

Jika Cloudflare R2 gagal.

Database tidak boleh dihapus.

---

# INT-015
## Worker

Background Worker menjalankan.

Queue.

Reminder.

Retry.

Scheduler.

Notification.

Worker tidak menerima request dari Frontend.

---

# INT-016
## Scheduler

Scheduler menjalankan.

Daily Reminder.

Retry Queue.

Closing Period.

Cleanup.

Dashboard Refresh.

Scheduler menggunakan System Account.

---

# INT-017
## Notification

Notification dikirim melalui Queue.

Jenis.

WhatsApp.

Telegram.

Email.

Push Notification.

Future.

SMS.

---

# INT-018
## Webhook

Webhook hanya diterima dari sistem terpercaya.

Semua Webhook wajib.

Signature Validation.

Timestamp Validation.

Audit.

Idempotency.

---

# INT-019
## AI Integration

AI hanya digunakan sebagai Advisor.

AI tidak boleh.

Create Invoice.

Delete Inventory.

Approve Payroll.

Mengubah transaksi bisnis.

---

# INT-020
## External Failure

Jika sistem eksternal gagal.

ERP tetap berjalan.

Sync akan diproses ulang oleh Worker.

---

# INT-021
## Accurate Availability

Accurate Down.

↓

ERP tetap Online.

↓

Queue bertambah.

↓

Retry otomatis.

---

# INT-022
## Media Storage Availability

Cloudflare R2 gagal.

↓

Upload gagal.

↓

Transaksi tetap berjalan.

↓

User dapat upload ulang.

---

# INT-023
## Sync Conflict

Jika terjadi konflik.

ERP menjadi sumber operasional.

Perbaikan dilakukan melalui Adjustment.

Bukan overwrite.

---

# INT-024
## Reference Integrity

Seluruh Sync menyimpan.

External ID.

Internal ID.

Reference Number.

Sync Timestamp.

---

# INT-025
## API Version

Future.

Semua API menggunakan Version.

Contoh.

```
/api/v1

/api/v2
```

---

# INT-026
## Queue Monitoring

Queue memiliki Dashboard.

Pending.

Processing.

Failed.

Retry.

Success.

---

# INT-027
## Worker Monitoring

Worker mencatat.

Started.

Stopped.

Heartbeat.

Memory.

CPU.

Last Job.

---

# INT-028
## Integration Security

API Key.

Secret.

Token.

JWT.

Disimpan pada Environment.

Tidak boleh Hardcode.

---

# INT-029
## Integration Logging

Semua integrasi mencatat.

Request.

Response.

Duration.

Status.

Reference.

Error.

---

# INT-030
## Sync Completion Checklist

Sync dianggap berhasil apabila.

✓ Queue Success.

✓ External Reference tersedia.

✓ Audit dibuat.

✓ Retry = 0 (atau selesai).

✓ Data konsisten.

---

# INT-031
## Konsistensi Aplikasi ↔ Accurate saat Hapus & Sinkron

(Temuan uji tekan semua tombol 2026-11-15.)

**Hapus dokumen yang sudah ada di Accurate** — pembayaran invoice, pembayaran deposit, deposit (faktur DP), invoice:
- Dokumen dihapus di Accurate **lebih dulu**. Bila Accurate menolak dan dokumen masih ada, penghapusan di aplikasi **dibatalkan** dengan pesan alasan Accurate ("Data di aplikasi tidak diubah — coba lagi"). Tidak boleh lagi terhapus di aplikasi tetapi tertinggal di Accurate.
- Penolakan karena batas Accurate (8 request/detik per token) dicoba ulang otomatis.
- Bila Accurate menolak karena dokumen sudah tidak ada, dianggap sudah terhapus.
- Hapus invoice: Accurate dihapus sebelum stok dikembalikan.

**Sync pelanggan dari Accurate** (`list.do`) tidak membawa alamat, kota, dan provinsi — kolom itu **tidak ditimpa** saat memperbarui pelanggan yang sudah ada.

**Item dari aplikasi ke Accurate** mengirim nama, kode, tipe, **kategori**, dan **satuan utama**. Perubahan nama/kode/tipe/kategori/satuan item yang sudah ada di Accurate ikut dikirim (memperbarui item, bukan membuat baru). Kategori komisi dan diskon member hanya ada di aplikasi.

**Potongan komisi dari komplain** (CRM komplain, status Diselesaikan) dihitung dari komisi **sebelum** potongan komplain itu. Menyimpan ulang komplain tidak memotong lagi; mengganti komisi yang dipilih mengembalikan komisi lama secara utuh.

---

# CHAPTER 13 SUMMARY

Integration Module menghubungkan ERP dengan seluruh sistem eksternal.

ERP

↓

Queue

↓

Worker

↓

External System

Seluruh integrasi harus bersifat.

- Asynchronous
- Idempotent
- Auditable
- Retryable
- Fault Tolerant

Operasional salon tidak boleh berhenti hanya karena sistem eksternal mengalami gangguan.

# CHAPTER 14 — EXCEPTION & ERROR HANDLING BUSINESS RULES

---

# 14.1 Purpose

Exception Rules mendefinisikan bagaimana NIAHAIR ERP menangani kondisi yang tidak normal.

Tujuan utama.

- Data Integrity
- Business Continuity
- Auditability
- Recoverability

Sistem tidak boleh kehilangan data walaupun terjadi kegagalan.

---

# EXP-001
## Fail Safe Principle

### Purpose

Operasional salon harus tetap berjalan.

### Business Rule

Jika sistem eksternal gagal.

Operasional ERP tetap berjalan.

Contoh.

Accurate Down.

↓

Invoice tetap dibuat.

↓

Queue Pending.

↓

Retry.

---

# EXP-002
## Fail Fast

Jika Business Rule dilanggar.

Sistem harus langsung menghentikan proses.

Tidak boleh melanjutkan transaksi.

---

# EXP-003
## Database Transaction

Seluruh transaksi multi tabel wajib menggunakan Database Transaction.

Jika satu proses gagal.

Seluruh transaksi dibatalkan.

---

# EXP-004
## Partial Failure

Jika proses terdiri dari beberapa langkah.

Contoh.

Create Invoice.

↓

Generate Inventory.

↓

Generate Commission.

↓

Sync Accurate.

Maka.

Invoice tetap berhasil.

Sync Accurate dapat gagal.

Queue melakukan Retry.

---

# EXP-005
## External System Failure

Jika.

Accurate.

Cloudflare R2.

WhatsApp.

Telegram.

Email.

Mengalami kegagalan.

↓

ERP tetap Online.

↓

Retry Queue.

---

# EXP-006
## Duplicate Request

Request yang sama.

Tidak boleh menghasilkan transaksi ganda.

Gunakan.

Idempotency.

Reference ID.

---

# EXP-007
## Browser Refresh

User Refresh.

↓

Request dikirim ulang.

↓

Backend wajib mendeteksi.

↓

Tidak boleh membuat transaksi baru.

---

# EXP-008
## Double Click

Klik tombol dua kali.

↓

Backend tetap hanya membuat satu transaksi.

---

# EXP-009
## Network Timeout

Jika timeout terjadi.

Status transaksi harus dapat diketahui.

Tidak boleh membuat User menebak.

---

# EXP-010
## Retry

Retry hanya boleh dilakukan pada proses yang aman.

Contoh.

Sync.

Notification.

Webhook.

Tidak pada.

Payment.

Payroll.

Inventory Adjustment.

---

# EXP-011
## Inventory Negative

Inventory tidak boleh negatif.

Jika.

Qty Available.

< 0

↓

422 Validation Error.

Exception.

Configuration mengizinkan Negative Inventory.

---

# EXP-012
## Closed Period

Jika Inventory Period.

CLOSED.

↓

Semua Movement ditolak.

Return.

422 Validation Error.

---

# EXP-013
## Payroll Closed

Payroll CLOSED.

↓

Tidak boleh.

Tambah Commission.

Tambah Bonus.

Tambah Adjustment.

---

# EXP-014
## Invalid Workflow

Workflow tidak boleh melompati status.

Contoh.

BOOKED.

↓

COMPLETED.

↓

Ditolak.

---

# EXP-015
## Missing Reference

Transaksi wajib memiliki Reference.

Jika Reference hilang.

Transaksi dibatalkan.

---

# EXP-016
## Orphan Data

Tidak boleh ada.

Invoice tanpa Customer.

Treatment tanpa Appointment.

Inventory tanpa Warehouse.

Payment tanpa Invoice.

---

# EXP-017
## Upload Failure

Jika Upload Cloudflare R2 gagal.

↓

Database tidak boleh menyimpan Photo.

---

# EXP-018
## Delete Failure

Delete Media.

↓

Cloudflare R2 gagal.

↓

Database tetap dipertahankan.

↓

Retry.

---

# EXP-019
## Sync Conflict

Jika ERP dan Accurate berbeda.

↓

ERP menjadi sumber operasional.

↓

Perbaikan menggunakan Adjustment.

---

# EXP-020
## Invalid Permission

Permission tidak cukup.

↓

403 Forbidden.

Tidak menggunakan 500.

---

# EXP-021
## Authentication Failure

JWT tidak valid.

↓

401 Unauthorized.

---

# EXP-022
## Validation Failure

Business Rule gagal.

↓

422 Validation Error.

---

# EXP-023
## Resource Not Found

Data tidak ditemukan.

↓

404 Not Found.

---

# EXP-024
## Unexpected Error

Kesalahan sistem.

↓

500 Internal Server Error.

Error dicatat.

User tidak melihat Stack Trace.

---

# EXP-025
## Audit Failure

Jika Audit gagal.

↓

Transaksi dianggap gagal.

Audit wajib dibuat.

---

# EXP-026
## Queue Failure

Queue gagal.

↓

FAILED.

↓

Retry.

↓

Alert jika melebihi batas.

---

# EXP-027
## Worker Failure

Worker mati.

↓

Queue berhenti.

↓

Backend tetap Online.

↓

Monitoring memberi Alert.

---

# EXP-028
## Duplicate Customer

Customer dengan Phone yang sama.

↓

Ditolak.

↓

Gunakan Merge (Future).

---

# EXP-029
## Duplicate Employee

Employee Code sama.

↓

Ditolak.

---

# EXP-030
## Duplicate Invoice

Invoice Number sama.

↓

Ditolak.

---

# EXP-031
## Duplicate Payment

Payment dengan Reference sama.

↓

Ditolak.

---

# EXP-032
## Duplicate Inventory Movement

Movement dengan Reference sama.

↓

Tidak boleh dibuat dua kali.

---

# EXP-033
## Duplicate Commission

Commission Treatment.

↓

Sudah ada.

↓

Skip.

---

# EXP-034
## Duplicate Payroll

Payroll Employee.

↓

Payroll Period.

↓

Harus unik.

---

# EXP-035
## Schedule Conflict

Employee memiliki dua Shift.

↓

Ditolak.

---

# EXP-036
## Appointment Conflict

Appointment overlap.

↓

Ditolak.

---

# EXP-037
## Treatment Conflict

Treatment sudah COMPLETED.

↓

Tidak boleh diedit.

---

# EXP-038
## Invoice Conflict

Invoice PAID.

↓

Tidak boleh VOID tanpa Approval.

---

# EXP-039
## Payment Conflict

Payment berhasil.

↓

Tidak boleh DELETE.

Gunakan Refund.

---

# EXP-040
## Inventory Conflict

Movement Locked.

↓

Tidak boleh UPDATE.

Tidak boleh DELETE.

---

# EXP-041
## Production Conflict

Production COMPLETED.

↓

Tidak boleh diubah.

---

# EXP-042
## Purchase Conflict

Receiving selesai.

↓

Tidak boleh dihapus.

---

# EXP-043
## Branch Conflict

User tidak memiliki Branch Access.

↓

403 Forbidden.

---

# EXP-044
## Data Recovery

Jika transaksi gagal di tengah proses.

↓

Rollback.

↓

Audit.

↓

Log.

---

# EXP-045
## Logging

Semua Exception mencatat.

Timestamp.

User.

Employee.

Branch.

Module.

Request ID.

Stack.

---

# EXP-046
## Alert

Exception kritikal.

↓

Kirim Alert.

Future.

Telegram.

Email.

Dashboard.

---

# EXP-047
## User Friendly Error

User tidak boleh melihat.

SQL Error.

Prisma Error.

Stack Trace.

Gunakan pesan bisnis.

---

# EXP-048
## Retry Limit

Retry memiliki batas.

Jika melebihi.

↓

FAILED PERMANENTLY.

↓

Manual Review.

---

# EXP-049
## Business Continuity

Kegagalan satu module.

Tidak boleh menghentikan module lain.

---

# EXP-050
## Exception Completion Checklist

Seluruh Exception harus.

✓ Logged.

✓ Audited.

✓ Recoverable.

✓ User Friendly.

✓ Tidak merusak data.

---

# CHAPTER 14 SUMMARY

Exception Management memastikan seluruh NIAHAIR ERP tetap berjalan walaupun terjadi kegagalan.

Seluruh Exception harus memenuhi prinsip.

- Fail Safe
- Fail Fast
- Atomic Transaction
- Audit Trail
- Retry
- Idempotency
- Recoverability

Tidak ada Exception yang boleh menyebabkan data menjadi tidak konsisten.

# CHAPTER 15 — ERP EVOLUTION & FUTURE BUSINESS RULES

---

# 15.1 Purpose

Chapter ini mendefinisikan prinsip pengembangan jangka panjang NIAHAIR ERP.

Seluruh fitur baru harus mengikuti aturan pada chapter ini agar arsitektur tetap konsisten.

Business Rule pada chapter ini memiliki prioritas setelah General Business Rules.

---

# FUT-001
## Business First

### Purpose

ERP harus berkembang mengikuti kebutuhan bisnis.

### Business Rule

Seluruh fitur baru harus memiliki kebutuhan bisnis yang jelas.

Teknologi bukan alasan utama menambah fitur.

---

# FUT-002
## Modular Architecture

Semua fitur baru harus berada pada Module yang sesuai.

Tidak boleh mencampur Business Logic antar Module.

Contoh.

Inventory tidak boleh menghitung Payroll.

Payroll tidak boleh mengubah Inventory.

---

# FUT-003
## Single Source of Truth

Tidak boleh membuat sumber data baru untuk informasi yang sudah dimiliki Module lain.

Contoh.

Customer hanya berasal dari Customer Module.

Inventory hanya berasal dari Inventory Module.

---

# FUT-004
## Backward Compatibility

Perubahan tidak boleh merusak data lama.

Migration harus bersifat aman.

Semua perubahan schema harus mempertimbangkan data historis.

---

# FUT-005
## Auditability

Semua fitur baru harus dapat diaudit.

Minimal.

Created By.

Created At.

Updated By.

Updated At.

---

# FUT-006
## Permission First

Semua Module baru wajib memiliki Permission.

Tidak boleh ada endpoint tanpa Authorization.

---

# FUT-007
## Branch Ready

Semua fitur baru harus mendukung Multi Branch.

Tidak boleh membuat fitur yang hanya bekerja pada satu Branch.

---

# FUT-008
## Warehouse Ready

Semua fitur Inventory baru harus mendukung Multi Warehouse.

---

# FUT-009
## Multi Company Ready

Future.

ERP harus dapat berkembang menjadi Multi Company.

Branch bukan Company.

Company dapat memiliki banyak Branch.

---

# FUT-010
## Multi Currency Ready

Future.

Seluruh transaksi harus dapat dikembangkan menjadi Multi Currency.

Saat ini tetap menggunakan satu Currency.

---

# FUT-011
## Localization

ERP harus mendukung.

Bahasa.

Timezone.

Format Tanggal.

Format Mata Uang.

Tanpa mengubah Business Logic.

---

# FUT-012
## API First

Seluruh Business Logic harus dapat diakses melalui API.

Frontend.

Mobile.

Partner.

Menggunakan API yang sama.

---

# FUT-013
## Mobile Ready

Seluruh fitur baru harus mempertimbangkan penggunaan Mobile.

Business Logic tidak boleh bergantung pada Web.

---

# FUT-014
## AI Ready

AI hanya bertindak sebagai Advisor.

AI tidak boleh.

Approve Payroll.

Delete Inventory.

Create Payment.

Mengubah transaksi bisnis.

---

# FUT-015
## Event Ready

Future.

Seluruh transaksi penting menghasilkan Business Event.

Contoh.

InvoiceCreated.

TreatmentCompleted.

PaymentReceived.

InventoryAdjusted.

---

# FUT-016
## Queue Ready

Proses berat harus dipindahkan ke Queue.

Contoh.

Notification.

Sync.

Report Generation.

Export.

---

# FUT-017
## Notification Ready

Future.

Semua Module dapat menghasilkan Notification.

Notification menggunakan Platform Service.

---

# FUT-018
## Reporting Ready

Seluruh transaksi harus dapat digunakan untuk Reporting.

Tidak boleh membuat data khusus hanya untuk laporan.

---

# FUT-019
## Analytics Ready

Analytics dihitung dari transaksi.

Analytics tidak boleh menjadi sumber transaksi.

---

# FUT-020
## Integration Ready

Semua integrasi baru harus menggunakan Platform Layer.

Business Module tidak boleh berkomunikasi langsung dengan sistem eksternal.

---

# FUT-021
## Performance Ready

Seluruh fitur baru harus mempertimbangkan.

Database Index.

Pagination.

Filtering.

Caching.

Scalability.

---

# FUT-022
## Security Ready

Seluruh fitur baru wajib memenuhi.

Authentication.

Authorization.

Audit.

Permission.

Validation.

---

# FUT-023
## Testing Ready

Seluruh fitur baru harus memiliki.

Unit Test.

Integration Test.

Business Validation.

---

# FUT-024
## Documentation Ready

Setiap perubahan besar wajib memperbarui.

Blueprint.

Business Rules.

Architecture Decision.

API Documentation.

---

# FUT-025
## ERP Evolution Roadmap

Prioritas pengembangan ERP.

```
CRM

↓

Appointment

↓

Treatment

↓

Inventory

↓

Finance

↓

Payroll

↓

Production

↓

Purchasing

↓

Business Intelligence

↓

Artificial Intelligence

↓

Multi Company

↓

Public API

↓

Mobile Platform

↓

Internationalization
```

---

# FUT-026
## Technical Evolution

Future Technology.

Redis.

BullMQ.

OpenTelemetry.

Grafana.

Prometheus.

ElasticSearch.

Data Warehouse.

CQRS (Jika diperlukan).

Event Sourcing (Jika diperlukan).

Teknologi baru hanya digunakan jika memberikan nilai bisnis.

---

# FUT-027
## Business Rule Evolution

Business Rules merupakan Living Document.

Perubahan Rule harus melalui.

Business Review.

↓

Architecture Review.

↓

Documentation.

↓

Implementation.

↓

Testing.

---

# FUT-028
## Architecture Protection

Tidak boleh membuat fitur yang melanggar.

ERP Blueprint.

Business Rules.

Architecture Decision.

Jika diperlukan perubahan.

Blueprint harus diperbarui terlebih dahulu.

---

# FUT-029
## Long-Term Maintainability

Kode harus mudah dipahami oleh developer baru.

Business Rule harus lebih penting daripada implementasi teknis.

Refactor diperbolehkan.

Perubahan perilaku bisnis harus terdokumentasi.

---

# FUT-030
## ERP Vision

NIAHAIR ERP dikembangkan sebagai platform operasional jangka panjang.

Target sistem.

- Multi Branch.
- Multi Warehouse.
- Manufacturing.
- Business Intelligence.
- AI Assisted.
- Franchise Ready.
- Multi Company Ready.

Seluruh pengembangan harus menjaga.

- Konsistensi.
- Integritas Data.
- Auditability.
- Scalability.
- Maintainability.

---

# CHAPTER 15 SUMMARY

Chapter ini menjadi pedoman evolusi NIAHAIR ERP.

Seluruh fitur baru harus:

✓ Mengikuti Blueprint.

✓ Mengikuti Business Rules.

✓ Mendukung Multi Branch.

✓ Mendukung Audit.

✓ Mendukung Scalability.

✓ Mendukung Integrasi.

✓ Mendukung Pengembangan Jangka Panjang.

Business Rules bukan dokumen statis.

Business Rules merupakan Living Document yang berkembang bersama bisnis NIAHAIR.

---

# END OF BUSINESS RULES

Version : 1.0

Status : Living Document

Document Owner : Dani

Lead Architect : ChatGPT

Implementation : Claude Code

Last Review : June 2026

Copyright © NIAHAIR ERP