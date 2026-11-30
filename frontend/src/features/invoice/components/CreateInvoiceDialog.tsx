import { useState, useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, Trash2, ChevronDown, ChevronUp, Plus, Loader2, Receipt, Pencil, CalendarDays, ShoppingBag, Check, AlertCircle, RefreshCw, Lock } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, formatCurrency, formatDate, WIB_TZ, toWibDateStr } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { fetchAppointments } from "@/features/appointment/api/appointment.api";
import type { Appointment } from "@/features/appointment/types";
import { fetchCustomers } from "@/features/customer/api/customer.api";
import type { Customer } from "@/features/customer/types";
import { fetchCustomerMembership } from "@/features/settings/api/membership.api";
import {
  fetchDeposits,
  fetchInvoices,
  fetchInvoice,
  fetchInvoiceItems,
  fetchFullItem,
  createInvoice,
  updateInvoice,
} from "../api";
import type {
  Deposit,
  CreateInvoiceInput,
  CreateInvoiceItemInput,
  UpdateInvoiceInput,
  MemberEligibilityItem,
} from "../types";
import { isMemberDiscountEligible, posMembershipPercentTotal, effectiveLineDiscount, itemDiscountParts } from "../discount";
import { documentTax, lineAmount } from "../totals";
import { InvoiceTotalsSummary } from "./InvoiceTotalsSummary";
import { uniqueStaffEmployees } from "@/features/appointment/staff";

const MEMBERSHIP_EXPIRY_WARNING_DAYS = 7;

// ── Helpers ───────────────────────────────────────────────────────────────────

interface ItemPriceOption {
  unitId:       string;
  branchId:     string | null;
  sellingPrice: string;
}

interface ItemUnitOption {
  id:        string;
  isDefault: boolean;
  unit:      { id: string; name: string };
}

interface LineItem {
  itemId:       string;
  itemName:     string;
  itemCode:     string;
  itemType:     string;
  unitId:       string;
  qty:          string;
  price:        string;
  discount:     string;
  discountType: "AMOUNT" | "PERCENT";
  /** true = bahan baku (internal COGS, tidak masuk tagihan client) */
  isMaterial:   boolean;
  /** UUID shared antara layanan dan bahan bakunya — null hanya untuk data lama */
  lineGroup:    string;
  /** Kategori & tanda item — untuk menentukan apakah dapat diskon membership */
  memberItem:   MemberEligibilityItem;
  itemUnits:    ItemUnitOption[];
  itemPrices:   ItemPriceOption[];
}

interface SelectedDeposit {
  depositId: string;
  amount:    string;
  deposit:   Deposit;
}

function resolvePrice(prices: ItemPriceOption[], unitId: string, branchId: string): string {
  const branch = prices.find((p) => p.unitId === unitId && p.branchId === branchId);
  if (branch) return branch.sellingPrice;
  const global = prices.find((p) => p.unitId === unitId && p.branchId === null);
  return global ? global.sellingPrice : "0";
}


/** Pesan bila item dipilih tetapi belum punya satuan (buildLineFromItem → null) */
const NO_UNIT_MESSAGE = (name: string) =>
  `${name}: Item belum punya satuan — atur di master item Accurate lalu sinkron item`;

function buildLineFromItem(
  item: { id: string; name: string; itemCode: string; itemType: string; itemPrices: ItemPriceOption[]; itemUnits: ItemUnitOption[] } & MemberEligibilityItem,
  branchId: string,
  isMaterial = false,
  lineGroup = "",
): LineItem | null {
  if (!item.itemUnits?.length) return null;
  const defUnit = item.itemUnits.find((u) => u.isDefault) ?? item.itemUnits[0];
  const unitId  = defUnit.unit.id;
  return {
    itemId:     item.id,
    itemName:   item.name,
    itemCode:   item.itemCode,
    itemType:   item.itemType,
    unitId,
    qty:        "1",
    price:      resolvePrice(item.itemPrices ?? [], unitId, branchId),
    discount:     "0",
    discountType: "AMOUNT",
    isMaterial,
    lineGroup,
    memberItem:   { categoryId: item.categoryId, excludeMemberDiscount: item.excludeMemberDiscount, category: item.category },
    itemUnits:    item.itemUnits,
    itemPrices:   item.itemPrices ?? [],
  };
}

// ── Status badge ──────────────────────────────────────────────────────────────

const STATUS_LABEL: Record<string, string> = {
  UNPAID:    "Belum Bayar",
  PARTIAL:   "Sebagian",
  PAID:      "Lunas",
  CANCELLED: "Dibatalkan",
};
const STATUS_CLS: Record<string, string> = {
  UNPAID:    "border-red-300 text-red-600",
  PARTIAL:   "border-orange-300 text-orange-600",
  PAID:      "bg-green-600 text-white border-transparent",
  CANCELLED: "border-gray-300 text-gray-500",
};

