// Detail pelanggan — 5 tab (keputusan owner 2026-11-24, CRM-007): Ringkasan | Riwayat Treatment | Booking | Catatan | Deposit.
// Staff Operasional lihat saja, tanpa kontak / angka uang / deposit, tapi Catatan pelanggan terlihat (CRM-026).
import { describe, expect, test, vi, afterEach, beforeEach } from "vitest";
import { render, screen, cleanup, renderHook } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

vi.mock("@/features/invoice/hooks", () => ({ useInvoices: vi.fn(), useDeposits: vi.fn() }));
vi.mock("@/features/appointment/hooks", () => ({ useAppointments: vi.fn() }));
vi.mock("@/features/treatment/hooks", () => ({ useTreatments: vi.fn() }));
vi.mock("@/features/consultation/hooks", () => ({ useConsultationNotes: vi.fn() }));
vi.mock("@/features/settings/hooks", () => ({
  useMemberships: vi.fn(), useCustomerMembership: vi.fn(), useAssignMembership: vi.fn(), useCancelCustomerMembership: vi.fn(),
}));
vi.mock("./hooks/useCustomerNotes", () => ({ useCustomerNotes: vi.fn() }));

import { useInvoices, useDeposits } from "@/features/invoice/hooks";
import { useAppointments } from "@/features/appointment/hooks";
import { useTreatments } from "@/features/treatment/hooks";
import { useConsultationNotes } from "@/features/consultation/hooks";
import { useMemberships, useCustomerMembership, useAssignMembership, useCancelCustomerMembership } from "@/features/settings/hooks";
import { useCustomerNotes } from "./hooks/useCustomerNotes";
import { useAuthStore } from "@/stores/authStore";
import { useViewOnly } from "@/hooks/useViewOnly";
import { customerPermissions } from "./permissions";
import { CustomerTable } from "./components/CustomerTable";
import { CustomerDetailTabs } from "./components/CustomerDetailTabs";
import type { Customer } from "./types";

// ── Data uji ──────────────────────────────────────────────────────────

// Bentuk data yang dikirim server ke Staff Operasional (kolom kontak sudah dibuang)
const STAFF_VIEW: Customer = {
  id: "c1", customerNo: "C.00001", name: "Ani", gender: "FEMALE", membershipId: "m1", isActive: true,
  notes: "11/08/2023", accurateCustomerId: 40, syncStatus: "SYNCED", lastVisitAt: null, lastSyncAt: null,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "", membership: { id: "m1", name: "GOLD" },
};
const FULL: Customer = {
  ...STAFF_VIEW, mobilePhone: "6281234567890", email: null, address: "Jl. Mawar 1", city: null, province: null, birthDate: null, syncError: null,
};

const INVOICE = {
  id: "inv1", invoiceNo: "INV-001", invoiceDate: "2026-11-20T03:00:00.000Z", status: "PAID", grandTotal: "1700000.00",
  outstandingAmount: "0", createdAt: "2026-11-20T03:00:00.000Z", branch: { id: "b1", code: "NH", name: "NIAHAIR EXTENSION & COLORING" },
  items: [
    { id: "l1", qty: "1.00", isMaterial: false, item: { id: "i1", name: "SERVICE KOREAN GLUE MACRO" }, unit: { id: "u1", name: "MEDIUM" } },
    { id: "l2", qty: "2.50", isMaterial: true,  item: { id: "i2", name: "LEM GLUE" },                  unit: { id: "u2", name: "GRAM" } },
  ],
};
// Siapa mengerjakan (Input Pekerjaan)
const SESSION = {
  id: "s1", invoiceId: "inv1",
  treatmentItems: [{ id: "t1", jobAssignments: [
    { id: "j1", employee: { id: "e1", name: "SITI" }, commissionJob: { id: "cj1", name: "Pasang Rambut" } },
    { id: "j2", employee: { id: "e2", name: "RINA" }, commissionJob: { id: "cj2", name: "Cuci" } },
  ] }],
};
const APPOINTMENT = {
  id: "a1", bookingNo: "BKG-001", status: "COMPLETED", type: "HOME_SERVICE", homeServiceAddress: "Jl. Kenanga 2, Cimahi",
  visitDate: "2026-11-20T00:00:00.000Z", startTime: "2026-11-20T03:00:00.000Z", branch: { id: "b1", name: "NIAHAIR EXTENSION & COLORING" },
  services: [{ id: "sv1", serviceItem: { id: "i1", name: "SERVICE FEATHER EXT" } }],
  staffs: [{ id: "st1", slotKey: null, employee: { id: "e1", name: "SITI" } }],
  photos: [{ id: "p1", url: "https://img.test/ref.jpg", type: "REFERENCE", notes: null, createdAt: "" }],
};
const MEMBERSHIP = {
  activeMembership: { id: "m1", name: "GOLD", price: "1000000", durationDays: 365, discountType: "PERCENTAGE", discountValue: "10" },
  activeRecord:     { id: "r1", endDate: "2027-11-20T16:59:59.999Z" },
};

