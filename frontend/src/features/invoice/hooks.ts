import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import {
  fetchInvoices,
  fetchInvoice,
  createInvoice,
  cancelInvoice,
  deleteInvoice,
  fetchPayments,
  addPayment,
  deletePayment,
  applyDeposit,
  fetchDeposits,
  fetchDeposit,
  createDeposit,
  updateDeposit,
  deleteDeposit,
  refundDeposit,
  cancelDeposit,
  fetchCustomerAvailableDeposits,
  fetchDepositPayments,
  createDepositPayment,
  deleteDepositPayment,
  fetchAllDepositPayments,
  fetchDepositSummary,
  fetchDepositPaymentSummary,
  resyncDeposit,
  resyncDepositPayment,
  fetchAllInvoicePayments,
  fetchInvoicePaymentSummary,
} from "./api";
import type {
  InvoiceListParams,
  DepositListParams,
  CreateInvoiceInput,
  AddPaymentInput,
  ApplyDepositInput,
  CreateDepositInput,
  UpdateDepositInput,
  CreateDepositPaymentInput,
} from "./types";
import type { DepositPaymentListParams, InvoicePaymentListParams, DepositRefundInput } from "./api";

// ── Invoices ──────────────────────────────────────────────────────────────────

export function useInvoices(params: InvoiceListParams = {}) {
  return useQuery({
    queryKey:       ["invoices", params],
    queryFn:        () => fetchInvoices(params),
    staleTime:      0,
    refetchOnMount: true,
  });
}

export function useInvoice(id: string) {
  return useQuery({
    queryKey:       ["invoices", id],
    queryFn:        () => fetchInvoice(id),
    enabled:        !!id,
    staleTime:      0,
    refetchOnMount: true,
    // Selama masih menunggu dikirim ke Accurate, cek ulang agar penanda "Belum tersync" hilang sendiri
    refetchInterval: (query) => (query.state.data?.accurateSync?.status === "PENDING" ? 30_000 : false),
  });
}

export function useCreateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateInvoiceInput) => createInvoice(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["inventories"] });
      qc.invalidateQueries({ queryKey: ["stock-movements"] });
      toast.success("Invoice berhasil dibuat");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useCancelInvoice(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => cancelInvoice(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["inventories"] });
      qc.invalidateQueries({ queryKey: ["stock-movements"] });
      toast.success("Invoice dibatalkan");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useDeleteInvoice(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => deleteInvoice(id),
    onSuccess: () => {
      // Detail invoice yang sudah terhapus dibuang dulu — jangan di-refetch (GET /invoices/:id → 404,
      // temuan uji tombol 2026-11-15)
      qc.removeQueries({ queryKey: ["invoices", id], exact: true });
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["inventories"] });
      qc.invalidateQueries({ queryKey: ["stock-movements"] });
      toast.success("Invoice berhasil dihapus");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

// ── Payments ──────────────────────────────────────────────────────────────────

export function usePayments(invoiceId: string) {
  return useQuery({
    queryKey: ["payments", invoiceId],
    queryFn:  () => fetchPayments(invoiceId),
    enabled:  !!invoiceId,
  });
}

export function useAddPayment(invoiceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: AddPaymentInput) => addPayment(invoiceId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["payments", invoiceId] });
      qc.invalidateQueries({ queryKey: ["invoice-payments"] });
      toast.success("Pembayaran dicatat");
    },
    onError: (err: unknown) => {
      const apiMsg =
        err && typeof err === "object" && "response" in err
          ? (err as { response?: { data?: { message?: string } } }).response?.data?.message
          : undefined;
      toast.error(apiMsg ?? (err instanceof Error ? err.message : "Gagal mencatat pembayaran"));
    },
  });
}

export function useDeletePayment(invoiceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (paymentId: string) => deletePayment(paymentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["invoice-payments"] });
      qc.invalidateQueries({ queryKey: ["payments", invoiceId] });
      toast.success("Pembayaran dihapus");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useApplyDeposit(invoiceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ApplyDepositInput) => applyDeposit(invoiceId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["deposits"] });
      toast.success("Deposit diterapkan");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

// ── Deposits ──────────────────────────────────────────────────────────────────

export function useDeposits(params: DepositListParams = {}, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey:       ["deposits", params],
    queryFn:        () => fetchDeposits(params),
    enabled,
    staleTime:      0,
    refetchOnMount: true,
  });
}

export function useDeposit(id: string) {
  return useQuery({
    queryKey:       ["deposits", id],
    queryFn:        () => fetchDeposit(id),
    enabled:        !!id,
    staleTime:      0,
    refetchOnMount: true,
  });
}

