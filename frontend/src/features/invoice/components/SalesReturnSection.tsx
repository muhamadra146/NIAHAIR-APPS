// ── FIN-042: Riwayat retur penjualan di detail invoice ───────────────────────
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { formatCurrency, formatDate } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { useCancelSalesReturn, useInvoiceReturns, useRetrySalesReturn } from "../api/salesReturn.api";
import { GOODS_STATUS_LABEL, RETURN_STATUS_LABEL, type SalesReturn } from "../salesReturn";

const STATUS_CLASS: Record<SalesReturn["status"], string> = {
  PENDING:   "border-amber-400 text-amber-700",
  POSTED:    "border-green-500 text-green-700",
  CANCELLED: "text-muted-foreground line-through",
};

interface Props {
  invoiceId: string;
  /** Super Admin / Owner / Manager — Kirim ulang retur yang belum selesai */
  canRetry:  boolean;
  /** Super Admin / Owner — Batalkan retur */
  canCancel: boolean;
}

export function SalesReturnSection({ invoiceId, canRetry, canCancel }: Props) {
  const { data: returns = [] } = useInvoiceReturns(invoiceId);
  const retry  = useRetrySalesReturn(invoiceId);
  const cancel = useCancelSalesReturn(invoiceId);
  const [target, setTarget] = useState<SalesReturn | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError]   = useState<string | null>(null);

  if (returns.length === 0) return null;

  async function doRetry(r: SalesReturn) {
    try {
      await retry.mutateAsync(r.id);
      toast.success(`Retur ${r.returnNo} selesai terkirim`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal mengirim retur");
    }
  }

  async function doCancel() {
    if (!target) return;
    if (reason.trim().length < 3) { setError("Alasan wajib diisi (minimal 3 karakter)"); return; }
    setError(null);
    try {
      await cancel.mutateAsync({ id: target.id, reason: reason.trim() });
      toast.success(`Retur ${target.returnNo} dibatalkan`);
      setTarget(null);
      setReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal membatalkan retur");
    }
  }

  return (
    <>
      <Card>
        <CardHeader className="pb-2 pt-4">
          <CardTitle className="text-sm font-semibold">Retur Penjualan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 pt-0 pb-3">
          {returns.map((r) => {
            const lines = r.items.filter((i) => !i.isMaterial);
            const materials = r.items.filter((i) => i.isMaterial);
            return (
              <div key={r.id} className="space-y-1.5 rounded bg-muted/40 px-3 py-2 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium">
                      <span className="font-mono">{r.returnNo}</span> · {formatDate(r.returnDate)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {GOODS_STATUS_LABEL[r.goodsStatus]}
                      {r.createdByEmployee?.name && <> · oleh {r.createdByEmployee.name}</>}
                      {(r.accurateReturnNumber || r.accurateRefundReceiptNumber) && (
                        <> · Accurate {[r.accurateReturnNumber, r.accurateRefundReceiptNumber].filter(Boolean).join(" · ")}</>
                      )}
                    </p>
                  </div>
                  <Badge variant="outline" className={`text-xs ${STATUS_CLASS[r.status]}`}>{RETURN_STATUS_LABEL[r.status]}</Badge>
                </div>

                <ul className="text-xs">
                  {lines.map((i) => (
                    <li key={i.id} className="flex justify-between gap-2">
                      <span>
                        {i.item?.name} × {Number(i.qty)}
                        {i.item?.itemType === "INVENTORY" && <span className="text-muted-foreground"> · {i.goodsReturned ? "kembali ke stok" : "tidak kembali ke stok"}</span>}
                      </span>
                      <span>{formatCurrency(i.amount)}</span>
                    </li>
                  ))}
                  {materials.length > 0 && (
                    <li className="text-muted-foreground">
                      Bahan baku: {materials.map((m) => `${m.item?.name} ${Number(m.qty)}${m.goodsReturned ? " (kembali ke stok)" : ""}`).join(", ")}
                    </li>
                  )}
                </ul>

                <div className="flex flex-wrap justify-between gap-2 text-xs">
                  <span>Nilai retur <b>{formatCurrency(r.returnAmount)}</b></span>
                  {Number(r.refundAmount) > 0 && (
                    <span>Uang kembali <b>{formatCurrency(r.refundAmount)}</b>{r.refundPaymentMethod?.name ? ` · ${r.refundPaymentMethod.name}` : ""}</span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">Alasan: {r.reason}</p>
                {r.commissionReview === "PENDING" && r.status === "POSTED" && (
                  <p className="text-xs text-blue-700">Komisi menunggu ditinjau Finance</p>
                )}
                {r.commissionReview === "DONE" && (
                  <p className="text-xs text-muted-foreground">Komisi sudah ditinjau{r.commissionReviewNotes ? `: ${r.commissionReviewNotes}` : ""}</p>
                )}
                {r.status === "CANCELLED" && (
                  <p className="text-xs text-muted-foreground">Dibatalkan {r.cancelledAt ? formatDate(r.cancelledAt) : ""}{r.cancelReason ? ` — ${r.cancelReason}` : ""}</p>
                )}
                {r.status === "PENDING" && (
                  <p className="text-xs text-amber-700">
                    Belum selesai terkirim ke Accurate. Kirim ulang, atau batalkan bila tidak jadi.
                  </p>
                )}

                {r.status !== "CANCELLED" && (canRetry || canCancel) && (
                  <div className="flex justify-end gap-2 pt-1">
                    {r.status === "PENDING" && canRetry && (
                      <Button size="sm" variant="outline" disabled={retry.isPending} onClick={() => doRetry(r)}>
                        {retry.isPending ? "Mengirim…" : "Kirim ulang"}
                      </Button>
                    )}
                    {canCancel && (
                      <Button
                        size="sm" variant="ghost"
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => { setTarget(r); setReason(""); setError(null); }}
                      >
                        Batalkan retur
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Dialog open={!!target} onOpenChange={(v) => { if (!v && !cancel.isPending) setTarget(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Batalkan Retur {target?.returnNo}?</DialogTitle></DialogHeader>
          <div className="space-y-3 py-1 text-sm text-muted-foreground">
            <p>
              Retur Penjualan{Number(target?.refundAmount ?? 0) > 0 && " dan Penerimaan minus"} di Accurate dihapus,
              {target?.items.some((i) => i.inventoryMovementId) && " barang yang sudah masuk stok dikeluarkan lagi,"} dan
              sisa tagihan invoice dihitung ulang. Uang yang sudah dikembalikan ke client tidak ditarik otomatis.
            </p>
            {target?.commissionReview === "DONE" && (
              <p className="text-amber-700">
                Komisi retur ini sudah ditinjau. Koreksi komisi yang sudah dibuat Finance harus dikembalikan manual.
              </p>
            )}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cancel-return-reason" className="text-foreground">Alasan *</Label>
              <textarea
                id="cancel-return-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={cancel.isPending}
                rows={2}
                maxLength={300}
                placeholder="Contoh: Salah pilih barang"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            {error && <p className="text-destructive">{error}</p>}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" disabled={cancel.isPending} onClick={() => setTarget(null)}>Kembali</Button>
            <Button variant="destructive" disabled={cancel.isPending} onClick={doCancel}>
              {cancel.isPending ? "Memproses…" : "Ya, Batalkan Retur"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
