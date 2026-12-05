// Laporan PPh 21 → file XML impor Coretax (PAY-037, keputusan owner 2026-12-04 no. 25):
// XML dibuat backend sesuai template DJP; Excel berisi data sama untuk dicek; ID TKU dari Pengaturan.
import { describe, expect, test, vi, afterEach, beforeAll, afterAll } from "vitest";
import { render, screen, cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("./api/payroll.api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api/payroll.api")>()),
  fetchPph21Monthly:    vi.fn(),
  fetchPph21Annual:     vi.fn(),
  fetchPph21CoretaxXml: vi.fn(),
}));
vi.mock("@/features/settings/hooks", () => ({
  useAllBranches: () => ({ data: [{ id: "b1", name: "Cabang Kemang" }] }),
}));
vi.mock("@/features/settings/api/appSetting.api", () => ({
  PPH21_ID_TKU_KEY: "pph21_id_tku",
  fetchAppSetting:  vi.fn(),
}));
vi.mock("@/lib/export", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/export")>()),
  downloadTextFile: vi.fn(),
  exportXLSX:       vi.fn(),
}));
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

import { fetchPph21Monthly, fetchPph21CoretaxXml } from "./api/payroll.api";
import { fetchAppSetting } from "@/features/settings/api/appSetting.api";
import { downloadTextFile, exportXLSX } from "@/lib/export";
import { Pph21ReportPage } from "./pages/Pph21ReportPage";

const ID_TKU = "0029482015507000000000";
const MONTHLY = {
  taxPeriod: "2027-03",
  data: [{
    employee: { id: "e1", name: "Dani", employeeCode: "EMP001", nikKtp: "3174000000000001", position: "Stylist" },
    ptkpStatus: "TK0", ptkpLabel: "TK/0", employmentType: "PERMANENT" as const, taxObjectCode: "21-100-01",
    document: "BPMP" as const, method: "TER" as const, terRate: 6, gross: 15000000, pph21: 900000,
    withholdingDate: "2027-03-01", slipCount: 1, statuses: ["PAID" as const],
  }],
  totals: { gross: 15000000, pph21: 900000 },
};
const XML_RESULT = {
  document: "BPMP" as const, fileName: "BPMP-2027-03.xml", xml: "<MmPayrollBulk/>", count: 1, skipped: [],
  records: [{
    employee: { id: "e1", name: "Dani", employeeCode: "EMP001" },
    fields:   { TaxPeriodMonth: 3, TaxPeriodYear: 2027, CounterpartTin: "3174000000000001", Gross: 15000000, Rate: 6 },
    check:    { pph21: 900000 },
  }],
};

const renderPage = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <Pph21ReportPage />
  </QueryClientProvider>,
);

// Hari ini 20 Maret 2027 WIB → masa pajak awal 2027-03
beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2027-03-20T03:00:00Z")); });
afterAll(() => vi.useRealTimers());
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Laporan PPh 21 — file XML Coretax", () => {
  test("ID TKU belum diisi: tombol XML & Excel nonaktif, arahan ke Pengaturan", async () => {
    vi.mocked(fetchPph21Monthly).mockResolvedValue(MONTHLY);
    vi.mocked(fetchAppSetting).mockResolvedValue({ key: "pph21_id_tku", value: null });
    renderPage();
    expect(await screen.findByText(/ID TKU pemotong belum diisi/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /XML BPMP/ })).toHaveProperty("disabled", true);
    expect(screen.getByRole("button", { name: /Excel BPMP/ })).toHaveProperty("disabled", true);
  });

  test("XML BPMP: minta backend lalu unduh file .xml apa adanya", async () => {
    vi.mocked(fetchPph21Monthly).mockResolvedValue(MONTHLY);
    vi.mocked(fetchAppSetting).mockResolvedValue({ key: "pph21_id_tku", value: ID_TKU });
    vi.mocked(fetchPph21CoretaxXml).mockResolvedValue(XML_RESULT);
    renderPage();
    await screen.findByText(ID_TKU);
    await userEvent.click(screen.getByRole("button", { name: /XML BPMP/ }));

    expect(fetchPph21CoretaxXml).toHaveBeenCalledWith({ document: "BPMP", taxPeriod: "2027-03", branchId: undefined });
    expect(downloadTextFile).toHaveBeenCalledWith("<MmPayrollBulk/>", "BPMP-2027-03.xml", "application/xml");
  });

  test("Excel BPMP: kolom converter DJP dulu, lalu kolom cek", async () => {
    vi.mocked(fetchPph21Monthly).mockResolvedValue(MONTHLY);
    vi.mocked(fetchAppSetting).mockResolvedValue({ key: "pph21_id_tku", value: ID_TKU });
    vi.mocked(fetchPph21CoretaxXml).mockResolvedValue(XML_RESULT);
    renderPage();
    await screen.findByText(ID_TKU);
    await userEvent.click(screen.getByRole("button", { name: /Excel BPMP/ }));

    const [rows, name, columns] = vi.mocked(exportXLSX).mock.calls[0];
    expect(name).toBe("BPMP-2027-03-cek");
    expect(rows[0]).toMatchObject({ CounterpartTin: "3174000000000001", name: "Dani", chk_pph21: 900000 });
    expect(columns.slice(0, 4).map((c) => c.header)).toEqual(["Masa Pajak", "Tahun Pajak", "Status Pegawai", "NPWP/NIK/TIN"]);
    expect(columns.at(-1)?.header).toBe("PPh 21 hitungan aplikasi (cek)");
  });

  test("data karyawan kurang: daftar dari server ditampilkan, tidak ada file", async () => {
    vi.mocked(fetchPph21Monthly).mockResolvedValue(MONTHLY);
    vi.mocked(fetchAppSetting).mockResolvedValue({ key: "pph21_id_tku", value: ID_TKU });
    vi.mocked(fetchPph21CoretaxXml).mockRejectedValue(Object.assign(new Error("422"), {
      response: { data: {
        message: "Data karyawan belum lengkap untuk bukti potong Coretax",
        errors: [{ field: "employee", message: "Dani: NIK belum diisi" }, { field: "employee", message: "Eka: jabatan belum diisi" }],
      } },
    }));
    renderPage();
    await screen.findByText(ID_TKU);
    await userEvent.click(screen.getByRole("button", { name: /XML BPMP/ }));

    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Dani: NIK belum diisi")).toBeTruthy();
    expect(within(alert).getByText("Eka: jabatan belum diisi")).toBeTruthy();
    expect(downloadTextFile).not.toHaveBeenCalled();
  });
});
