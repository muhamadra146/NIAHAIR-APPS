// Tarik Saldo DP dari Accurate (FIN-041, keputusan owner 2026-12-04): pratinjau dulu (hanya membaca),
// baru tarik. Hanya DP yang sudah Lunas dan masih bersisa; yang Belum Lunas dilaporkan; aman diulang.
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Eye, Loader2, CheckCircle2, AlertTriangle, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { previewOpeningDeposits, pullOpeningDeposits, type OpeningDepositItem, type OpeningDepositResult } from "../api";

interface Props {
  open:         boolean;
  onOpenChange: (open: boolean) => void;
}

function errMessage(err: unknown) {
  const r = (err as { response?: { data?: { message?: string } } })?.response;
  return r?.data?.message ?? (err instanceof Error ? err.message : "Terjadi kesalahan");
}

function ItemTable({ items, extra }: { items: OpeningDepositItem[]; extra: "remaining" | "reason" }) {
  return (
    <div className="max-h-52 overflow-auto rounded-lg border border-slate-200">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-slate-50 text-left text-slate-500">
          <tr>
            <th className="px-3 py-2 font-semibold">Faktur DP</th>
            <th className="px-3 py-2 font-semibold">Pelanggan</th>
            <th className="px-3 py-2 font-semibold text-right">{extra === "remaining" ? "Sisa" : "Masalah"}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.map((x) => (
            <tr key={x.accurateId}>
              <td className="px-3 py-1.5 font-mono text-slate-700">{x.number}</td>
              <td className="px-3 py-1.5 text-slate-700">{x.customerName ?? "—"}{x.customerNo ? <span className="text-slate-400"> · {x.customerNo}</span> : null}</td>
              <td className={`px-3 py-1.5 ${extra === "remaining" ? "text-right tabular-nums text-slate-800" : "text-slate-600"}`}>
                {extra === "remaining" ? formatCurrency(x.remainingAmount ?? 0) : x.reason}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OpeningDepositDialog({ open, onOpenChange }: Props) {
  const qc = useQueryClient();
  const [result, setResult]   = useState<OpeningDepositResult | null>(null);
  const [mode, setMode]       = useState<"preview" | "pulled">("preview");
  const [loading, setLoading] = useState<"preview" | "pull" | null>(null);
  const [error, setError]     = useState<string | null>(null);

  function close(next: boolean) {
    if (loading) return;
    if (!next) { setResult(null); setMode("preview"); setError(null); }
    onOpenChange(next);
  }

  async function runPreview() {
    setLoading("preview");
    setError(null);
    try {
      setResult(await previewOpeningDeposits());
      setMode("preview");
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(null);
    }
  }

  async function runPull() {
    setLoading("pull");
    setError(null);
    try {
      const res = await pullOpeningDeposits();
      setResult(res);
      setMode("pulled");
      await qc.invalidateQueries({ queryKey: ["deposits"] });
      toast.success(`${res.pulledCount ?? 0} saldo DP berhasil ditarik dari Accurate`);
    } catch (err) {
      setError(errMessage(err));
    } finally {
      setLoading(null);
    }
  }

  const readyCount = result?.ready.length ?? 0;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Tarik Saldo DP dari Accurate</DialogTitle>
          <DialogDescription>
            Mengambil Faktur Uang Muka di Accurate yang <strong>sudah Lunas</strong> dan <strong>masih bersisa</strong>, lalu mencatatnya
            sebagai deposit saldo awal sebesar sisanya. DP yang sudah habis tidak diambil. Aman dijalankan ulang — DP yang sudah ada dilewati.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!result && !loading && (
            <p className="text-sm text-slate-600">
              Mulai dengan <strong>Lihat Pratinjau</strong>: aplikasi hanya membaca Accurate, belum ada yang disimpan.
            </p>
          )}

          {loading && (
            <p className="flex items-center gap-2 text-sm text-slate-600">
              <Loader2 className="h-4 w-4 animate-spin" />
              {loading === "preview" ? "Membaca Faktur Uang Muka dari Accurate… (bisa 1–3 menit, jangan tutup jendela ini)" : "Menarik saldo DP… jangan tutup jendela ini"}
            </p>
          )}

          {result && !loading && (
            <>
              {mode === "pulled" && (
                <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> {result.pulledCount ?? 0} saldo DP tersimpan ({formatCurrency(result.readyTotal)}).
                </p>
              )}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5">
                  <p className="text-xs text-emerald-700">{mode === "pulled" ? "Ditarik" : "Siap ditarik"}</p>
                  <p className="text-lg font-semibold text-emerald-800">{readyCount}</p>
                  <p className="text-xs tabular-nums text-emerald-700">{formatCurrency(result.readyTotal)}</p>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5">
                  <p className="text-xs text-amber-700">Belum Lunas</p>
                  <p className="text-lg font-semibold text-amber-800">{result.unpaid.length}</p>
                  <p className="text-xs tabular-nums text-amber-700">{formatCurrency(result.unpaidTotal)}</p>
                </div>
                <div className="rounded-lg border border-red-200 bg-red-50 p-2.5">
                  <p className="text-xs text-red-700">Bermasalah</p>
                  <p className="text-lg font-semibold text-red-800">{result.problems.length}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <p className="text-xs text-slate-600">Sudah ada di aplikasi</p>
                  <p className="text-lg font-semibold text-slate-800">{result.alreadyInApp}</p>
                </div>
              </div>

              {readyCount > 0 && (
                <section className="space-y-1.5">
                  <p className="text-sm font-medium text-slate-800">{mode === "pulled" ? "Yang ditarik" : "Siap ditarik"}</p>
                  <ItemTable items={result.ready} extra="remaining" />
                </section>
              )}
              {result.unpaid.length > 0 && (
                <section className="space-y-1.5">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-amber-800">
                    <Clock className="h-4 w-4" /> Belum Lunas — tidak ditarik
                  </p>
                  <p className="text-xs text-slate-500">Selesaikan pembayarannya di Accurate, lalu jalankan fitur ini lagi.</p>
                  <ItemTable items={result.unpaid} extra="remaining" />
                </section>
              )}
              {result.problems.length > 0 && (
                <section className="space-y-1.5">
                  <p className="flex items-center gap-1.5 text-sm font-medium text-red-700">
                    <AlertTriangle className="h-4 w-4" /> Bermasalah — perbaiki lalu jalankan lagi
                  </p>
                  <ItemTable items={result.problems} extra="reason" />
                </section>
              )}
            </>
          )}

          {error && (
            <p className="flex items-start gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </p>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => close(false)} disabled={!!loading}>Tutup</Button>
          {mode === "preview" && (
            <Button variant="outline" onClick={runPreview} disabled={!!loading}>
              <Eye className="mr-2 h-4 w-4" /> {result ? "Pratinjau Ulang" : "Lihat Pratinjau"}
            </Button>
          )}
          {mode === "preview" && result && readyCount > 0 && (
            <Button onClick={runPull} disabled={!!loading}>
              <Download className="mr-2 h-4 w-4" /> Tarik {readyCount} DP Sekarang
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