export function useCustomerAvailableDeposits(customerId: string) {
  return useQuery({
    queryKey:       ["deposits", "available", customerId],
    queryFn:        () => fetchCustomerAvailableDeposits(customerId),
    enabled:        !!customerId,
    staleTime:      0,
    refetchOnMount: true,
  });
}

export function useAppointmentDeposits(appointmentId: string) {
  return useQuery({
    queryKey: ["deposits", "appointment", appointmentId],
    queryFn:  async () => {
      const res = await fetchDeposits({ appointmentId, limit: 10 });
      return (res.data ?? []).filter(
        (d) => (d.status === "PAID" || d.status === "PARTIAL_USED") && Number(d.remainingAmount) > 0,
      );
    },
    enabled:   !!appointmentId,
    staleTime: 0,
  });
}

export function useCreateDeposit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateDepositInput) => createDeposit(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["deposits"] });
      toast.success("Deposit berhasil dibuat");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useUpdateDeposit(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateDepositInput) => updateDeposit(id, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["deposits"] });
      toast.success("Deposit diperbarui");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useDeleteDeposit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteDeposit(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["deposits"] });
      toast.success("Deposit dihapus");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useRefundDeposit(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DepositRefundInput) => refundDeposit(id, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["deposits"] });
      qc.invalidateQueries({ queryKey: ["appointments"] });
      toast.success("Deposit berhasil di-refund");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useCancelDeposit(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DepositRefundInput) => cancelDeposit(id, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["deposits"] });
      qc.invalidateQueries({ queryKey: ["appointments"] });
      toast.success("Deposit berhasil dibatalkan");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

// ── Deposit Payments ──────────────────────────────────────────────────────────

export function useDepositPayments(depositId: string) {
  return useQuery({
    queryKey:       ["deposit-payments", depositId],
    queryFn:        () => fetchDepositPayments(depositId),
    enabled:        !!depositId,
    staleTime:      0,
    refetchOnMount: true,
  });
}

export function useDeleteDepositPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteDepositPayment(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["deposit-payments"] });
      qc.invalidateQueries({ queryKey: ["deposits"] });
      toast.success("Pembayaran deposit dihapus");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useAllDepositPayments(params: DepositPaymentListParams = {}) {
  return useQuery({
    queryKey:       ["deposit-payments", "all", params],
    queryFn:        () => fetchAllDepositPayments(params),
    staleTime:      0,
    refetchOnMount: true,
  });
}

export function useDepositSummary(params: { branchId?: string } = {}, enabled = true) {
  return useQuery({
    queryKey:       ["deposits", "summary", params],
    queryFn:        () => fetchDepositSummary(params),
    staleTime:      0,
    refetchOnMount: true,
    enabled,
  });
}

export function useDepositPaymentSummary(
  params: { startDate?: string; endDate?: string; paymentMethodId?: string; branchId?: string } = {},
) {
  return useQuery({
    queryKey:       ["deposit-payments", "summary", params],
    queryFn:        () => fetchDepositPaymentSummary(params),
    staleTime:      0,
    refetchOnMount: true,
  });
}

export function useResyncDeposit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => resyncDeposit(id),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["deposits"] });
      if (data.skipped)      toast.success("Deposit sudah tersinkron ke Accurate");
      else if (data.updated) toast.success("Deposit berhasil diperbarui di Accurate");
      else                   toast.success("Sinkronisasi deposit dijadwalkan ulang");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useResyncDepositPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => resyncDepositPayment(id),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["deposit-payments"] });
      if (data.skipped) toast.success("Pembayaran sudah tersinkron ke Accurate");
      else              toast.success("Sinkronisasi pembayaran dijadwalkan ulang");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useAllInvoicePayments(params: InvoicePaymentListParams = {}) {
  return useQuery({
    queryKey: ["invoice-payments", "all", params],
    queryFn:  () => fetchAllInvoicePayments(params),
  });
}

export function useInvoicePaymentSummary(
  params: { startDate?: string; endDate?: string; paymentMethodId?: string; branchId?: string } = {},
) {
  return useQuery({
    queryKey: ["invoice-payments", "summary", params],
    queryFn:  () => fetchInvoicePaymentSummary(params),
  });
}

export function useCreateDepositPayment(depositId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateDepositPaymentInput) => createDepositPayment(depositId, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["deposits"] });
      qc.invalidateQueries({ queryKey: ["deposit-payments", depositId] });
      toast.success("Pembayaran deposit dicatat");
    },
    onError: (err: Error) => toast.error(err.message),
  });
}
