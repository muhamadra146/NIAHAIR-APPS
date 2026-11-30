const { object, string, pipe, minLength, optional, nullish, number, picklist, check, trim } = require("valibot");

const ATTENDANCE_STATUS = ["PRESENT", "LATE", "ABSENT", "HALF_DAY", "EARLY_LEAVE"];
const DATE_TIME = pipe(
  string("Format tanggal/jam tidak valid"),
  check((v) => !Number.isNaN(Date.parse(v)), "Format tanggal/jam tidak valid"),
);
const SCHEDULE_ID = pipe(string("Jadwal wajib dipilih"), minLength(1, "Jadwal wajib dipilih"));
const COORD       = optional(number("Koordinat lokasi harus berupa angka"));
// Referensi file R2 ("r2://…") hanya boleh dibuat server saat upload — jika diterima dari isian,
// respons akan membuatkan link sementara untuk file milik orang lain (ADR-101)
const PHOTO_URL   = optional(pipe(
  string("Foto tidak valid"),
  check((v) => !v.trim().toLowerCase().startsWith("r2://"), "Foto tidak valid"),
));

const checkInSchema = object({
  staffScheduleId: SCHEDULE_ID,
  latitude:        COORD,
  longitude:       COORD,
  photoUrl:        PHOTO_URL,
  notes:           optional(string("Catatan harus berupa teks")),
}, "Data absen tidak valid");

const checkOutSchema = object({
  staffScheduleId: SCHEDULE_ID,
  latitude:        COORD,
  longitude:       COORD,
  photoUrl:        PHOTO_URL,
  notes:           optional(string("Catatan harus berupa teks")),
}, "Data absen tidak valid");

// EMP-011: absensi manual wajib disertai alasan.
// Jam: tidak dikirim = pakai nilai lama, null = dikosongkan. Status dihitung otomatis dari jam
// (hanya ABSENT yang boleh dipilih manual) — lihat attendance.service manualSet.
const manualSetSchema = object({
  staffScheduleId: SCHEDULE_ID,
  status:          optional(picklist(ATTENDANCE_STATUS, "Status absensi tidak valid")),
  checkInAt:       nullish(DATE_TIME),
  checkOutAt:      nullish(DATE_TIME),
  notes:           pipe(string("Alasan wajib diisi"), trim(), minLength(3, "Alasan minimal 3 karakter")),
}, "Data absensi tidak valid");

module.exports = { checkInSchema, checkOutSchema, manualSetSchema };
