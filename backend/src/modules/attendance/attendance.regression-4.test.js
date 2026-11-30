'use strict';

// Regresi (2026-11-29, pindah ke R2 — ADR-101): respons API membuatkan link sementara untuk
// referensi "r2://…". Isian foto absen dari pengguna tidak boleh berisi referensi itu,
// supaya tidak bisa meminta link file milik orang lain.
const { safeParse } = require('valibot');
const { checkInSchema, checkOutSchema } = require('./attendance.validation');

const REF = 'r2://employees/2026/11/0b6f2a52-1c1e-4b6e-9a1e-2f9d1c3e4a5b.jpg';

describe.each([['absen masuk', checkInSchema], ['absen pulang', checkOutSchema]])('%s: photoUrl', (_label, schema) => {
  test.each([REF, ` ${REF}`, REF.toUpperCase()])('referensi file R2 %p → ditolak', (photoUrl) => {
    const r = safeParse(schema, { staffScheduleId: 's1', photoUrl });
    expect(r.success).toBe(false);
    expect(r.issues[0].message).toBe('Foto tidak valid');
  });

  test('URL biasa / tanpa foto tetap diterima', () => {
    expect(safeParse(schema, { staffScheduleId: 's1', photoUrl: 'https://contoh.id/foto.jpg' }).success).toBe(true);
    expect(safeParse(schema, { staffScheduleId: 's1' }).success).toBe(true);
  });
});
