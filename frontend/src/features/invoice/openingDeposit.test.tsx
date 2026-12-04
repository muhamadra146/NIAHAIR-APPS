// Tarik Saldo DP dari Accurate (FIN-041 — keputusan owner 2026-12-04): pratinjau dulu (hanya membaca),
// tombol Tarik baru muncul setelah pratinjau; DP Belum Lunas hanya dilaporkan.
import { describe, expect, test, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("./api", () => ({ previewOpeningDeposits: vi.fn(), pullOpeningDeposits: vi.fn() }));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { previewOpeningDeposits, pullOpeningDeposits } from "./api";
import { OpeningDepositDialog } from "./components/OpeningDepositDialog";

const PREVIEW = {
  ready:    [{ accurateId: 1, number: "SID-1", customerName: "Ani", customerNo: "C.00001", remainingAmount: 700000 }],
  unpaid:   [{ accurateId: 2, number: "SID-2", customerName: "Budi", customerNo: "C.00002", remainingAmount: 500000 }],
  problems: [{ accurateId: 5, number: "SID-5", customerName: "Baru", reason: "Pelanggan C.09999 belum ada di aplikasi — jalankan Sync Pelanggan dulu" }],
  alreadyInApp: 4, readyTotal: 700000, unpaidTotal: 500000,
};

const renderDialog = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <OpeningDepositDialog open onOpenChange={() => {}} />
  </QueryClientProvider>,
);

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Tarik Saldo DP dari Accurate", () => {
  test("tombol Tarik tidak ada sebelum pratinjau; pratinjau menampilkan siap / belum lunas / bermasalah", async () => {
    vi.mocked(previewOpeningDeposits).mockResolvedValue(PREVIEW);
    renderDialog();
    expect(screen.queryByRole("button", { name: /Tarik .* DP Sekarang/ })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: /Lihat Pratinjau/ }));
    expect(previewOpeningDeposits).toHaveBeenCalledTimes(1);
    expect(pullOpeningDeposits).not.toHaveBeenCalled();
    expect(screen.getByText("SID-1")).toBeTruthy();
    expect(screen.getByText("Belum Lunas — tidak ditarik")).toBeTruthy();
    expect(screen.getByText("SID-2")).toBeTruthy();
    expect(screen.getByText(/Pelanggan C\.09999 belum ada di aplikasi/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tarik 1 DP Sekarang" })).toBeTruthy();
  });

  test("Tarik → hasil tersimpan ditampilkan", async () => {
    vi.mocked(previewOpeningDeposits).mockResolvedValue(PREVIEW);
    vi.mocked(pullOpeningDeposits).mockResolvedValue({ ...PREVIEW, pulledCount: 1 });
    renderDialog();
    await userEvent.click(screen.getByRole("button", { name: /Lihat Pratinjau/ }));
    await userEvent.click(screen.getByRole("button", { name: "Tarik 1 DP Sekarang" }));
    expect(pullOpeningDeposits).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/1 saldo DP tersimpan/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Tarik .* DP Sekarang/ })).toBeNull();
  });

  test("Accurate gagal dibaca → pesan server tampil", async () => {
    vi.mocked(previewOpeningDeposits).mockRejectedValue(Object.assign(new Error("x"), {
      response: { data: { message: "Gagal membaca daftar Faktur Uang Muka dari Accurate: Token kedaluwarsa" } },
    }));
    renderDialog();
    await userEvent.click(screen.getByRole("button", { name: /Lihat Pratinjau/ }));
    expect(screen.getByText(/Token kedaluwarsa/)).toBeTruthy();
  });
});
