import { useEffect, useState } from "react";
import { useViewOnly } from "@/hooks/useViewOnly";
import { useParams, Link, useNavigate } from "react-router-dom";
import { ChevronLeft, CreditCard, Wallet, Trash2, Printer, MessageCircle, CheckCircle2, Pencil, Undo2 } from "lucide-react";
import { useAuthStore } from "@/stores/authStore";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Label } from "@/components/ui/label";
import { formatCurrency, formatDate, WIB_TZ } from "@/lib/utils";
import { fetchPaymentMethods } from "@/features/settings/api/paymentMethod.api";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useInvoice,
  useAddPayment,
  useApplyDeposit,
  useCustomerAvailableDeposits,
  useDeleteInvoice,
  useDeletePayment,
  useCancelInvoice,
} from "../hooks";
import { useInvoiceReturns } from "../api/salesReturn.api";
import { createDeposit, createDepositPayment, applyDeposit } from "../api";
import type { InvoiceStatus } from "../types";
import { isOpenInvoice } from "../types";
import { CreateInvoiceDialog } from "../components/CreateInvoiceDialog";
import { itemDiscountParts, invoiceDiscountSummary, discountText } from "../discount";
import { invoiceBreakdown, lineAmount } from "../totals";
import { toast } from "@/lib/toast";
import { SalesReturnDialog } from "../components/SalesReturnDialog";
import { SalesReturnSection } from "../components/SalesReturnSection";
import { AccurateSyncBadge } from "../components/AccurateSyncBadge";

const STATUS_LABEL: Record<InvoiceStatus, string> = {
  UNPAID:    "Belum Bayar",
  PARTIAL:   "Sebagian",
  PAID:      "Lunas",
  CANCELLED: "Dibatalkan",
};

const STATUS_COLOR: Record<InvoiceStatus, string> = {
  UNPAID:    "text-red-600 border-red-300",
  PARTIAL:   "text-orange-600 border-orange-300",
  PAID:      "bg-green-600 text-white",
  CANCELLED: "",
};

