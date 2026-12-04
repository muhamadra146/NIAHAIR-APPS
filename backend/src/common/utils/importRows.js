// Pemeriksaan baris impor Excel (EMP-037, keputusan owner 2026-12-04).
// Setiap baris diperiksa sendiri-sendiri agar SEMUA kesalahan terlihat sekaligus, lengkap dengan
// nomor baris di Excel dan judul kolom template — pengguna memperbaiki file sekali jalan.
const { safeParse } = require("valibot");

/**
 * @param {object[]} rawRows  baris dari frontend; `row` = nomor baris di Excel
 * @param {object}   schema   skema valibot satu baris
 * @param {Record<string,string>} labels  field → judul kolom template
 * @returns {{ rows: object[], errors: { row: number, field: string, message: string }[] }}
 */
const parseImportRows = (rawRows, schema, labels) => {
  const rows   = [];
  const errors = [];
  rawRows.forEach((raw, i) => {
    const rowNumber = Number.isInteger(raw?.row) && raw.row > 0 ? raw.row : i + 2;
    const result = safeParse(schema, { ...raw, row: rowNumber });
    if (result.success) {
      rows.push(result.output);
      return;
    }
    const seen = new Set();
    for (const issue of result.issues) {
      const key   = issue.path?.[0]?.key;
      const field = labels[key] ?? key ?? "Baris";
      const id    = `${field}|${issue.message}`;
      if (seen.has(id)) continue;
      seen.add(id);
      errors.push({ row: rowNumber, field, message: issue.message });
    }
  });
  return { rows, errors };
};

/** Urutkan kesalahan per nomor baris (stabil untuk kolom dalam satu baris) */
const sortImportErrors = (errors) => [...errors].sort((a, b) => a.row - b.row);

/** Kunci pembanding: tanpa spasi di ujung & tanpa beda huruf besar/kecil */
const matchKey = (value) => String(value ?? "").trim().toLowerCase();

/** Teks angka dari Excel → angka. "Rp 1.500.000" / "1,500,000" → 1500000; "3,7" → 3.7; kosong → null; lain → NaN */
const parseNumberCell = (v) => {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v;
  const s = String(v).replace(/rp|%|\s/gi, "");
  if (s === "") return null;
  if (/^\d{1,3}([.,]\d{3})+$/.test(s)) return Number(s.replace(/[.,]/g, ""));   // pemisah ribuan
  if (/^\d+([.,]\d+)?$/.test(s)) return Number(s.replace(",", "."));           // desimal
  return Number.NaN;
};

module.exports = { parseImportRows, sortImportErrors, matchKey, parseNumberCell };
