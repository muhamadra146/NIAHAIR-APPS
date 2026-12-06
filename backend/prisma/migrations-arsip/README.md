# Arsip migration lama (Juni – Desember 2026)

Folder ini **tidak dibaca Prisma**. Isinya 116 migration lama yang digantikan oleh
`prisma/migrations/20261206000000_baseline` (6 Desember 2026, disetujui owner).

Alasan: riwayat lama tidak bisa membangun database kosong (dibutuhkan server production):

- 5 pasang migration berurutan salah karena Prisma mengurutkan menurut nama folder:
  - `add_payroll_attendance_loan_homeservice` sebelum `add_shifts_staff_schedules`
  - `sick_leave_letter_photo` sebelum `sick_leave_module`
  - `inventory_audit_trail` sebelum `inventory_foundation`
  - `add_purchase_invoice_tax_fields` sebelum `add_purchase_module`
  - `add_commission_mode_and_work_qty` sebelum `add_service_job_slots_and_treatment_job_assignments`
- Ada kolom yang dulu dibuat lewat `prisma db push` tanpa migration (mis. `commission_rules.coloristCondition`).

Disimpan hanya sebagai riwayat. Jangan dipindah kembali ke `prisma/migrations/`.
