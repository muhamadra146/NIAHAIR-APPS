// Gaji Sebelum Aplikasi (PAY-041) — pilihan A (keputusan owner 2026-12-04): pembayaran terpisah di luar aplikasi
// (mis. THR) pada masa yang sudah ada slip aplikasinya wajib dicentang; langkah Hitung Ulang ditampilkan.
import { describe, expect, test, vi, afterEach, beforeAll, afterAll } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("./api/payroll.api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api/payroll.api")>()),
  fetchPriorIncomes: vi.fn(),
  createPriorIncome: vi.fn(),
  deletePriorIncome: vi.fn(),
}));
vi.mock("@/features/settings/hooks", () => ({
  useEmployees: () => ({ data: { data: [{ id: "e1", name: "Rina", employeeCode: "EMP014" }] } }),
}));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

import { fetchPriorIncomes, createPriorIncome } from "./api/payroll.api";
import { toast } from "@/lib/toast";
import { PriorIncomePage } from "./pages/PriorIncomePage";

const row = (id: string, taxPeriod: string, appSlipInSameMasa: boolean) => ({
  id, employeeId: "e1", taxPeriod, salary: 0, otherAllowance: 0, insurancePremium: 0, bonus: 4500000, pensionContribution: 0,
  pph21Withheld: 225000, gross: 4500000, notes: "THR Idul Fitri 2027", createdAt: "2027-03-05T03:00:00Z",
  employee: { id: "e1", name: "Rina", employeeCode: "EMP014" }, creator: null, appSlipInSameMasa,
});

const renderPage = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <PriorIncomePage />
  </QueryClientProvider>,
);

// Hari ini 20 Maret 2027 WIB — masa Maret bukan masa depan
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-03-20T03:00:00Z")); });
afterAll(() => vi.useRealTimers());
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Gaji Sebelum Aplikasi — pembayaran terpisah", () => {
  test("daftar menandai baris yang masanya juga punya slip aplikasi", async () => {
    vi.mocked(fetchPriorIncomes).mockResolvedValue({ year: 2027, data: [row("a", "2027-01", false), row("b", "2027-03", true)] });
    renderPage();
    const badges = await screen.findAllByText("Pembayaran terpisah");
    expect(badges).toHaveLength(1);
    expect(badges[0].closest("tr")?.textContent).toContain("Maret 2027");
  });

  test("centang Pembayaran terpisah ikut terkirim; langkah Hitung Ulang ditampilkan", async () => {
    vi.mocked(fetchPriorIncomes).mockResolvedValue({ year: 2027, data: [] });
    vi.mocked(createPriorIncome).mockResolvedValue({
      ...row("c", "2027-03", true), warnings: ["Klik Hitung Ulang di slip Gaji Februari 2027 agar PPh 21 masa Maret 2027 dihitung dari total."],
    });
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /Tambah/ }));
    const dlg = screen.getByRole("dialog");
    await userEvent.selectOptions(within(dlg).getByLabelText(/Karyawan/), "e1");
    fireEvent.change(within(dlg).getByLabelText(/Masa Pajak/), { target: { value: "2027-03" } });
    await userEvent.type(within(dlg).getByLabelText(/Bonus \/ THR/), "4500000");
    await userEvent.type(within(dlg).getByLabelText(/PPh 21 Dipotong/), "225000");
    await userEvent.click(within(dlg).getByRole("checkbox"));
    await userEvent.click(within(dlg).getByRole("button", { name: "Simpan" }));

    expect(createPriorIncome).toHaveBeenCalledWith(expect.objectContaining({
      employeeId: "e1", taxPeriod: "2027-03", bonus: 4500000, pph21Withheld: 225000, separatePayment: true,
    }));
    expect(toast.warning).toHaveBeenCalledWith(expect.stringContaining("Klik Hitung Ulang"), expect.anything());
  });

  test("tanpa centang → pesan server (masa sudah ada slip aplikasi) tampil di form", async () => {
    vi.mocked(fetchPriorIncomes).mockResolvedValue({ year: 2027, data: [] });
    vi.mocked(createPriorIncome).mockRejectedValue(Object.assign(new Error("x"), {
      response: { data: { message: "Masa Maret 2027 sudah ada slip gaji di aplikasi (Gaji Februari 2027). Isi di sini HANYA pembayaran terpisah…" } },
    }));
    renderPage();
    await userEvent.click(await screen.findByRole("button", { name: /Tambah/ }));
    const dlg = screen.getByRole("dialog");
    await userEvent.selectOptions(within(dlg).getByLabelText(/Karyawan/), "e1");
    fireEvent.change(within(dlg).getByLabelText(/Masa Pajak/), { target: { value: "2027-03" } });
    await userEvent.type(within(dlg).getByLabelText(/Bonus \/ THR/), "4500000");
    await userEvent.click(within(dlg).getByRole("button", { name: "Simpan" }));

    expect(createPriorIncome).toHaveBeenCalledWith(expect.objectContaining({ separatePayment: false }));
    expect(await within(dlg).findByText(/slip gaji di aplikasi \(Gaji Februari 2027\)/)).toBeTruthy();
  });
});
