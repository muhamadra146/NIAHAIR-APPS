import { useState } from "react";
import { TrendingUp, Receipt, Wallet, CalendarDays, Users, BadgeDollarSign, ClipboardList, ShoppingCart, AlertCircle, RefreshCw, Package, Cog, Crown, Download } from "lucide-react";
import { exportCSV, fmtExportCurrency, fmtExportDate } from "@/lib/export";
import {
  ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ReferenceLine, ResponsiveContainer, Legend,
} from "recharts";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency, WIB_TZ, toWibDateStr, wibMonthRange } from "@/lib/utils";
import { useAuthStore } from "@/stores/authStore";
import { useSummaryReport, useRevenueReport, useCommissionReport, useSalesByItem, useInventoryReport, useProductionReport, useCustomerAnalytics } from "../hooks";
import type { ReportParams } from "../types";
import { useAttendanceReport } from "@/features/team/hooks";
import { useBpjsReport } from "@/features/payroll/hooks";

const TABS = [
  { key: "summary",            label: "Ringkasan" },
  { key: "revenue",            label: "Pendapatan" },
  { key: "commissions",        label: "Komisi" },
  { key: "sales-by-item",      label: "Penjualan" },
  { key: "inventory",          label: "Inventory" },
  { key: "production",         label: "Produksi" },
  { key: "customer-analytics", label: "Customer" },
  { key: "attendance",         label: "Kehadiran" },
  { key: "bpjs",               label: "BPJS" },
] as const;
type Tab = (typeof TABS)[number]["key"];

// Tab yang datanya dibatasi peran di backend (uji tombol 2026-11-15: tab tampil lalu 403)
//   bpjs       → payroll.route.js ALL_ADMIN
//   attendance → attendance.route.js MONITOR_ROLES
const TAB_ROLES: Partial<Record<Tab, string[]>> = {
  bpjs:       ["SUPER_ADMIN", "OWNER", "FINANCE"],
  attendance: ["SUPER_ADMIN", "OWNER", "MANAGER", "OFFICE", "FINANCE"],
};

// Default: current month
const { start: firstDay, end: lastDay } = wibMonthRange();

