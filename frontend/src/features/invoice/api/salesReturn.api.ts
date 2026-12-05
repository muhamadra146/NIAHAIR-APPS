import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/axios";
import type { ApiResponse } from "@/types/api";
import type {
  CommissionReviewRow,
  CreateSalesReturnInput,
  ReturnableInvoice,
  SalesReturn,
} from "../salesReturn";

// ── FIN-042: Retur Penjualan ─────────────────────────────────────────────────

export async function fetchReturnable(invoiceId: string): Promise<ReturnableInvoice> {
  const { data } = await api.get<ApiResponse<ReturnableInvoice>>(`/sales-returns/invoice/${invoiceId}/returnable`);
  return data.data;
}

export interface SalesReturnListRow {
  id:           string;
  returnNo:     string;
  returnDate:   string;
  status:       SalesReturn["status"];
  returnAmount: string;
  refundAmount: string;
  invoice:      { id: string; invoiceNo: string };
  customer:     { id: string; name: string };
}

/** Retur per cabang & tanggal retur (WIB) */
export async function fetchSalesReturns(params: { branchId?: string; startDate?: string; endDate?: string; status?: SalesReturn["status"] }): Promise<SalesReturnListRow[]> {
  const { data } = await api.get<ApiResponse<SalesReturnListRow[]>>("/sales-returns", { params });
  return data.data;
}

export function useSalesReturnList(params: { branchId?: string; startDate?: string; endDate?: string; status?: SalesReturn["status"] }, enabled = true) {
  return useQuery({
    queryKey: ["sales-return-list", params],
    queryFn:  () => fetchSalesReturns(params),
    enabled,
  });
}

export async function fetchInvoiceReturns(invoiceId: string): Promise<SalesReturn[]> {
  const { data } = await api.get<ApiResponse<SalesReturn[]>>(`/sales-returns/invoice/${invoiceId}`);
  return data.data;
}

export async function createSalesReturn(invoiceId: string, input: CreateSalesReturnInput): Promise<SalesReturn> {
  const { data } = await api.post<ApiResponse<SalesReturn>>(`/sales-returns/invoice/${invoiceId}`, input);
  return data.data;
}

export async function retrySalesReturn(id: string): Promise<SalesReturn> {
  const { data } = await api.post<ApiResponse<SalesReturn>>(`/sales-returns/${id}/retry`);
  return data.data;
}

export async function cancelSalesReturn(id: string, reason: string): Promise<SalesReturn> {
  const { data } = await api.post<ApiResponse<SalesReturn>>(`/sales-returns/${id}/cancel`, { reason });
  return data.data;
}

export async function fetchCommissionReview(params: { status: "PENDING" | "DONE"; branchId?: string }): Promise<CommissionReviewRow[]> {
  const { data } = await api.get<ApiResponse<CommissionReviewRow[]>>("/sales-returns/commission-review", { params });
  return data.data;
}

export async function markCommissionReviewed(id: string, notes: string): Promise<SalesReturn> {
  const { data } = await api.post<ApiResponse<SalesReturn>>(`/sales-returns/${id}/commission-review`, { notes });
  return data.data;
}

// ── Hooks ─────────────────────────────────────────────────────────────────────

const invalidateInvoice = (qc: ReturnType<typeof useQueryClient>, invoiceId: string) => {
  qc.invalidateQueries({ queryKey: ["invoices"] }); // termasuk ["invoices", id] (detail)
  qc.invalidateQueries({ queryKey: ["sales-returns", invoiceId] });
  qc.invalidateQueries({ queryKey: ["sales-returnable", invoiceId] });
  qc.invalidateQueries({ queryKey: ["sales-return-commission-review"] });
  qc.invalidateQueries({ queryKey: ["sales-return-list"] });
  qc.invalidateQueries({ queryKey: ["reports"] });
};

export function useReturnable(invoiceId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["sales-returnable", invoiceId],
    queryFn:  () => fetchReturnable(invoiceId),
    enabled,
  });
}

export function useInvoiceReturns(invoiceId: string) {
  return useQuery({
    queryKey: ["sales-returns", invoiceId],
    queryFn:  () => fetchInvoiceReturns(invoiceId),
    enabled:  !!invoiceId,
  });
}

export function useCreateSalesReturn(invoiceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSalesReturnInput) => createSalesReturn(invoiceId, input),
    // Gagal pun bisa meninggalkan retur "Belum selesai" → daftar selalu dimuat ulang
    onSettled:  () => invalidateInvoice(qc, invoiceId),
  });
}

export function useRetrySalesReturn(invoiceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => retrySalesReturn(id),
    onSettled:  () => invalidateInvoice(qc, invoiceId),
  });
}

export function useCancelSalesReturn(invoiceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => cancelSalesReturn(id, reason),
    onSettled:  () => invalidateInvoice(qc, invoiceId),
  });
}

export function useCommissionReview(status: "PENDING" | "DONE", branchId?: string) {
  return useQuery({
    queryKey: ["sales-return-commission-review", status, branchId ?? null],
    queryFn:  () => fetchCommissionReview({ status, branchId }),
  });
}

export function useMarkCommissionReviewed() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, notes }: { id: string; notes: string }) => markCommissionReviewed(id, notes),
    onSuccess:  () => qc.invalidateQueries({ queryKey: ["sales-return-commission-review"] }),
  });
}
