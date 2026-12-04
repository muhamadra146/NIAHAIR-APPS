// Impor karyawan & setting gaji dari Excel (EMP-037 — keputusan owner 2026-12-04):
// contoh Excel bisa diunduh, dan file Excel dibaca tanpa merusak NIK / No. HP / tanggal.
import { describe, expect, test } from "vitest";
import ExcelJS from "exceljs";
import { buildImportTemplate, readImportWorkbook, toDateString, cellRaw, EMPLOYEE_COLUMNS } from "./employeeImport";

const LISTS = { roles: ["Hairstylist", "Kasir"], branches: ["NIAHAIR Pusat"], divisions: ["Operasional"] };

/** Tulis lalu baca ulang — seperti file yang diunduh, diisi, lalu diunggah */
async function roundTrip(wb: ExcelJS.Workbook) {
  const again = new ExcelJS.Workbook();
  await again.xlsx.load(await wb.xlsx.writeBuffer());
  return again;
}

/** Workbook isian sederhana: judul kolom (boleh pakai *) + baris data */
function sheetWith(headers: string[], rows: ExcelJS.CellValue[][], name = "Karyawan") {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(name);
  ws.addRow(headers);
  rows.forEach((r) => ws.addRow(r));
  return wb;
}

describe("contoh Excel (template) karyawan", () => {
  test("lembar isian, daftar pilihan, dan petunjuk; kolom wajib bertanda *; NIK & No. HP berformat teks", async () => {
    const wb = await roundTrip(await buildImportTemplate("employee", LISTS));
    expect(wb.worksheets.map((s) => s.name)).toEqual(["Karyawan", "Daftar", "Petunjuk"]);

    const ws = wb.getWorksheet("Karyawan")!;
    const headers = (ws.getRow(1).values as ExcelJS.CellValue[]).slice(1);
    expect(headers.slice(0, 3)).toEqual(["Nama *", "Jabatan *", "Kode Karyawan"]);
    expect(headers).toHaveLength(EMPLOYEE_COLUMNS.length);

    const col = (h: string) => headers.indexOf(h) + 1;
    expect(ws.getColumn(col("NIK KTP")).numFmt).toBe("@");
    expect(ws.getColumn(col("No. HP")).numFmt).toBe("@");
    // Dropdown jabatan mengambil daftar dari lembar Daftar
    expect(ws.getCell(2, col("Jabatan *")).dataValidation).toMatchObject({ type: "list", formulae: ["Daftar!$A$2:$A$3"] });

    const daftar = wb.getWorksheet("Daftar")!;
    expect(daftar.getCell("A1").value).toBe("Jabatan");
    expect([daftar.getCell("A2").value, daftar.getCell("A3").value]).toEqual(["Hairstylist", "Kasir"]);
  });

  test("baris CONTOH terbaca kembali dengan benar (server menolaknya bila lupa dihapus)", async () => {
    const wb = await roundTrip(await buildImportTemplate("employee", LISTS));
    const { rows, problems, fileError } = readImportWorkbook(wb, "employee");
    expect(fileError).toBeUndefined();
    expect(problems).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      row: 2, name: "CONTOH - Budi Santoso (hapus baris ini)", roleName: "Hairstylist", homeBranchName: "NIAHAIR Pusat",
      nikKtp: "3201234567890001", phone: "081234567890", birthDate: "1995-05-17", hireDate: "2026-12-01", payDay: 25,
    });
  });
});

describe("contoh Excel (template) setting gaji", () => {
  test("dropdown kode karyawan + nama di lembar Daftar; nilai bawaan tertulis di Petunjuk", async () => {
    const wb = await roundTrip(await buildImportTemplate("salary", { employees: [{ code: "EMP001", name: "Rina" }] }));
    expect(wb.worksheets.map((s) => s.name)).toEqual(["Setting Gaji", "Daftar", "Petunjuk"]);
    const daftar = wb.getWorksheet("Daftar")!;
    expect([daftar.getCell("A2").value, daftar.getCell("B2").value]).toEqual(["EMP001", "Rina"]);
    const help = wb.getWorksheet("Petunjuk")!;
    const texts: string[] = [];
    help.eachRow((r) => texts.push((r.values as ExcelJS.CellValue[]).slice(1).join(" | ")));
    expect(texts).toContain("Pot. Terlambat 1–30 menit |  | Kosong = 25.000");

    const { rows } = readImportWorkbook(wb, "salary");
    expect(rows[0]).toMatchObject({ employeeCode: "CONTOH", effectiveDate: "2027-01-01", baseSalary: 4500000 });
  });
});

