import { useState } from "react";
import {
  ChevronLeft, Plus, RefreshCw, CheckCircle2, Send, Banknote,
  AlertCircle, Clock, Trash2, XCircle, RotateCcw, PencilLine,
} from "lucide-react";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button }        from "@/components/ui/button";
import { Badge }         from "@/components/ui/badge";
import { Input }         from "@/components/ui/input";
import { Label }         from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useAuthStore }  from "@/stores/authStore";
import { useEmployees }  from "@/features/settings/hooks";
import { useAllBranches } from "@/features/settings/hooks";
import {
  usePayrolls, usePayroll, useGeneratePayroll,
  useRecalculatePayroll, useSubmitPayroll, useApprovePayroll, useMarkPayrollAsPaid,
  useDeletePayroll, useBulkGeneratePayroll, usePayrollPeriodPreview,
  useRevertPayrollToDraft, useRetryPayrollSync,
  useAddPayrollItem, useUpdatePayrollItem, useDeletePayrollItem,
  useSetPayrollOverride, useRemovePayrollOverride,
} from "../hooks";
import { payrollMonthLabel, payrollRangeLabel, payrollDayLabel, parsePayDay, payrollListMonth } from "../period";
import { toast } from "@/lib/toast";
import { filterInputCls } from "@/lib/ui-utils";
import { EmptyState } from "@/components/common/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import type { Payroll, PayrollStatus, PayrollItem, GeneratePayrollInput, BulkGenerateResult, PayrollPeriodPreview, PayrollOverride, OverrideCategory } from "../types";
import { PTKP_SHORT, fmtTaxPeriod, OVERRIDE_COMPONENTS } from "../types";
import { ManualItemDialog } from "../components/ManualItemDialog";
import { OverrideDialog } from "../components/OverrideDialog";
import { WIB_TZ, toWibDateStr } from "@/lib/utils";

// ── Helpers ───────────────────────────────────────────────────────────────────

const fmtRp = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { timeZone: WIB_TZ, day: "2-digit", month: "short", year: "numeric" });

// Nama gaji = bulan kerja (COM-017)
const fmtPeriod = (start: string) => `Gaji ${payrollMonthLabel(start)}`;

/** Kotak pratinjau periode + peringatan sebelum generate */
function PeriodPreviewBox({ preview, loading, error }: {
  preview?: PayrollPeriodPreview; loading: boolean; error: Error | null;
}) {
  if (loading) return <p className="text-xs text-muted-foreground">Menghitung periode…</p>;
  if (error)   return <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error.message}</p>;
  if (!preview) return null;
  return (
    <div className="space-y-2">
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
        {preview.yearMonth && (
          <p className="font-semibold text-slate-800">Gaji {payrollMonthLabel(preview.periodStart)}</p>
        )}
        <p>Periode kerja {payrollRangeLabel(preview.periodStart, preview.periodEnd)}</p>
        {preview.payDate && (
          <p>Dibayar {payrollDayLabel(preview.payDate)} (tanggal gajian {preview.payDay})</p>
        )}
      </div>
      {preview.conflict && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{preview.conflict}</p>
      )}
      {preview.warnings.map((w) => (
        <p key={w} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">{w}</p>
      ))}
    </div>
  );
}

