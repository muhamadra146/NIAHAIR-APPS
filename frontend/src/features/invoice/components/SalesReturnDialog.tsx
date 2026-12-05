// ── FIN-042: Form Retur Penjualan dari Invoice ───────────────────────────────
// Sama dengan Accurate "Retur dari: Faktur": pilih baris & qty, Pengembalian Barang
// (Dikembalikan / TIDAK / Sebagian), alasan, dan cara uang dikembalikan (Penerimaan minus).
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatCurrency } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { fetchPaymentMethods } from "@/features/settings/api/paymentMethod.api";
import { useCreateSalesReturn, useReturnable } from "../api/salesReturn.api";
import {
  GOODS_STATUS_LABEL,
  deriveGoodsStatus,
  hasStock,
  lineReturnAmount,
  refundPreview,
  type ReturnableLine,
  type SalesReturnGoodsStatus,
} from "../salesReturn";

interface Props {
  invoiceId:       string;
  open:            boolean;
  onOpenChange:    (open: boolean) => void;
  /** Cara bayar terakhir invoice — awal pilihan "Dikembalikan lewat" */
  defaultMethodId?: string;
}

const qtyNum = (s: string | undefined) => {
  const n = Number(String(s ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
};

/** Default per baris: barang kembali ke stok; bahan baku layanan dianggap terpakai */
const defaultReturned = (line: ReturnableLine) => line.itemType === "INVENTORY";

export function SalesReturnDialog({ invoiceId, open, onOpenChange, defaultMethodId }: Props) {
  const { data, isLoading, isError, error } = useReturnable(invoiceId, open);
  const { data: methods = [] } = useQuery({
    queryKey: ["payment-methods"],
    queryFn:  () => fetchPaymentMethods({ isActive: true, limit: 50 }).then((r) => r.data),
    enabled:  open,
  });
  const mutation = useCreateSalesReturn(invoiceId);

  const [qty, setQty]           = useState<Record<string, string>>({});
  const [mode, setMode]         = useState<SalesReturnGoodsStatus | null>(null);
  const [perLine, setPerLine]   = useState<Record<string, boolean>>({});
  const [reason, setReason]     = useState("");
  const [methodId, setMethodId] = useState(defaultMethodId ?? "");
  const [formError, setFormError] = useState<string | null>(null);

  const lines    = useMemo(() => data?.lines ?? [], [data]);
  const selected = lines.filter((l) => qtyNum(qty[l.invoiceItemId]) > 0);
  const stockLines = selected.filter(hasStock);
  const autoMode   = deriveGoodsStatus(stockLines.map(defaultReturned));
  const shownMode  = mode ?? autoMode;

  const returnedFlag = (l: ReturnableLine) => {
    if (shownMode === "RETURNED") return true;
    if (shownMode === "NOT_RETURNED") return false;
    return perLine[l.invoiceItemId] ?? defaultReturned(l);
  };

  const returnAmount = selected.reduce((s, l) => s + lineReturnAmount(l, qtyNum(qty[l.invoiceItemId])), 0);
  const outstanding  = Number(data?.outstandingAmount ?? 0);
  const preview      = refundPreview(data?.status ?? "PAID", outstanding, returnAmount);
  const overQty      = selected.find((l) => qtyNum(qty[l.invoiceItemId]) > Number(l.remainingQty) + 1e-9);
  const needsCommissionReview = selected.some((l) => l.hasCommission);

  function reset() {
    setQty({}); setMode(null); setPerLine({}); setReason(""); setFormError(null);
    setMethodId(defaultMethodId ?? "");
  }

  function close(v: boolean) {
    if (mutation.isPending) return;
    if (!v) reset();
    onOpenChange(v);
  }

  async function submit() {
    if (selected.length === 0)        { setFormError("Isi qty pada baris yang diretur"); return; }
    if (overQty)                      { setFormError(`Qty "${overQty.itemName}" melebihi sisa yang bisa diretur`); return; }
    if (preview.tooSmall)             { setFormError("Nilai retur lebih kecil dari sisa tagihan — ubah invoice-nya saja"); return; }
    if (reason.trim().length < 3)     { setFormError("Alasan wajib diisi (minimal 3 karakter)"); return; }
    if (preview.refund > 0 && !methodId) { setFormError("Pilih cara uang dikembalikan"); return; }
    setFormError(null);
    try {
      const ret = await mutation.mutateAsync({
        reason:          reason.trim(),
        paymentMethodId: preview.refund > 0 ? methodId : null,
        items: selected.map((l) => ({
          invoiceItemId: l.invoiceItemId,
          qty:           qtyNum(qty[l.invoiceItemId]),
          goodsReturned: hasStock(l) ? returnedFlag(l) : false,
        })),
      });
      toast.success(`Retur ${ret.returnNo} tersimpan${ret.accurateReturnNumber ? ` · Accurate ${ret.accurateReturnNumber}` : ""}`);
      reset();
      onOpenChange(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Gagal menyimpan retur");
    }
  }

  const pending = mutation.isPending;

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Retur Penjualan{data?.invoiceNo ? ` — ${data.invoiceNo}` : ""}</DialogTitle>
        </DialogHeader>

        {isLoading && <Skeleton className="h-40 w-full" />}
        {isError && <p className="text-sm text-destructive">{(error as Error)?.message ?? "Gagal memuat invoice"}</p>}

        {data && data.blocker && (
          <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">{data.blocker}</p>
        )}

        {data && !data.blocker && (
          <div className="space-y-4 text-sm">
            <p className="text-muted-foreground">
              Isi qty yang dikembalikan. Di Accurate dibuat <b>Retur Penjualan dari Faktur</b>
              {preview.refund > 0 && <> dan <b>Penerimaan minus</b> (uang keluar)</>}.
            </p>

            {/* Baris */}
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-xs text-muted-foreground">
                    <th className="px-3 py-2 text-left font-medium">Item</th>
                    <th className="hidden px-3 py-2 text-right font-medium sm:table-cell">Sisa</th>
                    <th className="px-3 py-2 text-right font-medium w-28">Qty retur</th>
                    <th className="px-3 py-2 text-right font-medium">Nilai</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l) => {
                    const remaining = Number(l.remainingQty);
                    const q = qtyNum(qty[l.invoiceItemId]);
                    const disabled = remaining <= 0 || pending;
                    const partial = shownMode === "PARTIALLY_RETURNED" && q > 0 && hasStock(l);
                    return (
                      <tr key={l.invoiceItemId} className="border-b align-top last:border-0">
                        <td className="px-3 py-2">
                          <p className="font-medium">{l.itemName}</p>
                          <p className="text-xs text-muted-foreground">
                            {l.itemCode} · {l.itemType === "INVENTORY" ? "Barang" : "Jasa"} · {l.qty} {l.unitName}
                            {Number(l.returnedQty) > 0 && <> · sudah diretur {l.returnedQty}</>}
                            <span className="sm:hidden"> · sisa {remaining > 0 ? l.remainingQty : "habis"}</span>
                          </p>
                          {l.materials.length > 0 && (
                            <p className="text-xs text-amber-700">
                              Bahan baku ikut diretur sebanding: {l.materials.map((m) => m.itemName).join(", ")}
                            </p>
                          )}
                          {partial && (
                            <label className="mt-1 flex items-center gap-1.5 text-xs">
                              <input
                                type="checkbox"
                                checked={returnedFlag(l)}
                                onChange={(e) => setPerLine((p) => ({ ...p, [l.invoiceItemId]: e.target.checked }))}
                              />
                              {l.itemType === "INVENTORY" ? "Barang kembali ke stok" : "Bahan baku kembali ke stok"}
                            </label>
                          )}
                        </td>
                        <td className="hidden px-3 py-2 text-right whitespace-nowrap sm:table-cell">{remaining > 0 ? l.remainingQty : "habis"}</td>
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-end gap-1">
                            <Input
                              type="number" inputMode="decimal" min={0} max={remaining} step="any"
                              className="h-8 w-16 text-right sm:w-20"
                              value={qty[l.invoiceItemId] ?? ""}
                              disabled={disabled}
                              onChange={(e) => setQty((p) => ({ ...p, [l.invoiceItemId]: e.target.value }))}
                              aria-label={`Qty retur ${l.itemName}`}
                            />
                            {remaining > 0 && (
                              <button
                                type="button" disabled={disabled}
                                className="text-xs text-primary underline-offset-2 hover:underline disabled:opacity-50"
                                onClick={() => setQty((p) => ({ ...p, [l.invoiceItemId]: l.remainingQty }))}
                              >
                                Semua
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          {q > 0 ? formatCurrency(lineReturnAmount(l, q)) : <span className="text-muted-foreground">{formatCurrency(l.remainingValue)}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pengembalian Barang — seperti Accurate */}
            {stockLines.length > 0 && (
              <fieldset className="space-y-1.5">
                <legend className="mb-1 font-medium">Pengembalian Barang</legend>
                {(Object.keys(GOODS_STATUS_LABEL) as SalesReturnGoodsStatus[]).map((m) => (
                  <label key={m} className="flex items-center gap-2">
                    <input type="radio" name="goods-status" checked={shownMode === m} disabled={pending} onChange={() => setMode(m)} />
                    {GOODS_STATUS_LABEL[m]}
                  </label>
                ))}
                <p className="text-xs text-muted-foreground">
                  Barang yang kembali masuk lagi ke gudang cabang. Barang rusak dicatat lewat Penyesuaian Stok seperti biasa.
                </p>
              </fieldset>
            )}

            {/* Ringkasan uang */}
            {selected.length > 0 && (
              <div className="space-y-1 rounded-md bg-muted/40 px-3 py-2">
                <div className="flex justify-between"><span>Nilai retur</span><span className="font-medium">{formatCurrency(returnAmount)}</span></div>
                {preview.coversOutstanding > 0 && !preview.tooSmall && (
                  <div className="flex justify-between text-muted-foreground"><span>Menutup sisa tagihan</span><span>− {formatCurrency(preview.coversOutstanding)}</span></div>
                )}
                <div className="flex justify-between border-t pt-1 font-semibold">
                  <span>Uang dikembalikan</span><span>{formatCurrency(preview.refund)}</span>
                </div>
                {preview.tooSmall && (
                  <p className="text-xs text-destructive">
                    Nilai retur lebih kecil dari sisa tagihan ({formatCurrency(outstanding)}). Untuk invoice yang belum lunas, ubah invoice-nya saja.
                  </p>
                )}
              </div>
            )}

            {preview.refund > 0 && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="return-method">Dikembalikan lewat *</Label>
                <select
                  id="return-method"
                  value={methodId}
                  onChange={(e) => setMethodId(e.target.value)}
                  disabled={pending}
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Pilih kas / bank</option>
                  {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="return-reason">Alasan *</Label>
              <textarea
                id="return-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                disabled={pending}
                rows={2}
                maxLength={300}
                placeholder="Contoh: Shampo rusak, client minta uang kembali"
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <p className="text-xs text-muted-foreground">Menjadi keterangan Retur & Penerimaan di Accurate.</p>
            </div>

            {needsCommissionReview && (
              <p className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
                Ada item berkomisi yang diretur. Komisi tidak dipotong otomatis — retur ini masuk daftar
                <b> Komisi → Perlu Ditinjau karena Retur</b> untuk diputuskan Finance.
              </p>
            )}

            {formError && <p className="text-sm text-destructive">{formError}</p>}
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" disabled={pending} onClick={() => close(false)}>Batal</Button>
          {data && !data.blocker && (
            <Button disabled={pending || selected.length === 0 || preview.tooSmall} onClick={submit}>
              {pending ? "Mengirim ke Accurate…" : "Simpan Retur"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