const asRole = (roleCode: string) => useAuthStore.setState({ user: { roleCode } as never });
const renderTabs = (customer: Customer) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter><CustomerDetailTabs customer={customer} /></MemoryRouter></QueryClientProvider>);
};
const openTab = (name: string) => userEvent.click(screen.getByRole("tab", { name }));

beforeEach(() => {
  const ret = (fn: unknown, value: unknown) => vi.mocked(fn as () => unknown).mockReturnValue(value as never);
  ret(useInvoices,           { data: { data: [INVOICE], meta: {} }, isLoading: false });
  ret(useDeposits,           { data: { data: [], meta: {} }, isLoading: false });
  ret(useAppointments,       { data: { appointments: [APPOINTMENT] }, isLoading: false });
  ret(useTreatments,         { data: { data: [SESSION] }, isLoading: false });
  ret(useCustomerMembership, { data: MEMBERSHIP, isLoading: false });
  ret(useMemberships,        { data: { data: [] } });
  ret(useAssignMembership,   { mutateAsync: vi.fn(), isPending: false });
  ret(useCancelCustomerMembership, { mutateAsync: vi.fn(), isPending: false });
  ret(useConsultationNotes,  { data: { data: [] }, isLoading: false });
  ret(useCustomerNotes,      { data: [{ id: "n1", customerId: "c1", note: "Suka warna natural", createdBy: "Kasir", createdAt: "2026-11-01T00:00:00.000Z" }], isLoading: false });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });

// ── Izin ──────────────────────────────────────────────────────────────

describe("izin Staff Operasional", () => {
  test("tidak ada tombol aksi, tanpa kontak & keuangan", () => {
    expect(customerPermissions("STAFF_OPERASIONAL")).toEqual({
      canEdit: false, canAddNote: false, canCreateBooking: false, canCreateInvoice: false, canCreateDeposit: false,
      canManageMembership: false, canRetrySync: false, canSeeContact: false, canSeeFinance: false, canOpenInvoice: false,
    });
  });

  test.each(["/customers", "/customers/c1"])("menu Pelanggan hanya lihat di %s", (path) => {
    asRole("STAFF_OPERASIONAL");
    const wrapper = ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[path]}>{children}</MemoryRouter>;
    expect(renderHook(() => useViewOnly(), { wrapper }).result.current).toBe(true);
  });

  test("daftar pelanggan tanpa kolom Telepon", () => {
    render(<MemoryRouter><CustomerTable customers={[STAFF_VIEW]} isLoading={false} showContact={false} /></MemoryRouter>);
    expect(screen.queryByText("Telepon")).toBeNull();
    expect(screen.getAllByText("Ani").length).toBeGreaterThan(0);
  });
});

// ── Susunan tab ───────────────────────────────────────────────────────

