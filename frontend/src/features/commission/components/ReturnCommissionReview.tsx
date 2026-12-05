// ── FIN-042 / 27f B: komisi jasa yang diretur — ditinjau Finance, tidak dipotong otomatis ──
// Usulan potongan = komisi × bagian yang diretur. Finance memutuskan sendiri komisi mana
// yang dipotong (biasanya hanya yang dikomplain), lewat cara yang sudah ada:
//   · belum masuk slip gaji → Override di Kalkulator Komisi
//   · sudah dibayar          → Item Gaji Manual "Koreksi Kelebihan Bayar" di slip berikutnya
// lalu menandai retur ini "Sudah ditinjau" beserta catatannya.
import { useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, Undo2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatCurrency, formatDate } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { useCommissionReview, useMarkCommissionReviewed } from "@/features/invoice/api/salesReturn.api";
import type { CommissionReviewRow } from "@/features/invoice/salesReturn";

const STATUS_LABEL: Record<string, string> = {
  PENDING: "Menunggu", APPROVED: "Disetujui", PAID: "Dibayar", REJECTED: "Ditolak",
};

export function ReturnCommissionReview({ branchId, canReview }: { branchId?: string; canReview: boolean }) {
  const { data: rows = [] } = useCommissionReview("PENDING", branchId);
  const mark = useMarkCommissionReviewed();
  const [open, setOpen]     = useState(true);
  const [target, setTarget] = useState<CommissionReviewRow | null>(null);
  const [notes, setNotes]   = useState("");
  const [error, setError]   = useState<string | null>(null);

  if (rows.length === 0) return null;

  async function submit() {
    if (!target) return;
    if (notes.trim().length < 3) { setError("Catatan wajib diisi (minimal 3 karakter)"); return; }
    try {
      await mark.mutateAsync({ id: target.id, notes: notes.trim() });
      toast.success(`Komisi retur ${target.returnNo} ditandai sudah ditinjau`);
      setTarget(null);
      setNotes("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan");
    }
  }

  return (
    <div className="rounded-xl border border-blue-200 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 px-5 py-3 bg-blue-50/60 text-left hover:bg-blue-50 transition-colors"
      >
        <span className="flex items-center gap-2">
          <Undo2 className="h-4 w-4 text-blue-700" />
          <span className="text-xs font-semibold uppercase tracking-wide text-blue-800">Perlu Ditinjau karena Retur</span>
          <span className="rounded-full border border-blue-200 bg-blue-100 px-1.5 py-0 text-[11px] font-semibold text-blue-800">{rows.length}</span>
          <span className="hidden sm:inline text-xs text-muted-foreground">Komisi tidak dipotong otomatis — pilih yang dipotong</span>
        </span>
        <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="divide-y divide-border">
          {rows.map((r) => (
            <div key={r.id} className="space-y-2 px-5 py-3 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {r.returnNo} · <Link to={`/invoices/${r.invoice.id}`} className="text-primary hover:underline">{r.invoice.invoiceNo}</Link>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {r.customer.name} · {r.branch.name} · retur {formatDate(r.returnDate)} · {formatCurrency(r.returnAmount)}
                  </p>
                  <p className="text-xs text-muted-foreground">Alasan: {r.reason}</p>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Button size="sm" variant="outline" asChild>
                    <Link to={`/generate-komisi/${r.invoice.id}/calculator`}>Kalkulator</Link>
                  </Button>
                  {canReview && (
                    <Button size="sm" onClick={() => { setTarget(r); setNotes(""); setError(null); }}>Sudah ditinjau</Button>
                  )}
                </div>
              </div>

              {r.lines.map((l) => (
                <div key={l.invoiceItemId} className="rounded bg-muted/40 px-3 py-2">
                  <p className="text-xs font-medium">
                    {l.itemName} — diretur {Number(l.qty)} dari {Number(l.lineQty)} · {formatCurrency(l.amount)}
                  </p>
                  {l.commissions.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Komisi belum dihitung — saat menghitung, sesuaikan dengan retur ini.</p>
                  ) : (
                    <table className="mt-1 w-full text-xs">
                      <thead>
                        <tr className="text-muted-foreground">
                          <th className="text-left font-normal">Staf</th>
                          <th className="text-left font-normal">Status</th>
                          <th className="text-right font-normal">Komisi</th>
                          <th className="text-right font-normal">Usulan potongan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {l.commissions.map((c) => (
                          <tr key={c.id}>
                            <td>{c.employee.name}</td>
                            <td>
                              {STATUS_LABEL[c.status] ?? c.status}
                              {c.inPayroll && c.status !== "PAID" && " · sudah di slip"}
                              {c.isManualOverride && " · override"}
                            </td>
                            <td className="text-right tabular-nums">{formatCurrency(c.commissionAmount)}</td>
                            <td className="text-right tabular-nums">{formatCurrency(c.proposedCut)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ))}
              <p className="text-[11px] text-muted-foreground">
                Belum masuk slip gaji → Override di Kalkulator. Sudah dibayar → Item Gaji Manual "Koreksi Kelebihan Bayar" di slip berikutnya.
              </p>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!target} onOpenChange={(o) => { if (!o && !mark.isPending) setTarget(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Komisi retur {target?.returnNo} sudah ditinjau?</DialogTitle></DialogHeader>
          <div className="space-y-2 text-sm">
            <Label htmlFor="review-notes">Catatan keputusan *</Label>
            <textarea
              id="review-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={mark.isPending}
              rows={3}
              maxLength={300}
              placeholder="Contoh: Komisi Sari dipotong Rp 75.000 lewat override; asisten tidak dipotong"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {error && <p className="text-destructive">{error}</p>}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" size="sm" disabled={mark.isPending} onClick={() => setTarget(null)}>Batal</Button>
            <Button size="sm" disabled={mark.isPending} onClick={submit}>
              {mark.isPending ? <><Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />Menyimpan...</> : "Simpan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