const STATUS_CONFIG: Record<PayrollStatus, { label: string; badgeCls: string; icon: React.ComponentType<{ className?: string }> }> = {
  DRAFT:            { label: "Draft",             badgeCls: "bg-slate-50 text-slate-600 border-slate-200",       icon: AlertCircle   },
  PENDING_APPROVAL: { label: "Menunggu Approval",  badgeCls: "bg-amber-50 text-amber-700 border-amber-200",      icon: Clock         },
  APPROVED:         { label: "Disetujui",          badgeCls: "bg-blue-50 text-blue-700 border-blue-200",         icon: CheckCircle2  },
  PAID:             { label: "Sudah Dibayar",      badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200", icon: Banknote      },
};

function StatusBadge({ status }: { status: PayrollStatus }) {
  const cfg = STATUS_CONFIG[status];
  return (
    <Badge
      variant="outline"
      className={`rounded-lg border gap-1 text-xs font-medium px-2 py-0.5 ${cfg.badgeCls}`}
    >
      <cfg.icon className="h-3 w-3" />
      {cfg.label}
    </Badge>
  );
}

function AccurateJournalBadge({
  synced, number, failed, errorMessage,
}: { synced: boolean; number?: string | null; failed?: boolean; errorMessage?: string | null }) {
  if (!synced && failed) {
    return (
      <span
        title={errorMessage ?? "Jurnal gagal dikirim ke Accurate"}
        className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/30 dark:text-red-400 dark:border-red-800"
      >
        <XCircle className="h-2.5 w-2.5" />
        Gagal sinkron
      </span>
    );
  }
  if (synced) {
    return (
      <span
        title={number ? `Accurate: ${number}` : "Jurnal Umum sudah tersinkronisasi ke Accurate"}
        className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-400 dark:border-emerald-800"
      >
        <CheckCircle2 className="h-2.5 w-2.5" />
        {number ?? "Jurnal"}
      </span>
    );
  }
  return (
    <span
      title="Menunggu sinkronisasi Jurnal Umum ke Accurate"
      className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800"
    >
      <Clock className="h-2.5 w-2.5" />
      Menunggu sinkron
    </span>
  );
}

const CAN_DELETE: string[] = ["SUPER_ADMIN", "OWNER"];
// Setujui & tandai dibayar: sesuai backend (APPROVERS) — FINANCE hanya generate & submit
const CAN_APPROVE: string[] = ["SUPER_ADMIN", "OWNER"];
// Ajukan, kembalikan ke Draft, coba lagi sinkron: semua yang boleh membuka Penggajian (backend ALL_ADMIN)
const CAN_SUBMIT: string[] = ["SUPER_ADMIN", "OWNER", "FINANCE"];

/** Pesan error API: pesan utama, atau pesan validasi pertama bila pesannya umum */
const apiError = (e: any, fallback: string): string => {
  const d = e?.response?.data;
  if (d?.message && d.message !== "Data tidak valid") return d.message;
  return d?.errors?.[0]?.message ?? d?.message ?? fallback;
};

// filterInputCls imported from @/lib/ui-utils

// ── Generate Dialog ───────────────────────────────────────────────────────────

function GenerateDialog({ open, onClose, onGenerated }: {
  open: boolean; onClose: () => void; onGenerated: (yearMonth: string) => void;
}) {
  const { branchId: sessionBranchId } = useAuthStore();
  const { data: empData }   = useEmployees({ limit: 200, isActive: true });
  const { data: branchData } = useAllBranches();
  const employees = empData?.data ?? [];
  const branches  = branchData ?? [];

  const thisMonth = toWibDateStr().slice(0, 7);

  const [mode,        setMode]      = useState<"month" | "range">("month");
  const [employeeId,  setEmployee]  = useState("");
  const [branchId,    setBranch]    = useState(sessionBranchId ?? "");
  const [yearMonth,   setMonth]     = useState(thisMonth);
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd,   setPeriodEnd]   = useState("");
  const [notes,       setNotes]     = useState("");

  const generateMut = useGeneratePayroll();

  const periodReady = mode === "month" ? !!yearMonth : (!!periodStart && !!periodEnd && periodEnd >= periodStart);
  const previewQuery = usePayrollPeriodPreview(
    mode === "month" ? { employeeId, yearMonth } : { employeeId, periodStart, periodEnd },
    !!employeeId && periodReady,
  );
  const preview = previewQuery.data;

  const isValid = !!employeeId && !!branchId && periodReady && !preview?.conflict;

  const handleSubmit = async () => {
    if (!isValid) { toast.error("Lengkapi semua field"); return; }
    const input: GeneratePayrollInput = mode === "month"
      ? { employeeId, branchId, yearMonth, notes: notes || undefined }
      : { employeeId, branchId, periodStart, periodEnd, notes: notes || undefined };
    try {
      const created = await generateMut.mutateAsync(input);
      toast.success("Payroll berhasil dibuat");
      created.warnings?.forEach((w) => toast.warning(w));
      // Daftar pindah ke bulan payroll yang baru dibuat
      onGenerated(payrollListMonth(created.periodStart));
      onClose();
    } catch (e: any) {
      toast.error(apiError(e, "Gagal generate payroll"));
    }
  };

  const selectCls = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm transition-shadow focus:outline-none focus:ring-2 focus:ring-ring/30";

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-base">Generate Payroll</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-1">
          <div>
            <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Karyawan *</Label>
            <select value={employeeId} onChange={(e) => setEmployee(e.target.value)} className={selectCls}>
              <option value="">Pilih karyawan…</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.role.name})</option>)}
            </select>
          </div>
          <div>
            <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Cabang *</Label>
            <select value={branchId} onChange={(e) => setBranch(e.target.value)} className={selectCls}>
              <option value="">Pilih cabang…</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>

          {/* Period mode toggle */}
          <div>
            <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Mode Periode *</Label>
            <div className="mt-1 flex rounded-xl border border-slate-200 overflow-hidden text-xs font-medium">
              <button
                type="button"
                className={`flex-1 px-3 py-2 transition-colors ${mode === "month" ? "bg-primary text-primary-foreground" : "bg-white text-slate-500 hover:bg-slate-50"}`}
                onClick={() => setMode("month")}
              >
                Per Bulan
              </button>
              <button
                type="button"
                className={`flex-1 px-3 py-2 transition-colors ${mode === "range" ? "bg-primary text-primary-foreground" : "bg-white text-slate-500 hover:bg-slate-50"}`}
                onClick={() => setMode("range")}
              >
                Rentang Tanggal
              </button>
            </div>
          </div>

          {mode === "month" ? (
            <div>
              <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Gaji Bulan *</Label>
              <Input type="month" value={yearMonth} onChange={(e) => setMonth(e.target.value)} className={`mt-1 ${filterInputCls}`} />
              <p className="mt-1 text-xs text-muted-foreground">Bulan kerja; periode mengikuti tanggal gajian karyawan</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Mulai *</Label>
                <Input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} className={`mt-1 ${filterInputCls}`} />
              </div>
              <div>
                <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Selesai *</Label>
                <Input type="date" value={periodEnd} min={periodStart} onChange={(e) => setPeriodEnd(e.target.value)} className={`mt-1 ${filterInputCls}`} />
              </div>
              {periodStart && periodEnd && periodEnd < periodStart && (
                <p className="col-span-2 text-xs text-red-500 -mt-1">Tanggal selesai harus setelah tanggal mulai</p>
              )}
              <p className="col-span-2 text-xs text-muted-foreground">
                Gaji pokok, tunjangan & transport dihitung proporsional: hari dalam rentang ÷ jumlah hari bulan kalender (per bulan bila melewati dua bulan).
              </p>
            </div>
          )}

          {employeeId && periodReady && (
            <PeriodPreviewBox preview={preview} loading={previewQuery.isLoading} error={previewQuery.error as Error | null} />
          )}

          <div>
            <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Catatan</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opsional" className={`mt-1 ${filterInputCls}`} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose} disabled={generateMut.isPending}>Batal</Button>
          <Button size="sm" onClick={handleSubmit} disabled={generateMut.isPending || !isValid}>
            {generateMut.isPending ? "Memproses…" : "Generate"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Bulk Generate Dialog ──────────────────────────────────────────────────────

function BulkGenerateDialog({ open, onClose, onGenerated }: {
  open: boolean; onClose: () => void; onGenerated: (yearMonth: string) => void;
}) {
  const { branchId: sessionBranchId } = useAuthStore();
  const { data: branchData } = useAllBranches();
  const branches = branchData ?? [];

  const thisMonth = toWibDateStr().slice(0, 7);

  const [branchId, setBranch]   = useState(sessionBranchId ?? "");
  const [payDay,   setPayDay]   = useState("");
  const [yearMonth, setMonth]   = useState(thisMonth);
  const [notes,    setNotes]    = useState("");
  const [result,   setResult]   = useState<BulkGenerateResult | null>(null);

  const bulkMut = useBulkGeneratePayroll();
  const { value: bulkPayDay, error: payDayError } = parsePayDay(payDay);
  const bulkPreview = usePayrollPeriodPreview({ payDay: bulkPayDay, yearMonth }, !!bulkPayDay && !!yearMonth);

  const handleSubmit = async () => {
    if (!branchId || !yearMonth) { toast.error("Pilih cabang dan bulan gaji"); return; }
    if (payDayError) { toast.error(payDayError); return; }
    try {
      const res = await bulkMut.mutateAsync({
        branchId,
        yearMonth,
        payDay:  bulkPayDay,
        notes:   notes || undefined,
      });
      setResult(res);
      // Daftar pindah ke bulan gaji yang baru di-generate
      onGenerated(yearMonth);
      toast.success(`${res.summary.created} payroll berhasil dibuat`);
    } catch (e: any) {
      toast.error(apiError(e, "Gagal bulk generate payroll"));
    }
  };

  function handleClose() {
    setResult(null);
    onClose();
  }

  const selectCls = "mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-ring/30";

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-base">Bulk Generate Payroll</DialogTitle>
        </DialogHeader>

        {result ? (
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl border p-3">
                <p className="text-2xl font-bold">{result.summary.total}</p>
                <p className="text-xs text-muted-foreground">Total</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <p className="text-2xl font-bold text-emerald-700">{result.summary.created}</p>
                <p className="text-xs text-emerald-600">Berhasil</p>
              </div>
              <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                <p className="text-2xl font-bold text-red-600">{result.summary.errors}</p>
                <p className="text-xs text-red-500">Gagal</p>
              </div>
            </div>
            {result.results.some((r) => r.warnings?.length) && (
              <div className="max-h-40 overflow-y-auto space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
                {result.results.filter((r) => r.warnings?.length).map((r) => (
                  <p key={r.employeeId}>{r.employeeName}: {r.warnings!.join(" ")}</p>
                ))}
              </div>
            )}
            {result.summary.errors > 0 && (
              <div className="max-h-40 overflow-y-auto space-y-1 rounded-lg border p-2 text-xs">
                {result.results.filter((r) => r.status === "error").map((r) => (
                  <p key={r.employeeId} className="text-red-600">
                    {r.employeeName}: {r.message}
                  </p>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3 py-1">
            <div>
              <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Cabang *</Label>
              <select value={branchId} onChange={(e) => setBranch(e.target.value)} className={selectCls}>
                <option value="">Pilih cabang…</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Gaji Bulan *</Label>
              <Input type="month" value={yearMonth} onChange={(e) => setMonth(e.target.value)} className={`mt-1 ${filterInputCls}`} />
              <p className="mt-1 text-xs text-muted-foreground">Bulan kerja; periode tiap karyawan mengikuti tanggal gajiannya</p>
            </div>
            <div>
              <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Filter Tanggal Gajian (opsional)</Label>
              <Input
                type="number" min={1} max={31} step={1} inputMode="numeric" placeholder="cth: 7 (kosongkan = semua)"
                value={payDay}
                onChange={(e) => setPayDay(e.target.value)}
                aria-invalid={!!payDayError}
                className={`mt-1 ${filterInputCls} ${payDayError ? "border-red-400 focus:ring-red-300" : ""}`}
              />
              {payDayError
                ? <p className="mt-1 text-xs text-red-600">{payDayError}</p>
                : <p className="mt-1 text-xs text-muted-foreground">Isi untuk generate hanya karyawan dengan tanggal gajian tertentu</p>}
            </div>
            {bulkPayDay && (
              <PeriodPreviewBox preview={bulkPreview.data} loading={bulkPreview.isLoading} error={bulkPreview.error as Error | null} />
            )}
            <div>
              <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Catatan</Label>
              <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Opsional" className={`mt-1 ${filterInputCls}`} />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={handleClose}>
            {result ? "Tutup" : "Batal"}
          </Button>
          {!result && (
            <Button size="sm" onClick={handleSubmit} disabled={bulkMut.isPending || !branchId || !yearMonth || !!payDayError}>
              {bulkMut.isPending ? "Memproses…" : "Generate Semua"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Item breakdown table ──────────────────────────────────────────────────────

/** Catatan koreksi Finance di bawah baris komponen (PAY-040) */
function OverrideNote({ override, editable, onOverride, onRevert }: {
  override: PayrollOverride; editable: boolean;
  onOverride?: (category: OverrideCategory) => void;
  onRevert?:   (override: PayrollOverride) => void;
}) {
  return (
    <>
      <p className="text-xs text-amber-700">Otomatis {fmtRp(Number(override.autoAmount))} · {override.reason}</p>
      <p className="text-[11px] text-slate-400">
        Dikoreksi {override.creator?.employee?.name ?? override.creator?.email ?? "—"} · {fmtDate(override.updatedAt ?? override.createdAt)}
      </p>
      {editable && (
        <div className="mt-1 flex gap-3 text-xs">
          <button type="button" className="text-primary hover:underline" onClick={() => onOverride?.(override.category)}>Ubah koreksi</button>
          <button type="button" className="text-red-500 hover:underline" onClick={() => onRevert?.(override)}>Kembalikan ke otomatis</button>
        </div>
      )}
    </>
  );
}

function ItemTable({ items, type, editable = false, onEdit, onDelete, overrides = [], onOverride, onRevert }: {
  items: PayrollItem[]; type: "INCOME" | "DEDUCTION";
  /** Item manual (PAY-038) bisa diubah/dihapus & komponen bisa dikoreksi (PAY-040) saat Draft */
  editable?: boolean;
  onEdit?:   (item: PayrollItem) => void;
  onDelete?: (item: PayrollItem) => void;
  overrides?: PayrollOverride[];
  onOverride?: (category: OverrideCategory) => void;
  onRevert?:   (override: PayrollOverride) => void;
}) {
  const rows = items.filter((i) => i.type === type);
  const overrideOf = (category: string) => overrides.find((o) => o.category === category);
  // Komponen yang dikoreksi menjadi 0 tidak punya baris di slip — tetap ditampilkan agar koreksinya terlihat
  const zeroed = overrides.filter((o) =>
    OVERRIDE_COMPONENTS.some((c) => c.value === o.category && c.type === type) && !rows.some((i) => i.isAuto && i.category === o.category));
  if (rows.length === 0 && zeroed.length === 0) return <p className="text-xs text-slate-400 py-2">Tidak ada item</p>;

  const correctedBadge = <span className="ml-2 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">Dikoreksi</span>;

  return (
    <table className="w-full text-sm">
      <tbody className="divide-y divide-slate-100">
        {rows.map((item) => {
          const override    = item.isAuto ? overrideOf(item.category) : undefined;
          const overridable = item.isAuto && OVERRIDE_COMPONENTS.some((c) => c.value === item.category);
          return (
          <tr key={item.id}>
            <td className="py-2.5 pr-4">
              <p className="font-medium text-slate-800">
                {item.label}
                {!item.isAuto && (
                  <span className="ml-2 rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-700">Manual</span>
                )}
                {override && correctedBadge}
              </p>
              {item.quantity != null && item.rate != null && (
                <p className="text-xs text-slate-400">
                  {item.quantity} × {fmtRp(item.rate)}
                </p>
              )}
              {override && <OverrideNote override={override} editable={editable} onOverride={onOverride} onRevert={onRevert} />}
              {overridable && !override && editable && (
                <button type="button" className="mt-1 text-xs text-primary hover:underline" onClick={() => onOverride?.(item.category as OverrideCategory)}>Koreksi</button>
              )}
              {!item.isAuto && (
                <>
                  {item.notes && <p className="text-xs text-slate-500">{item.notes}</p>}
                  <p className="text-[11px] text-slate-400">
                    Ditambahkan {item.creator?.employee?.name ?? item.creator?.email ?? "—"}
                    {item.createdAt && ` · ${fmtDate(item.createdAt)}`}
                  </p>
                  {editable && (
                    <div className="mt-1 flex gap-3 text-xs">
                      <button type="button" className="text-primary hover:underline" onClick={() => onEdit?.(item)}>Ubah</button>
                      <button type="button" className="text-red-500 hover:underline" onClick={() => onDelete?.(item)}>Hapus</button>
                    </div>
                  )}
                </>
              )}
            </td>
            <td className="py-2.5 text-right tabular-nums font-semibold text-slate-800 align-top">{fmtRp(item.amount)}</td>
          </tr>
          );
        })}
        {zeroed.map((o) => (
          <tr key={`override-${o.category}`}>
            <td className="py-2.5 pr-4">
              <p className="font-medium text-slate-800">
                {OVERRIDE_COMPONENTS.find((c) => c.value === o.category)?.label ?? o.category}
                {correctedBadge}
              </p>
              <OverrideNote override={o} editable={editable} onOverride={onOverride} onRevert={onRevert} />
            </td>
            <td className="py-2.5 text-right tabular-nums font-semibold text-slate-800 align-top">{fmtRp(0)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ── Payroll Detail Panel ──────────────────────────────────────────────────────

function PayrollDetail({ payroll, onBack }: { payroll: Payroll; onBack: () => void }) {
  const { user } = useAuthStore();
  const recalcMut  = useRecalculatePayroll(payroll.id);
  const submitMut  = useSubmitPayroll(payroll.id);
  const approveMut = useApprovePayroll(payroll.id);
  const paidMut    = useMarkPayrollAsPaid(payroll.id);
  const revertMut  = useRevertPayrollToDraft(payroll.id);
  const retryMut   = useRetryPayrollSync(payroll.id);
  const deleteMut  = useDeletePayroll();
  const addItemMut    = useAddPayrollItem(payroll.id);
  const updateItemMut = useUpdatePayrollItem(payroll.id);
  const deleteItemMut = useDeletePayrollItem(payroll.id);
  const setOverrideMut    = useSetPayrollOverride(payroll.id);
  const removeOverrideMut = useRemovePayrollOverride(payroll.id);
  const [deleteOpen, setDeleteOpen] = useState(false);
  // Item manual (PAY-038): undefined = dialog tertutup, null = tambah baru
  const [itemDialog, setItemDialog]     = useState<PayrollItem | null | undefined>(undefined);
  const [deletingItem, setDeletingItem] = useState<PayrollItem | null>(null);
  // Koreksi komponen (PAY-040): undefined = dialog tertutup, null = pilih komponen dari daftar
  const [overrideDialog, setOverrideDialog]   = useState<OverrideCategory | null | undefined>(undefined);
  const [revertingOverride, setRevertingOverride] = useState<PayrollOverride | null>(null);
  const overrides = payroll.overrides ?? [];
  // Konfirmasi tindakan yang tidak bisa dibatalkan
  const [confirm, setConfirm] = useState<"approve" | "paid" | null>(null);

  const canDelete  = user ? CAN_DELETE.includes(user.roleCode) : false;
  const canApprove = user ? CAN_APPROVE.includes(user.roleCode) : false;
  const canSubmit  = user ? CAN_SUBMIT.includes(user.roleCode) : false;
  const isActing = recalcMut.isPending || submitMut.isPending || approveMut.isPending || paidMut.isPending
    || deleteMut.isPending || revertMut.isPending || addItemMut.isPending || updateItemMut.isPending || deleteItemMut.isPending
    || setOverrideMut.isPending || removeOverrideMut.isPending;
  const canEditItems = payroll.status === "DRAFT" && canSubmit;
  const isNegativeNet = Number(payroll.netSalary) < 0;
  // PPh 21 (PAY-037): slip kena pajak tapi status PTKP karyawan kosong → belum bisa disetujui
  const missingPtkp   = !!payroll.taxPeriod && !payroll.taxPtkpStatus;
  const sync = payroll.accurateSync;

  const handle = async (action: () => Promise<unknown>, msg: string) => {
    try { await action(); toast.success(msg); return true; }
    catch (e: any) { toast.error(apiError(e, "Gagal")); return false; }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-start gap-3 flex-wrap">
        <Button variant="ghost" size="icon" className="rounded-lg" onClick={onBack}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-lg font-bold text-slate-800">{payroll.employee.name}</h2>
            <StatusBadge status={payroll.status} />
          </div>
          <p className="text-sm text-slate-400 mt-0.5">
            {payroll.employee.role.name} · {fmtPeriod(payroll.periodStart)} · {payroll.branch.name}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {payroll.status === "DRAFT" && (
            <>
              <Button size="sm" variant="outline" className="rounded-lg" onClick={() => handle(recalcMut.mutateAsync, "Payroll dihitung ulang")} disabled={isActing}>
                <RefreshCw className="h-3 w-3 mr-1" /> Hitung Ulang
              </Button>
              {canEditItems && (
                <>
                  <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setItemDialog(null)} disabled={isActing}>
                    <Plus className="h-3 w-3 mr-1" /> Tambah Item
                  </Button>
                  <Button size="sm" variant="outline" className="rounded-lg" onClick={() => setOverrideDialog(null)} disabled={isActing}>
                    <PencilLine className="h-3 w-3 mr-1" /> Koreksi Komponen
                  </Button>
                </>
              )}
              <Button size="sm" className="rounded-lg" onClick={() => handle(submitMut.mutateAsync, "Dikirim untuk approval")} disabled={isActing}>
                <Send className="h-3 w-3 mr-1" /> Submit Approval
              </Button>
            </>
          )}
          {canDelete && (payroll.status === "DRAFT" || payroll.status === "PENDING_APPROVAL") && (
            <Button size="sm" variant="destructive" className="rounded-lg" onClick={() => setDeleteOpen(true)} disabled={isActing}>
              <Trash2 className="h-3 w-3 mr-1" /> Hapus
            </Button>
          )}
          {payroll.status === "PENDING_APPROVAL" && canSubmit && (
            <Button
              size="sm" variant="outline" className="rounded-lg"
              onClick={() => handle(revertMut.mutateAsync, "Payroll dikembalikan ke Draft — bisa dihitung ulang")}
              disabled={isActing}
            >
              <RotateCcw className="h-3 w-3 mr-1" /> Kembalikan ke Draft
            </Button>
          )}
          {payroll.status === "PENDING_APPROVAL" && canApprove && (
            <Button
              size="sm"
              className="rounded-lg"
              onClick={() => setConfirm("approve")}
              disabled={isActing || isNegativeNet || missingPtkp}
              title={isNegativeNet
                ? "Gaji bersih minus — klik Kembalikan ke Draft lalu Hitung Ulang"
                : missingPtkp ? "Status PTKP karyawan belum diisi — PPh 21 belum dihitung" : undefined}
            >
              <CheckCircle2 className="h-3 w-3 mr-1" /> Setujui
            </Button>
          )}
          {payroll.status === "APPROVED" && canApprove && (
            <Button size="sm" className="rounded-lg" onClick={() => setConfirm("paid")} disabled={isActing}>
              <Banknote className="h-3 w-3 mr-1" /> Tandai Dibayar
            </Button>
          )}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Pendapatan Kotor", value: fmtRp(payroll.grossIncome),    color: "text-emerald-600" },
          { label: "Total Potongan",   value: fmtRp(payroll.totalDeductions), color: "text-red-500"     },
          { label: "Gaji Bersih",      value: fmtRp(payroll.netSalary),       color: "text-primary"     },
        ].map(({ label, value, color }) => (
          <Card key={label} className="rounded-2xl border-slate-100/80 bg-white shadow-sm">
            <CardContent className="p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">{label}</p>
              <p className={`mt-1.5 text-lg font-bold tabular-nums ${color}`}>{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Items */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="rounded-2xl border-slate-100/80 bg-white shadow-sm">
          <CardContent className="p-4">
            <h4 className="text-sm font-semibold mb-3 text-emerald-700">Pendapatan</h4>
            <ItemTable items={payroll.items} type="INCOME" editable={canEditItems} onEdit={setItemDialog} onDelete={setDeletingItem}
              overrides={overrides} onOverride={setOverrideDialog} onRevert={setRevertingOverride} />
            <div className="mt-3 pt-3 border-t border-slate-100 flex justify-between font-semibold text-sm">
              <span className="text-slate-600">Total</span>
              <span className="tabular-nums text-emerald-600">{fmtRp(payroll.grossIncome)}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-slate-100/80 bg-white shadow-sm">
          <CardContent className="p-4">
            <h4 className="text-sm font-semibold mb-3 text-red-600">Potongan</h4>
            <ItemTable items={payroll.items} type="DEDUCTION" editable={canEditItems} onEdit={setItemDialog} onDelete={setDeletingItem}
              overrides={overrides} onOverride={setOverrideDialog} onRevert={setRevertingOverride} />
            <div className="mt-3 pt-3 border-t border-slate-100 flex justify-between font-semibold text-sm">
              <span className="text-slate-600">Total</span>
              <span className="tabular-nums text-red-500">{fmtRp(payroll.totalDeductions)}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {isNegativeNet && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="font-semibold">Gaji bersih minus.</span> Potongan lebih besar dari pendapatan.
          {payroll.status === "PENDING_APPROVAL"
            ? " Periksa absen dan potongan karyawan ini, klik Kembalikan ke Draft lalu Hitung Ulang."
            : " Periksa absen dan potongan karyawan ini, lalu klik Hitung Ulang."}
          {" "}Payroll ini belum bisa disetujui.
        </div>
      )}

      {missingPtkp && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="font-semibold">Status PTKP karyawan belum diisi.</span> PPh 21 masa {fmtTaxPeriod(payroll.taxPeriod!)} belum dihitung.
          {" "}Lengkapi Status PTKP di data karyawan, lalu
          {payroll.status === "PENDING_APPROVAL" ? " Kembalikan ke Draft dan Hitung Ulang." : " Hitung Ulang."}
          {" "}Payroll ini belum bisa disetujui.
        </div>
      )}

      {/* Pembayaran terpisah di luar aplikasi pada masa yang sama (PAY-041, mis. THR) */}
      {(payroll.priorIncomesSameMasa?.length ?? 0) > 0 && payroll.taxPeriod && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="font-semibold">Masa {fmtTaxPeriod(payroll.taxPeriod)} juga punya Gaji Sebelum Aplikasi</span>
          {" "}(dibayar di luar aplikasi):
          <ul className="mt-1 list-disc pl-5 text-xs">
            {payroll.priorIncomesSameMasa!.map((r) => (
              <li key={r.id}>
                Bruto {fmtRp(r.gross)} · PPh 21 dipotong {fmtRp(r.pph21Withheld)}{r.notes ? ` · ${r.notes}` : ""}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs">
            PPh 21 slip ini dihitung dari total keduanya (tarif TER dari total bruto masa itu, dikurangi PPh yang sudah dipotong di luar aplikasi).
            Pastikan isinya hanya pembayaran terpisah (mis. THR), bukan gaji yang sama.
            {payroll.status === "DRAFT" && " Bila data itu baru diisi / diubah, klik Hitung Ulang."}
          </p>
        </div>
      )}

      {/* PPh 21 (PAY-037) */}
      {payroll.taxPeriod && payroll.taxPtkpStatus && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 flex flex-wrap gap-x-6 gap-y-1">
          <span>Masa pajak: <strong className="text-slate-800">{fmtTaxPeriod(payroll.taxPeriod)}</strong></span>
          <span>Status PTKP: <strong className="text-slate-800">{PTKP_SHORT[payroll.taxPtkpStatus] ?? payroll.taxPtkpStatus}</strong></span>
          <span>Bruto pajak: <strong className="text-slate-800 tabular-nums">{fmtRp(Number(payroll.taxGross ?? 0))}</strong></span>
          <span>
            Metode: <strong className="text-slate-800">
              {payroll.taxMethod === "ANNUAL" ? "Hitung ulang tahunan" : `TER ${String(Number(payroll.taxTerRate ?? 0)).replace(".", ",")}%`}
            </strong>
          </span>
          <span>PPh 21: <strong className="text-slate-800 tabular-nums">{fmtRp(Number(payroll.pph21 ?? 0))}</strong></span>
        </div>
      )}

      {/* Net */}
      <Card className="rounded-2xl border-primary/20 bg-primary/5">
        <CardContent className="p-4 flex justify-between items-center">
          <span className="font-bold text-sm text-slate-700">Gaji Bersih yang Diterima</span>
          <span className="text-xl font-bold tabular-nums text-primary">{fmtRp(payroll.netSalary)}</span>
        </CardContent>
      </Card>

      {/* Commission breakdown */}
      {payroll.commissionBreakdown && payroll.commissionBreakdown.length > 0 && (
        <Card className="rounded-2xl border-slate-100/80 bg-white shadow-sm">
          <CardContent className="p-4">
            <h4 className="text-sm font-semibold mb-3 text-blue-700">Detail Komisi</h4>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-xs text-slate-400">
                  <th className="text-left pb-2 font-medium">Treatment</th>
                  <th className="text-right pb-2 font-medium">Tanggal</th>
                  <th className="text-right pb-2 font-medium">Komisi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payroll.commissionBreakdown.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 pr-4 text-slate-700">{c.treatmentName}</td>
                    <td className="py-2 pr-4 text-right text-slate-400 text-xs">
                      {fmtDate(c.approvedAt)}
                    </td>
                    <td className="py-2 text-right tabular-nums font-medium text-blue-700">
                      {fmtRp(c.commissionAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Accurate Online Sync — Jurnal Umum (PAID only) */}
      {payroll.status === "PAID" && (
        <Card className="rounded-2xl border-slate-100/80 bg-white shadow-sm">
          <CardContent className="p-4">
            <h4 className="text-sm font-semibold mb-3 text-slate-600">Sinkronisasi Accurate Online</h4>
            {payroll.accurateJournalId ? (
              <div className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-green-500 mt-0.5 shrink-0" />
                <div className="space-y-2 flex-1">
                  <p className="text-sm font-medium text-green-700">Tersinkronisasi sebagai Jurnal Umum</p>
                  <div className="grid grid-cols-2 gap-4">
                    {payroll.accurateJournalNumber && (
                      <div>
                        <p className="text-xs text-slate-400 mb-0.5">No. Jurnal Accurate</p>
                        <p className="text-sm font-medium font-mono">{payroll.accurateJournalNumber}</p>
                      </div>
                    )}
                    {payroll.lastSyncAt && (
                      <div>
                        <p className="text-xs text-slate-400 mb-0.5">Terakhir Sync</p>
                        <p className="text-sm font-medium">{fmtDate(payroll.lastSyncAt)}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : sync?.status === "FAILED" ? (
              <div className="flex items-start gap-3">
                <XCircle className="h-5 w-5 text-red-500 mt-0.5 shrink-0" />
                <div className="flex-1 space-y-2">
                  <p className="text-sm font-medium text-red-700">Gagal sinkron</p>
                  {sync.errorMessage && (
                    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 break-words">{sync.errorMessage}</p>
                  )}
                  {canSubmit && (
                    <Button
                      size="sm" variant="outline" className="rounded-lg"
                      onClick={() => handle(retryMut.mutateAsync, "Sinkronisasi dijadwalkan ulang")}
                      disabled={retryMut.isPending}
                    >
                      <RefreshCw className={`h-3 w-3 mr-1 ${retryMut.isPending ? "animate-spin" : ""}`} /> Coba lagi
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <Clock className="h-5 w-5 text-amber-500 shrink-0" />
                <div>
                  <p className="text-sm font-medium text-amber-600">Menunggu sinkronisasi</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Jurnal penggajian akan otomatis dikirim ke Accurate Online melalui antrian sync.
                  </p>
                  {sync?.errorMessage && (
                    <p className="mt-2 text-xs text-amber-700 break-words">
                      Percobaan terakhir gagal (akan dicoba lagi otomatis): {sync.errorMessage}
                    </p>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Item gaji manual (PAY-038) */}
      {itemDialog !== undefined && (
        <ManualItemDialog
          key={itemDialog?.id ?? "new"}
          open
          item={itemDialog}
          isPending={addItemMut.isPending || updateItemMut.isPending}
          onClose={() => setItemDialog(undefined)}
          onSubmit={(input) => itemDialog
            ? handle(() => updateItemMut.mutateAsync({ itemId: itemDialog.id, input }), "Item diperbarui, payroll dihitung ulang")
            : handle(() => addItemMut.mutateAsync(input), "Item ditambahkan, payroll dihitung ulang")}
        />
      )}
      {/* Koreksi komponen otomatis (PAY-040) */}
      {overrideDialog !== undefined && (
        <OverrideDialog
          key={overrideDialog ?? "pick"}
          open
          category={overrideDialog}
          items={payroll.items}
          overrides={overrides}
          isPending={setOverrideMut.isPending}
          onClose={() => setOverrideDialog(undefined)}
          onSubmit={(category, input) =>
            handle(() => setOverrideMut.mutateAsync({ category, input }), "Koreksi disimpan, payroll dihitung ulang")}
        />
      )}
      <Dialog open={!!revertingOverride} onOpenChange={(v) => { if (!v) setRevertingOverride(null); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-xl sm:rounded-lg">
          <DialogHeader>
            <DialogTitle>Kembalikan ke Otomatis</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            Hapus koreksi <strong>{OVERRIDE_COMPONENTS.find((c) => c.value === revertingOverride?.category)?.label}</strong>
            {revertingOverride && ` (${fmtRp(Number(revertingOverride.amount))})`}? Angkanya kembali dihitung dari absensi
            dan payroll dihitung ulang.
          </p>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRevertingOverride(null)} disabled={removeOverrideMut.isPending}>Batal</Button>
            <Button variant="destructive" size="sm" disabled={removeOverrideMut.isPending}
              onClick={async () => {
                if (!revertingOverride) return;
                const ok = await handle(() => removeOverrideMut.mutateAsync(revertingOverride.category), "Dikembalikan ke otomatis, payroll dihitung ulang");
                if (ok) setRevertingOverride(null);
              }}>
              {removeOverrideMut.isPending ? "Memproses…" : "Kembalikan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!deletingItem} onOpenChange={(v) => { if (!v) setDeletingItem(null); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-xl sm:rounded-lg">
          <DialogHeader>
            <DialogTitle>Hapus Item Manual</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            Hapus <strong>{deletingItem?.label}</strong> {deletingItem && fmtRp(deletingItem.amount)}
            {deletingItem?.notes ? ` (${deletingItem.notes})` : ""}? Payroll akan dihitung ulang.
          </p>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDeletingItem(null)} disabled={deleteItemMut.isPending}>Batal</Button>
            <Button variant="destructive" size="sm" disabled={deleteItemMut.isPending}
              onClick={async () => {
                if (!deletingItem) return;
                const ok = await handle(() => deleteItemMut.mutateAsync(deletingItem.id), "Item dihapus, payroll dihitung ulang");
                if (ok) setDeletingItem(null);
              }}>
              {deleteItemMut.isPending ? "Menghapus…" : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Konfirmasi Setujui / Tandai Dibayar (tidak bisa dibatalkan) */}
      <Dialog open={!!confirm} onOpenChange={(v) => { if (!v) setConfirm(null); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-xl sm:rounded-lg">
          <DialogHeader>
            <DialogTitle>{confirm === "paid" ? "Tandai Dibayar" : "Setujui Payroll"}</DialogTitle>
          </DialogHeader>
          <div className="py-2 space-y-2 text-sm text-muted-foreground">
            <p>
              {confirm === "paid" ? "Tandai payroll " : "Setujui payroll "}
              <span className="font-medium text-foreground">{payroll.employee.name}</span>{" "}
              <span className="font-medium text-foreground">{fmtPeriod(payroll.periodStart)}</span> dengan gaji bersih{" "}
              <span className="font-medium text-foreground">{fmtRp(payroll.netSalary)}</span>?
            </p>
            <p className="text-xs">
              {confirm === "paid"
                ? "Komisi di slip ini ditandai dibayar, cicilan kasbon dipotong, dan jurnal dikirim ke Accurate. Tindakan ini tidak dapat dibatalkan."
                : "Payroll yang disetujui terkunci dan tidak bisa diubah atau dihitung ulang. Tindakan ini tidak dapat dibatalkan."}
            </p>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setConfirm(null)} className="flex-1 sm:flex-none">Batal</Button>
            <Button
              disabled={isActing}
              className="flex-1 sm:flex-none"
              onClick={async () => {
                const ok = confirm === "paid"
                  ? await handle(paidMut.mutateAsync, "Payroll ditandai dibayar")
                  : await handle(approveMut.mutateAsync, "Payroll disetujui");
                if (ok) setConfirm(null);
              }}
            >
              {isActing ? "Memproses…" : confirm === "paid" ? "Ya, Tandai Dibayar" : "Ya, Setujui"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm dialog */}
      <Dialog open={deleteOpen} onOpenChange={(v) => { if (!v) setDeleteOpen(false); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-xl sm:rounded-lg">
          <DialogHeader><DialogTitle>Hapus Payroll</DialogTitle></DialogHeader>
          <div className="py-2 space-y-2 text-sm text-muted-foreground">
            <p>Yakin ingin menghapus payroll <span className="font-medium text-foreground">{payroll.employee.name}</span> periode <span className="font-medium text-foreground">{fmtPeriod(payroll.periodStart)}</span>?</p>
            <p className="text-xs text-muted-foreground">Tindakan ini tidak dapat dibatalkan.</p>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteOpen(false)} className="flex-1 sm:flex-none">Batal</Button>
            <Button
              variant="destructive"
              disabled={deleteMut.isPending}
              className="flex-1 sm:flex-none"
              onClick={async () => {
                try {
                  await deleteMut.mutateAsync(payroll.id);
                  toast.success("Payroll dihapus");
                  setDeleteOpen(false);
                  onBack();
                } catch (e: any) {
                  toast.error(e?.response?.data?.message ?? "Gagal menghapus payroll");
                }
              }}
            >
              {deleteMut.isPending ? "Menghapus…" : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {payroll.approvedAt && (
        <p className="text-xs text-slate-400">
          Disetujui: {fmtDate(payroll.approvedAt)}
          {payroll.paidAt && ` · Dibayar: ${fmtDate(payroll.paidAt)}`}
        </p>
      )}
      {payroll.notes && <p className="text-xs text-slate-400 italic">Catatan: {payroll.notes}</p>}
    </div>
  );
}

// ── Payroll List ──────────────────────────────────────────────────────────────

const currentMonth = () => {
  return toWibDateStr().slice(0, 7); // "YYYY-MM" WIB
};

export function PayrollPage() {
  const { branchId, user } = useAuthStore();
  const [genOpen,     setGenOpen]       = useState(false);
  const [bulkOpen,    setBulkOpen]      = useState(false);
  const [selectedPayroll, setSelected]  = useState<Payroll | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Payroll | null>(null);
  const [yearMonth, setYearMonth]       = useState(currentMonth());
  const [statusFilter, setStatus]       = useState<PayrollStatus | "">("");

  const canDelete = user ? CAN_DELETE.includes(user.roleCode) : false;
  const deleteMut = useDeletePayroll();

  const { data, isLoading } = usePayrolls({
    branchId:   branchId ?? undefined,
    yearMonth:  yearMonth || undefined,
    status:     (statusFilter as PayrollStatus) || undefined,
    limit:      100,
  });

  const payrolls = data?.data ?? [];
  // Detail diambil terpisah: memuat koreksi komponen (PAY-040) yang tidak ada di daftar
  const { data: detail } = usePayroll(selectedPayroll?.id ?? "");

  if (selectedPayroll) {
    const latest = (detail?.id === selectedPayroll.id ? detail : undefined)
      ?? payrolls.find((p) => p.id === selectedPayroll.id) ?? selectedPayroll;
    return (
      <PageContainer>
        <PayrollDetail payroll={latest} onBack={() => setSelected(null)} />
      </PageContainer>
    );
  }

  return (
    <PageContainer title="Penggajian" subtitle="Kelola penggajian karyawan per bulan">
      <div className="space-y-5">

        {/* Filter bar */}
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Periode</Label>
            <Input
              type="month"
              value={yearMonth}
              onChange={(e) => setYearMonth(e.target.value)}
              className={`mt-1 w-auto ${filterInputCls}`}
            />
          </div>
          <div>
            <Label className="text-xs font-medium uppercase tracking-wider text-slate-400">Status</Label>
            <select
              value={statusFilter}
              onChange={(e) => setStatus(e.target.value as PayrollStatus | "")}
              className={`mt-1 block w-44 px-3 text-sm ${filterInputCls}`}
            >
              <option value="">Semua Status</option>
              {(Object.keys(STATUS_CONFIG) as PayrollStatus[]).map((s) => (
                <option key={s} value={s}>{STATUS_CONFIG[s].label}</option>
              ))}
            </select>
          </div>
          <div className="ml-auto flex gap-2">
            <Button size="sm" variant="outline" className="rounded-xl gap-1" onClick={() => setBulkOpen(true)}>
              <Plus className="h-3 w-3" /> Bulk Generate
            </Button>
            <Button size="sm" className="rounded-xl gap-1" onClick={() => setGenOpen(true)}>
              <Plus className="h-3 w-3" /> Generate Payroll
            </Button>
          </div>
        </div>

        {/* Payroll list */}
        <div className="space-y-2">
          {isLoading ? (
            <>
              <Skeleton className="h-20 w-full rounded-2xl" />
              <Skeleton className="h-20 w-full rounded-2xl" />
              <Skeleton className="h-20 w-full rounded-2xl" />
            </>
          ) : payrolls.length === 0 ? (
            <EmptyState
              title="Belum ada payroll"
              description="Belum ada payroll untuk periode ini"
              action={
                <Button size="sm" className="rounded-xl gap-1" onClick={() => setGenOpen(true)}>
                  <Plus className="h-3 w-3" /> Generate Payroll
                </Button>
              }
            />
          ) : (
            payrolls.map((p) => (
              <Card
                key={p.id}
                className="rounded-2xl border border-slate-100/80 bg-white shadow-sm cursor-pointer hover:shadow-md hover:border-slate-200 transition-all duration-200"
                onClick={() => setSelected(p)}
              >
                <CardContent className="p-4 flex flex-wrap items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-slate-800 truncate">{p.employee.name}</span>
                      <StatusBadge status={p.status} />
                      {p.status === "PAID" && (
                        <AccurateJournalBadge
                          synced={!!p.accurateJournalId}
                          number={p.accurateJournalNumber}
                          failed={p.accurateSync?.status === "FAILED"}
                          errorMessage={p.accurateSync?.errorMessage}
                        />
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {p.employee.role.name} · {p.branch.name} · {fmtPeriod(p.periodStart)}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-4 text-right text-sm shrink-0">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Pendapatan</p>
                      <p className="font-semibold tabular-nums text-emerald-600">{fmtRp(p.grossIncome)}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Potongan</p>
                      <p className="font-semibold tabular-nums text-red-500">{fmtRp(p.totalDeductions)}</p>
                    </div>
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Bersih</p>
                      <p className={`font-bold tabular-nums ${Number(p.netSalary) < 0 ? "text-red-600" : "text-primary"}`}>{fmtRp(p.netSalary)}</p>
                      {Number(p.netSalary) < 0 && (
                        <p className="text-[10px] font-semibold uppercase text-red-600">Gaji minus</p>
                      )}
                    </div>
                  </div>

                  {canDelete && (p.status === "DRAFT" || p.status === "PENDING_APPROVAL") && (
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setDeleteTarget(p); }}
                      className="inline-flex items-center justify-center rounded-lg p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors shrink-0"
                      title="Hapus payroll"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>

      <GenerateDialog open={genOpen} onClose={() => setGenOpen(false)} onGenerated={setYearMonth} />
      <BulkGenerateDialog open={bulkOpen} onClose={() => setBulkOpen(false)} onGenerated={setYearMonth} />

      {/* Delete confirm dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(v) => { if (!v) setDeleteTarget(null); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-xl sm:rounded-lg">
          <DialogHeader><DialogTitle>Hapus Payroll</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            Yakin ingin menghapus payroll{" "}
            <span className="font-medium text-foreground">{deleteTarget?.employee.name}</span>{" "}
            periode <span className="font-medium text-foreground">{deleteTarget ? fmtPeriod(deleteTarget.periodStart) : ""}</span>?{" "}
            Tindakan ini tidak dapat dibatalkan.
          </p>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)} className="flex-1 sm:flex-none">Batal</Button>
            <Button
              variant="destructive"
              disabled={deleteMut.isPending}
              className="flex-1 sm:flex-none"
              onClick={async () => {
                if (!deleteTarget) return;
                try {
                  await deleteMut.mutateAsync(deleteTarget.id);
                  toast.success("Payroll dihapus");
                  setDeleteTarget(null);
                } catch (e: any) {
                  toast.error(e?.response?.data?.message ?? "Gagal menghapus payroll");
                }
              }}
            >
              {deleteMut.isPending ? "Menghapus…" : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
