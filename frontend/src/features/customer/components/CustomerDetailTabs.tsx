import { useState, useRef } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { formatDate, formatCurrency, cn, WIB_TZ, toWibDateStr } from "@/lib/utils";
import { isFullAccess } from "@/lib/access";
import {
  CreditCard, Calendar, BadgePercent, FileText, Wallet,
  Clock, CalendarDays, MessageSquare, StickyNote,
  User, Plus, Trash2, NotebookPen, Pencil, X, Check,
  Camera, Loader2, MapPin, Users,
} from "lucide-react";
import type { Customer } from "../types";
import { GENDER_LABEL } from "../syncStatus";
import { customerPermissions } from "../permissions";
import { useMemberships, useCustomerMembership, useAssignMembership, useCancelCustomerMembership } from "@/features/settings/hooks";
import { ASSIGNABLE_MEMBERSHIP_PARAMS } from "@/features/settings/components/membership/membershipForm";
import { useAppointments } from "@/features/appointment/hooks";
import { AppointmentStatusBadge } from "@/features/appointment/components/AppointmentStatusBadge";
import { useInvoices, useDeposits } from "@/features/invoice/hooks";
import { useTreatments } from "@/features/treatment/hooks";
import { useConsultationNotes } from "@/features/consultation/hooks";
import { uploadConsultationNotePhoto } from "@/features/consultation/api";
import { canModifyNote } from "@/features/consultation/permissions";
import { toast } from "@/lib/toast";
import { useAuthStore } from "@/stores/authStore";
import { useCustomerNotes } from "../hooks/useCustomerNotes";
import { useCreateCustomerNote } from "../hooks/useCreateCustomerNote";
import { useUpdateCustomerNote } from "../hooks/useUpdateCustomerNote";
import { useDeleteCustomerNote } from "../hooks/useDeleteCustomerNote";

// Detail pelanggan — 5 tab (keputusan owner 2026-11-24, CRM-007):
//   Ringkasan | Riwayat Treatment | Booking | Catatan | Deposit
// Staff Operasional: tanpa kontak, tanpa angka uang, tanpa tab Deposit (CRM-026).

interface CustomerDetailTabsProps {
  customer: Customer;
}

// Akses lihat untuk peran login
function useCustomerPerm() {
  return customerPermissions(useAuthStore((s) => s.user?.roleCode));
}

/** "1.50" → "1,5" */
const formatQty = (qty: string | number) => Number(qty).toLocaleString("id-ID", { maximumFractionDigits: 2 });

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-2.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="col-span-2 font-medium">{value ?? "—"}</span>
    </div>
  );
}

// ── Summary chips row ─────────────────────────────────────────────────

interface ChipDef {
  label: string;
  value: string | number;
  accent?: string;
}

function SummaryChips({ chips }: { chips: ChipDef[] }) {
  return (
    <div className="mb-3 flex flex-wrap gap-2">
      {chips.map(({ label, value, accent }) => (
        <div
          key={label}
          className={cn(
            "rounded-full border px-3 py-1 text-xs font-medium",
            accent ?? "border-slate-200 bg-slate-50 text-slate-600",
          )}
        >
          <span className="text-muted-foreground mr-1">{label}:</span>
          {value}
        </div>
      ))}
    </div>
  );
}

// ── Status badge maps ─────────────────────────────────────────────────

const INVOICE_BADGE: Record<string, string> = {
  UNPAID:    "bg-yellow-50 text-yellow-700 border-yellow-200",
  PARTIAL:   "bg-orange-50 text-orange-700 border-orange-200",
  PAID:      "bg-emerald-50 text-emerald-700 border-emerald-200",
  CANCELLED: "bg-red-50 text-red-600 border-red-200",
};
const INVOICE_LABEL: Record<string, string> = {
  UNPAID: "Belum Bayar", PARTIAL: "Sebagian", PAID: "Lunas", CANCELLED: "Dibatalkan",
};

const DEPOSIT_BADGE: Record<string, string> = {
  UNPAID:       "bg-yellow-50 text-yellow-700 border-yellow-200",
  PAID:         "bg-emerald-50 text-emerald-700 border-emerald-200",
  PARTIAL_USED: "bg-blue-50 text-blue-700 border-blue-200",
  USED:         "bg-slate-50 text-slate-500 border-slate-200",
};
const DEPOSIT_LABEL: Record<string, string> = {
  UNPAID: "Belum Bayar", PAID: "Tersedia", PARTIAL_USED: "Sebagian", USED: "Habis",
};