// Gaji Sebelum Aplikasi (PAY-041 — keputusan owner 2026-12-04)
describe("contoh Excel (template) Gaji Sebelum Aplikasi", () => {
  test("kolom mengikuti A1, kode karyawan dari daftar, contoh masa Januari 2027 terbaca kembali", async () => {
    const wb = await roundTrip(await buildImportTemplate("priorIncome", { employees: [{ code: "EMP001", name: "Sari" }] }));
    expect(wb.worksheets.map((s) => s.name)).toEqual(["Gaji Sebelum Aplikasi", "Daftar", "Petunjuk"]);
    const headers = (wb.getWorksheet("Gaji Sebelum Aplikasi")!.getRow(1).values as ExcelJS.CellValue[]).slice(1);
    expect(headers).toEqual([
      "Kode Karyawan *", "Masa Pajak *", "Gaji", "Tunjangan Lainnya", "Premi BPJS Perusahaan",
      "Bonus / THR", "Iuran JHT + JP", "PPh 21 Dipotong", "Catatan",
    ]);
    const daftar = wb.getWorksheet("Daftar")!;
    expect([daftar.getCell("A2").value, daftar.getCell("B2").value]).toEqual(["EMP001", "Sari"]);
    const help: string[] = [];
    wb.getWorksheet("Petunjuk")!.eachRow((r) => help.push((r.values as ExcelJS.CellValue[]).slice(1).join(" | ")));
    expect(help[0]).toBe("Petunjuk Impor Gaji Sebelum Aplikasi");
    expect(help.some((t) => t.includes("Gaji Sebelum Aplikasi → Impor Excel"))).toBe(true);

    const { rows } = readImportWorkbook(wb, "priorIncome");
    expect(rows[0]).toMatchObject({
      employeeCode: "CONTOH", taxPeriod: "2027-01", salary: 4500000, otherAllowance: 2650000,
      insurancePremium: 180000, pensionContribution: 135000, pph21Withheld: 91625,
    });
  });

  test("masa pajak diketik sebagai tanggal di Excel → dikirim sebagai tanggal (server mengambil tahun-bulannya)", () => {
    const wb = sheetWith(["Kode Karyawan", "Masa Pajak", "Gaji"], [["EMP001", new Date(Date.UTC(2027, 0, 1)), 4500000]], "Gaji Sebelum Aplikasi");
    expect(readImportWorkbook(wb, "priorIncome").rows[0]).toMatchObject({ taxPeriod: "2027-01-01", salary: 4500000 });
  });
});

describe("membaca file yang diunggah", () => {
  test("NIK tersimpan sebagai angka → ditolak (digit terakhir bisa berubah); No. HP angka → 0 di depan dikembalikan", () => {
    const wb = sheetWith(["Nama *", "Jabatan *", "NIK KTP", "No. HP"], [["Budi", "Kasir", 3201234567890123, 81234567890]]);
    const { rows, problems } = readImportWorkbook(wb, "employee");
    expect(problems).toEqual([{ row: 2, field: "NIK KTP", message: expect.stringContaining("Ubah format sel menjadi Teks") }]);
    expect(rows[0]).toMatchObject({ nikKtp: null, phone: "081234567890" });
  });

  test("tanggal: sel tanggal Excel, dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd; teks lain dikirim apa adanya", () => {
    expect(toDateString(new Date(Date.UTC(2025, 0, 15)))).toBe("2025-01-15");
    expect(toDateString("15/1/2025")).toBe("2025-01-15");
    expect(toDateString("15-01-2025")).toBe("2025-01-15");
    expect(toDateString("2025-1-5")).toBe("2025-01-05");
    expect(toDateString("besok")).toBe("besok");
  });

  test("judul kolom boleh beda huruf besar/kecil & urutan; baris kosong dilewati; kolom tak dikenal diabaikan", () => {
    const wb = sheetWith(["jabatan", "Catatan Lain", "NAMA"], [["Kasir", "x", "Sari"], [null, null, null], ["Hairstylist", null, "Dewi"]]);
    const { rows } = readImportWorkbook(wb, "employee");
    expect(rows.map((r) => [r.row, r.name, r.roleName])).toEqual([[2, "Sari", "Kasir"], [4, "Dewi", "Hairstylist"]]);
    expect(rows[0]).toHaveProperty("email", null);   // semua kolom template ikut terkirim
  });

  test("kolom wajib tidak ada / file kosong / lembar salah → pesan jelas", () => {
    expect(readImportWorkbook(sheetWith(["Nama"], [["Budi"]]), "employee").fileError).toMatch(/Kolom wajib tidak ditemukan: Jabatan/);
    expect(readImportWorkbook(sheetWith(["Nama", "Jabatan"], []), "employee").fileError).toMatch(/belum berisi data/);
    expect(readImportWorkbook(sheetWith(["Kode"], [["x"]], "Lain"), "salary").fileError).toMatch(/Lembar "Setting Gaji" tidak ditemukan/);
  });

  test("nilai sel khusus Excel: teks berformat, link email, rumus", () => {
    expect(cellRaw({ richText: [{ text: "Bu" }, { text: "di " }] })).toBe("Budi");
    expect(cellRaw({ text: "budi@contoh.id", hyperlink: "mailto:budi@contoh.id" })).toBe("budi@contoh.id");
    expect(cellRaw({ formula: "A1*2", result: 50000 } as ExcelJS.CellValue)).toBe(50000);
    expect(cellRaw("   ")).toBeNull();
  });
});
