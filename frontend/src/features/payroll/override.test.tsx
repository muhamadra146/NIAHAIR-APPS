// Koreksi komponen otomatis (PAY-040 — keputusan owner 2026-12-04): slip transisi saat aplikasi mulai
// dipakai di tengah periode. Contoh Sari: uang makan otomatis Rp 475.000 → dikoreksi Rp 675.000.
import { describe, expect, test, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OverrideDialog } from "./components/OverrideDialog";
import type { PayrollItem, PayrollOverride } from "./types";

const item = (category: string, amount: number, type: "INCOME" | "DEDUCTION" = "INCOME"): PayrollItem => ({
  id: `i-${category}`, payrollId: "pr1", type, category, label: category, amount, quantity: null, rate: null, isAuto: true, notes: null,
});

const ITEMS = [item("gaji", 4500000), item("makan", 475000), item("absen", 1200000, "DEDUCTION")];

const OVERRIDE_ABSEN: PayrollOverride = {
  id: "ov1", payrollId: "pr1", category: "absen", amount: "0", autoAmount: "1200000",
  reason: "1–9 Jan belum pakai aplikasi, bukan alpha", createdBy: "u1", createdAt: "2027-02-01T03:00:00Z", updatedAt: "2027-02-01T03:00:00Z",
};

const renderDialog = (props: Partial<Parameters<typeof OverrideDialog>[0]> = {}) => {
  const onSubmit = vi.fn().mockResolvedValue(true);
  const onClose  = vi.fn();
  render(<OverrideDialog open items={ITEMS} overrides={[]} isPending={false} onClose={onClose} onSubmit={onSubmit} {...props} />);
  return { onSubmit, onClose };
};

afterEach(() => cleanup());

describe("Koreksi Komponen", () => {
  test("hanya 6 komponen absensi yang bisa dipilih (gaji pokok, komisi, BPJS, PPh tidak ada)", () => {
    renderDialog();
    const options = [...(screen.getByLabelText(/^Komponen/) as HTMLSelectElement).options].map((o) => o.value).filter(Boolean);
    expect(options).toEqual(["makan", "transport", "lembur", "libur_kerja", "absen", "terlambat"]);
  });

  test("menampilkan angka otomatis; alasan wajib; tersimpan angka + alasan lalu dialog ditutup", async () => {
    const { onSubmit, onClose } = renderDialog({ category: "makan" });
    expect(screen.getByText("Rp 475.000")).toBeTruthy();

    await userEvent.type(screen.getByLabelText(/Angka yang benar/), "675000");
    await userEvent.click(screen.getByRole("button", { name: "Simpan Koreksi" }));
    expect(screen.getByText(/Alasan wajib diisi/)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText(/Alasan/), "Hadir penuh 27 hari × Rp 25.000");
    await userEvent.click(screen.getByRole("button", { name: "Simpan Koreksi" }));
    expect(onSubmit).toHaveBeenCalledWith("makan", { amount: 675000, reason: "Hadir penuh 27 hari × Rp 25.000" });
    expect(onClose).toHaveBeenCalled();
  });

  test("koreksi yang sudah ada: angka otomatis asli dari catatan koreksi, isian terisi; angka 0 boleh", async () => {
    const { onSubmit } = renderDialog({ category: "absen", overrides: [OVERRIDE_ABSEN], items: ITEMS.filter((i) => i.category !== "absen") });
    expect(screen.getByText("Ubah Koreksi Komponen")).toBeTruthy();
    expect(screen.getByText("Rp 1.200.000")).toBeTruthy();
    expect((screen.getByLabelText(/Angka yang benar/) as HTMLInputElement).value).toBe("0");
    await userEvent.click(screen.getByRole("button", { name: "Simpan Koreksi" }));
    expect(onSubmit).toHaveBeenCalledWith("absen", { amount: 0, reason: OVERRIDE_ABSEN.reason });
  });

  test("nominal kosong / negatif → ditolak", async () => {
    const { onSubmit } = renderDialog({ category: "lembur" });
    await userEvent.type(screen.getByLabelText(/Alasan/), "lembur 4 jam");
    await userEvent.click(screen.getByRole("button", { name: "Simpan Koreksi" }));
    expect(screen.getByText(/Nominal harus 0 atau lebih/)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