const PHOTO_TYPE_LABEL: Record<string, string> = { REFERENCE: "Referensi", HAIR_CURRENT: "Kondisi rambut" };

// ── Empty / loading state ─────────────────────────────────────────────

function EmptyState({ icon, message }: { icon: React.ReactNode; message: string }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-14 text-center">
      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        {icon}
      </div>
      <p className="text-sm text-slate-400">{message}</p>
    </div>
  );
}

function TabSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2, 3].map((i) => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}
    </div>
  );
}

function SectionTitle({ icon, title, count }: { icon: React.ReactNode; title: string; count?: number }) {
  return (
    <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-700">
      <span className="text-muted-foreground">{icon}</span>
      {title}
      {count !== undefined && <span className="text-xs font-normal text-muted-foreground">({count})</span>}
    </div>
  );
}

// ══ 1. Ringkasan ══════════════════════════════════════════════════════
// Data pelanggan yang terisi + baris "Belum diisi", lalu kartu Membership.

function OverviewTab({ customer }: { customer: Customer }) {
  const perm = useCustomerPerm();

  const fields: { label: string; value: React.ReactNode; contact?: boolean }[] = [
    { label: "No. Pelanggan", value: customer.customerNo },
    { label: "No. HP",        value: customer.mobilePhone, contact: true },
    { label: "Email",         value: customer.email, contact: true },
    { label: "Jenis Kelamin", value: customer.gender ? GENDER_LABEL[customer.gender] : null },
    { label: "Tanggal Lahir", value: customer.birthDate ? formatDate(customer.birthDate) : null, contact: true },
    { label: "Alamat",        value: customer.address, contact: true },
    { label: "Kota",          value: customer.city, contact: true },
    { label: "Provinsi",      value: customer.province, contact: true },
    // Kolom Catatan di kartu pelanggan Accurate — terlihat juga oleh Staff Operasional
    { label: "Catatan",       value: customer.notes?.trim() ? <span className="whitespace-pre-wrap">{customer.notes}</span> : null },
  ];
  // Staff Operasional: kolom kontak tidak dikirim server — jangan ditampilkan sebagai "belum diisi"
  const visible = fields.filter((f) => perm.canSeeContact || !f.contact);
  const filled  = visible.filter((f) => f.value);
  const empty   = visible.filter((f) => !f.value).map((f) => f.label);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2 pt-4 px-4">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <User className="h-4 w-4 text-muted-foreground" />
            Data Pelanggan
          </CardTitle>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          <div className="divide-y divide-border">
            {filled.map((f) => <InfoRow key={f.label} label={f.label} value={f.value} />)}
          </div>
          {empty.length > 0 && (
            <p className="mt-2 border-t border-border pt-2.5 text-xs text-muted-foreground">
              Belum diisi: {empty.join(", ")}
            </p>
          )}
        </CardContent>
      </Card>

      <MembershipCard customer={customer} />
    </div>
  );
}

