import { useMemo, useState } from "react";
import { Info, Plus, Upload } from "lucide-react";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { EmptyState } from "@/components/common/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/lib/toast";
import { toWibDateStr, WIB_TZ } from "@/lib/utils";
import { useEmployees } from "@/features/settings/hooks";
import { fetchEmployees } from "@/features/employee/api";
import { ImportExcelDialog } from "@/features/employee/components/ImportExcelDialog";
import { downloadImportTemplate } from "@/features/employee/employeeImport";
import { usePriorIncomes, useCreatePriorIncome, useUpdatePriorIncome, useDeletePriorIncome, useImportPriorIncomes } from "../hooks";
import type { PriorIncome, PriorIncomeAmounts } from "../types";
import { fmtTaxPeriod } from "../types";

// Gaji Sebelum Aplikasi (PAY-041, keputusan owner 2026-12-04).
// Gaji yang dibayar di luar aplikasi pada tahun pajak yang sama dicatat per masa pajak (baris A1),
// agar PPh 21 masa terakhir (Desember / resign) & bukti potong A1 menghitung setahun penuh.
// Tidak dibayar ulang dan tidak dikirim ke Accurate.

const MIN_TAX_PERIOD = "2027-01";

const fmtRp = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);
const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("id-ID", { timeZone: WIB_TZ, day: "2-digit", month: "short", year: "numeric" });
const num = (v: number | string | null | undefined) => Number(v ?? 0);