describe("5 tab", () => {
  test("Kasir: Ringkasan, Riwayat Treatment, Booking, Catatan, Deposit — tab lama sudah tidak ada", () => {
    asRole("CASHIER");
    renderTabs(FULL);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Ringkasan", "Riwayat Treatment", "Booking", "Catatan", "Deposit"]);
    for (const old of ["Timeline", "Treatment", "Foto", "Catatan Klien", "Membership", "Invoice"]) {
      expect(screen.queryByRole("tab", { name: old })).toBeNull();
    }
  });

  test("Staff OP: tanpa tab Deposit & deposit tidak diambil", () => {
    asRole("STAFF_OPERASIONAL");
    renderTabs(STAFF_VIEW);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Ringkasan", "Riwayat Treatment", "Booking", "Catatan"]);
    expect(vi.mocked(useDeposits).mock.calls.every(([, opts]) => opts?.enabled === false)).toBe(true);
  });
});

// ── Ringkasan ─────────────────────────────────────────────────────────

describe("Ringkasan", () => {
  test("Kasir: hanya data terisi + baris 'Belum diisi'; Catatan Accurate tampil; Preferensi & Statistik dibuang", () => {
    asRole("CASHIER");
    renderTabs(FULL);
    expect(screen.getByText("6281234567890")).toBeTruthy();
    expect(screen.getByText("Jl. Mawar 1")).toBeTruthy();
    expect(screen.getByText("11/08/2023")).toBeTruthy();
    expect(screen.getByText("Belum diisi: Email, Tanggal Lahir, Kota, Provinsi")).toBeTruthy();
    for (const gone of ["Preferensi", "Stylist Favorit", "Statistik", "Total Kunjungan"]) expect(screen.queryByText(gone)).toBeNull();
    // Membership pindah ke Ringkasan, lengkap dengan harga untuk kasir
    expect(screen.getByText("Membership")).toBeTruthy();
    expect(screen.getByText("Harga")).toBeTruthy();
  });

  test("Staff OP: kontak tidak tampil (juga tidak dianggap 'belum diisi'), Catatan tampil, harga paket tersembunyi", () => {
    asRole("STAFF_OPERASIONAL");
    renderTabs(STAFF_VIEW);
    expect(screen.getByText("11/08/2023")).toBeTruthy();
    expect(screen.getByText("C.00001")).toBeTruthy();
    for (const label of ["No. HP", "Email", "Alamat", "Tanggal Lahir", "Harga", "Diskon"]) expect(screen.queryByText(label)).toBeNull();
    expect(screen.queryByText(/Belum diisi/)).toBeNull();
    expect(screen.getByText("Durasi")).toBeTruthy();
  });
});

// ── Membership: tanggal mulai member lama (CRM-014, keputusan owner 2026-12-04) ──

