// FIN-042: pratinjau retur di form harus sama dengan hitungan backend (salesReturn.calc.js)
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { deriveGoodsStatus, lineReturnAmount, refundPreview, type ReturnableLine } from "./salesReturn";

const line = (o: Partial<ReturnableLine> = {}): ReturnableLine => ({
  invoiceItemId: "shampo", itemId: "i1", itemCode: "SHAMPO", itemName: "SHAMPO", itemType: "INVENTORY", unitName: "PCS",
  qty: "3", value: "450000", tax: "0", returnedQty: "0", remainingQty: "3", remainingValue: "450000",
  hasCommission: false, materials: [], ...o,
});

describe("lineReturnAmount", () => {
  it("sebanding qty; sisa qty habis → sisa nilai", () => {
    expect(lineReturnAmount(line(), 1)).toBe(150000);
    expect(lineReturnAmount(line({ returnedQty: "2", remainingQty: "1", remainingValue: "149999" }), 1)).toBe(149999);
    expect(lineReturnAmount(line(), 0)).toBe(0);
  });
});

describe("deriveGoodsStatus", () => {
  it("semua kembali / tidak / campuran / hanya jasa", () => {
    expect(deriveGoodsStatus([true, true])).toBe("RETURNED");
    expect(deriveGoodsStatus([false])).toBe("NOT_RETURNED");
    expect(deriveGoodsStatus([true, false])).toBe("PARTIALLY_RETURNED");
    expect(deriveGoodsStatus([])).toBe("RETURNED");
  });
});

describe("refundPreview", () => {
  it("Lunas: semua dikembalikan; Sebagian: tutup sisa tagihan dulu; terlalu kecil ditolak", () => {
    expect(refundPreview("PAID", 0, 300000)).toEqual({ refund: 300000, coversOutstanding: 0, tooSmall: false });
    expect(refundPreview("PARTIAL", 100000, 300000)).toEqual({ refund: 200000, coversOutstanding: 100000, tooSmall: false });
    expect(refundPreview("PARTIAL", 400000, 300000).tooSmall).toBe(true);
  });
});

// ── Dialog ────────────────────────────────────────────────────────────────────

const createMock = vi.fn();
vi.mock("./api/salesReturn.api", () => ({
  useReturnable: () => ({
    isLoading: false, isError: false, error: null,
    data: {
      invoiceId: "inv1", invoiceNo: "INV-1", status: "PAID", grandTotal: "3450000", outstandingAmount: "0", blocker: null,
      lines: [
        line(),
        line({
          invoiceItemId: "svc", itemCode: "COLOR", itemName: "COLOR", itemType: "SERVICE", qty: "1", value: "3000000",
          remainingQty: "1", remainingValue: "3000000", hasCommission: true,
          materials: [{ invoiceItemId: "hair", itemName: "RAMBUT", qty: "100", unitName: "HELAI" }],
        }),
      ],
    },
  }),
  useCreateSalesReturn: () => ({ mutateAsync: createMock, isPending: false }),
}));
vi.mock("@/features/settings/api/paymentMethod.api", () => ({
  fetchPaymentMethods: vi.fn().mockResolvedValue({ data: [{ id: "pm1", name: "Tunai" }] }),
}));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { SalesReturnDialog } from "./components/SalesReturnDialog";

afterEach(cleanup);

function renderDialog() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <SalesReturnDialog invoiceId="inv1" open onOpenChange={() => {}} defaultMethodId="pm1" />
    </QueryClientProvider>,
  );
}

describe("SalesReturnDialog", () => {
  beforeEach(() => { createMock.mockReset(); createMock.mockResolvedValue({ returnNo: "RJ-1", accurateReturnNumber: "SRT.1" }); });

  it("barang + layanan berbahan baku: default Sebagian — barang kembali, bahan baku tidak; komisi ditinjau", async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText("Qty retur SHAMPO"), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Qty retur COLOR"), { target: { value: "1" } });

    expect((screen.getByLabelText("Sebagian Barang Dikembalikan") as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(/Perlu Ditinjau karena Retur/)).toBeTruthy();
    expect(screen.getAllByText("Rp 3.150.000").length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText("Alasan *"), { target: { value: "Client komplain warna" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Retur" }));

    await waitFor(() => expect(createMock).toHaveBeenCalledWith({
      reason: "Client komplain warna",
      paymentMethodId: "pm1",
      items: [
        { invoiceItemId: "shampo", qty: 1, goodsReturned: true },
        { invoiceItemId: "svc", qty: 1, goodsReturned: false },
      ],
    }));
  });

  it("pilih Barang Dikembalikan → semua baris stok kembali (termasuk bahan baku)", async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText("Qty retur COLOR"), { target: { value: "1" } });
    fireEvent.click(screen.getByLabelText("Barang Dikembalikan"));
    fireEvent.change(screen.getByLabelText("Alasan *"), { target: { value: "Rambut dilepas, masih layak" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Retur" }));
    await waitFor(() => expect(createMock).toHaveBeenCalledWith(expect.objectContaining({
      items: [{ invoiceItemId: "svc", qty: 1, goodsReturned: true }],
    })));
  });

  it("alasan kosong → tidak dikirim", async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText("Qty retur SHAMPO"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Simpan Retur" }));
    expect(await screen.findByText(/Alasan wajib diisi/)).toBeTruthy();
    expect(createMock).not.toHaveBeenCalled();
  });
});
