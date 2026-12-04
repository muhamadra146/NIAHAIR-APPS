import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchPayrolls, fetchPayroll,
  generatePayroll, recalculatePayroll,
  submitPayroll, approvePayroll, markPayrollAsPaid, revertPayrollToDraft, retryPayrollSync,
  fetchMyPayrolls, fetchBpjsReport, fetchIncomeRecap, fetchPph21Monthly, fetchPph21Annual, deletePayroll, bulkGeneratePayroll, previewPayrollPeriod,
  addPayrollItem, updatePayrollItem, deletePayrollItem,
  setPayrollOverride, removePayrollOverride,
  fetchPriorIncomes, createPriorIncome, updatePriorIncome, deletePriorIncome, importPriorIncomes,
} from "../api/payroll.api";
import type { PayrollListParams, GeneratePayrollInput, BpjsReportParams, IncomeRecapParams, BulkGenerateInput, PayrollPeriodPreviewParams, ManualItemInput, OverrideCategory, OverrideInput, PriorIncomeInput, PriorIncomeUpdateInput } from "../types";

const QK = "payrolls";

export const usePayrolls = (params: PayrollListParams = {}) =>
  useQuery({ queryKey: [QK, params], queryFn: () => fetchPayrolls(params) });

export const usePayroll = (id: string) =>
  useQuery({ queryKey: [QK, id], queryFn: () => fetchPayroll(id), enabled: Boolean(id) });

const invalidate = (qc: ReturnType<typeof useQueryClient>, id?: string) => {
  qc.invalidateQueries({ queryKey: [QK] });
  if (id) qc.invalidateQueries({ queryKey: [QK, id] });
};

// Pratinjau periode + peringatan; aktif bila parameter lengkap
export const usePayrollPeriodPreview = (params: PayrollPeriodPreviewParams, enabled: boolean) =>
  useQuery({
    queryKey: [QK, "period-preview", params],
    queryFn:  () => previewPayrollPeriod(params),
    enabled,
    retry:    false,
  });

export const useGeneratePayroll = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: GeneratePayrollInput) => generatePayroll(input),
    onSuccess:  () => invalidate(qc),
  });
};

export const useRecalculatePayroll = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => recalculatePayroll(id),
    onSuccess:  () => invalidate(qc, id),
  });
};

// Item gaji manual (PAY-038)
export const useAddPayrollItem = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ManualItemInput) => addPayrollItem(id, input),
    onSuccess:  () => invalidate(qc, id),
  });
};

export const useUpdatePayrollItem = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, input }: { itemId: string; input: ManualItemInput }) => updatePayrollItem(id, itemId, input),
    onSuccess:  () => invalidate(qc, id),
  });
};

export const useDeletePayrollItem = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => deletePayrollItem(id, itemId),
    onSuccess:  () => invalidate(qc, id),
  });
};

// Koreksi komponen otomatis (PAY-040)
export const useSetPayrollOverride = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ category, input }: { category: OverrideCategory; input: OverrideInput }) => setPayrollOverride(id, category, input),
    onSuccess:  () => invalidate(qc, id),
  });
};

export const useRemovePayrollOverride = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (category: OverrideCategory) => removePayrollOverride(id, category),
    onSuccess:  () => invalidate(qc, id),
  });
};

export const useSubmitPayroll = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => submitPayroll(id),
    onSuccess:  () => invalidate(qc, id),
  });
};

export const useRevertPayrollToDraft = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => revertPayrollToDraft(id),
    onSuccess:  () => invalidate(qc, id),
  });
};

export const useRetryPayrollSync = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => retryPayrollSync(id),
    onSuccess:  () => invalidate(qc, id),
  });
};

export const useApprovePayroll = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => approvePayroll(id),
    onSuccess:  () => invalidate(qc, id),
  });
};

export const useMarkPayrollAsPaid = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => markPayrollAsPaid(id),
    onSuccess:  () => invalidate(qc, id),
  });
};

export const useDeletePayroll = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deletePayroll(id),
    onSuccess:  () => invalidate(qc),
  });
};

export const useMyPayrolls = (params: { page?: number; limit?: number; year?: number } = {}) =>
  useQuery({ queryKey: ["myPayrolls", params], queryFn: () => fetchMyPayrolls(params) });

export const useBpjsReport = (params: BpjsReportParams) =>
  useQuery({
    queryKey: ["bpjsReport", params],
    queryFn:  () => fetchBpjsReport(params),
    enabled:  !!params.yearMonth,
  });

export const useIncomeRecap = (params: IncomeRecapParams) =>
  useQuery({
    queryKey: ["incomeRecap", params],
    queryFn:  () => fetchIncomeRecap(params),
    enabled:  !!(params.yearMonth || params.year),
  });

export const usePph21Monthly = (params: { taxPeriod: string; branchId?: string }, enabled = true) =>
  useQuery({
    queryKey: ["pph21Monthly", params],
    queryFn:  () => fetchPph21Monthly(params),
    enabled:  enabled && !!params.taxPeriod,
  });

export const usePph21Annual = (params: { year: string; branchId?: string }, enabled = true) =>
  useQuery({
    queryKey: ["pph21Annual", params],
    queryFn:  () => fetchPph21Annual(params),
    enabled:  enabled && !!params.year,
  });

// ── Gaji Sebelum Aplikasi (PAY-041) ───────────────────────────────────
const PRIOR_QK = "payrollPriorIncomes";

const invalidatePrior = (qc: ReturnType<typeof useQueryClient>) => {
  qc.invalidateQueries({ queryKey: [PRIOR_QK] });
  // Laporan PPh 21 & detail slip di masa yang sama ikut berubah
  qc.invalidateQueries({ queryKey: ["pph21Annual"] });
  qc.invalidateQueries({ queryKey: ["pph21Monthly"] });
  qc.invalidateQueries({ queryKey: [QK] });
};

export const usePriorIncomes = (params: { year: string; employeeId?: string }) =>
  useQuery({ queryKey: [PRIOR_QK, params], queryFn: () => fetchPriorIncomes(params), enabled: /^\d{4}$/.test(params.year) });

export const useCreatePriorIncome = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (input: PriorIncomeInput) => createPriorIncome(input), onSuccess: () => invalidatePrior(qc) });
};

export const useUpdatePriorIncome = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: PriorIncomeUpdateInput }) => updatePriorIncome(id, input),
    onSuccess:  () => invalidatePrior(qc),
  });
};

export const useDeletePriorIncome = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: string) => deletePriorIncome(id), onSuccess: () => invalidatePrior(qc) });
};

export const useImportPriorIncomes = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (rows: Record<string, string | number | null>[]) => importPriorIncomes(rows),
    onSuccess:  () => invalidatePrior(qc),
  });
};

export const useBulkGeneratePayroll = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: BulkGenerateInput) => bulkGeneratePayroll(input),
    onSuccess:  () => { qc.invalidateQueries({ queryKey: [QK] }); },
  });
};