function MembershipCard({ customer }: { customer: Customer }) {
  const perm = useCustomerPerm();
  const [assignOpen, setAssignOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Tanggal mulai untuk member lama — hanya Owner / Super Admin (CRM-014, keputusan owner 2026-12-04)
  const canSetStartDate = isFullAccess(useAuthStore((s) => s.user));

  const { data: membershipData, isLoading } = useCustomerMembership(customer.id);
  // Hanya paket aktif yang bisa ditetapkan / dipakai mengganti (CRM-014, 2026-10-19)
  const { data: assignableData } = useMemberships(ASSIGNABLE_MEMBERSHIP_PARAMS);
  const allMemberships = assignableData?.data ?? [];
  const assignMut = useAssignMembership(customer.id);
  const cancelMut = useCancelCustomerMembership(customer.id);
  // Tetapkan / ganti / batalkan membership hanya SA, Owner, Manager (membership.route) — B6
  const canManage = perm.canManageMembership;

  const active = membershipData?.activeMembership;
  const record = membershipData?.activeRecord;

  const IDR = (v: string | number) =>
    new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(v));

  function apiErr(err: unknown) {
    if (err && typeof err === "object" && "response" in err) {
      const r = (err as { response?: { data?: { message?: string } } }).response;
      if (r?.data?.message) return r.data.message;
    }
    return err instanceof Error ? err.message : "Terjadi kesalahan";
  }

  async function handleAssign() {
    if (!selectedId) return;
    setError(null);
    try {
      await assignMut.mutateAsync({ membershipId: selectedId, startDate: canSetStartDate ? startDate || null : null });
      setAssignOpen(false);
      setSelectedId("");
      setStartDate("");
    } catch (err) { setError(apiErr(err)); }
  }

  // Perkiraan "berlaku s/d" bila tanggal mulai diisi: tanggal mulai + durasi paket
  const selectedPlan = allMemberships.find((m) => m.id === selectedId);
  const previewEnd = (() => {
    if (!selectedPlan || !startDate) return null;
    const [y, m, d] = startDate.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + selectedPlan.durationDays, 5)); // 12:00 WIB, aman dari geser hari
  })();

  async function handleCancel() {
    setError(null);
    try {
      await cancelMut.mutateAsync();
      setCancelOpen(false);
    } catch (err) { setError(apiErr(err)); }
  }

  return (
    <Card>
      <CardHeader className="pb-2 pt-4 px-4">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-muted-foreground" />
          Membership
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-4 space-y-3">
        {isLoading ? (
          <Skeleton className="h-20 w-full rounded-lg" />
        ) : active ? (
          <div className="rounded-lg border border-purple-200 bg-purple-50 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-purple-900">{active.name}</span>
                <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">Aktif</Badge>
              </div>
              {canManage && (
                <Button size="sm" variant="outline" className="text-destructive border-destructive hover:bg-destructive/10" onClick={() => setCancelOpen(true)}>
                  Batalkan
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              {/* Staff Operasional: tanpa harga & nilai diskon paket (CRM-026) */}
              {perm.canSeeFinance && (
                <div>
                  <p className="text-muted-foreground text-xs">Harga</p>
                  <p className="font-medium">{IDR(active.price)}</p>
                </div>
              )}
              <div>
                <p className="text-muted-foreground text-xs">Durasi</p>
                <p className="font-medium">{active.durationDays} hari</p>
              </div>
              {perm.canSeeFinance && (
                <div>
                  <p className="text-muted-foreground text-xs flex items-center gap-1"><BadgePercent className="h-3 w-3" /> Diskon</p>
                  <p className="font-medium">
                    {active.discountType === "PERCENTAGE" ? `${active.discountValue}%` : IDR(active.discountValue)}
                  </p>
                </div>
              )}
              {record && (
                <div>
                  <p className="text-muted-foreground text-xs flex items-center gap-1"><Calendar className="h-3 w-3" /> Berlaku s/d</p>
                  <p className="font-medium">{formatDate(record.endDate)}</p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
            <p className="text-sm text-muted-foreground">Belum memiliki membership aktif</p>
            {canManage && (
              <Button size="sm" className="mt-3" onClick={() => { setSelectedId(""); setStartDate(""); setError(null); setAssignOpen(true); }}>
                Tetapkan Membership
              </Button>
            )}
          </div>
        )}

        {active && canManage && (
          <Button size="sm" variant="outline" onClick={() => { setSelectedId(""); setStartDate(""); setError(null); setAssignOpen(true); }}>
            Ganti Membership
          </Button>
        )}
      </CardContent>

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Tetapkan Membership</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">Pilih paket membership untuk {customer.name}:</p>
            <select
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">-- Pilih Membership --</option>
              {allMemberships.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} — {IDR(m.price)} / {m.durationDays} hari
                </option>
              ))}
            </select>
            {canSetStartDate && (
              <div className="space-y-1">
                <label htmlFor="membership-start" className="text-sm font-medium text-slate-700">
                  Tanggal mulai <span className="font-normal text-muted-foreground">(khusus member lama)</span>
                </label>
                <input
                  id="membership-start"
                  type="date"
                  value={startDate}
                  max={toWibDateStr()}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  Kosongkan untuk mulai hari ini. Isi tanggal beli asli untuk member yang sudah ada sebelum aplikasi dipakai.
                </p>
                {previewEnd && (
                  <p className="text-xs font-medium text-purple-700">Berlaku sampai {formatDate(previewEnd)}</p>
                )}
              </div>
            )}
            {error && <p className="text-sm text-red-600">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignOpen(false)}>Batal</Button>
            <Button onClick={handleAssign} disabled={!selectedId || assignMut.isPending}>
              {assignMut.isPending ? "Menyimpan..." : "Tetapkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Batalkan Membership</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            Yakin ingin membatalkan membership <strong>{active?.name}</strong> untuk {customer.name}?
          </p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>Tidak</Button>
            <Button variant="destructive" onClick={handleCancel} disabled={cancelMut.isPending}>
              {cancelMut.isPending ? "Membatalkan..." : "Ya, Batalkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

// ══ 2. Riwayat Treatment ══════════════════════════════════════════════
// Satu kartu per invoice: tanggal, cabang, treatment + jumlah/satuan, staf yang mengerjakan (Input Pekerjaan),
// total & status bayar (hanya peran keuangan). Bahan baku (biaya internal) tidak ditampilkan.

function RiwayatTreatmentTab({ customerId }: { customerId: string }) {
  const perm = useCustomerPerm();
  const { data, isLoading } = useInvoices({ customerId, limit: 200 });
  const { data: sessionData } = useTreatments({ customerId, limit: 200 });
  const invoices = data?.data ?? [];

  // Nama staf yang mengerjakan per invoice
  const staffByInvoice = new Map<string, string[]>();
  for (const s of sessionData?.data ?? []) {
    if (!s.invoiceId) continue;
    const names = staffByInvoice.get(s.invoiceId) ?? [];
    for (const ti of s.treatmentItems ?? []) {
      for (const ja of ti.jobAssignments ?? []) {
        const name = ja.employee?.name;
        if (name && !names.includes(name)) names.push(name);
      }
    }
    staffByInvoice.set(s.invoiceId, names);
  }

  if (isLoading) return <TabSkeleton />;
  if (invoices.length === 0)
    return <EmptyState icon={<FileText className="h-5 w-5" />} message="Belum ada riwayat treatment." />;

  const unpaid = invoices.filter((i) => i.status === "UNPAID" || i.status === "PARTIAL").length;

  return (
    <div>
      <SummaryChips chips={[
        { label: "Invoice", value: `${invoices.length}x` },
        ...(perm.canSeeFinance && unpaid > 0
          ? [{ label: "Belum lunas", value: unpaid, accent: "border-yellow-200 bg-yellow-50 text-yellow-700" }]
          : []),
      ]} />

      <div className="space-y-2">
        {invoices.map((inv) => {
          const lines      = (inv.items ?? []).filter((i) => !i.isMaterial);
          const staff      = staffByInvoice.get(inv.id) ?? [];
          const cancelled  = inv.status === "CANCELLED";
          const showStatus = perm.canSeeFinance || cancelled;
          const outstanding = Number(inv.outstandingAmount);
          return (
            <div
              key={inv.id}
              className={cn(
                "rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm",
                cancelled && "opacity-60",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">{formatDate(inv.invoiceDate)}</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono">{inv.invoiceNo}</span>
                  {inv.branch?.name && (
                    <>
                      <span className="text-slate-300">·</span>
                      <span>{inv.branch.name}</span>
                    </>
                  )}
                  {showStatus && (
                    <Badge variant="outline" className={cn("text-xs rounded-lg px-2 py-0.5", INVOICE_BADGE[inv.status])}>
                      {INVOICE_LABEL[inv.status] ?? inv.status}
                    </Badge>
                  )}
                </div>
                {perm.canOpenInvoice && (
                  <Link to={`/invoices/${inv.id}`} className="shrink-0 text-xs text-primary hover:underline">
                    Detail
                  </Link>
                )}
              </div>

              {lines.length > 0 ? (
                <ul className="mt-1.5 space-y-0.5">
                  {lines.map((l) => (
                    <li key={l.id} className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-slate-800">{l.item?.name ?? "—"}</span>
                      <span className="shrink-0 text-xs tabular-nums text-slate-500">
                        {formatQty(l.qty)} {l.unit?.name ?? ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1.5 text-xs text-slate-400">Tidak ada item.</p>
              )}

              {staff.length > 0 && (
                <p className="mt-1.5 flex items-center gap-1 text-xs text-slate-500">
                  <Users className="h-3 w-3 shrink-0" />
                  Dikerjakan: {staff.join(", ")}
                </p>
              )}

              {perm.canSeeFinance && (
                <div className="mt-1.5 flex flex-wrap items-center justify-end gap-x-3 border-t border-slate-100 pt-1.5 text-xs">
                  {!cancelled && outstanding > 0 && (
                    <span className="text-orange-600">Sisa {formatCurrency(outstanding)}</span>
                  )}
                  <span className="text-slate-500">
                    Total <span className="font-semibold text-slate-800">{formatCurrency(Number(inv.grandTotal))}</span>
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ══ 3. Booking ════════════════════════════════════════════════════════
// Termasuk staf yang dijadwalkan, alamat home service, dan foto booking (pindahan tab Foto).

interface PhotoView {
  id:        string;
  url:       string;
  type:      string;
  visitDate: string;
}

function BookingTab({ customerId }: { customerId: string }) {
  const { data, isLoading } = useAppointments({ customerId, limit: 200 });
  const [lightbox, setLightbox] = useState<PhotoView | null>(null);
  const appointments = data?.appointments ?? [];

  const upcoming  = appointments.filter(a => ["BOOKED","CONFIRMED","CHECK_IN","IN_PROGRESS"].includes(a.status)).length;
  const completed = appointments.filter(a => a.status === "COMPLETED").length;
  const cancelled = appointments.filter(a => a.status === "CANCELLED").length;
  const noShow    = appointments.filter(a => a.status === "NO_SHOW").length;

  if (isLoading) return <TabSkeleton />;

  return (
    <div>
      <SummaryChips chips={[
        { label: "Mendatang", value: upcoming,  accent: "border-blue-200 bg-blue-50 text-blue-700" },
        { label: "Selesai",   value: completed, accent: "border-emerald-200 bg-emerald-50 text-emerald-700" },
        { label: "Batal",     value: cancelled, accent: "border-red-200 bg-red-50 text-red-700" },
        { label: "Absen",     value: noShow,    accent: "border-slate-200 bg-slate-50 text-slate-500" },
      ]} />

      {appointments.length === 0 ? (
        <EmptyState icon={<CalendarDays className="h-5 w-5" />} message="Belum ada booking." />
      ) : (
        <div className="space-y-2">
          {appointments.map((a) => {
            const staff = [...new Set((a.staffs ?? []).map((s) => s.employee?.name).filter(Boolean))];
            const photos = a.photos ?? [];
            return (
              <div
                key={a.id}
                className="rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs text-slate-400">{a.bookingNo}</span>
                      <AppointmentStatusBadge status={a.status} />
                      {a.type === "HOME_SERVICE" && (
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0 rounded-full border-orange-200 bg-orange-50 text-orange-700">
                          Home Service
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                      <span className="flex items-center gap-1">
                        <CalendarDays className="h-3 w-3" />
                        {formatDate(a.visitDate)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(a.startTime).toLocaleTimeString("id-ID", { timeZone: WIB_TZ, hour: "2-digit", minute: "2-digit" })}
                      </span>
                      {a.branch?.name && <span className="truncate">{a.branch.name}</span>}
                    </div>
                    {a.services.length > 0 && (
                      <p className="mt-1 text-sm text-slate-800">
                        {a.services.map((s) => s.serviceItem.name).join(", ")}
                      </p>
                    )}
                    {staff.length > 0 && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                        <Users className="h-3 w-3 shrink-0" />
                        {staff.join(", ")}
                      </p>
                    )}
                    {a.type === "HOME_SERVICE" && a.homeServiceAddress && (
                      <p className="mt-0.5 flex items-start gap-1 text-xs text-orange-700/90">
                        <MapPin className="mt-0.5 h-3 w-3 shrink-0" />
                        {a.homeServiceAddress}
                      </p>
                    )}
                  </div>
                  <Button variant="ghost" size="sm" className="shrink-0 rounded-lg text-xs" asChild>
                    <Link to={`/appointments/${a.id}`}>Detail</Link>
                  </Button>
                </div>

                {photos.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {photos.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setLightbox({ id: p.id, url: p.url, type: p.type, visitDate: a.visitDate })}
                        className="h-16 w-16 overflow-hidden rounded-lg border border-slate-100 bg-slate-50 hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-primary"
                        title={PHOTO_TYPE_LABEL[p.type] ?? p.type}
                      >
                        <img src={p.url} alt={PHOTO_TYPE_LABEL[p.type] ?? "foto"} className="h-full w-full object-cover" loading="lazy" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={!!lightbox} onOpenChange={(o) => { if (!o) setLightbox(null); }}>
        <DialogContent className="max-w-2xl p-2">
          <DialogHeader className="px-2 pt-2">
            <DialogTitle className="text-sm text-muted-foreground">
              {lightbox ? (PHOTO_TYPE_LABEL[lightbox.type] ?? "Foto") : "Foto"}
              {lightbox?.visitDate ? ` · ${formatDate(lightbox.visitDate)}` : ""}
            </DialogTitle>
          </DialogHeader>
          {lightbox && (
            <img
              src={lightbox.url}
              alt={PHOTO_TYPE_LABEL[lightbox.type] ?? "foto"}
              className="w-full rounded-lg object-contain max-h-[70vh]"
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ══ 4. Catatan ════════════════════════════════════════════════════════
// Catatan Klien (konsultasi + foto before/after) di atas, catatan umum di bawah.

function CatatanTab({ customerId }: { customerId: string }) {
  return (
    <div className="space-y-6">
      <CatatanKlienSection customerId={customerId} />
      <CustomerNotesSection customerId={customerId} />
    </div>
  );
}

function PhotoUploadSlot({
  noteId,
  type,
  url,
  canEdit,
}: {
  noteId:  string;
  type:    "BEFORE" | "AFTER";
  url:     string | null | undefined;
  /** Hanya penulis catatan atau SA/Owner/Manager (canModifyNote) yang boleh upload/ganti foto */
  canEdit: boolean;
}) {
  const qc      = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const label   = type === "BEFORE" ? "Before" : "After";

  const uploadMut = useMutation({
    mutationFn: (file: File) => uploadConsultationNotePhoto(noteId, file, type),
    onSuccess:  () => { void qc.invalidateQueries({ queryKey: ["consultation-notes"] }); },
    onError:    (err: Error) => toast.error(err.message),
  });

  // Mode lihat saja: tampilkan foto (bila ada) tanpa tombol upload/ganti
  if (!canEdit) {
    return (
      <div className="flex-1">
        {url ? (
          <a href={url} target="_blank" rel="noopener noreferrer">
            <img src={url} alt={label} className="w-full h-28 object-cover rounded-lg border border-border" />
          </a>
        ) : (
          <div className="flex w-full h-28 flex-col items-center justify-center rounded-lg border border-dashed border-border text-muted-foreground gap-1">
            <Camera className="h-4 w-4" />
            <span className="text-[11px]">Belum ada foto</span>
          </div>
        )}
        <p className="mt-1 text-center text-[10px] text-muted-foreground">{label}</p>
      </div>
    );
  }

  return (
    <div className="flex-1">
      {url ? (
        <div className="relative group cursor-pointer" onClick={() => inputRef.current?.click()}>
          <img
            src={url}
            alt={label}
            className="w-full h-28 object-cover rounded-lg border border-border"
          />
          {/* Overlay tombol ganti foto */}
          <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity">
            <Camera className="h-5 w-5 text-white" />
          </div>
          {uploadMut.isPending && (
            <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/50">
              <Loader2 className="h-5 w-5 text-white animate-spin" />
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploadMut.isPending}
          className="flex w-full h-28 flex-col items-center justify-center rounded-lg border-2 border-dashed border-border hover:bg-muted/50 transition-colors text-muted-foreground gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {uploadMut.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Camera className="h-4 w-4" />
          )}
          <span className="text-[11px]">{uploadMut.isPending ? "Mengupload..." : `Upload ${label}`}</span>
        </button>
      )}
      {/* Input file tersembunyi — capture="environment" buka kamera belakang di mobile */}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) uploadMut.mutate(file);
          // Reset input agar file yang sama bisa diupload ulang
          e.target.value = "";
        }}
      />
      <p className="mt-1 text-center text-[10px] text-muted-foreground">{label}</p>
    </div>
  );
}

function CatatanKlienSection({ customerId }: { customerId: string }) {
  const { data, isLoading } = useConsultationNotes({ customerId, limit: 50 });
  const user  = useAuthStore((s) => s.user);
  const notes = data?.data ?? [];

  return (
    <section>
      <SectionTitle icon={<MessageSquare className="h-4 w-4" />} title="Catatan Klien" count={isLoading ? undefined : notes.length} />
      {isLoading ? (
        <TabSkeleton />
      ) : notes.length === 0 ? (
        <EmptyState icon={<MessageSquare className="h-5 w-5" />} message="Belum ada catatan klien." />
      ) : (
        <div className="space-y-3">
          {notes.map((note) => (
            <Card key={note.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                      <span>{formatDate(note.filledAt)}</span>
                      {note.invoice?.invoiceNo && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono">{note.invoice.invoiceNo}</span>
                        </>
                      )}
                      {note.filledByEmployee && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span>Diisi: {note.filledByEmployee.name}</span>
                        </>
                      )}
                    </div>

                    {note.interestingNote && (
                      <p className="mt-2 line-clamp-3 border-l-2 border-primary/40 pl-3 text-sm italic text-slate-600">
                        "{note.interestingNote}"
                      </p>
                    )}

                    {/* ── Foto Before/After ── */}
                    <div className="mt-3 flex gap-2">
                      <PhotoUploadSlot noteId={note.id} type="BEFORE" url={note.beforePhotoUrl} canEdit={canModifyNote(user, note)} />
                      <PhotoUploadSlot noteId={note.id} type="AFTER"  url={note.afterPhotoUrl}  canEdit={canModifyNote(user, note)} />
                    </div>
                  </div>
                  <Link
                    to={`/consultation-notes/${note.id}/edit`}
                    className="shrink-0 text-xs text-primary hover:underline"
                  >
                    Lihat
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}

const NOTE_MAX_LENGTH = 500;

// Roles yang boleh edit & hapus (sama dengan backend CRM-008)
const CAN_MANAGE_NOTE_ROLES = ["SUPER_ADMIN", "OWNER", "MANAGER"];

function CustomerNotesSection({ customerId }: { customerId: string }) {
  const user      = useAuthStore((s) => s.user);
  const canManage = CAN_MANAGE_NOTE_ROLES.includes(user?.roleCode ?? "");
  // Tambah catatan: peran tulis pelanggan (Finance & Staff Operasional hanya lihat) — B6
  const canAdd    = customerPermissions(user?.roleCode).canAddNote;

  const { data: notes = [], isLoading } = useCustomerNotes(customerId);
  const createMut = useCreateCustomerNote(customerId);
  const updateMut = useUpdateCustomerNote(customerId);
  const deleteMut = useDeleteCustomerNote(customerId);

  const [newNote, setNewNote]           = useState("");
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  // Edit state: noteId yang sedang diedit + teks sementara
  const [editingId, setEditingId]       = useState<string | null>(null);
  const [editText, setEditText]         = useState("");

  function startEdit(n: { id: string; note: string }) {
    setEditingId(n.id);
    setEditText(n.note);
  }

  function cancelEdit() {
    setEditingId(null);
    setEditText("");
  }

  async function handleCreate() {
    if (!newNote.trim()) return;
    await createMut.mutateAsync(newNote.trim());
    setNewNote("");
  }

  async function handleUpdate() {
    if (!editingId || !editText.trim()) return;
    await updateMut.mutateAsync({ noteId: editingId, note: editText.trim() });
    cancelEdit();
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    await deleteMut.mutateAsync(deleteTarget);
    setDeleteTarget(null);
  }

  return (
    <section className="space-y-3">
      <SectionTitle icon={<StickyNote className="h-4 w-4" />} title="Catatan Umum" count={isLoading ? undefined : notes.length} />

      {/* ── Add new note ─────────────────────────────────────── */}
      {canAdd && (
        <Card>
          <CardContent className="p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-300">
              <NotebookPen className="h-4 w-4 text-muted-foreground" />
              Tambah Catatan
            </div>
            <div className="relative">
              <textarea
                placeholder="Tulis catatan tentang customer ini... (maks. 500 karakter)"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value.slice(0, NOTE_MAX_LENGTH))}
                rows={3}
                maxLength={NOTE_MAX_LENGTH}
                className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 resize-none"
              />
              <span className="absolute bottom-2 right-2 text-[10px] text-muted-foreground select-none">
                {newNote.length}/{NOTE_MAX_LENGTH}
              </span>
            </div>
            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={handleCreate}
                disabled={!newNote.trim() || createMut.isPending}
              >
                <Plus className="mr-1.5 h-3.5 w-3.5" />
                {createMut.isPending ? "Menyimpan..." : "Simpan"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Notes list ───────────────────────────────────────── */}
      {isLoading ? (
        <TabSkeleton />
      ) : notes.length === 0 ? (
        <EmptyState icon={<StickyNote className="h-5 w-5" />} message="Belum ada catatan umum." />
      ) : (
        <div className="space-y-2">
          {notes.map((n) => (
            <Card key={n.id}>
              <CardContent className="p-4">
                {editingId === n.id ? (
                  /* ── Edit mode ── */
                  <div className="space-y-2">
                    <div className="relative">
                      <textarea
                        value={editText}
                        onChange={(e) => setEditText(e.target.value.slice(0, NOTE_MAX_LENGTH))}
                        rows={3}
                        maxLength={NOTE_MAX_LENGTH}
                        autoFocus
                        className="flex w-full rounded-md border border-ring bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 resize-none"
                      />
                      <span className="absolute bottom-2 right-2 text-[10px] text-muted-foreground select-none">
                        {editText.length}/{NOTE_MAX_LENGTH}
                      </span>
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={cancelEdit}
                        disabled={updateMut.isPending}
                      >
                        <X className="mr-1 h-3.5 w-3.5" /> Batal
                      </Button>
                      <Button
                        size="sm"
                        onClick={handleUpdate}
                        disabled={!editText.trim() || updateMut.isPending}
                      >
                        <Check className="mr-1 h-3.5 w-3.5" />
                        {updateMut.isPending ? "Menyimpan..." : "Simpan"}
                      </Button>
                    </div>
                  </div>
                ) : (
                  /* ── View mode ── */
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm text-slate-800 whitespace-pre-wrap dark:text-slate-200">
                        {n.note}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                        <span>{formatDate(n.createdAt)}</span>
                        {n.createdBy && (
                          <>
                            <span className="text-slate-300">·</span>
                            <span>{n.createdBy}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Edit & Delete — hanya tampil untuk MANAGER+ (CRM-008) */}
                    {canManage && (
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-400 hover:text-foreground"
                          onClick={() => startEdit(n)}
                          disabled={deleteMut.isPending}
                          title="Edit catatan"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-slate-400 hover:text-destructive"
                          onClick={() => setDeleteTarget(n.id)}
                          disabled={deleteMut.isPending && deleteTarget === n.id}
                          title="Hapus catatan"
                        >
                          {deleteMut.isPending && deleteTarget === n.id ? (
                            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* ── Delete confirmation dialog ────────────────────────── */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Hapus Catatan</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            Yakin ingin menghapus catatan ini? Tindakan ini tidak dapat dibatalkan.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Batal</Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleteMut.isPending}
            >
              {deleteMut.isPending ? "Menghapus..." : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

// ══ 5. Deposit (hanya peran keuangan) ═════════════════════════════════

function DepositsTab({ customerId }: { customerId: string }) {
  const { data, isLoading } = useDeposits({ customerId, limit: 200 });
  const deposits = data?.data ?? [];

  const balance    = deposits.filter(d => d.status === "PAID" || d.status === "PARTIAL_USED").reduce((s, d) => s + Number(d.remainingAmount), 0);
  const totalTopup = deposits.filter(d => d.status !== "UNPAID").reduce((s, d) => s + Number(d.amount), 0);
  const totalUsed  = deposits.reduce((s, d) => s + Number(d.usedAmount ?? 0), 0);

  if (isLoading) return <TabSkeleton />;

  return (
    <div>
      <SummaryChips chips={[
        { label: "Saldo",  value: formatCurrency(balance),    accent: "border-sky-200 bg-sky-50 text-sky-700" },
        { label: "Topup",  value: formatCurrency(totalTopup) },
        { label: "Terpakai", value: formatCurrency(totalUsed) },
        { label: "Total",  value: `${deposits.length}x` },
      ]} />

      {deposits.length === 0 ? (
        <EmptyState icon={<Wallet className="h-5 w-5" />} message="Belum ada deposit." />
      ) : (
        <div className="space-y-2">
          {deposits.map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-white px-4 py-3 shadow-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-slate-800">{formatCurrency(Number(d.amount))}</span>
                  <Badge variant="outline" className={cn("text-xs rounded-lg px-2 py-0.5", DEPOSIT_BADGE[d.status])}>
                    {DEPOSIT_LABEL[d.status] ?? d.status}
                  </Badge>
                </div>
                <div className="mt-0.5 flex gap-3 text-xs text-slate-400">
                  <span>Sisa: {formatCurrency(Number(d.remainingAmount))}</span>
                  {d.notes && <span className="truncate">{d.notes}</span>}
                </div>
              </div>
              <span className="shrink-0 text-xs text-slate-400">{formatDate(d.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main tabs component ───────────────────────────────────────────────

export function CustomerDetailTabs({ customer }: CustomerDetailTabsProps) {
  const perm = useCustomerPerm();
  return (
    <Tabs defaultValue="overview">
      {/* Horizontal scroll wrapper for mobile */}
      <div className="overflow-x-auto pb-1 -mx-1 px-1">
        <TabsList className="inline-flex min-w-max">
          <TabsTrigger value="overview">Ringkasan</TabsTrigger>
          <TabsTrigger value="history">Riwayat Treatment</TabsTrigger>
          <TabsTrigger value="appointments">Booking</TabsTrigger>
          <TabsTrigger value="notes">Catatan</TabsTrigger>
          {perm.canSeeFinance && <TabsTrigger value="deposits">Deposit</TabsTrigger>}
        </TabsList>
      </div>

      <div className="mt-4">
        <TabsContent value="overview">
          <OverviewTab customer={customer} />
        </TabsContent>

        <TabsContent value="history">
          <RiwayatTreatmentTab customerId={customer.id} />
        </TabsContent>

        <TabsContent value="appointments">
          <BookingTab customerId={customer.id} />
        </TabsContent>

        <TabsContent value="notes">
          <CatatanTab customerId={customer.id} />
        </TabsContent>

        {perm.canSeeFinance && (
          <TabsContent value="deposits">
            <DepositsTab customerId={customer.id} />
          </TabsContent>
        )}
      </div>
    </Tabs>
  );
}
