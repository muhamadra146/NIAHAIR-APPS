'use strict';

// Regresi (uji alur 2026-11-14): "Satu hal menarik" berisi spasi saja sempat tersimpan via API,
// lalu catatan asli untuk invoice itu ditolak "sudah ada". Isi spasi saja harus ditolak.
const { safeParse } = require('valibot');
const { createNoteSchema, updateNoteSchema } = require('./consultation.validation');

describe('interestingNote wajib berisi teks', () => {
  test.each(['', '   ', '\n\t '])('buat catatan dengan %p → ditolak', (v) => {
    const r = safeParse(createNoteSchema, { invoiceId: 'inv1', interestingNote: v });
    expect(r.success).toBe(false);
    expect(r.issues[0].message).toBe('Catatan wajib diisi');
  });

  test('ubah catatan menjadi spasi saja → ditolak', () => {
    expect(safeParse(updateNoteSchema, { interestingNote: '   ' }).success).toBe(false);
  });

  test('teks panjang (hasil dikte) diterima, spasi tepi dibuang', () => {
    const long = 'Klien cerita panjang. '.repeat(40);
    const r = safeParse(createNoteSchema, { invoiceId: 'inv1', interestingNote: `  ${long}  ` });
    expect(r.success).toBe(true);
    expect(r.output.interestingNote).toBe(long.trim());
  });

  test('invoiceId spasi saja → ditolak', () => {
    expect(safeParse(createNoteSchema, { invoiceId: '  ', interestingNote: 'ok' }).success).toBe(false);
  });
});