describe("Tetapkan membership — tanggal mulai", () => {
  const PLAN = { id: "m2", name: "PLATINUM", price: "2000000", durationDays: 365, discountType: "PERCENTAGE", discountValue: "15" };
  const NO_MEMBER = { activeMembership: null, activeRecord: null };

  test("Owner: isi tanggal beli asli → terkirim & perkiraan 'berlaku sampai' tampil", async () => {
    asRole("OWNER");
    const mutateAsync = vi.fn().mockResolvedValue({});
    vi.mocked(useAssignMembership).mockReturnValue({ mutateAsync, isPending: false } as never);
    vi.mocked(useCustomerMembership).mockReturnValue({ data: NO_MEMBER, isLoading: false } as never);
    vi.mocked(useMemberships).mockReturnValue({ data: { data: [PLAN] } } as never);
    renderTabs(FULL);

    await userEvent.click(screen.getByRole("button", { name: "Tetapkan Membership" }));
    await userEvent.selectOptions(screen.getByRole("combobox"), "m2");
    const date = screen.getByLabelText(/Tanggal mulai/);
    await userEvent.type(date, "2026-06-15");
    expect(screen.getByText("Berlaku sampai 15 Jun 2027")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Tetapkan" }));
    expect(mutateAsync).toHaveBeenCalledWith({ membershipId: "m2", startDate: "2026-06-15" });
  });

  test("Manager: tidak ada isian tanggal mulai — selalu mulai hari ini", async () => {
    asRole("MANAGER");
    const mutateAsync = vi.fn().mockResolvedValue({});
    vi.mocked(useAssignMembership).mockReturnValue({ mutateAsync, isPending: false } as never);
    vi.mocked(useCustomerMembership).mockReturnValue({ data: NO_MEMBER, isLoading: false } as never);
    vi.mocked(useMemberships).mockReturnValue({ data: { data: [PLAN] } } as never);
    renderTabs(FULL);

    await userEvent.click(screen.getByRole("button", { name: "Tetapkan Membership" }));
    expect(screen.queryByLabelText(/Tanggal mulai/)).toBeNull();
    await userEvent.selectOptions(screen.getByRole("combobox"), "m2");
    await userEvent.click(screen.getByRole("button", { name: "Tetapkan" }));
    expect(mutateAsync).toHaveBeenCalledWith({ membershipId: "m2", startDate: null });
  });
});

// ── Riwayat Treatment ─────────────────────────────────────────────────

describe("Riwayat Treatment", () => {
  test("Kasir: treatment + jumlah, staf yang mengerjakan, total, status & tautan Detail; bahan baku tidak tampil", async () => {
    asRole("CASHIER");
    renderTabs(FULL);
    await openTab("Riwayat Treatment");
    expect(screen.getByText("SERVICE KOREAN GLUE MACRO")).toBeTruthy();
    expect(screen.getByText("1 MEDIUM")).toBeTruthy();
    expect(screen.getByText("Dikerjakan: SITI, RINA")).toBeTruthy();
    expect(screen.getByText("Lunas")).toBeTruthy();
    expect(screen.getAllByText(/Rp/).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Detail" }).getAttribute("href")).toBe("/invoices/inv1");
    expect(screen.queryByText("LEM GLUE")).toBeNull();
  });

  test("Staff OP: treatment & staf tampil, tanpa harga / status bayar / tautan invoice", async () => {
    asRole("STAFF_OPERASIONAL");
    renderTabs(STAFF_VIEW);
    await openTab("Riwayat Treatment");
    expect(screen.getByText("SERVICE KOREAN GLUE MACRO")).toBeTruthy();
    expect(screen.getByText("NIAHAIR EXTENSION & COLORING")).toBeTruthy();
    expect(screen.getByText("Dikerjakan: SITI, RINA")).toBeTruthy();
    expect(screen.queryByText(/Rp/)).toBeNull();
    expect(screen.queryByText("Lunas")).toBeNull();
    expect(screen.queryByRole("link", { name: "Detail" })).toBeNull();
  });
});

// ── Booking & Catatan ─────────────────────────────────────────────────

describe("Booking & Catatan", () => {
  test("Booking: layanan, staf, alamat home service, dan foto booking (pindahan tab Foto)", async () => {
    asRole("STAFF_OPERASIONAL");
    renderTabs(STAFF_VIEW);
    await openTab("Booking");
    expect(screen.getByText("SERVICE FEATHER EXT")).toBeTruthy();
    expect(screen.getByText("SITI")).toBeTruthy();
    expect(screen.getByText("Jl. Kenanga 2, Cimahi")).toBeTruthy();
    expect(screen.getByRole("img", { name: "Referensi" }).getAttribute("src")).toBe("https://img.test/ref.jpg");
  });

  test("Catatan: Catatan Klien & Catatan Umum dalam satu tab; Staff OP tanpa form tambah", async () => {
    asRole("STAFF_OPERASIONAL");
    renderTabs(STAFF_VIEW);
    await openTab("Catatan");
    expect(screen.getByText("Catatan Klien")).toBeTruthy();
    expect(screen.getByText("Catatan Umum")).toBeTruthy();
    expect(screen.getByText("Suka warna natural")).toBeTruthy();
    expect(screen.queryByText("Tambah Catatan")).toBeNull();
  });
});