// Sama dengan backend: DELETE /payments/:id dan DELETE /invoices/:id hanya Super Admin/Owner/Manager
const CAN_DELETE_PAYMENT: string[] = ["SUPER_ADMIN", "OWNER", "MANAGER"];
const CAN_DELETE_INVOICE: string[] = ["SUPER_ADMIN", "OWNER", "MANAGER"];
// FIN-042 (keputusan owner 2026-12-05): retur = uang keluar → SA/Owner/Manager; batal retur SA/Owner
const CAN_CREATE_RETURN: string[] = ["SUPER_ADMIN", "OWNER", "MANAGER"];
const CAN_CANCEL_RETURN: string[] = ["SUPER_ADMIN", "OWNER"];

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { data: invoice, isLoading, isError, refetch } = useInvoice(id!);
  const paymentMutation       = useAddPayment(id!);
  const depositMutation       = useApplyDeposit(id!);
  const deleteMutation        = useDeleteInvoice(id!);
  const deletePaymentMutation = useDeletePayment(id!);
  const cancelMutation        = useCancelInvoice(id!);
  // FIN-042: invoice yang pernah diretur tidak bisa diubah / dihapus (riwayat retur disimpan) → Batalkan
  const { data: invoiceReturns = [] } = useInvoiceReturns(id!);
  const hasReturnHistory = invoiceReturns.length > 0;
  const [cancelConfirm, setCancelConfirm] = useState(false);

  const [payOpen, setPayOpen]                     = useState(false);
  const [depOpen, setDepOpen]                     = useState(false);
  const [newDepOpen, setNewDepOpen]               = useState(false);
  const [editOpen, setEditOpen]                   = useState(false);
  const [deleteConfirm, setDeleteConfirm]         = useState(false);
  const [deletePaymentTarget, setDeletePaymentTarget] = useState<string | null>(null);
  const [receiptOpen, setReceiptOpen]             = useState(false);
  const [returnOpen, setReturnOpen]               = useState(false);
  const qc = useQueryClient();

  // Finance: lihat saja — tanpa tombol edit/bayar/deposit/hapus
  const isViewOnly       = useViewOnly();
  const canDeletePayment = !isViewOnly && (user ? CAN_DELETE_PAYMENT.includes(user.roleCode) : false);
  const canDeleteInvoice = !isViewOnly && (user ? CAN_DELETE_INVOICE.includes(user.roleCode) : false);
  const canCreateReturn  = !isViewOnly && (user ? CAN_CREATE_RETURN.includes(user.roleCode) : false);
  const canCancelReturn  = !isViewOnly && (user ? CAN_CANCEL_RETURN.includes(user.roleCode) : false);

  if (isLoading) {
    return (
      <PageContainer>
        <div className="space-y-4">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </PageContainer>
    );
  }

  if (isError || !invoice) {
    return (
      <PageContainer>
        <div className="py-12 text-center text-sm text-muted-foreground">
          Invoice tidak ditemukan.{" "}
          <Link to="/invoices" className="text-primary underline">Kembali</Link>
        </div>
      </PageContainer>
    );
  }

  const canPay    = isOpenInvoice(invoice.status);
  const outstanding = Number(invoice.outstandingAmount);
  const hasPayments = (invoice.payments ?? []).length > 0;
  const totals      = invoiceBreakdown(invoice);
  const returnTotal = Number(invoice.returnTotal ?? 0);
  const refundTotal = Number(invoice.refundTotal ?? 0);
  const lastPaymentMethodId = invoice.payments?.length ? invoice.payments[invoice.payments.length - 1].paymentMethod?.id : undefined;

  // P5: popup "lunas" hanya bila invoice benar-benar Lunas setelah data terbaru dimuat
  async function afterMoneyReceived() {
    const { data: fresh } = await refetch();
    if (fresh?.status === "PAID") {
      setReceiptOpen(true);
    } else if (fresh) {
      toast.success(`Sisa tagihan ${formatCurrency(fresh.outstandingAmount)}`);
    }
  }

  return (
    <PageContainer>
      <div className="space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="flex items-start gap-2">
          <Button variant="ghost" size="icon" className="mt-0.5 shrink-0" asChild>
            <Link to="/invoices"><ChevronLeft className="h-5 w-5" /></Link>
          </Button>
          <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-xs text-muted-foreground">{invoice.invoiceNo}</p>
              <h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">
                {invoice.customer?.name ?? "—"}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <Badge variant="outline" className={`text-xs ${STATUS_COLOR[invoice.status]}`}>
                  {STATUS_LABEL[invoice.status]}
                </Badge>
                <AccurateSyncBadge sync={invoice.accurateSync} />
                <span className="text-sm text-muted-foreground">{formatDate(invoice.invoiceDate)}</span>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {!isViewOnly && isOpenInvoice(invoice.status) && !hasReturnHistory && (
                <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
                  <Pencil className="mr-1.5 h-3.5 w-3.5" />
                  Edit
                </Button>
              )}
              {!isViewOnly && canPay && (
                <>
                  <Button size="sm" variant="outline" onClick={() => setDepOpen(true)}>
                    <Wallet className="mr-1.5 h-3.5 w-3.5" />
                    Deposit
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setNewDepOpen(true)}>
                    <Wallet className="mr-1.5 h-3.5 w-3.5" />
                    Deposit Baru
                  </Button>
                  <Button size="sm" onClick={() => setPayOpen(true)}>
                    <CreditCard className="mr-1.5 h-3.5 w-3.5" />
                    Bayar
                  </Button>
                </>
              )}
              {invoice.status === "PAID" && (
                <Button size="sm" variant="outline" onClick={() => setReceiptOpen(true)}>
                  <Printer className="mr-1.5 h-3.5 w-3.5" />
                  Struk
                </Button>
              )}
              {canCreateReturn && (invoice.status === "PAID" || invoice.status === "PARTIAL") && (
                <Button size="sm" variant="outline" onClick={() => setReturnOpen(true)}>
                  <Undo2 className="mr-1.5 h-3.5 w-3.5" />
                  Retur
                </Button>
              )}
              {canDeleteInvoice && hasReturnHistory && isOpenInvoice(invoice.status) && (
                // FIN-042: pernah diretur → tidak bisa dihapus, hanya dibatalkan (pembayaran dihapus dulu)
                <div className="flex flex-col items-end">
                  <Button
                    size="sm" variant="ghost"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    disabled={hasPayments}
                    title={hasPayments ? "Hapus pembayaran dulu" : undefined}
                    onClick={() => setCancelConfirm(true)}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Batalkan
                  </Button>
                  {hasPayments && (
                    <span className="text-[11px] text-muted-foreground">Hapus pembayaran dulu</span>
                  )}
                </div>
              )}
              {canDeleteInvoice && invoice.status !== "PAID" && !hasReturnHistory && (
                // Ikuti Accurate: invoice yang masih punya pembayaran tidak bisa dihapus/dibatalkan
                <div className="flex flex-col items-end">
                  <Button
                    size="sm" variant="ghost"
                    className="text-destructive hover:text-destructive hover:bg-destructive/10"
                    disabled={hasPayments}
                    title={hasPayments ? "Hapus pembayaran dulu" : undefined}
                    onClick={() => setDeleteConfirm(true)}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Hapus
                  </Button>
                  {hasPayments && (
                    <span className="text-[11px] text-muted-foreground">Hapus pembayaran dulu</span>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Summary cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SummaryCard label="Subtotal"    value={formatCurrency(totals.subtotal)} sub="Harga × qty, sebelum diskon" />
          <SummaryCard
            label="Diskon"
            value={formatCurrency(totals.discount)}
            sub={invoiceDiscountSummary(invoice).map(discountText).join(" · ") || undefined}
          />
          <SummaryCard
            label="PPN"
            value={formatCurrency(invoice.totalTax)}
            sub={invoice.inclusiveTax && Number(invoice.totalTax) > 0 ? "Sudah termasuk di harga" : undefined}
          />
          <SummaryCard label="Grand Total" value={formatCurrency(invoice.grandTotal)} highlight />
        </div>

        {outstanding > 0 && (
          <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-4 py-3">
            <span className="text-sm font-medium text-red-700">Sisa Pembayaran</span>
            <span className="text-lg font-bold text-red-700">{formatCurrency(invoice.outstandingAmount)}</span>
          </div>
        )}

        {/* Line items */}
        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardTitle className="text-sm font-semibold">Item</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/40">
                    <th className="px-4 py-2 text-left text-xs font-medium text-muted-foreground">Item</th>
                    <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground">Qty</th>
                    <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground">Harga</th>
                    <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground">Diskon</th>
                    <th className="px-4 py-2 text-right text-xs font-medium text-muted-foreground">Jumlah</th>
                  </tr>
                </thead>
                <tbody>
                  {(invoice.items ?? []).map((item) => (
                    <tr key={item.id} className="border-b border-border">
                      <td className="px-4 py-2">
                        <p className="font-medium">{item.item?.name ?? item.itemId}</p>
                        <p className="text-xs text-muted-foreground">{item.item?.itemCode} · {item.unit?.name}</p>
                        {item.taxable && <span className="text-xs text-blue-600">+PPN {item.taxRate}%</span>}
                        {item.isMaterial && <span className="text-xs text-amber-700">Bahan baku · tidak ditagih &amp; tidak tampil di struk</span>}
                      </td>
                      <td className="px-4 py-2 text-right">{item.qty}</td>
                      <td className="px-4 py-2 text-right">{formatCurrency(item.price)}</td>
                      <td className="px-4 py-2 text-right text-muted-foreground">
                        {itemDiscountParts(item, invoice).length > 0
                          ? itemDiscountParts(item, invoice).map((p) => (
                              <p key={p.kind} className={`whitespace-nowrap text-xs ${p.kind === "membership" ? "text-purple-700" : "text-red-600"}`}>
                                {p.label} <span className="font-medium">−{formatCurrency(p.amount)}</span>
                              </p>
                            ))
                          : "—"}
                      </td>
                      <td className={`px-4 py-2 text-right font-medium ${item.isMaterial ? "text-muted-foreground" : ""}`}>
                        {item.isMaterial ? "—" : formatCurrency(lineAmount(item))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Ringkasan — angka bisa dicocokkan: Subtotal − Diskon + PPN = Grand Total (FIN-023) */}
        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardTitle className="text-sm font-semibold">Ringkasan</CardTitle>
          </CardHeader>
          <CardContent className="pt-0 pb-3 space-y-1 text-sm">
            <TotalRow label="Subtotal" value={formatCurrency(totals.subtotal)} />
            {totals.discount > 0 && <TotalRow label="Diskon" value={`− ${formatCurrency(totals.discount)}`} className="text-red-600" />}
            {totals.taxAdded > 0 && <TotalRow label="PPN 11%" value={`+ ${formatCurrency(totals.taxAdded)}`} />}
            <TotalRow label="Grand Total" value={formatCurrency(totals.grandTotal)} className="border-t border-border pt-1 font-semibold" />
            {totals.taxIncluded > 0 && (
              <p className="px-1 text-right text-[11px] text-muted-foreground">termasuk PPN {formatCurrency(totals.taxIncluded)}</p>
            )}
            {totals.deposits.map((d) => (
              <TotalRow key={d.id} label={`${d.label}${d.date ? ` (${formatDate(d.date)})` : ""}`} value={`− ${formatCurrency(d.amount)}`} className="text-green-700" />
            ))}
            {totals.paid > 0 && <TotalRow label="Sudah Dibayar" value={`− ${formatCurrency(totals.paid)}`} className="text-green-700" />}
            {returnTotal > 0 && <TotalRow label="Retur" value={`− ${formatCurrency(returnTotal)}`} className="text-orange-700" />}
            {refundTotal > 0 && <TotalRow label="Uang Dikembalikan" value={`+ ${formatCurrency(refundTotal)}`} className="text-orange-700" />}
            <TotalRow
              label="Sisa Tagihan"
              value={formatCurrency(totals.outstanding)}
              className={`border-t border-border pt-1 font-semibold ${totals.outstanding > 0 ? "text-red-600" : "text-green-600"}`}
            />
          </CardContent>
        </Card>

        {/* Deposits applied */}
        {(invoice.invoiceDeposits ?? []).length > 0 && (
          <Card>
            <CardHeader className="pb-2 pt-4">
              <CardTitle className="text-sm font-semibold">Deposit Diterapkan</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 pb-3 space-y-1">
              {totals.deposits.map((d) => (
                <div key={d.id} className="flex items-center justify-between text-sm px-1">
                  <span className="text-muted-foreground text-xs">
                    <span className="font-mono">{d.label}</span>
                    {d.date && <> · {formatDate(d.date)}</>}
                  </span>
                  <span className="font-medium text-green-700">- {formatCurrency(d.amount)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* Payments */}
        {(invoice.payments ?? []).length > 0 && (
          <Card>
            <CardHeader className="pb-2 pt-4">
              <CardTitle className="text-sm font-semibold">Riwayat Pembayaran</CardTitle>
            </CardHeader>
            <CardContent className="pt-0 pb-3 space-y-2">
              {invoice.payments!.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded bg-muted/40 px-3 py-2 text-sm">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{p.paymentMethod?.name ?? "—"}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.paymentNo && <span className="font-mono">{p.paymentNo} · </span>}
                      {formatDate(p.paymentDate)}
                      {p.referenceNo && ` · Ref: ${p.referenceNo}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-semibold text-green-700">{formatCurrency(p.amount)}</span>
                    {canDeletePayment && (
                      <button
                        type="button"
                        onClick={() => setDeletePaymentTarget(p.id)}
                        className="inline-flex items-center justify-center rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                        title="Hapus pembayaran"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* FIN-042: retur penjualan */}
        <SalesReturnSection invoiceId={invoice.id} canRetry={canCreateReturn} canCancel={canCancelReturn} />
      </div>

      {canCreateReturn && (
        <SalesReturnDialog
          invoiceId={invoice.id}
          open={returnOpen}
          onOpenChange={setReturnOpen}
          defaultMethodId={lastPaymentMethodId}
        />
      )}

      {/* Add Payment Dialog */}
      <AddPaymentDialog
        open={payOpen}
        onOpenChange={setPayOpen}
        maxAmount={outstanding}
        onSubmit={async (input) => {
          await paymentMutation.mutateAsync(input);
          setPayOpen(false);
          await afterMoneyReceived();
        }}
        isPending={paymentMutation.isPending}
      />

      {/* Create & Apply New Deposit Dialog */}
      <CreateAndApplyDepositDialog
        open={newDepOpen}
        onOpenChange={setNewDepOpen}
        customerId={invoice.customerId}
        invoiceId={id!}
        maxAmount={outstanding}
        onSuccess={() => {
          qc.invalidateQueries({ queryKey: ["invoices"] });
          qc.invalidateQueries({ queryKey: ["deposits"] });
          setNewDepOpen(false);
          void afterMoneyReceived();
        }}
      />

      {/* Receipt Dialog */}
      <ReceiptDialog
        open={receiptOpen}
        onOpenChange={setReceiptOpen}
        invoice={invoice}
      />

      {/* Apply Deposit Dialog */}
      <ApplyDepositDialog
        open={depOpen}
        onOpenChange={setDepOpen}
        customerId={invoice.customerId}
        maxAmount={outstanding}
        onSubmit={async (depositId, amount) => {
          await depositMutation.mutateAsync({ depositId, amount });
          setDepOpen(false);
          await afterMoneyReceived();
        }}
        isPending={depositMutation.isPending}
      />

      {/* Delete payment confirm */}
      <Dialog open={!!deletePaymentTarget} onOpenChange={(v) => { if (!v) setDeletePaymentTarget(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Hapus Pembayaran?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            Pembayaran ini akan dihapus dan sisa tagihan invoice akan disesuaikan. Tindakan ini tidak dapat dibalik.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletePaymentTarget(null)}>Batal</Button>
            <Button
              variant="destructive"
              disabled={deletePaymentMutation.isPending}
              onClick={async () => {
                if (!deletePaymentTarget) return;
                try {
                  await deletePaymentMutation.mutateAsync(deletePaymentTarget);
                  setDeletePaymentTarget(null);
                } catch {
                  // error shown via onError toast — dialog stays open intentionally
                }
              }}
            >
              {deletePaymentMutation.isPending ? "Menghapus…" : "Ya, Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <Dialog open={deleteConfirm} onOpenChange={setDeleteConfirm}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Hapus Invoice?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            Invoice <span className="font-mono font-medium">{invoice?.invoiceNo}</span> akan dihapus permanen dari sistem. Tindakan ini tidak dapat dibalik.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteConfirm(false)}>Batal</Button>
            <Button
              variant="destructive"
              disabled={deleteMutation.isPending}
              onClick={async () => {
                try {
                  await deleteMutation.mutateAsync();
                  setDeleteConfirm(false);
                  navigate("/invoices");
                } catch {
                  // error shown via onError toast
                }
              }}
            >
              {deleteMutation.isPending ? "Menghapus…" : "Ya, Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* FIN-042: batalkan invoice yang pernah diretur */}
      <Dialog open={cancelConfirm} onOpenChange={(v) => { if (!cancelMutation.isPending) setCancelConfirm(v); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>Batalkan Invoice?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            Invoice <span className="font-mono font-medium">{invoice?.invoiceNo}</span> punya riwayat retur, jadi tidak dihapus
            melainkan dibatalkan. Stok barang dikembalikan dan faktur di Accurate dihapus. Tindakan ini tidak dapat dibalik.
          </p>
          <DialogFooter>
            <Button variant="outline" disabled={cancelMutation.isPending} onClick={() => setCancelConfirm(false)}>Kembali</Button>
            <Button
              variant="destructive"
              disabled={cancelMutation.isPending}
              onClick={async () => {
                try {
                  await cancelMutation.mutateAsync();
                  setCancelConfirm(false);
                } catch {
                  // error shown via onError toast
                }
              }}
            >
              {cancelMutation.isPending ? "Membatalkan…" : "Ya, Batalkan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit invoice dialog */}
      <CreateInvoiceDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        branchId={invoice?.branchId ?? ""}
        initialExistingInvoiceId={id}
        startInEditMode
        onSuccess={() => {
          qc.invalidateQueries({ queryKey: ["invoices", id] });
          setEditOpen(false);
        }}
      />

    </PageContainer>
  );
}

// ── Summary card ──────────────────────────────────────────────────────────────

function SummaryCard({ label, value, highlight, sub }: { label: string; value: string; highlight?: boolean; sub?: string }) {
  return (
    <Card className={highlight ? "border-primary/40 bg-primary/5" : ""}>
      <CardContent className="px-4 py-3">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`mt-0.5 text-base font-bold ${highlight ? "text-primary" : ""}`}>{value}</p>
        {sub && <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{sub}</p>}
      </CardContent>
    </Card>
  );
}

function TotalRow({ label, value, className = "" }: { label: string; value: string; className?: string }) {
  return (
    <div className={`flex items-center justify-between gap-3 px-1 ${className}`}>
      <span className={className ? "" : "text-muted-foreground"}>{label}</span>
      <span className="tabular-nums whitespace-nowrap">{value}</span>
    </div>
  );
}

// ── Create & Apply New Deposit Dialog ────────────────────────────────────────

function CreateAndApplyDepositDialog({
  open, onOpenChange, customerId, invoiceId, maxAmount, onSuccess,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  customerId: string;
  invoiceId: string;
  maxAmount: number;
  onSuccess: () => void;
}) {
  const { data: methods = [] } = useQuery({
    queryKey: ["payment-methods"],
    queryFn:  () => fetchPaymentMethods({ isActive: true, limit: 50 }).then((r) => r.data),
  });

  const [methodId, setMethodId] = useState("");
  const [amount, setAmount]     = useState(String(maxAmount));
  const [refNo, setRefNo]       = useState("");
  const [notes, setNotes]       = useState("");
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState<string | null>(null);


  function reset() { setMethodId(""); setAmount(String(maxAmount)); setRefNo(""); setNotes(""); setError(null); }
  // Nominal awal = sisa tagihan TERKINI setiap kali dialog dibuka (bukan nilai saat halaman pertama dimuat)
  useEffect(() => { if (open) setAmount(String(maxAmount)); }, [open, maxAmount]);
  function handleClose(v: boolean) { if (!v) reset(); onOpenChange(v); }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!methodId) { setError("Pilih metode pembayaran"); return; }
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) { setError("Jumlah harus > 0"); return; }
    setLoading(true);
    setError(null);
    try {
      // Step 1: buat deposit
      const deposit = await createDeposit({ customerId, amount: amt, notes: notes || undefined });
      // Step 2: bayar deposit → status jadi PAID
      await createDepositPayment(deposit.id, {
        paymentMethodId: methodId,
        referenceNo: refNo || undefined,
        notes: notes || undefined,
      });
      // Step 3: terapkan deposit ke invoice
      await applyDeposit(invoiceId, { depositId: deposit.id, amount: amt });
      reset();
      onSuccess();
    } catch (err: unknown) {
      const apiMsg =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : undefined;
      setError(apiMsg ?? (err instanceof Error ? err.message : "Gagal memproses deposit"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Bayar dengan Deposit Baru</DialogTitle>
        </DialogHeader>
        <p className="text-xs text-muted-foreground -mt-1">
          Buat deposit baru, bayar sekarang, dan langsung terapkan ke invoice ini.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          <div className="flex flex-col gap-1.5">
            <Label>Metode Pembayaran *</Label>
            <select value={methodId} onChange={(e) => setMethodId(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="">Pilih metode</option>
              {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Jumlah * <span className="text-muted-foreground text-xs">(maks. {formatCurrency(maxAmount)})</span></Label>
            <CurrencyInput value={amount} onValueChange={setAmount} placeholder="0" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>No. Referensi</Label>
            <Input value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="Opsional" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Catatan</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleClose(false)} disabled={loading}>Batal</Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Memproses…" : "Bayar & Terapkan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const rp = (n: number | string) => Math.round(Number(n)).toLocaleString("id-ID");

// ── Receipt dialog ────────────────────────────────────────────────────────────

function buildWhatsAppMessage(invoice: import("../types").Invoice): string {
  const lines: string[] = [];
  lines.push(`*NIAHAIR - Struk Pembayaran*`);
  lines.push(`No: ${invoice.invoiceNo}`);
  lines.push(`Tanggal: ${new Date(invoice.invoiceDate).toLocaleDateString("id-ID", { timeZone: WIB_TZ, day: "2-digit", month: "long", year: "numeric" })}`);
  lines.push(`Cabang: ${invoice.branch?.name ?? "-"}`);
  lines.push(``);
  const t = invoiceBreakdown(invoice);
  lines.push(`*Item:*`);
  // Bahan baku = biaya internal, tidak ditampilkan ke customer
  (invoice.items ?? []).filter((item) => !item.isMaterial).forEach((item) => {
    lines.push(`• ${item.item?.name ?? "-"} x${item.qty} = Rp ${rp(lineAmount(item))}`);
    itemDiscountParts(item, invoice).forEach((p) => lines.push(`   ${p.label} -Rp ${Math.round(p.amount).toLocaleString("id-ID")}`));
  });
  lines.push(``);
  lines.push(`Subtotal: Rp ${rp(t.subtotal)}`);
  invoiceDiscountSummary(invoice).forEach((p) => {
    lines.push(`${p.label}: -Rp ${rp(p.amount)}`);
  });
  if (t.taxAdded > 0) lines.push(`PPN 11%: Rp ${rp(t.taxAdded)}`);
  lines.push(`*Total: Rp ${rp(t.grandTotal)}*`);
  if (t.taxIncluded > 0) lines.push(`(termasuk PPN Rp ${rp(t.taxIncluded)})`);
  if (t.deposits.length > 0 || (invoice.payments ?? []).length > 0) {
    lines.push(``);
    lines.push(`*Pembayaran:*`);
    t.deposits.forEach((d) => {
      lines.push(`• ${d.label}${d.date ? ` (${formatDate(d.date)})` : ""}: Rp ${rp(d.amount)}`);
    });
    (invoice.payments ?? []).forEach((p) => {
      lines.push(`• ${p.paymentMethod?.name ?? "-"}: Rp ${rp(p.amount)}`);
    });
  }
  lines.push(`Sisa Tagihan: Rp ${rp(t.outstanding)}`);
  lines.push(``);
  lines.push(`Terima kasih telah mengunjungi NIAHAIR! 🌟`);
  return lines.join("\n");
}

function printReceipt(invoice: import("../types").Invoice) {
  // Bahan baku = biaya internal, tidak dicetak di struk customer
  const items = (invoice.items ?? [])
    .filter((item) => !item.isMaterial)
    .map((item) => `
      <tr>
        <td style="padding:4px 0;border-bottom:1px dashed #e5e7eb">${item.item?.name ?? "-"}${item.item?.itemCode ? `<br><small style="color:#6b7280">${item.item.itemCode}</small>` : ""}${itemDiscountParts(item, invoice).map((p) => `<br><small>${p.label} -Rp ${Math.round(p.amount).toLocaleString("id-ID")}</small>`).join("")}</td>
        <td style="padding:4px 0;text-align:center;border-bottom:1px dashed #e5e7eb">${item.qty}</td>
        <td style="padding:4px 0;text-align:right;border-bottom:1px dashed #e5e7eb">Rp ${Number(item.price).toLocaleString("id-ID")}</td>
        <td style="padding:4px 0;text-align:right;border-bottom:1px dashed #e5e7eb">Rp ${rp(lineAmount(item))}</td>
      </tr>`)
    .join("");

  const t = invoiceBreakdown(invoice);
  const dpRows = t.deposits
    .map((d) => `<tr>
        <td style="padding:2px 0;color:#374151">${d.label}${d.date ? ` (${formatDate(d.date)})` : ""}</td>
        <td style="padding:2px 0;text-align:right;font-weight:600">Rp ${rp(d.amount)}</td>
      </tr>`)
    .join("");
  const payments = dpRows + (invoice.payments ?? [])
    .map((p) => `<tr>
        <td style="padding:2px 0;color:#374151">${p.paymentMethod?.name ?? "-"}</td>
        <td style="padding:2px 0;text-align:right;font-weight:600">Rp ${rp(p.amount)}</td>
      </tr>`)
    .join("");

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <title>Struk - ${invoice.invoiceNo}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Courier New', monospace; font-size: 12px; color: #111; width: 72mm; }
    .center { text-align: center; }
    .bold { font-weight: bold; }
    .divider { border-top: 1px dashed #999; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; }
    .total-row td { font-size: 13px; font-weight: bold; padding-top: 6px; }
  </style>
</head>
<body>
  <div class="center bold" style="font-size:15px;letter-spacing:1px">NIAHAIR</div>
  <div class="center" style="font-size:10px;color:#6b7280">Extensions &amp; Coloring</div>
  <div class="center" style="font-size:10px;margin-top:2px">${invoice.branch?.name ?? ""}</div>
  <div class="divider"></div>
  <div style="font-size:11px">
    <div>No : <strong>${invoice.invoiceNo}</strong></div>
    <div>Tgl: ${new Date(invoice.invoiceDate).toLocaleDateString("id-ID", { timeZone: WIB_TZ, day: "2-digit", month: "short", year: "numeric" })}</div>
    <div>Klien: ${invoice.customer?.name ?? "-"}</div>
  </div>
  <div class="divider"></div>
  <table>
    <thead>
      <tr style="font-size:10px;color:#6b7280">
        <th style="text-align:left;padding-bottom:4px">Item</th>
        <th style="text-align:center;padding-bottom:4px">Qty</th>
        <th style="text-align:right;padding-bottom:4px">Harga</th>
        <th style="text-align:right;padding-bottom:4px">Total</th>
      </tr>
    </thead>
    <tbody>${items}</tbody>
  </table>
  <div class="divider"></div>
  <table>
    <tr><td>Subtotal</td><td style="text-align:right">Rp ${rp(t.subtotal)}</td></tr>
    ${invoiceDiscountSummary(invoice).map((p) => `<tr><td>${p.label}</td><td style="text-align:right">-Rp ${rp(p.amount)}</td></tr>`).join("")}
    ${t.taxAdded > 0 ? `<tr><td>PPN 11%</td><td style="text-align:right">Rp ${rp(t.taxAdded)}</td></tr>` : ""}
    <tr class="total-row"><td>TOTAL</td><td style="text-align:right">Rp ${rp(t.grandTotal)}</td></tr>
    ${t.taxIncluded > 0 ? `<tr><td colspan="2" style="text-align:right;font-size:10px;color:#6b7280">termasuk PPN Rp ${rp(t.taxIncluded)}</td></tr>` : ""}
  </table>
  ${payments ? `<div class="divider"></div><table>${payments}</table>` : ""}
  <table><tr class="total-row"><td>Sisa Tagihan</td><td style="text-align:right">Rp ${rp(t.outstanding)}</td></tr></table>
  <div class="divider"></div>
  <div class="center" style="font-size:10px;margin-top:4px">Terima kasih atas kunjungan Anda!</div>
  <div class="center" style="font-size:10px">niahair.id</div>
</body>
</html>`;

  const win = window.open("", "_blank", "width=400,height=600");
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); win.close(); }, 500);
}

function ReceiptDialog({
  open, onOpenChange, invoice,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  invoice: import("../types").Invoice;
}) {
  const phone = invoice.customer?.mobilePhone;
  const waPhone = phone?.replace(/\D/g, "").replace(/^0/, "62");

  function handleWhatsApp() {
    const text = encodeURIComponent(buildWhatsAppMessage(invoice));
    window.open(`https://wa.me/${waPhone}?text=${text}`, "_blank");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-green-600" />
            {invoice.status === "PAID" ? "Pembayaran Berhasil" : "Struk Pembayaran"}
          </DialogTitle>
        </DialogHeader>
        <div className="py-2 space-y-2">
          <p className="text-sm text-muted-foreground">
            Invoice <span className="font-mono font-medium text-foreground">{invoice.invoiceNo}</span>{" "}
            {invoice.status === "PAID"
              ? "telah lunas."
              : <>belum lunas — sisa tagihan <span className="font-medium text-red-600">{formatCurrency(invoice.outstandingAmount)}</span>.</>}
          </p>
          <p className="text-sm font-semibold">
            Total: {formatCurrency(invoice.grandTotal)}
          </p>
        </div>
        <div className="flex flex-col gap-2 pt-1">
          <Button onClick={() => printReceipt(invoice)} className="w-full">
            <Printer className="mr-2 h-4 w-4" />
            Cetak Struk PDF
          </Button>
          {waPhone ? (
            <Button variant="outline" onClick={handleWhatsApp} className="w-full text-green-700 border-green-300 hover:bg-green-50">
              <MessageCircle className="mr-2 h-4 w-4" />
              Kirim ke WhatsApp
            </Button>
          ) : (
            <p className="text-center text-xs text-muted-foreground">
              Nomor WhatsApp tidak tersedia untuk customer ini
            </p>
          )}
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="w-full">
            Selesai
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Add payment dialog ────────────────────────────────────────────────────────

function AddPaymentDialog({
  open, onOpenChange, maxAmount, onSubmit, isPending,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  maxAmount: number;
  onSubmit: (input: import("../types").AddPaymentInput) => Promise<void>;
  isPending: boolean;
}) {
  const { data: methods = [] } = useQuery({
    queryKey: ["payment-methods"],
    queryFn:  () => fetchPaymentMethods({ isActive: true, limit: 50 }).then((r) => r.data),
  });

  const [methodId, setMethodId] = useState("");
  const [amount, setAmount]     = useState(String(maxAmount));
  const [refNo, setRefNo]       = useState("");
  const [notes, setNotes]       = useState("");
  const [error, setError]       = useState<string | null>(null);


  function reset() { setMethodId(""); setAmount(String(maxAmount)); setRefNo(""); setNotes(""); setError(null); }
  // Nominal awal = sisa tagihan TERKINI setiap kali dialog dibuka (bukan nilai saat halaman pertama dimuat)
  useEffect(() => { if (open) setAmount(String(maxAmount)); }, [open, maxAmount]);
  function handleClose(v: boolean) { if (!v) reset(); onOpenChange(v); }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!methodId) { setError("Pilih metode pembayaran"); return; }
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) { setError("Jumlah harus > 0"); return; }
    setError(null);
    try {
      await onSubmit({ paymentMethodId: methodId, amount: amt, referenceNo: refNo || undefined, notes: notes || undefined });
      reset();
    } catch (err: unknown) {
      const apiMsg =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : undefined;
      setError(apiMsg ?? (err instanceof Error ? err.message : "Gagal mencatat pembayaran"));
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Catat Pembayaran</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="flex flex-col gap-1.5">
            <Label>Metode Pembayaran *</Label>
            <select value={methodId} onChange={(e) => setMethodId(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <option value="">Pilih metode</option>
              {methods.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Jumlah * <span className="text-muted-foreground text-xs">(maks. {formatCurrency(maxAmount)})</span></Label>
            <CurrencyInput value={amount} onValueChange={setAmount} placeholder="0" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>No. Referensi</Label>
            <Input value={refNo} onChange={(e) => setRefNo(e.target.value)} placeholder="Opsional" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Catatan</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => handleClose(false)}>Batal</Button>
            <Button type="submit" disabled={isPending}>{isPending ? "Menyimpan…" : "Simpan"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Apply deposit dialog ──────────────────────────────────────────────────────

function ApplyDepositDialog({
  open, onOpenChange, customerId, maxAmount, onSubmit, isPending,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  customerId: string;
  maxAmount: number;
  onSubmit: (depositId: string, amount: number) => Promise<void>;
  isPending: boolean;
}) {
  const { data: deposits = [] } = useCustomerAvailableDeposits(customerId);
  const [depositId, setDepositId] = useState("");
  const [amount, setAmount]       = useState("");
  const [error, setError]         = useState<string | null>(null);

  const selected = deposits.find((d) => d.id === depositId);

  function reset() { setDepositId(""); setAmount(""); setError(null); }
  function handleClose(v: boolean) { if (!v) reset(); onOpenChange(v); }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!depositId) { setError("Pilih deposit"); return; }
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) { setError("Jumlah harus > 0"); return; }
    setError(null);
    try { await onSubmit(depositId, amt); reset(); }
    catch (err: unknown) { setError(err instanceof Error ? err.message : "Gagal menerapkan deposit"); }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Terapkan Deposit</DialogTitle></DialogHeader>
        {deposits.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">Tidak ada deposit tersedia untuk customer ini.</p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            <div className="flex flex-col gap-1.5">
              <Label>Pilih Deposit *</Label>
              <select value={depositId} onChange={(e) => { setDepositId(e.target.value); setAmount(""); }}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <option value="">Pilih deposit</option>
                {deposits.map((d) => (
                  <option key={d.id} value={d.id}>
                    {formatCurrency(d.remainingAmount)} tersisa — {formatDate(d.createdAt)}
                  </option>
                ))}
              </select>
              {selected && (
                <p className="text-xs text-muted-foreground">
                  Sisa: {formatCurrency(selected.remainingAmount)}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Jumlah *</Label>
              <CurrencyInput
                value={amount}
                placeholder={selected ? `Maks. ${formatCurrency(Math.min(Number(selected.remainingAmount), maxAmount))}` : ""}
                onValueChange={setAmount}
              />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => handleClose(false)}>Batal</Button>
              <Button type="submit" disabled={isPending}>{isPending ? "Menerapkan…" : "Terapkan"}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