const apiError = (e: unknown, fallback: string): string =>
  (e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? (e as Error)?.message ?? fallback;

const AMOUNT_FIELDS: { key: keyof PriorIncomeAmounts; label: string; hint: string }[] = [
  { key: "salary",              label: "Gaji",                  hint: "Gaji pokok yang dibayar, sudah dikurangi potongan alpha/terlambat" },
  { key: "otherAllowance",      label: "Tunjangan Lainnya",     hint: "Tunjangan, makan, transport, lembur, komisi" },
  { key: "insurancePremium",    label: "Premi BPJS Perusahaan", hint: "BPJS Kesehatan + JKK + JKM (+ JKP) bagian perusahaan" },
  { key: "bonus",               label: "Bonus / THR",           hint: "Bonus, insentif, THR" },
  { key: "pensionContribution", label: "Iuran JHT + JP",        hint: "JHT + JP yang dipotong dari karyawan" },
  { key: "pph21Withheld",       label: "PPh 21 Dipotong",       hint: "PPh 21 yang sudah dipotong & disetor untuk masa ini" },
];

/** Langkah untuk slip aplikasi di masa yang sama (Hitung Ulang) — tampil cukup lama agar terbaca */
const showWarnings = (warnings?: string[]) => warnings?.forEach((w) => toast.warning(w, { duration: 10000 }));

const filterCls =
  "h-9 rounded-xl border border-slate-200 bg-white shadow-sm text-sm transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-ring/30";
const thCls = "px-3 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap";
const tdCls = "px-3 py-3 whitespace-nowrap";

// ── Form tambah / ubah ────────────────────────────────────────────────────────

interface FormProps {
  /** Data yang diubah; kosong = tambah baru */
  row:       PriorIncome | null;
  employees: { id: string; name: string; employeeCode: string | null }[];
  maxPeriod: string;
  onClose:   () => void;
}

function PriorIncomeFormDialog({ row, employees, maxPeriod, onClose }: FormProps) {
  const createMut = useCreatePriorIncome();
  const updateMut = useUpdatePriorIncome();
  const [employeeId, setEmployeeId] = useState(row?.employeeId ?? "");
  const [taxPeriod, setTaxPeriod]   = useState(row?.taxPeriod ?? "");
  const [amounts, setAmounts] = useState<Record<keyof PriorIncomeAmounts, string>>(() =>
    Object.fromEntries(AMOUNT_FIELDS.map((f) => [f.key, row ? String(num(row[f.key])) : ""])) as Record<keyof PriorIncomeAmounts, string>);
  const [notes, setNotes] = useState(row?.notes ?? "");
  // Masa yang sudah ada slip aplikasinya: hanya pembayaran terpisah (mis. THR), wajib dicentang
  const [separatePayment, setSeparatePayment] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPending = createMut.isPending || updateMut.isPending;

  const toNumber = (k: keyof PriorIncomeAmounts) => (amounts[k].trim() === "" ? 0 : Number(amounts[k]));
  const values: PriorIncomeAmounts = {
    salary: toNumber("salary"), otherAllowance: toNumber("otherAllowance"), insurancePremium: toNumber("insurancePremium"),
    bonus: toNumber("bonus"), pensionContribution: toNumber("pensionContribution"), pph21Withheld: toNumber("pph21Withheld"),
  };
  const gross  = values.salary + values.otherAllowance + values.insurancePremium + values.bonus;

  const submit = async () => {
    if (!row && !employeeId) return setError("Pilih karyawan");
    if (!row && !taxPeriod)  return setError("Isi masa pajak");
    if (!row && taxPeriod < MIN_TAX_PERIOD) return setError("Hanya untuk masa pajak mulai Januari 2027");
    if (!row && taxPeriod > maxPeriod)      return setError("Masa pajak tidak boleh di masa depan");
    const bad = AMOUNT_FIELDS.find((f) => !Number.isFinite(values[f.key]) || values[f.key] < 0);
    if (bad) return setError(`${bad.label} harus angka 0 atau lebih`);
    setError(null);
    try {
      const payload = { ...values, notes: notes.trim() || null };
      const saved = row
        ? await updateMut.mutateAsync({ id: row.id, input: payload })
        : await createMut.mutateAsync({ ...payload, employeeId, taxPeriod, separatePayment });
      toast.success(row ? "Data diperbarui" : "Data disimpan");
      showWarnings(saved.warnings);
      onClose();
    } catch (e) {
      setError(apiError(e, "Gagal menyimpan"));
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !isPending) onClose(); }}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{row ? "Ubah Gaji Sebelum Aplikasi" : "Tambah Gaji Sebelum Aplikasi"}</DialogTitle>
          <DialogDescription>Isi dari slip gaji / bukti potong bulanan yang sudah dilaporkan untuk masa itu.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="prior-employee">Karyawan <span className="text-destructive">*</span></Label>
              {row ? (
                <Input id="prior-employee" value={`${row.employee.name} (${row.employee.employeeCode})`} disabled />
              ) : (
                <select id="prior-employee" value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                  <option value="">— Pilih karyawan —</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.employeeCode})</option>)}
                </select>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="prior-period">Masa Pajak <span className="text-destructive">*</span></Label>
              <Input id="prior-period" type="month" min={MIN_TAX_PERIOD} max={maxPeriod} value={taxPeriod}
                disabled={!!row} onChange={(e) => setTaxPeriod(e.target.value)} />
              <p className="text-[11px] text-muted-foreground">Bulan gaji DIBAYAR (gaji Des 2026 dibayar 1 Jan 2027 = Januari 2027)</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {AMOUNT_FIELDS.map((f) => (
              <div key={f.key} className="space-y-1.5">
                <Label className="text-xs" htmlFor={`prior-${f.key}`}>{f.label} (Rp)</Label>
                <Input id={`prior-${f.key}`} type="number" min={0} step={1000} placeholder="0" value={amounts[f.key]}
                  onChange={(e) => setAmounts((a) => ({ ...a, [f.key]: e.target.value }))} />
                <p className="text-[11px] text-muted-foreground">{f.hint}</p>
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
            Bruto pajak masa ini (gaji + tunjangan lainnya + premi + bonus): <span className="font-semibold tabular-nums">{fmtRp(Number.isFinite(gross) ? gross : 0)}</span>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="prior-notes">Catatan</Label>
            <Input id="prior-notes" maxLength={200} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="cth: Gaji Desember 2026, dibayar 1 Jan 2027" />
          </div>

          {row ? (
            row.appSlipInSameMasa && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Pembayaran terpisah: masa ini juga punya slip gaji di aplikasi. Setelah diubah, hitung ulang slip itu bila masih Draft.
              </p>
            )
          ) : (
            <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              <input type="checkbox" className="mt-0.5" checked={separatePayment} onChange={(e) => setSeparatePayment(e.target.checked)} />
              <span>
                <strong>Pembayaran terpisah</strong> — centang HANYA bila masa ini sudah ada slip gaji di aplikasi dan yang diisi adalah
                pembayaran lain yang dibayar di luar aplikasi (mis. THR). Gaji yang sama jangan diisi dua kali.
              </span>
            </label>
          )}
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isPending}>Batal</Button>
          <Button size="sm" onClick={submit} disabled={isPending}>{isPending ? "Menyimpan…" : "Simpan"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Halaman ───────────────────────────────────────────────────────────────────

export function PriorIncomePage() {
  const today       = toWibDateStr();
  const maxPeriod   = today.slice(0, 7);
  const currentYear = Number(today.slice(0, 4));
  const yearOptions = Array.from({ length: 4 }, (_, i) => String(Math.max(currentYear, 2027) - i)).filter((y) => Number(y) >= 2027);

  const [year, setYear]           = useState(yearOptions[0] ?? "2027");
  const [formRow, setFormRow]     = useState<PriorIncome | null | undefined>(undefined);
  const [deleting, setDeleting]   = useState<PriorIncome | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const { data, isLoading } = usePriorIncomes({ year });
  const deleteMut = useDeletePriorIncome();
  const importMut = useImportPriorIncomes();
  // Termasuk karyawan yang sudah keluar: gaji sebelum resign tetap masuk A1
  const { data: empData } = useEmployees({ limit: 500 });
  const employees = useMemo(
    () => [...(empData?.data ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [empData],
  );

  const rows = data?.data ?? [];
  const totals = rows.reduce(
    (t, r) => ({ gross: t.gross + num(r.gross), pph21: t.pph21 + num(r.pph21Withheld) }),
    { gross: 0, pph21: 0 },
  );

  async function downloadTemplate() {
    const { data: all } = await fetchEmployees({ limit: 2000 });
    await downloadImportTemplate("priorIncome", {
      employees: all.map((e) => ({ code: e.employeeCode, name: e.name })).sort((a, b) => a.code.localeCompare(b.code)),
    });
  }

  async function runImport(importRows: Record<string, string | number | null>[]): Promise<number> {
    const res = await importMut.mutateAsync(importRows);
    toast.success(`${res.count} data gaji sebelum aplikasi berhasil diimpor`);
    return res.count;
  }

  return (
    <PageContainer>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Gaji Sebelum Aplikasi</h1>
          <p className="text-sm text-muted-foreground">Gaji yang dibayar di luar aplikasi pada tahun pajak yang sama — untuk PPh 21 Desember / resign & bukti potong A1</p>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs text-blue-800">
          <Info className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p>Isi <strong>hanya</strong> masa pajak yang gajinya dibayar di luar aplikasi, mulai masa Januari 2027. Masa pajak = bulan gaji <strong>dibayar</strong>, bukan bulan kerja.</p>
            <p>Contoh: aplikasi dipakai mulai 10 Januari 2027. Gaji Desember 2026 sudah dibayar 1 Januari 2027 di luar aplikasi → isi satu baris masa <strong>Januari 2027</strong> dari slip & bukti potong bulanannya.</p>
            <p>Data ini tidak dibayar ulang dan tidak dikirim ke Accurate. Dipakai otomatis saat slip masa terakhir dihitung (Desember / resign) dan di Laporan PPh 21 tab A1. Setelah PPh 21 tahunan disetujui, data tahun itu terkunci.</p>
            <p>Masa yang sudah ada slip gaji di aplikasi: isi hanya <strong>pembayaran terpisah</strong> yang dibayar di luar aplikasi (mis. THR) dan centang "Pembayaran terpisah". PPh 21 slip masa itu dihitung dari total keduanya — klik Hitung Ulang di slipnya bila masih Draft.</p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400 mb-1">Tahun Pajak</p>
            <select value={year} onChange={(e) => setYear(e.target.value)} className={`${filterCls} px-3 w-28`}>
              {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" /> Impor Excel
            </Button>
            <Button size="sm" className="gap-1.5" onClick={() => setFormRow(null)}>
              <Plus className="h-4 w-4" /> Tambah
            </Button>
          </div>
        </div>

        {isLoading ? (
          <Skeleton className="h-40 w-full rounded-2xl" />
        ) : rows.length === 0 ? (
          <EmptyState title={`Belum ada data tahun ${year}`} description="Tambah satu per satu atau impor dari Excel." />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-100 bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/60 text-left">
                <tr>
                  <th className={thCls}>Karyawan</th>
                  <th className={thCls}>Masa Pajak</th>
                  {AMOUNT_FIELDS.slice(0, 4).map((f) => <th key={f.key} className={`${thCls} text-right`}>{f.label}</th>)}
                  <th className={`${thCls} text-right`}>Bruto</th>
                  {AMOUNT_FIELDS.slice(4).map((f) => <th key={f.key} className={`${thCls} text-right`}>{f.label}</th>)}
                  <th className={thCls}>Catatan</th>
                  <th className={thCls}></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className={tdCls}>
                      <p className="font-medium text-slate-800">{r.employee.name}</p>
                      <p className="text-xs text-slate-400">{r.employee.employeeCode}</p>
                    </td>
                    <td className={tdCls}>
                      <p>{fmtTaxPeriod(r.taxPeriod)}</p>
                      {r.appSlipInSameMasa && (
                        <span className="mt-0.5 inline-block rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700"
                          title="Masa ini juga punya slip gaji di aplikasi — PPh 21 slip itu dihitung dari total">
                          Pembayaran terpisah
                        </span>
                      )}
                    </td>
                    {AMOUNT_FIELDS.slice(0, 4).map((f) => <td key={f.key} className={`${tdCls} text-right tabular-nums`}>{fmtRp(num(r[f.key]))}</td>)}
                    <td className={`${tdCls} text-right tabular-nums font-semibold`}>{fmtRp(num(r.gross))}</td>
                    {AMOUNT_FIELDS.slice(4).map((f) => <td key={f.key} className={`${tdCls} text-right tabular-nums`}>{fmtRp(num(r[f.key]))}</td>)}
                    <td className="px-3 py-3 min-w-[12rem]">
                      {r.notes && <p className="text-xs text-slate-600">{r.notes}</p>}
                      <p className="text-[11px] text-slate-400">
                        {r.creator?.employee?.name ?? r.creator?.email ?? "—"} · {fmtDate(r.createdAt)}
                      </p>
                    </td>
                    <td className={`${tdCls} text-xs`}>
                      <div className="flex gap-3">
                        <button type="button" className="text-primary hover:underline" onClick={() => setFormRow(r)}>Ubah</button>
                        <button type="button" className="text-red-500 hover:underline" onClick={() => setDeleting(r)}>Hapus</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-slate-50/60 font-semibold">
                <tr>
                  <td className={tdCls} colSpan={6}>Total {rows.length} baris</td>
                  <td className={`${tdCls} text-right tabular-nums`}>{fmtRp(totals.gross)}</td>
                  <td className={tdCls}></td>
                  <td className={`${tdCls} text-right tabular-nums`}>{fmtRp(totals.pph21)}</td>
                  <td className={tdCls} colSpan={2}></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>

      {formRow !== undefined && (
        <PriorIncomeFormDialog key={formRow?.id ?? "new"} row={formRow} employees={employees} maxPeriod={maxPeriod} onClose={() => setFormRow(undefined)} />
      )}

      <Dialog open={!!deleting} onOpenChange={(v) => { if (!v && !deleteMut.isPending) setDeleting(null); }}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-xl sm:rounded-lg">
          <DialogHeader>
            <DialogTitle>Hapus Data</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            Hapus gaji sebelum aplikasi <strong>{deleting?.employee.name}</strong> masa {deleting && fmtTaxPeriod(deleting.taxPeriod)}?
            PPh 21 masa terakhir & A1 tidak lagi menghitung masa ini.
          </p>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDeleting(null)} disabled={deleteMut.isPending}>Batal</Button>
            <Button variant="destructive" size="sm" disabled={deleteMut.isPending}
              onClick={async () => {
                if (!deleting) return;
                try {
                  const res = await deleteMut.mutateAsync(deleting.id);
                  toast.success("Data dihapus");
                  showWarnings(res?.warnings);
                  setDeleting(null);
                } catch (e) {
                  toast.error(apiError(e, "Gagal menghapus"));
                }
              }}>
              {deleteMut.isPending ? "Menghapus…" : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {importOpen && (
        <ImportExcelDialog
          open
          onOpenChange={(o) => { if (!o) setImportOpen(false); }}
          kind="priorIncome"
          title="Impor Gaji Sebelum Aplikasi"
          description="Satu baris = satu karyawan satu masa pajak. Bila ada kesalahan, tidak ada data yang disimpan."
          onDownloadTemplate={downloadTemplate}
          onImport={runImport}
          unit="baris"
        />
      )}
    </PageContainer>
  );
}