export function ReportsPage() {
  const { branchId, user } = useAuthStore();
  const roleCode    = user?.roleCode ?? "";
  const visibleTabs = TABS.filter((t) => !TAB_ROLES[t.key] || TAB_ROLES[t.key]!.includes(roleCode));
  const [activeTab, setActiveTab] = useState<Tab>("summary");
  const [startDate, setStart]     = useState(firstDay);
  const [endDate, setEnd]         = useState(lastDay);
  const [applied, setApplied]     = useState({ startDate: firstDay, endDate: lastDay });

  function applyFilter() {
    setApplied({ startDate, endDate });
  }

  const params = { branchId: branchId ?? undefined, ...applied };

  return (
    <PageContainer title="Laporan" subtitle="Ringkasan data operasional dan keuangan">
      <div className="space-y-4 sm:space-y-6">

        {/* Date filter */}
        <Card>
          <CardContent className="pt-4 pb-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1">
                <Label className="text-xs text-muted-foreground">Dari</Label>
                <Input type="date" value={startDate} onChange={(e) => setStart(e.target.value)} className="h-9 w-36" />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-xs text-muted-foreground">Sampai</Label>
                <Input type="date" value={endDate} onChange={(e) => setEnd(e.target.value)} className="h-9 w-36" />
              </div>
              <Button size="sm" className="h-9" onClick={applyFilter}>Terapkan</Button>
              <Button size="sm" variant="ghost" className="h-9" onClick={() => {
                setStart(firstDay); setEnd(lastDay);
                setApplied({ startDate: firstDay, endDate: lastDay });
              }}>Bulan Ini</Button>
            </div>
          </CardContent>
        </Card>

        {/* Tabs */}
        <div className="overflow-x-auto border-b border-border">
          <div className="flex gap-1 min-w-max">
            {visibleTabs.map((tab) => (
              <button key={tab.key} onClick={() => setActiveTab(tab.key)}
                className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors -mb-px whitespace-nowrap ${
                  activeTab === tab.key
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {activeTab === "summary"            && <SummaryTab params={params} />}
        {activeTab === "revenue"            && <RevenueTab params={params} />}
        {activeTab === "commissions"        && <CommissionsTab params={params} />}
        {activeTab === "sales-by-item"      && <SalesByItemTab params={params} />}
        {activeTab === "inventory"          && <InventoryTab branchId={branchId ?? undefined} />}
        {activeTab === "production"         && <ProductionTab params={applied} />}
        {activeTab === "customer-analytics" && <CustomerAnalyticsTab params={params} />}
        {activeTab === "attendance"         && <AttendanceTab branchId={branchId ?? undefined} startDate={applied.startDate} endDate={applied.endDate} />}
        {activeTab === "bpjs"               && <BpjsTab branchId={branchId ?? undefined} />}
      </div>
    </PageContainer>
  );
}

// ── Summary tab ───────────────────────────────────────────────────────────────

function SummaryTab({ params }: { params: Parameters<typeof useSummaryReport>[0] }) {
  const { data, isLoading, isError, error, refetch } = useSummaryReport(params);

  if (isLoading) {
    return <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div>;
  }

  if (isError) return <ErrorBanner error={error} onRetry={() => refetch()} />;

  if (!data) return null;

  const apptByStatus = data.appointments.byStatus ?? {};

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard
          icon={<Receipt className="h-4 w-4" />}
          label="Total Invoice"
          value={String(data.invoices.total)}
          sub={`${data.invoices.paid} lunas`}
          color="text-blue-600"
        />
        <StatCard
          icon={<TrendingUp className="h-4 w-4" />}
          label="Pendapatan"
          value={formatCurrency(data.invoices.totalRevenue)}
          sub={Number(data.invoices.returnTotal ?? 0) > 0
            ? `invoice lunas ${formatCurrency(data.invoices.grossRevenue ?? 0)} − retur ${formatCurrency(data.invoices.returnTotal ?? 0)}`
            : "dari invoice lunas"}
          color="text-green-600"
        />
        <StatCard
          icon={<Wallet className="h-4 w-4" />}
          label="Deposit Masuk"
          value={formatCurrency(data.deposits.totalAmount)}
          sub={`${data.deposits.total} deposit`}
          color="text-primary"
        />
        <StatCard
          icon={<CalendarDays className="h-4 w-4" />}
          label="Booking"
          value={String(data.appointments.total)}
          sub={`Selesai: ${apptByStatus["COMPLETED"] ?? 0} · Batal: ${apptByStatus["CANCELLED"] ?? 0}`}
          color="text-purple-600"
        />
        <StatCard
          icon={<Users className="h-4 w-4" />}
          label="Kasbon Aktif"
          value={String(data.loans.active)}
          sub="karyawan memiliki kasbon"
          color="text-orange-600"
        />
        <StatCard
          icon={<BadgeDollarSign className="h-4 w-4" />}
          label="Total Komisi"
          value={formatCurrency(data.commissions.totalAmount)}
          sub={`${data.commissions.total} entri komisi`}
          color="text-yellow-600"
        />
      </div>

      {/* Appointment breakdown */}
      {Object.keys(apptByStatus).length > 0 && (
        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardTitle className="text-sm font-semibold text-muted-foreground">Booking per Status</CardTitle>
          </CardHeader>
          <CardContent className="pb-4">
            <div className="space-y-2">
              {Object.entries(apptByStatus).map(([status, count]) => {
                const pct = data.appointments.total > 0 ? Math.round((count / data.appointments.total) * 100) : 0;
                return (
                  <div key={status}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-muted-foreground capitalize">{status.toLowerCase().replace("_", " ")}</span>
                      <span className="font-medium">{count} ({pct}%)</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ── Shared error banner ───────────────────────────────────────────────────────

function ErrorBanner({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : "Terjadi kesalahan pada server";
  return (
    <div className="flex items-start gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-4">
      <AlertCircle className="h-4 w-4 shrink-0 text-destructive mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-destructive">Gagal memuat data</p>
        <p className="mt-0.5 text-xs text-muted-foreground truncate">{msg}</p>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="flex items-center gap-1 text-xs text-destructive hover:underline shrink-0"
        >
          <RefreshCw className="h-3 w-3" /> Coba lagi
        </button>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, sub, color }: { icon: React.ReactNode; label: string; value: string; sub: string; color: string }) {
  return (
    <Card>
      <CardContent className="pt-4 pb-4">
        <div className={`flex items-center gap-1.5 mb-2 ${color}`}>{icon}<span className="text-xs font-medium">{label}</span></div>
        <p className="text-xl font-bold leading-tight">{value}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
      </CardContent>
    </Card>
  );
}

// ── Revenue tab ───────────────────────────────────────────────────────────────

function RevenueTab({ params }: { params: Parameters<typeof useRevenueReport>[0] }) {
  const { data = [], isLoading, isError, error, refetch } = useRevenueReport(params);

  const maxRevenue = data.length > 0 ? Math.max(...data.map((d) => Number(d.revenue))) : 1;
  const totalRevenue = data.reduce((sum, d) => sum + Number(d.revenue), 0);
  // FIN-042: retur mengurangi pendapatan pada tanggal retur
  const totalReturn = data.reduce((sum, d) => sum + Number(d.returnAmount ?? 0), 0);
  const hasReturn   = totalReturn > 0;

  function handleExport() {
    exportCSV(
      data.map((d) => ({
        Tanggal: fmtExportDate(d.date), Invoice: d.invoiceCount,
        ...(hasReturn ? { "Invoice Lunas": fmtExportCurrency(d.grossRevenue ?? d.revenue), Retur: fmtExportCurrency(d.returnAmount ?? 0) } : {}),
        Pendapatan: fmtExportCurrency(d.revenue),
      })),
      `laporan-pendapatan-${params?.startDate ?? "all"}-${params?.endDate ?? "all"}`,
    );
  }

  if (isLoading) {
    return <div className="space-y-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>;
  }

  if (isError) return <ErrorBanner error={error} onRetry={() => refetch()} />;

  if (data.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Tidak ada data pendapatan untuk periode ini.</p>;
  }

  return (
    <div className="space-y-4">
      {/* Total */}
      <Card>
        <CardContent className="pt-4 pb-4 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">
            Total Pendapatan ({data.length} hari)
            {hasReturn && <span className="block text-xs">sudah dikurangi retur {formatCurrency(totalReturn)}</span>}
          </span>
          <div className="flex items-center gap-3">
            <span className="text-2xl font-bold text-green-600">{formatCurrency(totalRevenue)}</span>
            <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Bar chart (CSS) */}
      <Card>
        <CardHeader className="pb-2 pt-4">
          <CardTitle className="text-sm font-semibold text-muted-foreground">Pendapatan Harian</CardTitle>
        </CardHeader>
        <CardContent className="pb-4">
          <div className="space-y-2">
            {data.map((d) => {
              const pct = maxRevenue > 0 ? Math.max(0, Math.round((Number(d.revenue) / maxRevenue) * 100)) : 0;
              return (
                <div key={d.date} className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground w-20 shrink-0">{formatShortDate(d.date)}</span>
                  <div className="flex-1 h-7 bg-muted rounded overflow-hidden">
                    <div className="h-full bg-primary/80 rounded transition-all flex items-center pl-2" style={{ width: `${Math.max(pct, 2)}%` }}>
                      {pct > 20 && <span className="text-[10px] text-primary-foreground font-medium">{d.invoiceCount} inv</span>}
                    </div>
                  </div>
                  <span className="text-xs font-medium w-28 text-right shrink-0">{formatCurrency(d.revenue)}</span>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Tanggal</th>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground">Invoice</th>
                  {hasReturn && <th className="px-4 py-3 text-right font-medium text-muted-foreground">Retur</th>}
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground">Pendapatan</th>
                </tr>
              </thead>
              <tbody>
                {data.map((d) => (
                  <tr key={d.date} className="border-b border-border hover:bg-muted/30">
                    <td className="px-4 py-2.5 text-muted-foreground">{formatShortDate(d.date)}</td>
                    <td className="px-4 py-2.5 text-right">{d.invoiceCount}</td>
                    {hasReturn && (
                      <td className="px-4 py-2.5 text-right text-orange-700">
                        {Number(d.returnAmount ?? 0) > 0 ? `− ${formatCurrency(d.returnAmount ?? 0)}` : "—"}
                      </td>
                    )}
                    <td className={`px-4 py-2.5 text-right font-medium ${Number(d.revenue) < 0 ? "text-orange-700" : "text-green-700"}`}>{formatCurrency(d.revenue)}</td>
                  </tr>
                ))}
                <tr className="bg-muted/50 font-semibold">
                  <td className="px-4 py-2.5">Total</td>
                  <td className="px-4 py-2.5 text-right">{data.reduce((s, d) => s + d.invoiceCount, 0)}</td>
                  {hasReturn && <td className="px-4 py-2.5 text-right text-orange-700">− {formatCurrency(totalReturn)}</td>}
                  <td className="px-4 py-2.5 text-right text-green-700">{formatCurrency(totalRevenue)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function formatShortDate(iso: string) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" });
}

function fmtMinutes(min: number) {
  if (min <= 0) return "—";
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}j` : `${h}j ${m}m`;
}

const fmtRp = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);

// ── Attendance tab ────────────────────────────────────────────────────────────

function AttendanceTab({
  branchId, startDate, endDate,
}: { branchId?: string; startDate: string; endDate: string }) {
  const { data, isLoading, isError, error, refetch } = useAttendanceReport({
    branchId,
    startDate,
    endDate,
  });

  if (!branchId) {
    return (
      <div className="flex flex-col items-center py-14 text-center gap-2">
        <ClipboardList className="h-9 w-9 text-muted-foreground/30" />
        <p className="text-sm text-muted-foreground">Pilih cabang untuk melihat laporan kehadiran</p>
      </div>
    );
  }

  if (isLoading) {
    return <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;
  }

  if (isError) return <ErrorBanner error={error} onRetry={() => refetch()} />;

  const rows = data?.data ?? [];

  if (rows.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Tidak ada data kehadiran untuk periode ini.</p>;
  }

  // Totals
  const totScheduled   = rows.reduce((s, r) => s + r.scheduledDays,    0);
  const totPresent     = rows.reduce((s, r) => s + r.presentDays,      0);
  const totAbsent      = rows.reduce((s, r) => s + r.absentDays,       0);
  const totLate        = rows.reduce((s, r) => s + r.lateDays,         0);
  const totOvertime    = rows.reduce((s, r) => s + r.overtimeMinutes,   0);
  const totCuti        = rows.reduce((s, r) => s + (r.leaveDays  ?? 0), 0);
  const totIzin        = rows.reduce((s, r) => s + (r.izinDays   ?? 0), 0);
  const totSakit       = rows.reduce((s, r) => s + (r.sakitDays  ?? 0), 0);
  const avgRate        = rows.length > 0
    ? Math.round(rows.reduce((s, r) => s + r.attendanceRate, 0) / rows.length * 10) / 10
    : 0;

  return (
    <div className="space-y-4">
      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Hari Hadir",       value: String(totPresent),        sub: `dari ${totScheduled} jadwal`,  color: "text-emerald-600" },
          { label: "Hari Absen",       value: String(totAbsent),         sub: "tidak hadir",                   color: "text-red-500"     },
          { label: "Terlambat",        value: String(totLate),           sub: "hari terlambat masuk",          color: "text-amber-600"   },
          { label: "Rata-rata Hadir",  value: `${avgRate}%`,             sub: "tingkat kehadiran",             color: "text-blue-600"    },
        ].map(({ label, value, sub, color }) => (
          <Card key={label}>
            <CardContent className="pt-4 pb-4">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className={`text-xl font-bold leading-tight ${color}`}>{value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Per-employee table */}
      <Card>
        <CardHeader className="pb-2 pt-4">
          <CardTitle className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
            <ClipboardList className="h-4 w-4" /> Detail per Karyawan ({rows.length} orang)
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground">Karyawan</th>
                  <th className="px-3 py-2.5 text-center text-xs font-semibold text-muted-foreground">Jadwal</th>
                  <th className="px-3 py-2.5 text-center text-xs font-semibold text-emerald-700">Hadir</th>
                  <th className="px-3 py-2.5 text-center text-xs font-semibold text-red-600">Absen</th>
                  <th className="px-3 py-2.5 text-center text-xs font-semibold text-amber-600">Terlambat</th>
                  <th className="px-3 py-2.5 text-center text-xs font-semibold text-slate-500">Pulang Cepat</th>
                  <th className="px-3 py-2.5 text-center text-xs font-semibold text-slate-500">Lembur</th>
                  <th className="px-3 py-2.5 text-center text-xs font-semibold text-violet-600">Cuti</th>
                  <th className="px-3 py-2.5 text-center text-xs font-semibold text-orange-600">Izin</th>
                  <th className="px-3 py-2.5 text-center text-xs font-semibold text-rose-600">Sakit</th>
                  <th className="px-3 py-2.5 text-right text-xs font-semibold text-blue-700">% Hadir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => {
                  const rateCls = r.attendanceRate >= 90
                    ? "text-emerald-600"
                    : r.attendanceRate >= 75
                    ? "text-amber-600"
                    : "text-red-500";

                  return (
                    <tr key={r.employee.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-medium text-sm">{r.employee.name}</p>
                        <p className="text-xs text-muted-foreground">{r.employee.role.name}</p>
                      </td>
                      <td className="px-3 py-3 text-center text-sm">{r.scheduledDays}</td>
                      <td className="px-3 py-3 text-center text-sm font-semibold text-emerald-600">{r.presentDays}</td>
                      <td className="px-3 py-3 text-center text-sm font-semibold text-red-500">{r.absentDays > 0 ? r.absentDays : <span className="text-muted-foreground/40">0</span>}</td>
                      <td className="px-3 py-3 text-center text-sm">
                        {r.lateDays > 0
                          ? <span className="text-amber-600 font-medium">{r.lateDays}<span className="text-xs text-muted-foreground ml-1">({fmtMinutes(r.lateMinutes)})</span></span>
                          : <span className="text-muted-foreground/40">0</span>
                        }
                      </td>
                      <td className="px-3 py-3 text-center text-sm text-muted-foreground">
                        {r.earlyLeaveDays > 0 ? `${r.earlyLeaveDays} (${fmtMinutes(r.earlyLeaveMinutes)})` : <span className="text-muted-foreground/40">0</span>}
                      </td>
                      <td className="px-3 py-3 text-center text-sm text-muted-foreground">
                        {r.overtimeMinutes > 0 ? fmtMinutes(r.overtimeMinutes) : <span className="text-muted-foreground/40">—</span>}
                      </td>
                      <td className="px-3 py-3 text-center text-sm">
                        {(r.leaveDays ?? 0) > 0 ? <span className="text-violet-600 font-medium">{r.leaveDays}</span> : <span className="text-muted-foreground/40">0</span>}
                      </td>
                      <td className="px-3 py-3 text-center text-sm">
                        {(r.izinDays ?? 0) > 0 ? <span className="text-orange-600 font-medium">{r.izinDays}</span> : <span className="text-muted-foreground/40">0</span>}
                      </td>
                      <td className="px-3 py-3 text-center text-sm">
                        {(r.sakitDays ?? 0) > 0 ? <span className="text-rose-600 font-medium">{r.sakitDays}</span> : <span className="text-muted-foreground/40">0</span>}
                      </td>
                      <td className={`px-3 py-3 text-right text-sm font-bold ${rateCls}`}>
                        {r.attendanceRate}%
                      </td>
                    </tr>
                  );
                })}
                {/* Footer totals */}
                <tr className="bg-muted/50 font-semibold border-t-2 border-border">
                  <td className="px-4 py-2.5 text-xs">Total / Rata-rata</td>
                  <td className="px-3 py-2.5 text-center text-xs">{totScheduled}</td>
                  <td className="px-3 py-2.5 text-center text-xs text-emerald-600">{totPresent}</td>
                  <td className="px-3 py-2.5 text-center text-xs text-red-500">{totAbsent}</td>
                  <td className="px-3 py-2.5 text-center text-xs text-amber-600">{totLate}</td>
                  <td className="px-3 py-2.5 text-center text-xs text-muted-foreground">{rows.reduce((s, r) => s + r.earlyLeaveDays, 0)}</td>
                  <td className="px-3 py-2.5 text-center text-xs text-muted-foreground">{fmtMinutes(totOvertime)}</td>
                  <td className="px-3 py-2.5 text-center text-xs text-violet-600">{totCuti > 0 ? totCuti : <span className="text-muted-foreground/40">0</span>}</td>
                  <td className="px-3 py-2.5 text-center text-xs text-orange-600">{totIzin > 0 ? totIzin : <span className="text-muted-foreground/40">0</span>}</td>
                  <td className="px-3 py-2.5 text-center text-xs text-rose-600">{totSakit > 0 ? totSakit : <span className="text-muted-foreground/40">0</span>}</td>
                  <td className="px-3 py-2.5 text-right text-xs text-blue-700">{avgRate}%</td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Commissions tab ───────────────────────────────────────────────────────────

function CommissionsTab({ params }: { params: Parameters<typeof useCommissionReport>[0] }) {
  const { data = [], isLoading, isError, error, refetch } = useCommissionReport(params);

  const grand = data.reduce((s, r) => s + Number(r.totalAmount), 0);

  function handleExport() {
    exportCSV(
      data.map((r) => ({
        Karyawan: r.employee?.name ?? "—",
        Kode:     r.employee?.employeeCode ?? "",
        Pending:  fmtExportCurrency(r.pending),
        Disetujui: fmtExportCurrency(r.approved),
        Dibayar:  fmtExportCurrency(r.paid),
        Total:    fmtExportCurrency(r.totalAmount),
      })),
      `laporan-komisi-${params?.startDate ?? "all"}-${params?.endDate ?? "all"}`,
    );
  }

  if (isLoading) {
    return <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>;
  }

  if (isError) return <ErrorBanner error={error} onRetry={() => refetch()} />;

  if (data.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Tidak ada data komisi untuk periode ini.</p>;
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-4 pb-4 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Total Komisi ({data.length} karyawan)</span>
          <div className="flex items-center gap-3">
            <span className="text-2xl font-bold text-yellow-600">{formatCurrency(grand)}</span>
            <Button size="sm" variant="outline" className="h-8 gap-1.5" onClick={handleExport}>
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Karyawan</th>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground">Pending</th>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground">Disetujui</th>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground">Dibayar</th>
                  <th className="px-4 py-3 text-right font-medium text-muted-foreground">Total</th>
                </tr>
              </thead>
              <tbody>
                {data.map((r) => (
                  <tr key={r.employeeId} className="border-b border-border hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <p className="font-medium">{r.employee?.name ?? "—"}</p>
                      {r.employee?.employeeCode && <p className="text-xs text-muted-foreground">{r.employee.employeeCode}</p>}
                    </td>
                    <td className="px-4 py-3 text-right text-yellow-600">{formatCurrency(r.pending)}</td>
                    <td className="px-4 py-3 text-right text-blue-600">{formatCurrency(r.approved)}</td>
                    <td className="px-4 py-3 text-right text-green-600">{formatCurrency(r.paid)}</td>
                    <td className="px-4 py-3 text-right font-semibold">{formatCurrency(r.totalAmount)}</td>
                  </tr>
                ))}
                <tr className="bg-muted/50 font-semibold">
                  <td className="px-4 py-2.5">Total</td>
                  <td className="px-4 py-2.5 text-right text-yellow-600">{formatCurrency(data.reduce((s, r) => s + Number(r.pending), 0))}</td>
                  <td className="px-4 py-2.5 text-right text-blue-600">{formatCurrency(data.reduce((s, r) => s + Number(r.approved), 0))}</td>
                  <td className="px-4 py-2.5 text-right text-green-600">{formatCurrency(data.reduce((s, r) => s + Number(r.paid), 0))}</td>
                  <td className="px-4 py-2.5 text-right">{formatCurrency(grand)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Sales by item tab ─────────────────────────────────────────────────────────

function SalesByItemTab({ params }: { params: Parameters<typeof useSalesByItem>[0] }) {
  const { data = [], isLoading, isError, error, refetch } = useSalesByItem(params);
  const [selectedParent,   setSelectedParent]   = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("");

  function handleExport(filtered: typeof data) {
    exportCSV(
      filtered.map((r, i) => ({
        No:        i + 1,
        Kode:      r.itemCode,
        Nama:      r.name,
        Kategori:  r.categoryName ?? "",
        Qty:       r.totalQty,
        "Qty Diretur": r.returnedQty ?? 0,
        Revenue:   fmtExportCurrency(r.totalRevenue),
        "Inv Count": r.invoiceCount,
        "Kumulatif %": r.cumPct,
      })),
      `laporan-penjualan-item-${params?.startDate ?? "all"}-${params?.endDate ?? "all"}`,
    );
  }

  // Build unique parent categories from data
  const parentCats = Array.from(
    new Map(
      data
        .filter((r) => r.parentCategoryId)
        .map((r) => [r.parentCategoryId!, r.parentCategoryName!]),
    ).entries(),
  ).sort((a, b) => a[1].localeCompare(b[1]));

  // Top-level categories with no parent (e.g. JASA items tagged directly)
  const rootCats = Array.from(
    new Map(
      data
        .filter((r) => !r.parentCategoryId && r.categoryId)
        .map((r) => [r.categoryId!, r.categoryName!]),
    ).entries(),
  ).sort((a, b) => a[1].localeCompare(b[1]));

  // Subcategories of selected parent
  const subCats = selectedParent
    ? Array.from(
        new Map(
          data
            .filter((r) => r.parentCategoryId === selectedParent)
            .map((r) => [r.categoryId!, r.categoryName!]),
        ).entries(),
      ).sort((a, b) => a[1].localeCompare(b[1]))
    : [];

  function handleParentClick(id: string) {
    const next = selectedParent === id ? "" : id;
    setSelectedParent(next);
    setSelectedCategory("");
  }

  function handleSubClick(id: string) {
    setSelectedCategory((prev) => (prev === id ? "" : id));
  }

  function handleRootClick(id: string) {
    // Root category (no parent) acts as both parent and sub
    setSelectedParent("");
    setSelectedCategory((prev) => (prev === id ? "" : id));
  }

  // Filter by parent → sub, then recalculate cumPct
  const filtered = (() => {
    let base = data;
    if (selectedParent)   base = base.filter((r) => r.parentCategoryId === selectedParent);
    if (selectedCategory) base = base.filter((r) => r.categoryId === selectedCategory);
    // Qty bersih bisa minus (item yang hanya diretur pada periode, FIN-042) → tidak dihitung di Pareto
    const total = base.reduce((s, r) => s + Math.max(0, r.totalQty), 0);
    let cum = 0;
    return base.map((r) => {
      cum += Math.max(0, r.totalQty);
      return { ...r, cumPct: total > 0 ? Math.round((cum / total) * 1000) / 10 : 0 };
    });
  })();

  const totalQty     = filtered.reduce((s, r) => s + r.totalQty, 0);
  const totalRevenue = filtered.reduce((s, r) => s + Number(r.totalRevenue), 0);
  const totalReturnedRevenue = filtered.reduce((s, r) => s + Number(r.returnedRevenue ?? 0), 0);

  // Pareto chart — top 20 items max for readability
  const chartData = filtered.slice(0, 20).map((r) => ({
    name:   r.name.length > 18 ? r.name.slice(0, 16) + "…" : r.name,
    qty:    r.totalQty,
    cumPct: r.cumPct,
  }));

  if (isLoading) {
    return <div className="space-y-2">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>;
  }

  if (isError) return <ErrorBanner error={error} onRetry={() => refetch()} />;

  if (data.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">Tidak ada data penjualan untuk periode ini.</p>;
  }

  return (
    <div className="space-y-4">
      {/* Category filter — two-level chips */}
      <div className="space-y-2">
        {/* Parent category chips + root-level chips */}
        {(parentCats.length > 0 || rootCats.length > 0) && (
          <div className="flex flex-wrap gap-1.5 items-center">
            <span className="text-xs text-muted-foreground shrink-0 mr-1">Kategori:</span>
            {parentCats.map(([id, name]) => (
              <button
                key={id}
                onClick={() => handleParentClick(id)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors border ${
                  selectedParent === id
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border text-muted-foreground hover:text-foreground hover:border-foreground/30"
                }`}
              >
                {name}
              </button>
            ))}
            {rootCats.map(([id, name]) => (
              <button
                key={id}
                onClick={() => handleRootClick(id)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors border ${
                  selectedCategory === id && !selectedParent
                    ? "bg-primary text-primary-foreground border-primary"
                    : "border-border text-muted-foreground hover:text-foreground hover:border-foreground/30"
                }`}
              >
                {name}
              </button>
            ))}
            {(selectedParent || selectedCategory) && (
              <button
                onClick={() => { setSelectedParent(""); setSelectedCategory(""); }}
                className="text-xs text-muted-foreground hover:text-foreground underline ml-1"
              >
                Reset
              </button>
            )}
          </div>
        )}

        {/* Subcategory chips — shown when parent selected and has children */}
        {subCats.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pl-3 border-l-2 border-primary/40">
            {subCats.map(([id, name]) => (
              <button
                key={id}
                onClick={() => handleSubClick(id)}
                className={`px-2.5 py-0.5 rounded-full text-xs font-medium transition-colors border ${
                  selectedCategory === id
                    ? "bg-primary/90 text-primary-foreground border-primary/90"
                    : "border-border text-muted-foreground hover:text-foreground hover:border-foreground/30"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-1.5 mb-2 text-indigo-600">
              <ShoppingCart className="h-4 w-4" />
              <span className="text-xs font-medium">Total Item Terjual</span>
            </div>
            <p className="text-xl font-bold">{totalQty.toLocaleString("id-ID")}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{filtered.length} jenis produk</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-1.5 mb-2 text-green-600">
              <TrendingUp className="h-4 w-4" />
              <span className="text-xs font-medium">Total Revenue</span>
            </div>
            <p className="text-xl font-bold">{formatCurrency(totalRevenue)}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {totalReturnedRevenue > 0 ? `invoice lunas, dikurangi retur ${formatCurrency(totalReturnedRevenue)}` : "dari invoice lunas"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4 pb-4">
            <div className="flex items-center gap-1.5 mb-2 text-amber-600">
              <Receipt className="h-4 w-4" />
              <span className="text-xs font-medium">Top Item</span>
            </div>
            <p className="text-sm font-bold leading-tight">{filtered[0]?.name ?? "—"}</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {filtered[0] ? `${filtered[0].totalQty.toLocaleString("id-ID")} terjual` : ""}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Pareto chart */}
      <Card>
        <CardHeader className="pb-2 pt-4">
          <CardTitle className="text-sm font-semibold text-muted-foreground">
            Pareto Penjualan {filtered.length > 20 ? `(Top 20 dari ${filtered.length} item)` : `(${filtered.length} item)`}
          </CardTitle>
        </CardHeader>
        <CardContent className="pb-4">
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={chartData} margin={{ top: 4, right: 40, left: 0, bottom: 60 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                angle={-40}
                textAnchor="end"
                interval={0}
              />
              <YAxis
                yAxisId="left"
                tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                label={{ value: "Qty", angle: -90, position: "insideLeft", style: { fontSize: 10 } }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                domain={[0, 100]}
                tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                tickFormatter={(v) => `${v}%`}
              />
              <Tooltip
                formatter={(value, name) =>
                  name === "cumPct" ? [`${value}%`, "Kumulatif"] : [Number(value).toLocaleString("id-ID"), "Qty"]
                }
                contentStyle={{ fontSize: 12 }}
              />
              <Legend
                wrapperStyle={{ fontSize: 11, paddingTop: 8 }}
                formatter={(v) => (v === "cumPct" ? "% Kumulatif" : "Qty Terjual")}
              />
              <Bar yAxisId="left" dataKey="qty" fill="hsl(var(--primary))" opacity={0.85} radius={[3, 3, 0, 0]} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="cumPct"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={{ r: 3, fill: "#f59e0b" }}
              />
              <ReferenceLine yAxisId="right" y={80} stroke="#ef4444" strokeDasharray="4 2" label={{ value: "80%", fill: "#ef4444", fontSize: 10 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Ranking table */}
      <Card>
        <CardHeader className="pb-2 pt-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold text-muted-foreground">
              Ranking Penjualan {selectedCategory ? `— ${data.find((r) => r.categoryId === selectedCategory)?.categoryName ?? ""}` : "(Semua Kategori)"}
            </CardTitle>
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => handleExport(filtered)}>
              <Download className="h-3 w-3" /> CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-2.5 text-center text-xs font-semibold text-muted-foreground w-10">#</th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground">Produk</th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground">Kategori</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-indigo-700">Qty</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-green-700">Revenue</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-amber-600">Kumulatif</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((r, i) => (
                  <tr key={r.itemId} className={`hover:bg-muted/30 transition-colors ${r.cumPct <= 80 ? "" : "opacity-60"}`}>
                    <td className="px-4 py-2.5 text-center text-xs font-medium text-muted-foreground">{i + 1}</td>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-sm">{r.name}</p>
                      <p className="text-xs text-muted-foreground">{r.itemCode}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="text-xs text-muted-foreground">{r.categoryName ?? "—"}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-indigo-700">
                      {r.totalQty.toLocaleString("id-ID")}
                      {Number(r.returnedQty ?? 0) > 0 && (
                        <span className="block text-[11px] font-normal text-orange-700">
                          diretur {Number(r.returnedQty).toLocaleString("id-ID")}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-green-700">
                      {formatCurrency(r.totalRevenue)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      <span className={`text-xs font-medium ${r.cumPct <= 80 ? "text-amber-600" : "text-muted-foreground"}`}>
                        {r.cumPct}%
                      </span>
                    </td>
                  </tr>
                ))}
                <tr className="bg-muted/50 font-semibold border-t-2 border-border">
                  <td colSpan={3} className="px-4 py-2.5 text-xs">Total ({filtered.length} item)</td>
                  <td className="px-4 py-2.5 text-right text-xs text-indigo-700 tabular-nums">{totalQty.toLocaleString("id-ID")}</td>
                  <td className="px-4 py-2.5 text-right text-xs text-green-700 tabular-nums">{formatCurrency(totalRevenue)}</td>
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Inventory tab ─────────────────────────────────────────────────────────────

function DateFilterNotice() {
  return (
    <div className="flex items-center gap-1.5 rounded-md bg-muted/50 border border-border px-3 py-2 text-xs text-muted-foreground">
      <svg className="h-3.5 w-3.5 shrink-0" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z" />
      </svg>
      Filter tanggal tidak berlaku untuk tab ini — data ditampilkan sesuai kondisi terkini.
    </div>
  );
}

const INVENTORY_PAGE_SIZE = 50;

function InventoryTab({ branchId }: { branchId?: string }) {
  const { data, isLoading, isError, error, refetch } = useInventoryReport({ branchId });
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>("all");
  const [showLowOnly, setShowLowOnly] = useState(false);
  const [page, setPage] = useState(1);

  function handleExport(filtered: Array<{ itemCode: string; name: string; categoryName: string | null; warehouseName: string; qtyOnHand: number; qtyReserved: number; qtyAvailable: number; isLowStock: boolean }>) {
    exportCSV(
      filtered.map((item) => ({
        Kode:        item.itemCode,
        Nama:        item.name,
        Kategori:    item.categoryName ?? "",
        Gudang:      item.warehouseName,
        "Qty On Hand": item.qtyOnHand,
        "Qty Reserved": item.qtyReserved,
        "Qty Tersedia": item.qtyAvailable,
        Status:      item.isLowStock ? "Menipis" : "Aman",
      })),
      `laporan-inventory-${toWibDateStr()}`,
    );
  }

  if (isLoading) {
    return <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;
  }
  if (isError) return <ErrorBanner error={error} onRetry={() => refetch()} />;
  if (!data)   return null;

  const { summary, byWarehouse } = data;
  const allItems = byWarehouse.flatMap((g) => g.items.map((item) => ({ ...item, warehouseName: g.warehouse.name })));
  const filtered = (selectedWarehouse === "all" ? allItems : byWarehouse.find((g) => g.warehouse.id === selectedWarehouse)?.items.map((i) => ({ ...i, warehouseName: byWarehouse.find((g) => g.warehouse.id === selectedWarehouse)?.warehouse.name ?? "" })) ?? [])
    .filter((item) => !showLowOnly || item.isLowStock);

  const totalPages  = Math.max(1, Math.ceil(filtered.length / INVENTORY_PAGE_SIZE));
  const safePage    = Math.min(page, totalPages);
  const paginated   = filtered.slice((safePage - 1) * INVENTORY_PAGE_SIZE, safePage * INVENTORY_PAGE_SIZE);

  function changeWarehouse(wid: string) { setSelectedWarehouse(wid); setPage(1); }
  function toggleLowOnly() { setShowLowOnly((v) => !v); setPage(1); }

  return (
    <div className="space-y-4">
      <DateFilterNotice />
      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Total SKU",        value: String(summary.totalSKU),    sub: "item terdaftar",  color: "text-blue-600",   icon: <Package className="h-4 w-4" /> },
          { label: "Stok Menipis",     value: String(summary.lowStockSKU), sub: `≤ ${summary.lowStockThreshold} unit`, color: "text-red-500", icon: <AlertCircle className="h-4 w-4" /> },
          { label: "Gudang",           value: String(summary.warehouseCount), sub: "lokasi aktif",  color: "text-purple-600", icon: <Package className="h-4 w-4" /> },
          { label: "% Stok Aman",      value: summary.totalSKU > 0 ? `${Math.round(((summary.totalSKU - summary.lowStockSKU) / summary.totalSKU) * 100)}%` : "0%", sub: "di atas threshold", color: "text-emerald-600", icon: <TrendingUp className="h-4 w-4" /> },
        ].map(({ label, value, sub, color, icon }) => (
          <Card key={label}>
            <CardContent className="pt-4 pb-4">
              <div className={`flex items-center gap-1.5 mb-2 ${color}`}>{icon}<span className="text-xs font-medium">{label}</span></div>
              <p className="text-xl font-bold leading-tight">{value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1">
          <button onClick={() => changeWarehouse("all")}
            className={`px-3 py-1 text-xs rounded-full border font-medium transition-colors ${selectedWarehouse === "all" ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
          >Semua Gudang</button>
          {byWarehouse.map((g) => (
            <button key={g.warehouse.id} onClick={() => changeWarehouse(g.warehouse.id)}
              className={`px-3 py-1 text-xs rounded-full border font-medium transition-colors ${selectedWarehouse === g.warehouse.id ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
            >{g.warehouse.name}</button>
          ))}
        </div>
        <button onClick={toggleLowOnly}
          className={`flex items-center gap-1 px-3 py-1 text-xs rounded-full border font-medium transition-colors ${showLowOnly ? "bg-red-500 text-white border-red-500" : "border-border text-muted-foreground hover:text-foreground"}`}
        >
          <AlertCircle className="h-3 w-3" /> Stok Menipis Saja
        </button>
        <div className="flex items-center gap-2 ml-auto">
          <span className="text-xs text-muted-foreground">{filtered.length} item</span>
          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => handleExport(filtered)}>
            <Download className="h-3 w-3" /> CSV
          </Button>
        </div>
      </div>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground">Item</th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground">Gudang</th>
                  <th className="px-3 py-2.5 text-left text-xs font-semibold text-muted-foreground">Kategori</th>
                  <th className="px-3 py-2.5 text-right text-xs font-semibold text-muted-foreground">Qty Tersedia</th>
                  <th className="px-3 py-2.5 text-right text-xs font-semibold text-muted-foreground">Qty Reserved</th>
                  <th className="px-3 py-2.5 text-center text-xs font-semibold text-muted-foreground">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginated.length === 0
                  ? <tr><td colSpan={6} className="px-4 py-12 text-center text-sm text-muted-foreground">Tidak ada item yang cocok.</td></tr>
                  : paginated.map((item) => (
                    <tr key={`${item.itemId}-${item.warehouseName}`} className={`hover:bg-muted/30 transition-colors ${item.isLowStock ? "bg-red-50 dark:bg-red-950/20" : ""}`}>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-sm">{item.name}</p>
                        <p className="text-xs text-muted-foreground">{item.itemCode}</p>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-muted-foreground">{item.warehouseName}</td>
                      <td className="px-3 py-2.5 text-xs text-muted-foreground">{item.categoryName ?? "—"}</td>
                      <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${item.isLowStock ? "text-red-500" : "text-emerald-600"}`}>
                        {item.qtyAvailable.toLocaleString("id-ID", { maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-2.5 text-right text-xs tabular-nums text-muted-foreground">
                        {item.qtyReserved.toLocaleString("id-ID", { maximumFractionDigits: 2 })}
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        {item.isLowStock
                          ? <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700"><AlertCircle className="h-3 w-3" />Menipis</span>
                          : <span className="inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700">Aman</span>
                        }
                      </td>
                    </tr>
                  ))
                }
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-3">
              <span className="text-xs text-muted-foreground">
                {((safePage - 1) * INVENTORY_PAGE_SIZE) + 1}–{Math.min(safePage * INVENTORY_PAGE_SIZE, filtered.length)} dari {filtered.length} item
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage(1)}
                  disabled={safePage === 1}
                  className="px-2 py-1 text-xs rounded border border-border text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >«</button>
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage === 1}
                  className="px-2.5 py-1 text-xs rounded border border-border text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >‹</button>

                {/* Page numbers — show up to 5 around current */}
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 2)
                  .reduce<(number | "…")[]>((acc, p, idx, arr) => {
                    if (idx > 0 && p - (arr[idx - 1] as number) > 1) acc.push("…");
                    acc.push(p);
                    return acc;
                  }, [])
                  .map((p, i) =>
                    p === "…"
                      ? <span key={`ellipsis-${i}`} className="px-1 text-xs text-muted-foreground">…</span>
                      : <button
                          key={p}
                          onClick={() => setPage(p as number)}
                          className={`px-2.5 py-1 text-xs rounded border font-medium transition-colors ${safePage === p ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
                        >{p}</button>
                  )
                }

                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage === totalPages}
                  className="px-2.5 py-1 text-xs rounded border border-border text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >›</button>
                <button
                  onClick={() => setPage(totalPages)}
                  disabled={safePage === totalPages}
                  className="px-2 py-1 text-xs rounded border border-border text-muted-foreground hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >»</button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

// ── Production tab ────────────────────────────────────────────────────────────

const PRODUCTION_STATUS_LABEL: Record<string, { label: string; color: string }> = {
  DRAFT:       { label: "Draft",      color: "text-slate-500" },
  IN_PROGRESS: { label: "Proses",     color: "text-blue-600"  },
  COMPLETED:   { label: "Selesai",    color: "text-emerald-600" },
  CANCELLED:   { label: "Dibatalkan", color: "text-red-500"   },
};

function ProductionTab({ params }: { params: Pick<ReportParams, "startDate" | "endDate"> }) {
  const { data, isLoading, isError, error, refetch } = useProductionReport(params);

  function handleExport() {
    if (!data) return;
    exportCSV(
      data.recentOrders.map((o) => ({
        "No. Order":          o.productionNo,
        Tanggal:              fmtExportDate(o.productionDate),
        Status:               o.status,
        "Total Diproduksi":   o.totalProduced,
        "Material Digunakan": o.totalMaterialUsed,
      })),
      `laporan-produksi-${params.startDate ?? "all"}-${params.endDate ?? "all"}`,
    );
  }

  if (isLoading) return <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;
  if (isError)   return <ErrorBanner error={error} onRetry={() => refetch()} />;
  if (!data)     return null;

  const { summary, topOutputItems, topMaterials, recentOrders } = data;

  return (
    <div className="space-y-4">
      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card><CardContent className="pt-4 pb-4">
          <div className="flex items-center gap-1.5 mb-2 text-blue-600"><Cog className="h-4 w-4" /><span className="text-xs font-medium">Total Order</span></div>
          <p className="text-xl font-bold">{summary.totalOrders}</p>
          <p className="text-xs text-muted-foreground mt-0.5">production order</p>
        </CardContent></Card>
        {Object.entries(summary.byStatus).map(([status, count]) => {
          const info = PRODUCTION_STATUS_LABEL[status] ?? { label: status, color: "text-muted-foreground" };
          return (
            <Card key={status}><CardContent className="pt-4 pb-4">
              <div className={`flex items-center gap-1.5 mb-2 ${info.color}`}><Cog className="h-4 w-4" /><span className="text-xs font-medium">{info.label}</span></div>
              <p className="text-xl font-bold">{count}</p>
              <p className="text-xs text-muted-foreground mt-0.5">order</p>
            </CardContent></Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Top output items */}
        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardTitle className="text-sm font-semibold text-muted-foreground">Item Produksi Terbanyak</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-2 text-left text-xs text-muted-foreground font-semibold">Item</th>
                  <th className="px-4 py-2 text-right text-xs text-muted-foreground font-semibold">Diproduksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {topOutputItems.length === 0
                  ? <tr><td colSpan={2} className="px-4 py-6 text-center text-xs text-muted-foreground">Tidak ada data</td></tr>
                  : topOutputItems.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/30">
                      <td className="px-4 py-2.5">
                        <p className="text-sm font-medium">{item.name}</p>
                        <p className="text-xs text-muted-foreground">{item.itemCode}</p>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-emerald-600">
                        {item.totalProduced.toLocaleString("id-ID", { maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))
                }
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Top materials */}
        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardTitle className="text-sm font-semibold text-muted-foreground">Material Terbanyak Digunakan</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-2 text-left text-xs text-muted-foreground font-semibold">Material</th>
                  <th className="px-4 py-2 text-right text-xs text-muted-foreground font-semibold">Terpakai</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {topMaterials.length === 0
                  ? <tr><td colSpan={2} className="px-4 py-6 text-center text-xs text-muted-foreground">Tidak ada data</td></tr>
                  : topMaterials.map((mat) => (
                    <tr key={mat.id} className="hover:bg-muted/30">
                      <td className="px-4 py-2.5">
                        <p className="text-sm font-medium">{mat.name}</p>
                        <p className="text-xs text-muted-foreground">{mat.itemCode}</p>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-amber-600">
                        {mat.totalUsed.toLocaleString("id-ID", { maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))
                }
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>

      {/* Recent orders */}
      <Card>
        <CardHeader className="pb-2 pt-4">
          <CardTitle className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
            Order Terbaru
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs ml-auto" onClick={handleExport}>
              <Download className="h-3 w-3" /> CSV
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground">No. Order</th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground">Tanggal</th>
                  <th className="px-4 py-2.5 text-center text-xs font-semibold text-muted-foreground">Status</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-muted-foreground">Diproduksi</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-muted-foreground">Material</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentOrders.length === 0
                  ? <tr><td colSpan={5} className="px-4 py-12 text-center text-sm text-muted-foreground">Tidak ada data produksi.</td></tr>
                  : recentOrders.map((o) => {
                    const info = PRODUCTION_STATUS_LABEL[o.status] ?? { label: o.status, color: "text-muted-foreground" };
                    return (
                      <tr key={o.id} className="hover:bg-muted/30">
                        <td className="px-4 py-2.5 font-medium">{o.productionNo}</td>
                        <td className="px-4 py-2.5 text-muted-foreground text-xs">
                          {new Date(o.productionDate).toLocaleDateString("id-ID", { timeZone: WIB_TZ, day: "2-digit", month: "short", year: "numeric" })}
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <span className={`text-xs font-semibold ${info.color}`}>{info.label}</span>
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-emerald-600 font-medium">
                          {o.totalProduced.toLocaleString("id-ID", { maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-amber-600 font-medium">
                          {o.totalMaterialUsed.toLocaleString("id-ID", { maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })
                }
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Customer Analytics tab ────────────────────────────────────────────────────

function CustomerAnalyticsTab({ params }: { params: ReportParams }) {
  const { data, isLoading, isError, error, refetch } = useCustomerAnalytics(params);

  function handleExport() {
    if (!data) return;
    exportCSV(
      data.topCustomers.map((c, i) => ({
        No:              i + 1,
        "No. Customer":  c.customer?.customerNo ?? "",
        Nama:            c.customer?.name ?? "—",
        Telepon:         c.customer?.mobilePhone ?? "",
        Kunjungan:       c.visitCount,
        "Total Belanja": fmtExportCurrency(c.totalSpent),
        "Retur":         fmtExportCurrency(c.returnTotal ?? 0),
        "Avg/Kunjungan": fmtExportCurrency(c.avgSpentPerVisit),
        "Pertama":       c.firstVisit ? fmtExportDate(c.firstVisit) : "",
        "Terakhir":      c.lastVisit ? fmtExportDate(c.lastVisit) : "",
      })),
      `laporan-customer-analytics-${params.startDate ?? "all"}-${params.endDate ?? "all"}`,
    );
  }

  if (isLoading) return <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>;
  if (isError)   return <ErrorBanner error={error} onRetry={() => refetch()} />;
  if (!data)     return null;

  const { summary, topCustomers } = data;

  return (
    <div className="space-y-4">
      {/* KPI */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: "Total Customer",   value: String(summary.totalCustomers), sub: "memiliki transaksi",   color: "text-purple-600",  icon: <Crown className="h-4 w-4" /> },
          { label: "Total Revenue",    value: formatCurrency(summary.totalRevenue), sub: Number(summary.returnTotal ?? 0) > 0 ? `invoice lunas − retur ${formatCurrency(summary.returnTotal ?? 0)}` : "dari invoice lunas", color: "text-emerald-600", icon: <TrendingUp className="h-4 w-4" /> },
          { label: "Rata-rata / Cust", value: formatCurrency(summary.avgPerCustomer), sub: "per customer", color: "text-blue-600",    icon: <Users className="h-4 w-4" /> },
          { label: "Total Transaksi",  value: String(summary.totalInvoices), sub: "invoice lunas", color: "text-amber-600",  icon: <Receipt className="h-4 w-4" /> },
        ].map(({ label, value, sub, color, icon }) => (
          <Card key={label}>
            <CardContent className="pt-4 pb-4">
              <div className={`flex items-center gap-1.5 mb-2 ${color}`}>{icon}<span className="text-xs font-medium">{label}</span></div>
              <p className="text-xl font-bold leading-tight">{value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Ranking table */}
      <Card>
        <CardHeader className="pb-2 pt-4">
          <CardTitle className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
            <Crown className="h-4 w-4 text-amber-500" />
            Top Customer ({topCustomers.length})
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs ml-auto" onClick={handleExport}>
              <Download className="h-3 w-3" /> CSV
            </Button>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/50">
                  <th className="px-4 py-2.5 text-center text-xs font-semibold text-muted-foreground w-10">#</th>
                  <th className="px-4 py-2.5 text-left text-xs font-semibold text-muted-foreground">Customer</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-muted-foreground">Kunjungan</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-green-700">Total Belanja</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-blue-700">Avg / Kunjungan</th>
                  <th className="px-4 py-2.5 text-right text-xs font-semibold text-muted-foreground">Terakhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {topCustomers.length === 0
                  ? <tr><td colSpan={6} className="px-4 py-12 text-center text-sm text-muted-foreground">Tidak ada data customer.</td></tr>
                  : topCustomers.map((c, i) => (
                    <tr key={c.customerId} className="hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-2.5 text-center">
                        {i < 3
                          ? <span className="text-base">{["🥇","🥈","🥉"][i]}</span>
                          : <span className="text-xs text-muted-foreground">{i + 1}</span>
                        }
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-sm">{c.customer?.name ?? "—"}</p>
                        {c.customer?.customerNo && <p className="text-xs text-muted-foreground">{c.customer.customerNo}</p>}
                        {c.customer?.mobilePhone && <p className="text-xs text-muted-foreground">{c.customer.mobilePhone}</p>}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium tabular-nums">{c.visitCount}</td>
                      <td className="px-4 py-2.5 text-right font-bold tabular-nums text-green-700">
                        {formatCurrency(c.totalSpent)}
                        {Number(c.returnTotal ?? 0) > 0 && (
                          <span className="block text-[11px] font-normal text-orange-700">retur {formatCurrency(c.returnTotal ?? 0)}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-blue-600">{formatCurrency(c.avgSpentPerVisit)}</td>
                      <td className="px-4 py-2.5 text-right text-xs text-muted-foreground">
                        {c.lastVisit
                          ? new Date(c.lastVisit).toLocaleDateString("id-ID", { timeZone: WIB_TZ, day: "2-digit", month: "short", year: "2-digit" })
                          : "—"}
                      </td>
                    </tr>
                  ))
                }
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── BPJS tab ──────────────────────────────────────────────────────────────────

function BpjsTab({ branchId }: { branchId?: string }) {
  const thisMonth = toWibDateStr().slice(0, 7);
  const [yearMonth, setYearMonth] = useState(thisMonth);

  const { data, isLoading, isError, error, refetch } = useBpjsReport({ branchId, yearMonth });

  if (!branchId) {
    return (
      <p className="py-12 text-center text-sm text-muted-foreground">Pilih cabang untuk melihat laporan BPJS.</p>
    );
  }

  const rows   = data?.data    ?? [];
  const totals = data?.totals;

  return (
    <div className="space-y-4">
      <DateFilterNotice />
      {/* Month picker (independent from global date range) */}
      <div className="flex items-center gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Bulan Penggajian</span>
          <input
            type="month"
            value={yearMonth}
            onChange={(e) => setYearMonth(e.target.value)}
            className="h-9 rounded-md border border-border bg-background px-3 text-sm"
          />
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          Menampilkan payroll status <span className="font-semibold">Disetujui</span> dan <span className="font-semibold">Dibayar</span>
        </p>
      </div>

      {isError ? (
        <ErrorBanner error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
      ) : rows.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Tidak ada data payroll untuk bulan ini.</p>
      ) : (
        <>
          {/* Summary cards */}
          {totals && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Total Dasar Upah BPJS", value: fmtRp(totals.baseSalary), color: "text-slate-700" },
                { label: "Total JHT (Tk.)", value: fmtRp(totals.bpjsJht),    color: "text-blue-600"  },
                { label: "Total JP (Tk.)",  value: fmtRp(totals.bpjsJp),     color: "text-indigo-600"},
                { label: "Total BPJS",      value: fmtRp(totals.totalBpjs),  color: "text-purple-700"},
              ].map(({ label, value, color }) => (
                <Card key={label}>
                  <CardContent className="pt-4 pb-4">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className={`text-base font-bold tabular-nums leading-tight mt-1 ${color}`}>{value}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* Detail table */}
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border bg-muted/50">
                      <th className="px-4 py-2.5 text-left font-medium text-muted-foreground">Karyawan</th>
                      <th className="px-4 py-2.5 text-right font-medium text-muted-foreground">Dasar Upah BPJS</th>
                      <th className="px-4 py-2.5 text-right font-medium text-blue-700">JHT (Tk.)</th>
                      <th className="px-4 py-2.5 text-right font-medium text-indigo-700">JP (Tk.)</th>
                      <th className="px-4 py-2.5 text-right font-medium text-purple-700">Total BPJS</th>
                      <th className="px-4 py-2.5 text-center font-medium text-muted-foreground">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.employee.id} className="border-b border-border hover:bg-muted/30">
                        <td className="px-4 py-3">
                          <p className="font-medium">{r.employee.name}</p>
                          {r.employee.employeeCode && <p className="text-xs text-muted-foreground">{r.employee.employeeCode}</p>}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{fmtRp(r.baseSalary)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-blue-600">{fmtRp(r.bpjsJht)}</td>
                        <td className="px-4 py-3 text-right tabular-nums text-indigo-600">{fmtRp(r.bpjsJp)}</td>
                        <td className="px-4 py-3 text-right tabular-nums font-semibold text-purple-700">{fmtRp(r.totalBpjs)}</td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                            r.status === "PAID" ? "bg-emerald-100 text-emerald-700" : "bg-blue-100 text-blue-700"
                          }`}>{r.status === "PAID" ? "Dibayar" : "Disetujui"}</span>
                        </td>
                      </tr>
                    ))}
                    {totals && (
                      <tr className="bg-muted/50 font-semibold">
                        <td className="px-4 py-2.5">Total ({rows.length} karyawan)</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{fmtRp(totals.baseSalary)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-blue-600">{fmtRp(totals.bpjsJht)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-indigo-600">{fmtRp(totals.bpjsJp)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-purple-700">{fmtRp(totals.totalBpjs)}</td>
                        <td />
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