function InvoiceStatusBadge({ status }: { status: string }) {
  const label = STATUS_LABEL[status] ?? status;
  const cls   = STATUS_CLS[status]   ?? "border-gray-300 text-gray-500";
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cls}`}>
      {label}
    </span>
  );
}

// ── Types ─────────────────────────────────────────────────────────────────────

export interface CreateInvoiceDialogProps {
  open:                      boolean;
  onOpenChange:              (v: boolean) => void;
  branchId:                  string;
  preselectedAppointment?:   Appointment | null;
  /** Invoice tanpa booking untuk pelanggan ini (tombol "+ Invoice" di detail pelanggan) */
  preselectedCustomer?:      Customer | null;
  initialExistingInvoiceId?: string | null;
  startInEditMode?:          boolean;
  onSuccess?:                (invoiceId: string) => void;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function CreateInvoiceDialog({
  open,
  onOpenChange,
  branchId,
  preselectedAppointment,
  preselectedCustomer,
  initialExistingInvoiceId,
  startInEditMode = false,
  onSuccess,
}: CreateInvoiceDialogProps) {
  const qc = useQueryClient();

  // Pelanggan sudah dipilih dari detail pelanggan → mulai di mode tanpa booking dengan pelanggan terisi
  // (kasir tetap bisa pindah ke "Dengan Booking"); reset() kembali ke keadaan awal ini
  const initialCustomer = preselectedAppointment ? null : (preselectedCustomer ?? null);
  const initialMode: "booking" | "walkin" = initialCustomer ? "walkin" : "booking";

  // ── Mode: with booking or walk-in ──
  const [mode, setMode] = useState<"booking" | "walkin">(initialMode);

  // ── Appointment selection ──
  const [selectedAppt, setSelectedAppt]           = useState<Appointment | null>(null);
  const [existingInvoiceId, setExistingInvoiceId] = useState<string | null>(
    initialExistingInvoiceId ?? null
  );

  // ── Walk-in customer selection ──
  const [selectedCustomer, setSelectedCustomer]   = useState<Customer | null>(initialCustomer);
  const [custSearch, setCustSearch]               = useState("");
  const [custResults, setCustResults]             = useState<Customer[]>([]);
  const custTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // ── Line items ──
  const [lines, setLines]           = useState<LineItem[]>([]);
  // Layanan search
  const [itemSearch, setItemSearch] = useState("");
  const [itemResults, setItemResults] = useState<Parameters<typeof buildLineFromItem>[0][]>([]);
  const itemTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Bahan baku search — per-layanan (Option A: grouping)
  const [activeMaterialGroupId, setActiveMaterialGroupId] = useState<string | null>(null);
  const [materialSearch, setMaterialSearch] = useState("");
  const [materialResults, setMaterialResults] = useState<Parameters<typeof buildLineFromItem>[0][]>([]);
  const materialTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // ── Deposits ──
  const [selectedDeps, setSelectedDeps] = useState<SelectedDeposit[]>([]);
  const [depOpen, setDepOpen]           = useState(false);

  // ── Edit mode ──
  const [editMode, setEditMode]       = useState(false);
  const [loadingEdit, setLoadingEdit] = useState(false);

  // ── Other ──
  const [taxable, setTaxable]                   = useState(false);
  const [inclusiveTax, setInclusive]            = useState(false);
  const [notes, setNotes]                       = useState("");
  const [error, setError]                       = useState<string | null>(null);
  // Konfirmasi item layanan/produk berharga Rp 0 (klik Simpan kedua kali untuk lanjut)
  const [zeroPriceAck, setZeroPriceAck]         = useState<string | null>(null);
  const [submitting, setSubmitting]             = useState(false);
  const [membershipDiscApplied, setMembershipDiscApplied] = useState(false);
  const [fixedMembershipDiscount, setFixedMembershipDiscount] = useState("0");
  const prevMembershipRecordIdRef = useRef<string | null>(null);
  // true selama form edit dimuat/dipakai — state diskon membership diambil dari invoice tersimpan,
  // bukan dipasang ulang otomatis (P2: hindari diskon member dobel / menimpa diskon baris)
  const editingRef = useRef(false);

  // Fetch existing invoice when ID is known
  const { data: existingInvoice, isLoading: existingLoading } = useQuery({
    queryKey: ["invoices", existingInvoiceId],
    queryFn:  () => fetchInvoice(existingInvoiceId!),
    enabled:  !!existingInvoiceId && open,
  });

  // Invoice yang sudah ada (lihat/edit): pelanggan diambil dari invoice — booking/pelanggan
  // tidak dipilih ulang di mode edit (P1)
  const activeCustomerId = existingInvoiceId && existingInvoice
    ? existingInvoice.customerId
    : mode === "walkin" ? selectedCustomer?.id : selectedAppt?.customerId;

  const {
    data:    custMembership,
    isLoading: membershipLoading,
    isError:   membershipError,
    refetch:   refetchMembership,
  } = useQuery({
    queryKey:  ["memberships", "customer", activeCustomerId],
    queryFn:   () => fetchCustomerMembership(activeCustomerId!),
    enabled:   Boolean(activeCustomerId),
    staleTime: 30_000,
    retry:     1,
  });
  const activeMembership = custMembership?.activeMembership ?? null;

  const membershipDaysLeft = custMembership?.activeRecord
    ? Math.ceil(
        (new Date(custMembership.activeRecord.endDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
      )
    : null;
  const membershipExpiring =
    membershipDaysLeft !== null &&
    membershipDaysLeft >= 0 &&
    membershipDaysLeft <= MEMBERSHIP_EXPIRY_WARNING_DAYS;

  // Auto-apply membership discounts when a new membership is detected
  useEffect(() => {
    const recordId = custMembership?.activeRecord?.id ?? null;
    if (recordId === prevMembershipRecordIdRef.current) return;
    prevMembershipRecordIdRef.current = recordId;
    // Mode edit: diskon membership mengikuti invoice tersimpan (diatur di enterEditMode)
    if (editingRef.current) return;

    if (activeMembership) {
      setMembershipDiscApplied(true);
      if (activeMembership.discountType === "PERCENTAGE") {
        // Persen: dihitung per baris saat pratinjau/simpan (lebih besar dari diskon manual)
        setFixedMembershipDiscount("0");
      } else {
        // FIXED_AMOUNT: clear any stale per-item discounts from previous membership
        setLines((prev) =>
          prev.map((l) => ({ ...l, discount: "0", discountType: "AMOUNT" as const }))
        );
        setFixedMembershipDiscount(String(activeMembership.discountValue));
      }
    } else {
      setMembershipDiscApplied(false);
      setFixedMembershipDiscount("0");
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [custMembership?.activeRecord?.id, activeMembership]);

  // Sync initial prop when dialog opens (pre-checked by parent)
  useEffect(() => {
    if (open && initialExistingInvoiceId !== undefined) {
      setExistingInvoiceId(initialExistingInvoiceId ?? null);
    }
  }, [open, initialExistingInvoiceId]);

  // When existing invoice loads: set correct mode and auto-enter edit mode if requested
  useEffect(() => {
    if (!existingInvoice) return;
    // Set mode based on how invoice was originally created
    setMode(existingInvoice.appointmentId ? "booking" : "walkin");
    // Auto-enter edit mode when opened from detail page edit button
    if (startInEditMode && !editMode) {
      enterEditMode();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingInvoice?.id]);

  const [apptSearch, setApptSearch] = useState("");

  // Load today's active appointments + today's invoices to exclude already-invoiced ones
  const today = toWibDateStr();
  const { data: apptData, isLoading: apptLoading } = useQuery({
    queryKey: ["invoice-create-appts", branchId, today],
    queryFn:  () => fetchAppointments({ page: 1, limit: 200, branchId, startDate: today, endDate: today }),
    enabled:  open && !!branchId && !preselectedAppointment,
    staleTime: 0,
  });
  const { data: todayInvoices, isLoading: invoicesLoading } = useQuery({
    queryKey: ["invoice-create-today-invoices", branchId, today],
    queryFn:  () => fetchInvoices({ branchId, startDate: today, endDate: today, limit: 200 }),
    enabled:  open && !!branchId && !preselectedAppointment,
    staleTime: 0,
  });
  const invoicedApptIds = new Set(
    (todayInvoices?.data ?? [])
      .map((inv) => inv.appointmentId)
      .filter(Boolean) as string[]
  );
  const allAppts = (apptData?.appointments ?? []).filter(
    (a) => a.status !== "CANCELLED" && a.status !== "NO_SHOW" && !invoicedApptIds.has(a.id)
  );
  const inProgressAppts = apptSearch.trim()
    ? allAppts.filter((a) =>
        a.customer.name.toLowerCase().includes(apptSearch.toLowerCase()) ||
        a.bookingNo.toLowerCase().includes(apptSearch.toLowerCase())
      )
    : allAppts;

  // Apply preselected appointment
  useEffect(() => {
    if (preselectedAppointment && open) {
      handleSelectAppointment(preselectedAppointment);
    }
  }, [preselectedAppointment, open]);


  // ── Customer search (walk-in mode) ──
  function handleCustSearch(e: React.ChangeEvent<HTMLInputElement>) {
    const q = e.target.value; setCustSearch(q);
    clearTimeout(custTimer.current);
    if (q.length < 1) { setCustResults([]); return; }
    custTimer.current = setTimeout(async () => {
      const res = await fetchCustomers({ search: q, limit: 10 });
      setCustResults(res.data ?? []);
    }, 300);
  }

  // Reset when dialog closes
  function reset() {
    setMode(initialMode);
    setSelectedAppt(null); setExistingInvoiceId(null);
    setSelectedCustomer(initialCustomer); setCustSearch(""); setCustResults([]);
    setLines([]); setItemSearch(""); setItemResults([]);
    setActiveMaterialGroupId(null); setMaterialSearch(""); setMaterialResults([]);
    setSelectedDeps([]); setDepOpen(false);
    setMembershipDiscApplied(false);
    setFixedMembershipDiscount("0");
    prevMembershipRecordIdRef.current = null;
    setTaxable(false); setInclusive(false); setNotes(""); setError(null);
    setEditMode(false); setApptSearch("");
    editingRef.current = false;
    setZeroPriceAck(null);
  }
  function handleClose(v: boolean) { if (!v) reset(); onOpenChange(v); }

  // ── Select appointment ────────────────────────────────────────────────
  async function handleSelectAppointment(appt: Appointment) {
    setSelectedAppt(appt);
    setSelectedDeps([]);
    // Don't clear existingInvoiceId here — let the fetch below determine it
    // (clearing causes the query to be disabled and existingInvoice becomes undefined)

    try {
      const [depRes, invRes] = await Promise.all([
        fetchDeposits({ appointmentId: appt.id, limit: 10 }),
        fetchInvoices({ appointmentId: appt.id, limit: 1 }),
      ]);

      const usable = (depRes.data ?? []).filter(
        (d) => (d.status === "PAID" || d.status === "PARTIAL_USED") && Number(d.remainingAmount) > 0
      );
      setSelectedDeps(usable.map((d) => ({
        depositId: d.id,
        amount:    String(d.remainingAmount),
        deposit:   d,
      })));

      // Set (or clear) existingInvoiceId based on actual fetch result
      const found = (invRes.data ?? [])[0];
      setExistingInvoiceId(found ? found.id : null);
    } catch {
      // silently ignore — not critical
    }
  }

  // ── Item search (Layanan) ─────────────────────────────────────────────
  function handleItemSearch(e: React.ChangeEvent<HTMLInputElement>) {
    const q = e.target.value; setItemSearch(q);
    clearTimeout(itemTimer.current);
    if (q.length < 1) { setItemResults([]); return; }
    itemTimer.current = setTimeout(async () => {
      const items = await fetchInvoiceItems(q);
      setItemResults(items);
    }, 300);
  }

  function addLine(item: Parameters<typeof buildLineFromItem>[0]) {
    // Cek duplikat di section layanan saja
    if (lines.find((l) => l.itemId === item.id && !l.isMaterial)) return;
    const lineGroup = crypto.randomUUID(); // UUID unik untuk setiap layanan
    const line = buildLineFromItem(item, branchId, false, lineGroup);
    if (!line) { toast.error(NO_UNIT_MESSAGE(item.name)); return; }
    setLines((prev) => [...prev, line]);
    setItemSearch(""); setItemResults([]);
  }

  async function quickAddService(serviceItem: { id: string; name: string; itemCode: string }) {
    if (lines.find((l) => l.itemId === serviceItem.id && !l.isMaterial)) return;
    try {
      const full = await fetchFullItem(serviceItem.id);
      const lineGroup = crypto.randomUUID(); // UUID unik untuk layanan ini
      const line = buildLineFromItem(full, branchId, false, lineGroup);
      if (!line) { toast.error(NO_UNIT_MESSAGE(full.name)); return; }
      setLines((prev) => [...prev, line]);
    } catch {
      // can't fetch item details
    }
  }

  // ── Item search (Bahan Baku) — linked ke layanan tertentu via lineGroup ──
  function handleMaterialSearch(e: React.ChangeEvent<HTMLInputElement>) {
    const q = e.target.value; setMaterialSearch(q);
    clearTimeout(materialTimer.current);
    if (q.length < 1) { setMaterialResults([]); return; }
    materialTimer.current = setTimeout(async () => {
      const items = await fetchInvoiceItems(q);
      setMaterialResults(items);
    }, 300);
  }

  function closeMaterialSearch() {
    setActiveMaterialGroupId(null);
    setMaterialSearch("");
    setMaterialResults([]);
  }

  function addMaterialLine(item: Parameters<typeof buildLineFromItem>[0], lineGroup: string) {
    // Bahan baku mewarisi lineGroup dari layanan induknya
    const line = buildLineFromItem(item, branchId, true, lineGroup);
    if (!line) { toast.error(NO_UNIT_MESSAGE(item.name)); return; }
    setLines((prev) => [...prev, line]);
    closeMaterialSearch();
  }

  function toggleMembershipDiscount() {
    if (!activeMembership) return;
    // Persen: diskon manual baris tidak diubah — diskon member dihitung per baris (yang lebih besar)
    if (membershipDiscApplied) {
      if (activeMembership.discountType !== "PERCENTAGE") setFixedMembershipDiscount("0");
      setMembershipDiscApplied(false);
    } else {
      if (activeMembership.discountType !== "PERCENTAGE") setFixedMembershipDiscount(String(activeMembership.discountValue));
      setMembershipDiscApplied(true);
    }
  }

  function removeLine(idx: number) {
    const removed = lines[idx];
    if (!removed.isMaterial && removed.lineGroup) {
      // Hapus layanan + semua bahan baku yang terhubung (lineGroup sama)
      setLines((prev) =>
        prev.filter((l, i) => i !== idx && !(l.isMaterial && l.lineGroup === removed.lineGroup))
      );
    } else {
      setLines((prev) => prev.filter((_, i) => i !== idx));
    }
    // Tutup bahan baku search jika yang sedang aktif di-remove
    if (activeMaterialGroupId === removed.lineGroup) closeMaterialSearch();
  }

  function updateLine<K extends keyof LineItem>(idx: number, key: K, val: LineItem[K]) {
    setLines((prev) =>
      prev.map((l, i) => {
        if (i !== idx) return l;
        const updated = { ...l, [key]: val };
        // When unit changes, re-resolve price
        if (key === "unitId") {
          updated.price = resolvePrice(l.itemPrices, val as string, branchId);
        }
        return updated;
      })
    );
  }

  // ── Deposits ──────────────────────────────────────────────────────────
  // Available customer deposits (excluding already-applied ones)
  const { data: custDeps = [] } = useQuery({
    queryKey: ["deposits", "available", selectedAppt?.customerId],
    queryFn:  async () => {
      const res = await fetchDeposits({ customerId: selectedAppt!.customerId, limit: 50 });
      return (res.data ?? []).filter(
        (d) => (d.status === "PAID" || d.status === "PARTIAL_USED") && Number(d.remainingAmount) > 0
      );
    },
    enabled: !!selectedAppt?.customerId,
  });

  const unusedDeps = custDeps.filter((d) => !selectedDeps.find((s) => s.depositId === d.id));

  function addDeposit(dep: Deposit) {
    setSelectedDeps((prev) => [...prev, { depositId: dep.id, amount: String(dep.remainingAmount), deposit: dep }]);
    setDepOpen(false);
  }

  function removeDeposit(id: string) {
    setSelectedDeps((prev) => prev.filter((d) => d.depositId !== id));
  }

  function updateDepAmt(id: string, val: string) {
    setSelectedDeps((prev) => prev.map((d) => d.depositId === id ? { ...d, amount: val } : d));
  }

  // ── Estimate totals (client-side preview) ─────────────────────────────
  // Hanya hitung dari layanan (isMaterial=false) — bahan baku tidak masuk tagihan
  // Paket persen yang sedang diterapkan — diskon baris = yang lebih besar dari diskon member
  // dan diskon manual (CRM-014, sama dengan backend computeInvoiceLines)
  const percentMembership = membershipDiscApplied && activeMembership?.discountType === "PERCENTAGE"
    ? activeMembership : null;
  const subtotalEst = lines.filter((l) => !l.isMaterial).reduce((sum, l) => {
    const price = parseFloat(l.price) || 0;
    const qty   = parseFloat(l.qty) || 0;
    return sum + Math.max(0, price * qty - effectiveLineDiscount(l, percentMembership).discount);
  }, 0);
  // Total bahan baku (COGS internal — hanya untuk info internal)
  const materialTotalEst = lines.filter((l) => l.isMaterial).reduce((sum, l) => {
    const price = parseFloat(l.price) || 0;
    const qty   = parseFloat(l.qty) || 0;
    return sum + price * qty;
  }, 0);
  // PPN dibulatkan ke rupiah penuh per dokumen (sama dengan backend & Accurate)
  const taxEst         = taxable && !inclusiveTax ? documentTax(subtotalEst, false) : 0;
  // Diskon nominal dibatasi total item yang dapat diskon member (sama dengan backend)
  const memberEligibleEst = lines.reduce((sum, l) => {
    if (!isMemberDiscountEligible(l.memberItem, activeMembership, l.isMaterial)) return sum;
    const price = parseFloat(l.price) || 0;
    const qty   = parseFloat(l.qty) || 0;
    const disc  = parseFloat(l.discount) || 0;
    const gross = Math.max(0, l.discountType === "PERCENT" ? price * qty * (1 - disc / 100) : price * qty - disc);
    return sum + gross * (taxable && !inclusiveTax ? 1.11 : 1);
  }, 0);
  const fixedMembershipDiscountAmt =
    activeMembership?.discountType === "FIXED_AMOUNT" && membershipDiscApplied
      ? Math.min(parseFloat(fixedMembershipDiscount) || 0, memberEligibleEst)
      : 0;
  const grandEst        = Math.max(0, subtotalEst + taxEst - fixedMembershipDiscountAmt);
  const totalDepApplied = selectedDeps.reduce((s, d) => s + (parseFloat(d.amount) || 0), 0);
  const outstandingEst  = Math.max(0, grandEst - totalDepApplied);

  // ── Enter edit mode — fetch full item details to populate form ────────
  async function enterEditMode() {
    if (!existingInvoice?.items?.length) return;
    editingRef.current = true;
    setLoadingEdit(true);
    setError(null);
    try {
      const fullItems = await Promise.all(
        existingInvoice.items.map((li) => fetchFullItem(li.itemId))
      );
      // Untuk invoice lama tanpa lineGroup: generate UUID baru per layanan,
      // lalu assign bahan baku ke layanan pertama (sementara, manual re-grouping bisa dilakukan via edit)
      const layananItems = existingInvoice.items.filter((li) => !li.isMaterial);
      // Map: existing lineGroup (or generated UUID per layanan) — untuk restore grouping
      const groupMap: Record<string, string> = {};
      layananItems.forEach((li, i) => {
        if (li.lineGroup) {
          groupMap[li.id] = li.lineGroup;
        } else {
          // Buat UUID baru untuk layanan lama yang tidak punya lineGroup
          groupMap[li.id] = `legacy-${i}-${crypto.randomUUID()}`;
        }
      });
      const firstLayananGroup = groupMap[layananItems[0]?.id ?? ""] ?? crypto.randomUUID();

      const newLines: LineItem[] = existingInvoice.items.map((li, idx) => {
        const full = fullItems[idx];
        // Tentukan lineGroup untuk item ini
        let lineGroup: string;
        if (!li.isMaterial) {
          lineGroup = groupMap[li.id] ?? crypto.randomUUID();
        } else if (li.lineGroup) {
          lineGroup = li.lineGroup;
        } else {
          // Bahan baku lama tanpa lineGroup → assign ke layanan pertama
          lineGroup = firstLayananGroup;
        }
        return {
          itemId:       li.itemId,
          itemName:     full.name,
          itemCode:     full.itemCode,
          itemType:     full.itemType,
          unitId:       li.unitId,
          qty:          String(li.qty),
          price:        String(li.price),
          // Form berisi diskon MANUAL. Nominal yang tersimpan bisa berupa diskon membership
          // (yang lebih besar) — bagian itu bukan input kasir sehingga tidak dimuat ke form.
          discount:     li.discountType === "PERCENT"
            ? String(li.discountPercent ?? "0")
            : String(itemDiscountParts(li, existingInvoice).filter((p) => p.kind === "item").reduce((a, p) => a + p.amount, 0)),
          discountType: (li.discountType as "AMOUNT" | "PERCENT") ?? "AMOUNT",
          isMaterial:   li.isMaterial ?? false,
          lineGroup,
          memberItem:   { categoryId: full.categoryId, excludeMemberDiscount: full.excludeMemberDiscount, category: full.category },
          itemUnits:    full.itemUnits ?? [],
          itemPrices:   full.itemPrices ?? [],
        };
      });
      setLines(newLines);
      setNotes(existingInvoice.notes ?? "");
      setTaxable(existingInvoice.taxable);
      setInclusive(existingInvoice.inclusiveTax);
      // Diskon membership mengikuti invoice tersimpan. Diskon persen sudah ada di baris
      // (discountPercent) — saat simpan dikirim sebagai membershipDiscountTotal sehingga
      // backend tidak menambahkannya lagi (P2).
      const storedMemberDisc = Number(existingInvoice.membershipDiscountTotal ?? 0);
      setMembershipDiscApplied(storedMemberDisc > 0);
      setFixedMembershipDiscount(
        existingInvoice.membership?.discountType === "FIXED_AMOUNT" ? String(storedMemberDisc) : "0",
      );
      setZeroPriceAck(null);
      setEditMode(true);
    } catch {
      editingRef.current = false;
      toast.error("Gagal memuat item untuk diedit");
    } finally {
      setLoadingEdit(false);
    }
  }

  // ── Submit ────────────────────────────────────────────────────────────
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const isEdit = editMode && !!existingInvoiceId;
    // Booking / pelanggan hanya dipilih saat membuat invoice baru — di mode edit sudah terkunci (P1)
    if (!isEdit) {
      if (mode === "booking" && !selectedAppt) { setError("Pilih booking terlebih dahulu"); return; }
      if (mode === "walkin" && !selectedCustomer) { setError("Pilih customer terlebih dahulu"); return; }
    }
    const layananLines = lines.filter((l) => !l.isMaterial);
    if (layananLines.length === 0) { setError("Tambahkan minimal 1 layanan"); return; }

    for (const l of lines) {
      if (!l.unitId) { setError(`Pilih satuan untuk: ${l.itemName}`); return; }
      const qty = parseFloat(l.qty);
      if (isNaN(qty) || qty <= 0) { setError(`Qty untuk ${l.itemName} harus lebih dari 0`); return; }
      if (l.isMaterial) continue;
      const disc = parseFloat(l.discount) || 0;
      if (disc < 0) { setError(`Diskon untuk ${l.itemName} tidak boleh negatif`); return; }
      if (l.discountType === "PERCENT" && disc > 100) { setError(`Diskon persen untuk ${l.itemName} maksimal 100%`); return; }
      if (l.discountType === "AMOUNT" && disc > (parseFloat(l.price) || 0) * qty) {
        setError(`Diskon untuk ${l.itemName} tidak boleh melebihi harga`); return;
      }
    }

    // Peringatan item yang ditagih dengan harga Rp 0 (bahan baku dikecualikan)
    const zeroLines = layananLines.filter((l) => !(parseFloat(l.price) > 0));
    if (zeroLines.length > 0) {
      const key = zeroLines.map((l) => l.lineGroup ?? l.itemId).join(",");
      if (zeroPriceAck !== key) {
        setZeroPriceAck(key);
        setError(`Harga Rp 0 untuk: ${zeroLines.map((l) => l.itemName).join(", ")}. Periksa harganya. Jika memang gratis, klik Simpan sekali lagi untuk melanjutkan.`);
        return;
      }
    }

    for (const d of selectedDeps) {
      const amt = parseFloat(d.amount);
      if (isNaN(amt) || amt <= 0) { setError("Jumlah deposit tidak valid"); return; }
      if (amt > Number(d.deposit.remainingAmount)) {
        setError(`Jumlah deposit melebihi saldo tersisa (${formatCurrency(d.deposit.remainingAmount)})`);
        return;
      }
    }

    setError(null);
    setSubmitting(true);

    try {
      const lineItems: CreateInvoiceItemInput[] = lines.map((l) => ({
        itemId:          l.itemId,
        unitId:          l.unitId,
        qty:             parseFloat(l.qty) || 0,
        price:           parseFloat(l.price) || undefined,
        discountType:    l.discountType,
        discountAmount:  l.discountType === "AMOUNT" ? (parseFloat(l.discount) || 0) : 0,
        discountPercent: l.discountType === "PERCENT" ? (parseFloat(l.discount) || 0) : undefined,
        taxable:         l.isMaterial ? false : taxable, // bahan baku tidak kena PPN
        isMaterial:      l.isMaterial,
        lineGroup:       l.lineGroup || undefined,
      }));

      // Build membershipDiscountTotal override signal — dikirim saat create DAN edit, sehingga
      // backend memakai diskon per baris apa adanya dan tidak menambah diskon member lagi (P2)
      let membershipDiscountTotalValue: number | undefined;
      if (activeMembership) {
        if (!membershipDiscApplied) {
          membershipDiscountTotalValue = 0;
        } else if (activeMembership.discountType === "FIXED_AMOUNT") {
          membershipDiscountTotalValue = fixedMembershipDiscountAmt;
        } else {
          // PERCENTAGE: jumlah diskon persen pada item yang dapat diskon member
          membershipDiscountTotalValue = posMembershipPercentTotal(lines, percentMembership);
        }
      } else if (isEdit) {
        // Membership tidak aktif lagi / gagal dimuat: diskon baris tersimpan dipakai apa adanya
        membershipDiscountTotalValue = Number(existingInvoice?.membershipDiscountTotal ?? 0) > 0
          && existingInvoice?.membership?.discountType === "PERCENTAGE"
          ? Number(existingInvoice.membershipDiscountTotal)
          : 0;
      }

      // ── Update existing invoice ──
      if (isEdit && existingInvoiceId) {
        const input: UpdateInvoiceInput = {
          items:        lineItems,
          notes:        notes || undefined,
          taxable,
          inclusiveTax: taxable ? inclusiveTax : undefined,
          ...(membershipDiscountTotalValue !== undefined && { membershipDiscountTotal: membershipDiscountTotalValue }),
        };
        await updateInvoice(existingInvoiceId, input);
        await qc.invalidateQueries({ queryKey: ["invoices", existingInvoiceId] });
        await qc.invalidateQueries({ queryKey: ["invoices"] });
        await qc.invalidateQueries({ queryKey: ["inventories"] });
        await qc.invalidateQueries({ queryKey: ["stock-movements"] });
        toast.success("Invoice berhasil diupdate");
        if (startInEditMode) {
          // Dibuka dari tombol Edit di Detail Invoice → tutup dialog setelah simpan
          reset();
          onOpenChange(false);
          onSuccess?.(existingInvoiceId);
          return;
        }
        editingRef.current = false;
        setEditMode(false);
        setLines([]);
        setSubmitting(false);
        return;
      }

      // ── Create new invoice ──
      const deposits = selectedDeps.map((d) => ({
        depositId: d.depositId,
        amount:    parseFloat(d.amount),
      }));

      const input: CreateInvoiceInput = {
        customerId:    mode === "booking" ? selectedAppt!.customerId : selectedCustomer!.id,
        appointmentId: mode === "booking" ? selectedAppt!.id : undefined,
        items:         lineItems,
        deposits:      deposits.length > 0 ? deposits : undefined,
        notes:         notes || undefined,
        taxable,
        inclusiveTax:  taxable ? inclusiveTax : undefined,
        ...(membershipDiscountTotalValue !== undefined && { membershipDiscountTotal: membershipDiscountTotalValue }),
      };

      const invoice = await createInvoice(input);
      await qc.invalidateQueries({ queryKey: ["invoices"] });
      await qc.invalidateQueries({ queryKey: ["inventories"] });
      await qc.invalidateQueries({ queryKey: ["stock-movements"] });
      toast.success("Invoice berhasil dibuat");
      reset();
      onOpenChange(false);
      onSuccess?.(invoice.id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : editMode ? "Gagal mengupdate invoice" : "Gagal membuat invoice");
    } finally {
      setSubmitting(false);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────
  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className={cn(
        "flex flex-col gap-0 p-0",
        "top-0 translate-y-0 rounded-none h-[100dvh] max-w-full",
        "sm:top-[50%] sm:translate-y-[-50%] sm:rounded-lg sm:h-auto sm:max-h-[94dvh] sm:max-w-2xl"
      )}>
        <DialogHeader className="shrink-0 border-b border-border px-4 py-4 sm:px-6">
          <DialogTitle className="flex items-center gap-2">
            {editMode && existingInvoice ? (
              <>
                <Pencil className="h-4 w-4 text-muted-foreground" />
                Edit {existingInvoice.invoiceNo}
              </>
            ) : existingInvoice ? (
              <>
                <Receipt className="h-4 w-4 text-muted-foreground" />
                {existingInvoice.invoiceNo}
                <InvoiceStatusBadge status={existingInvoice.status} />
              </>
            ) : existingInvoiceId ? (
              "Memuat Invoice…"
            ) : (
              "Buat Invoice"
            )}
          </DialogTitle>
        </DialogHeader>

        <form noValidate onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 space-y-5">

            {error && (
              <div className="rounded-md bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>
            )}

            {/* ── Mode toggle ── */}
            {!preselectedAppointment && !existingInvoiceId && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => { setMode("booking"); setSelectedCustomer(null); setCustSearch(""); setCustResults([]); }}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors",
                    mode === "booking"
                      ? "border-primary bg-primary/5 text-primary"
                      : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  )}
                >
                  <CalendarDays className="h-4 w-4" />
                  Dengan Booking
                </button>
                <button
                  type="button"
                  onClick={() => { setMode("walkin"); setSelectedAppt(null); setSelectedDeps([]); }}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors",
                    mode === "walkin"
                      ? "border-primary bg-primary/5 text-primary"
                      : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
                  )}
                >
                  <ShoppingBag className="h-4 w-4" />
                  Tanpa Booking
                </button>
              </div>
            )}

            {/* ── Walk-in: Customer selection ── */}
            {mode === "walkin" && !existingInvoiceId && (
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Customer <span className="text-destructive">*</span></Label>
                {selectedCustomer ? (
                  <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-sm">{selectedCustomer.name}</p>
                      <p className="text-xs text-muted-foreground">{selectedCustomer.mobilePhone ?? "—"}</p>
                    </div>
                    <button type="button" onClick={() => { setSelectedCustomer(null); setCustSearch(""); }}
                      className="text-muted-foreground hover:text-destructive shrink-0">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  <div className="rounded-lg border border-border overflow-hidden">
                    <div className="relative border-b border-border">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                      <input
                        type="text"
                        value={custSearch}
                        onChange={handleCustSearch}
                        placeholder="Cari nama customer atau nomor HP…"
                        className="w-full pl-8 pr-3 py-2 text-sm bg-transparent outline-none placeholder:text-muted-foreground/60"
                      />
                    </div>
                    {custResults.length > 0 ? (
                      <div className="divide-y divide-border max-h-48 overflow-y-auto">
                        {custResults.map((c) => (
                          <button key={c.id} type="button" onClick={() => { setSelectedCustomer(c); setCustSearch(""); setCustResults([]); }}
                            className="w-full text-left px-3 py-2.5 hover:bg-muted/50 transition-colors">
                            <p className="font-medium text-sm">{c.name}</p>
                            <p className="text-xs text-muted-foreground">{c.mobilePhone ?? "—"}</p>
                          </button>
                        ))}
                      </div>
                    ) : custSearch.length > 0 ? (
                      <p className="py-5 text-center text-sm text-muted-foreground">Customer tidak ditemukan.</p>
                    ) : (
                      <p className="py-5 text-center text-sm text-muted-foreground">Ketik nama atau nomor HP customer.</p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── Booking selection ── */}
            {mode === "booking" && editMode && existingInvoice && (
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Booking</Label>
                <div className="rounded-lg border border-border bg-muted/30 px-3 py-2.5 flex items-center gap-2 text-muted-foreground">
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{existingInvoice.customer?.name ?? "—"}</p>
                    <p className="text-[11px]">Booking tidak dapat diubah saat edit</p>
                  </div>
                </div>
              </div>
            )}

            {mode === "booking" && !editMode && (
            <div className="space-y-2">
              <Label className="text-sm font-semibold">Booking <span className="text-destructive">*</span></Label>

              {selectedAppt ? (
                /* Selected appointment chip */
                <div className="rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">{selectedAppt.bookingNo}</span>
                        {(() => {
                          const sc: Record<string,string> = { BOOKED:"bg-rose-100 text-rose-700 border-rose-200", CONFIRMED:"bg-blue-100 text-blue-700 border-blue-200", CHECK_IN:"bg-violet-100 text-violet-700 border-violet-200", IN_PROGRESS:"bg-amber-100 text-amber-700 border-amber-200", COMPLETED:"bg-green-100 text-green-700 border-green-200" };
                          const sl: Record<string,string> = { BOOKED:"Booked", CONFIRMED:"Confirmed", CHECK_IN:"Check In", IN_PROGRESS:"In Progress", COMPLETED:"Selesai" };
                          return <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium border ${sc[selectedAppt.status] ?? "bg-gray-100 text-gray-600 border-gray-200"}`}>{sl[selectedAppt.status] ?? selectedAppt.status}</span>;
                        })()}
                      </div>
                      <p className="font-medium text-sm mt-0.5">{selectedAppt.customer.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(selectedAppt.startTime).toLocaleTimeString("id-ID", { timeZone: WIB_TZ, hour: "2-digit", minute: "2-digit" })}
                        {" – "}
                        {new Date(selectedAppt.endTime).toLocaleTimeString("id-ID", { timeZone: WIB_TZ, hour: "2-digit", minute: "2-digit" })}
                        {" · "}
                        {formatDate(selectedAppt.visitDate)}
                      </p>
                    </div>
                    {!preselectedAppointment && (
                      <button type="button" onClick={() => { setSelectedAppt(null); setSelectedDeps([]); }}
                        className="text-muted-foreground hover:text-destructive shrink-0">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  {/* Quick-add services */}
                  {selectedAppt.services.length > 0 && (
                    <div className="mt-2.5 pt-2.5 border-t border-primary/20">
                      <p className="text-[10px] text-muted-foreground mb-1.5 font-medium uppercase tracking-wide">
                        Quick Add Layanan
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedAppt.services.map((s) => {
                          const already = lines.some((l) => l.itemId === s.serviceItem.id);
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => quickAddService(s.serviceItem)}
                              disabled={already}
                              className={cn(
                                "text-xs px-2.5 py-1 rounded-full border font-medium transition-colors",
                                already
                                  ? "border-gray-200 bg-gray-50 text-gray-400 cursor-default"
                                  : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                              )}
                            >
                              {already ? "✓" : "+"} {s.serviceItem.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Staff info */}
                  {selectedAppt.staffs.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {uniqueStaffEmployees(selectedAppt.staffs).map((e) => (
                        <span key={e.id} className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border/50">
                          {e.name}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                /* Appointment list */
                <div className="rounded-lg border border-border overflow-hidden">
                  {/* Search */}
                  <div className="relative border-b border-border">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                    <input
                      type="text"
                      value={apptSearch}
                      onChange={(e) => setApptSearch(e.target.value)}
                      placeholder="Cari nama customer atau no. booking…"
                      className="w-full pl-8 pr-3 py-2 text-sm bg-transparent outline-none placeholder:text-muted-foreground/60"
                    />
                  </div>

                  {(apptLoading || invoicesLoading) ? (
                    <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" /> Memuat booking…
                    </div>
                  ) : inProgressAppts.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      {apptSearch ? "Tidak ada booking ditemukan." : "Tidak ada booking aktif hari ini."}
                    </p>
                  ) : (
                    <div className="divide-y divide-border max-h-56 overflow-y-auto">
                      {inProgressAppts.map((a) => {
                        const statusColors: Record<string, string> = {
                          BOOKED:      "bg-rose-100 text-rose-700",
                          CONFIRMED:   "bg-blue-100 text-blue-700",
                          CHECK_IN:    "bg-violet-100 text-violet-700",
                          IN_PROGRESS: "bg-amber-100 text-amber-700",
                          COMPLETED:   "bg-green-100 text-green-700",
                        };
                        const statusLabels: Record<string, string> = {
                          BOOKED: "Booked", CONFIRMED: "Confirmed", CHECK_IN: "Check In",
                          IN_PROGRESS: "In Progress", COMPLETED: "Selesai",
                        };
                        return (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => handleSelectAppointment(a)}
                            className="w-full text-left px-3 py-2.5 hover:bg-muted/50 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-mono text-[10px] font-medium text-primary">{a.bookingNo}</span>
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${statusColors[a.status] ?? "bg-gray-100 text-gray-600"}`}>
                                    {statusLabels[a.status] ?? a.status}
                                  </span>
                                </div>
                                <p className="font-medium text-sm truncate">{a.customer.name}</p>
                                <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                  <span className="text-xs text-muted-foreground">
                                    {new Date(a.startTime).toLocaleTimeString("id-ID", { timeZone: WIB_TZ, hour: "2-digit", minute: "2-digit" })}
                                    {" – "}
                                    {new Date(a.endTime).toLocaleTimeString("id-ID", { timeZone: WIB_TZ, hour: "2-digit", minute: "2-digit" })}
                                  </span>
                                  {a.services.length > 0 && (
                                    <span className="text-[10px] text-muted-foreground/70">
                                      {a.services.map((s) => s.serviceItem.name).join(", ")}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <Plus className="h-4 w-4 text-primary shrink-0" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
            )} {/* end mode === "booking" */}

            {/* ── Existing invoice view ── */}
            {existingInvoiceId && existingLoading && (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Memuat data invoice…
              </div>
            )}

            {existingInvoiceId && existingInvoice && !editMode && (
              <div className="space-y-4">
                {/* Invoice date */}
                <p className="text-xs text-muted-foreground">
                  {formatDate(existingInvoice.invoiceDate)}
                </p>

                {/* Items — Layanan (grouped dengan bahan baku di bawahnya) */}
                {(existingInvoice.items ?? []).filter((l) => !l.isMaterial).length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Layanan</p>
                    <div className="space-y-1.5">
                      {existingInvoice.items!.filter((l) => !l.isMaterial).map((line) => {
                        // Cari bahan baku yang terhubung ke layanan ini via lineGroup
                        const relatedMaterials = line.lineGroup
                          ? (existingInvoice.items ?? []).filter(
                              (m) => m.isMaterial && m.lineGroup === line.lineGroup
                            )
                          : [];
                        return (
                          <div key={line.id} className="rounded-md border border-border overflow-hidden">
                            {/* Layanan row */}
                            <div className="flex items-center gap-2 px-2.5 py-2">
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium truncate">{line.item?.name ?? "—"}</p>
                                <p className="text-[10px] text-muted-foreground">{line.item?.itemCode}</p>
                              </div>
                              <div className="grid grid-cols-[60px_40px_80px_80px] gap-1 text-xs text-right shrink-0">
                                <span className="text-muted-foreground text-[10px]">{line.unit?.name ?? "—"}</span>
                                <span className="text-[10px]">{line.qty}</span>
                                <span className="text-[10px]">{formatCurrency(line.price)}</span>
                                <span className="font-semibold">{formatCurrency(lineAmount(line))}</span>
                              </div>
                            </div>
                            {/* Bahan baku terhubung */}
                            {relatedMaterials.map((mat) => (
                              <div key={mat.id} className="flex items-center gap-2 px-2.5 py-1.5 border-t border-dashed border-border/40 bg-muted/10">
                                <span className="text-[10px] text-muted-foreground/50 w-3 shrink-0">└</span>
                                <div className="min-w-0 flex-1">
                                  <p className="text-[10px] font-medium truncate text-muted-foreground">{mat.item?.name ?? "—"}</p>
                                  <p className="text-[9px] text-muted-foreground/60">{mat.item?.itemCode} · HPP</p>
                                </div>
                                <div className="grid grid-cols-[60px_40px_80px_80px] gap-1 text-[10px] text-right shrink-0">
                                  <span className="text-muted-foreground">{mat.unit?.name ?? "—"}</span>
                                  <span className="text-muted-foreground">{mat.qty}</span>
                                  <span className="text-muted-foreground">{formatCurrency(mat.price)}</span>
                                  <span className="font-medium text-muted-foreground">{formatCurrency(mat.subtotal)}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>

                    {/* Bahan baku lama tanpa lineGroup (orphan) */}
                    {(() => {
                      const orphans = (existingInvoice.items ?? []).filter(
                        (m) => m.isMaterial && !m.lineGroup
                      );
                      if (!orphans.length) return null;
                      return (
                        <div className="space-y-1 mt-2">
                          <p className="text-[10px] text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                            Bahan Baku
                            <span className="text-[9px] border border-dashed border-border rounded px-1">Internal</span>
                          </p>
                          <div className="rounded-md border border-dashed border-border overflow-hidden">
                            {orphans.map((mat) => (
                              <div key={mat.id} className="flex items-center gap-2 px-2.5 py-1.5 border-t first:border-0 border-border/40 bg-muted/5">
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-medium truncate text-muted-foreground">{mat.item?.name ?? "—"}</p>
                                  <p className="text-[10px] text-muted-foreground/60">{mat.item?.itemCode}</p>
                                </div>
                                <div className="grid grid-cols-[60px_40px_80px_80px] gap-1 text-xs text-right shrink-0">
                                  <span className="text-muted-foreground text-[10px]">{mat.unit?.name ?? "—"}</span>
                                  <span className="text-[10px]">{mat.qty}</span>
                                  <span className="text-[10px]">{formatCurrency(mat.price)}</span>
                                  <span className="font-medium text-muted-foreground">{formatCurrency(mat.subtotal)}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Payments made */}
                {(existingInvoice.payments ?? []).length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Pembayaran</p>
                    <div className="rounded-md border border-border divide-y">
                      {existingInvoice.payments!.map((p) => (
                        <div key={p.id} className="flex items-center justify-between px-3 py-2">
                          <div>
                            <p className="text-xs font-medium">{p.paymentMethod?.name ?? "—"}</p>
                            <p className="text-[10px] text-muted-foreground">{formatDate(p.paymentDate)}</p>
                          </div>
                          <span className="text-xs font-semibold">{formatCurrency(p.amount)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Ringkasan: Subtotal − Diskon + PPN = Total; DP (nomor + tanggal), dibayar, sisa (P6) */}
                <InvoiceTotalsSummary invoice={existingInvoice} />

                {existingInvoice.notes && (
                  <div className="rounded-md border border-border bg-muted/20 px-3 py-2">
                    <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-0.5">Catatan</p>
                    <p className="text-xs">{existingInvoice.notes}</p>
                  </div>
                )}
              </div>
            )}

            {/* ── Deposits (auto-applied from appointment) — create mode only ── */}
            {selectedAppt && !existingInvoiceId && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold">Deposit</Label>
                  {unusedDeps.length > 0 && (
                    <button type="button" onClick={() => setDepOpen((v) => !v)}
                      className="flex items-center gap-1 text-xs text-primary/70 hover:text-primary">
                      {depOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                      Tambah deposit lain
                    </button>
                  )}
                </div>

                {selectedDeps.length === 0 && (
                  <p className="text-xs text-muted-foreground italic">Tidak ada deposit untuk booking ini.</p>
                )}

                {selectedDeps.length > 0 && (
                  <div className="rounded-md border border-green-200 bg-green-50/50 divide-y divide-green-200/50">
                    {selectedDeps.map((sd) => (
                      <div key={sd.depositId} className="flex items-center gap-2 px-3 py-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-xs text-green-700 font-medium">Saldo: {formatCurrency(sd.deposit.remainingAmount)}</p>
                          <p className="text-[10px] text-muted-foreground">{formatDate(sd.deposit.createdAt)}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs text-muted-foreground">Rp</span>
                          <CurrencyInput
                            prefix={false}
                            value={sd.amount}
                            onValueChange={(v) => updateDepAmt(sd.depositId, v)}
                            className="h-7 w-28 text-xs px-2"
                          />
                          <button type="button" onClick={() => removeDeposit(sd.depositId)}
                            className="text-muted-foreground hover:text-destructive">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center justify-between px-3 py-1.5 bg-green-100/50">
                      <span className="text-xs font-medium text-green-700">Total deposit diterapkan</span>
                      <span className="text-xs font-bold text-green-700">{formatCurrency(totalDepApplied)}</span>
                    </div>
                  </div>
                )}

                {depOpen && unusedDeps.length > 0 && (
                  <div className="rounded-md border border-input bg-background shadow-sm divide-y divide-border/50">
                    {unusedDeps.map((d) => (
                      <button key={d.id} type="button" onClick={() => addDeposit(d)}
                        className="flex w-full items-center justify-between px-3 py-2.5 text-sm hover:bg-muted/50 text-left">
                        <div>
                          <p className="font-medium text-xs">{formatCurrency(d.remainingAmount)} tersisa</p>
                          <p className="text-xs text-muted-foreground">{formatDate(d.createdAt)}</p>
                        </div>
                        <Plus className="h-4 w-4 text-primary shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* ── Membership discount banner ── */}
            {(!existingInvoiceId || editMode) && activeCustomerId && membershipLoading && (
              <Skeleton className="h-10 w-full rounded-lg" />
            )}
            {(!existingInvoiceId || editMode) && activeCustomerId && membershipError && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs text-amber-700">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>Gagal memuat data membership</span>
                </div>
                <button
                  type="button"
                  onClick={() => refetchMembership()}
                  className="text-xs text-amber-700 underline hover:no-underline flex items-center gap-1"
                >
                  <RefreshCw className="h-3 w-3" />
                  Coba lagi
                </button>
              </div>
            )}
            {(!existingInvoiceId || editMode) && activeMembership && (
              <div className={cn(
                "rounded-lg border px-3 py-2.5 space-y-2",
                membershipDiscApplied
                  ? "border-purple-300 bg-purple-50"
                  : "border-border bg-muted/30"
              )}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <span className="text-sm font-medium text-purple-800 truncate">{activeMembership.name}</span>
                    <span className="text-xs text-purple-600 shrink-0">
                      {activeMembership.discountType === "PERCENTAGE"
                        ? `Diskon ${activeMembership.discountValue}%`
                        : `Diskon Rp ${Number(activeMembership.discountValue).toLocaleString("id-ID")}`}
                    </span>
                    {membershipExpiring && membershipDaysLeft !== null && (
                      <span className="text-xs font-medium px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 border border-amber-300 shrink-0">
                        {membershipDaysLeft === 0 ? "Berakhir hari ini" : `Berakhir ${membershipDaysLeft} hari lagi`}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={toggleMembershipDiscount}
                    aria-pressed={membershipDiscApplied}
                    aria-label={membershipDiscApplied
                      ? `Hapus diskon ${activeMembership.name}`
                      : `Terapkan diskon ${activeMembership.name}`}
                    className={cn(
                      "shrink-0 text-xs font-semibold px-2.5 py-1 rounded-full border transition-colors flex items-center gap-1",
                      membershipDiscApplied
                        ? "bg-purple-600 text-white border-purple-600"
                        : "text-purple-700 border-purple-300 hover:bg-purple-50"
                    )}
                  >
                    {membershipDiscApplied && <Check className="h-3 w-3" />}
                    {membershipDiscApplied ? "Diterapkan" : "Terapkan Diskon"}
                  </button>
                </div>
                {activeMembership.discountType === "FIXED_AMOUNT" && membershipDiscApplied && (
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <label htmlFor="fixed-membership-discount" className="text-xs text-purple-700 shrink-0">
                        Nominal diskon (Rp)
                      </label>
                      <CurrencyInput
                        id="fixed-membership-discount"
                        prefix={false}
                        value={fixedMembershipDiscount}
                        onValueChange={setFixedMembershipDiscount}
                        className={cn(
                          "h-7 text-xs w-36 focus-visible:ring-purple-400",
                          (parseFloat(fixedMembershipDiscount) || 0) > subtotalEst
                            ? "border-red-400"
                            : "border-purple-300"
                        )}
                      />
                    </div>
                    {(parseFloat(fixedMembershipDiscount) || 0) > subtotalEst && (
                      <p className="text-xs text-red-600 flex items-center gap-1 ml-[110px]">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        Diskon melebihi subtotal
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── SECTION LAYANAN (+ Bahan Baku di bawah masing-masing) — create or edit mode ── */}
            {(!existingInvoiceId || editMode) && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Label className="text-sm font-semibold">Layanan</Label>
                  <span className="text-destructive text-sm">*</span>
                  <span className="text-[10px] text-muted-foreground border border-border rounded px-1.5 py-0.5">Tampil di struk</span>
                </div>

                {/* Search layanan */}
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground pointer-events-none" />
                  <Input
                    value={itemSearch}
                    onChange={handleItemSearch}
                    placeholder="Cari layanan atau produk…"
                    className="pl-8"
                    disabled={!editMode && (mode === "booking" ? !selectedAppt : !selectedCustomer)}
                  />
                  {itemResults.length > 0 && (
                    <div className="absolute z-20 mt-1 w-full rounded-md border border-input bg-background shadow-lg max-h-48 overflow-y-auto">
                      {itemResults.map((r) => (
                        <button key={r.id} type="button" onClick={() => addLine(r)}
                          className="w-full px-3 py-2.5 text-left text-sm hover:bg-muted/50 border-b border-border/40 last:border-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium truncate">{r.name}</span>
                            <span className={cn(
                              "shrink-0 text-[10px] px-1.5 py-0.5 rounded font-medium",
                              r.itemType === "SERVICE"
                                ? "bg-blue-50 text-blue-600 border border-blue-200"
                                : "bg-amber-50 text-amber-600 border border-amber-200"
                            )}>
                              {r.itemType === "SERVICE" ? "Layanan" : "Produk"}
                            </span>
                          </div>
                          <span className="text-xs text-muted-foreground">{r.itemCode}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {!editMode && mode === "booking" && !selectedAppt && (
                  <p className="text-xs text-muted-foreground">Pilih booking terlebih dahulu.</p>
                )}
                {!editMode && mode === "walkin" && !selectedCustomer && (
                  <p className="text-xs text-muted-foreground">Pilih customer terlebih dahulu.</p>
                )}

                {/* ── Layanan cards (grouped dengan bahan baku) ── */}
                {(() => {
                  const indexedLines = lines.map((l, i) => ({ ...l, _idx: i }));
                  const layananLines = indexedLines.filter((l) => !l.isMaterial);
                  return layananLines.map((line) => {
                    const idx = line._idx;
                    const materialLines = indexedLines.filter(
                      (l) => l.isMaterial && l.lineGroup === line.lineGroup
                    );
                    const _price = parseFloat(line.price) || 0;
                    const _qty   = parseFloat(line.qty) || 0;
                    const eff    = effectiveLineDiscount(line, percentMembership);
                    const sub    = Math.max(0, _price * _qty - eff.discount);
                    const groupHPP = materialLines.reduce(
                      (s, m) => s + (parseFloat(m.price) || 0) * (parseFloat(m.qty) || 0),
                      0
                    );
                    const isMatOpen = activeMaterialGroupId === line.lineGroup;

                    return (
                      <div key={line.lineGroup} className="rounded-md border border-border overflow-visible">
                        {/* ── Layanan row ── */}
                        <div className="grid grid-cols-[1fr_90px_60px_90px_100px_28px] gap-1.5 items-center px-2.5 py-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">{line.itemName}</p>
                            <div className="flex items-center gap-1 mt-0.5">
                              <span className="text-[10px] text-muted-foreground">{line.itemCode}</span>
                              <span className={cn("text-[9px] px-1 py-px rounded font-medium",
                                line.itemType === "SERVICE" ? "bg-blue-50 text-blue-500" : "bg-amber-50 text-amber-500")}>
                                {line.itemType === "SERVICE" ? "Layanan" : "Produk"}
                              </span>
                            </div>
                            {sub > 0 && <p className="text-[10px] text-muted-foreground mt-0.5">= {formatCurrency(sub)}</p>}
                            {eff.memberShare > 0 && (
                              <p className="text-[10px] font-medium text-purple-600 mt-0.5">
                                Diskon member {activeMembership?.name} {Number(activeMembership?.discountValue)}% −{formatCurrency(eff.memberShare)}
                              </p>
                            )}
                            {eff.member > 0 && eff.memberShare === 0 && (
                              <p className="text-[10px] font-medium text-muted-foreground mt-0.5">
                                Diskon manual dipakai (lebih besar dari diskon member)
                              </p>
                            )}
                            {!(parseFloat(line.price) > 0) && (
                              <p className="text-[10px] font-medium text-amber-600 mt-0.5">⚠ Harga Rp 0 — periksa harga</p>
                            )}
                          </div>
                          <select value={line.unitId} onChange={(e) => updateLine(idx, "unitId", e.target.value)}
                            className="h-8 rounded border border-input bg-background px-1.5 text-xs w-full focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                            {line.itemUnits.length === 0 && <option value="">—</option>}
                            {line.itemUnits.map((u) => <option key={u.unit.id} value={u.unit.id}>{u.unit.name}</option>)}
                          </select>
                          <Input type="number" min="0.01" step="0.01" value={line.qty}
                            onChange={(e) => updateLine(idx, "qty", e.target.value)} className="h-8 text-xs px-2" />
                          <CurrencyInput prefix={false} value={line.price}
                            onValueChange={(v) => updateLine(idx, "price", v)} className="h-8 text-xs px-2" placeholder="0" />
                          <div className="flex gap-1 items-center">
                            <button type="button"
                              onClick={() => updateLine(idx, "discountType", line.discountType === "AMOUNT" ? "PERCENT" : "AMOUNT")}
                              className={cn("h-8 w-8 shrink-0 rounded border text-[10px] font-bold transition-colors",
                                line.discountType === "PERCENT" ? "bg-primary text-white border-primary" : "bg-muted text-muted-foreground border-border hover:border-primary/50")}>
                              {line.discountType === "PERCENT" ? "%" : "Rp"}
                            </button>
                            {line.discountType === "PERCENT" ? (
                              <Input type="number" min="0" max="100" step="0.1" value={line.discount}
                                onChange={(e) => updateLine(idx, "discount", e.target.value)}
                                className="h-8 text-xs px-2 min-w-0" placeholder="0" />
                            ) : (
                              <CurrencyInput prefix={false} value={line.discount} wrapperClassName="min-w-0 flex-1"
                                onValueChange={(v) => updateLine(idx, "discount", v)}
                                className="h-8 text-xs px-2 min-w-0" placeholder="0" />
                            )}
                          </div>
                          <button type="button" onClick={() => removeLine(idx)}
                            className="flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        {/* ── Bahan baku untuk layanan ini ── */}
                        {(materialLines.length > 0 || isMatOpen) && (
                          <div className="border-t border-dashed border-border/50 bg-muted/5">
                            {/* Header kolom bahan baku */}
                            {materialLines.length > 0 && (
                              <div className="grid grid-cols-[16px_1fr_90px_60px_90px_28px] gap-1.5 bg-muted/20 px-2.5 py-1 text-[9px] font-semibold text-muted-foreground uppercase tracking-wide">
                                <span />
                                <span>Bahan Baku</span><span>Satuan</span><span>Qty</span><span>Harga (HPP)</span><span />
                              </div>
                            )}
                            {/* Bahan baku rows */}
                            {materialLines.map((mat) => {
                              const mIdx  = mat._idx;
                              const mCost = (parseFloat(mat.price) || 0) * (parseFloat(mat.qty) || 0);
                              return (
                                <div key={mIdx} className="grid grid-cols-[16px_1fr_90px_60px_90px_28px] gap-1.5 items-center px-2.5 py-1.5 border-t border-border/30">
                                  <span className="text-[10px] text-muted-foreground/50 text-center">└</span>
                                  <div className="min-w-0">
                                    <p className="text-xs font-medium truncate">{mat.itemName}</p>
                                    <div className="flex items-center gap-1 mt-0.5">
                                      <span className="text-[9px] text-muted-foreground">{mat.itemCode}</span>
                                      {mCost > 0 && <span className="text-[9px] text-muted-foreground/60">HPP {formatCurrency(mCost)}</span>}
                                    </div>
                                  </div>
                                  <select value={mat.unitId} onChange={(e) => updateLine(mIdx, "unitId", e.target.value)}
                                    className="h-8 rounded border border-input bg-background px-1.5 text-xs w-full focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
                                    {mat.itemUnits.length === 0 && <option value="">—</option>}
                                    {mat.itemUnits.map((u) => <option key={u.unit.id} value={u.unit.id}>{u.unit.name}</option>)}
                                  </select>
                                  <Input type="number" min="0.01" step="0.01" value={mat.qty}
                                    onChange={(e) => updateLine(mIdx, "qty", e.target.value)} className="h-8 text-xs px-2" />
                                  <CurrencyInput prefix={false} value={mat.price}
                                    onValueChange={(v) => updateLine(mIdx, "price", v)} className="h-8 text-xs px-2" placeholder="0" />
                                  <button type="button" onClick={() => removeLine(mIdx)}
                                    className="flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors">
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              );
                            })}

                            {/* Footer: total HPP group + tambah bahan baku */}
                            <div className="flex items-center justify-between px-2.5 py-1.5 border-t border-dashed border-border/30">
                              {groupHPP > 0 ? (
                                <span className="text-[9px] text-muted-foreground">HPP: {formatCurrency(groupHPP)}</span>
                              ) : <span />}
                              {isMatOpen ? (
                                <div className="relative flex-1 ml-2">
                                  <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground pointer-events-none" />
                                  <input
                                    type="text"
                                    value={materialSearch}
                                    onChange={handleMaterialSearch}
                                    onBlur={() => {
                                      // Delay close agar klik pada result sempat terjadi
                                      setTimeout(() => {
                                        if (!materialResults.length) closeMaterialSearch();
                                      }, 200);
                                    }}
                                    placeholder="Cari bahan baku…"
                                    autoFocus
                                    className="w-full h-7 pl-6 pr-2 text-xs rounded border border-input bg-background outline-none focus:ring-1 focus:ring-ring"
                                  />
                                  {materialResults.length > 0 && (
                                    <div className="absolute z-30 bottom-full mb-1 left-0 right-0 rounded-md border border-input bg-background shadow-lg max-h-40 overflow-y-auto">
                                      {materialResults.map((r) => (
                                        <button key={r.id} type="button"
                                          onMouseDown={(e) => e.preventDefault()} // cegah blur sebelum click
                                          onClick={() => addMaterialLine(r, line.lineGroup)}
                                          className="w-full px-3 py-2 text-left text-xs hover:bg-muted/50 border-b border-border/40 last:border-0">
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="font-medium truncate">{r.name}</span>
                                            <span className={cn(
                                              "shrink-0 text-[9px] px-1 py-px rounded font-medium",
                                              r.itemType === "SERVICE"
                                                ? "bg-blue-50 text-blue-600 border border-blue-200"
                                                : "bg-amber-50 text-amber-600 border border-amber-200"
                                            )}>
                                              {r.itemType === "SERVICE" ? "Layanan" : "Produk"}
                                            </span>
                                          </div>
                                          <span className="text-[10px] text-muted-foreground">{r.itemCode}</span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (activeMaterialGroupId) closeMaterialSearch();
                                    setActiveMaterialGroupId(line.lineGroup);
                                  }}
                                  className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors"
                                >
                                  <Plus className="h-3 w-3" />
                                  Tambah bahan baku
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Tombol tambah bahan baku (jika section bahan baku belum tampil) */}
                        {materialLines.length === 0 && !isMatOpen && (
                          <div className="border-t border-dashed border-border/30 px-2.5 py-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (activeMaterialGroupId) closeMaterialSearch();
                                setActiveMaterialGroupId(line.lineGroup);
                              }}
                              className="flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors"
                            >
                              <Plus className="h-3 w-3" />
                              Tambah bahan baku
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
            )}

            {/* ── PPN / Notes / Summary — create or edit mode ── */}
            {(!existingInvoiceId || editMode) && (
              <>
                <div className="space-y-1.5">
                  <label className="flex items-center gap-2 cursor-pointer text-sm">
                    <input type="checkbox" checked={taxable}
                      onChange={(e) => { setTaxable(e.target.checked); if (!e.target.checked) setInclusive(false); }}
                      className="rounded" />
                    Kenakan PPN 11%
                  </label>
                  {taxable && (
                    <label className="flex items-center gap-2 cursor-pointer text-sm ml-5">
                      <input type="checkbox" checked={inclusiveTax}
                        onChange={(e) => setInclusive(e.target.checked)} className="rounded" />
                      Harga sudah termasuk PPN (inclusive)
                    </label>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label>Catatan</Label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    placeholder="Catatan tambahan…"
                    className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
                  />
                </div>

                {lines.filter((l) => !l.isMaterial).length > 0 && (
                  <div className="rounded-md border border-border bg-muted/30 p-3 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Estimasi subtotal layanan</span>
                      <span className="font-medium">{formatCurrency(subtotalEst)}</span>
                    </div>
                    {taxable && !inclusiveTax && (
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">PPN 11%</span>
                        <span>{formatCurrency(taxEst)}</span>
                      </div>
                    )}
                    {fixedMembershipDiscountAmt > 0 && (
                      <div className="flex justify-between text-purple-700">
                        <span>Diskon membership</span>
                        <span>- {formatCurrency(fixedMembershipDiscountAmt)}</span>
                      </div>
                    )}
                    {totalDepApplied > 0 && (
                      <div className="flex justify-between text-green-700">
                        <span>Deposit</span>
                        <span>- {formatCurrency(totalDepApplied)}</span>
                      </div>
                    )}
                    <div className="flex justify-between font-semibold border-t border-border pt-1 mt-1">
                      <span>Estimasi sisa bayar</span>
                      <span className={outstandingEst > 0 ? "text-red-600" : "text-green-600"}>
                        {formatCurrency(outstandingEst)}
                      </span>
                    </div>
                    {materialTotalEst > 0 && (
                      <div className="flex justify-between border-t border-dashed border-border pt-1 mt-1 text-muted-foreground text-[10px]">
                        <span>Total HPP bahan baku (internal)</span>
                        <span>{formatCurrency(materialTotalEst)}</span>
                      </div>
                    )}
                    <p className="text-[10px] text-muted-foreground/70">
                      * Harga final dihitung server berdasarkan price list
                    </p>
                  </div>
                )}
              </>
            )}

          </div>

          <DialogFooter className="shrink-0 border-t border-border px-4 py-4 sm:px-6">
            {editMode ? (
              /* Edit mode footer */
              <>
                <Button
                  type="button" variant="outline"
                  onClick={() => {
                    if (startInEditMode) { handleClose(false); return; }
                    editingRef.current = false;
                    setEditMode(false); setLines([]); setError(null);
                  }}
                  disabled={submitting}
                >
                  Batal Edit
                </Button>
                <Button type="submit" disabled={submitting || lines.length === 0}>
                  {submitting
                    ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />Menyimpan…</>
                    : "Simpan Perubahan"}
                </Button>
              </>
            ) : existingInvoiceId ? (
              /* View mode footer */
              <>
                <Button type="button" variant="outline" onClick={() => handleClose(false)}>
                  Tutup
                </Button>
                {existingInvoice && !["PAID", "CANCELLED"].includes(existingInvoice.status as string) && (
                  <Button
                    type="button"
                    onClick={enterEditMode}
                    disabled={loadingEdit}
                  >
                    {loadingEdit
                      ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />Memuat…</>
                      : <><Pencil className="h-4 w-4 mr-2" />Edit Invoice</>}
                  </Button>
                )}
              </>
            ) : (
              /* Create mode footer */
              <>
                <Button type="button" variant="outline" onClick={() => handleClose(false)} disabled={submitting}>
                  Batal
                </Button>
                <Button type="submit" disabled={
                  submitting ||
                  (mode === "booking" ? !selectedAppt : !selectedCustomer) ||
                  lines.filter((l) => !l.isMaterial).length === 0
                }>
                  {submitting ? <><Loader2 className="h-4 w-4 animate-spin mr-2" />Membuat…</> : "Buat Invoice"}
                </Button>
              </>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
