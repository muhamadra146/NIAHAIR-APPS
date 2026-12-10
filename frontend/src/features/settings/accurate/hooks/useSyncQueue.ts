import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { fetchSyncQueues, retrySyncQueue } from "../api/syncQueue.api";
import type { PaginatedResponse } from "@/types/api";
import type { SyncQueue, SyncQueueListParams } from "../types";

// Antrian Sync harus selalu menampilkan status terkini (perbaikan 2026-12-10). Worker memproses
// antrean tiap ±1 menit; tanpa cek ulang, layar membeku di PENDING setelah Retry dan data baru
// dari halaman lain tidak muncul sampai browser di-refresh (cache global React Query 5 menit).
export const SYNC_QUEUE_POLL_ACTIVE_MS = 10_000; // ada job PENDING / PROCESSING di layar
export const SYNC_QUEUE_POLL_IDLE_MS   = 30_000; // semua selesai — tetap cek job baru

export const syncQueueRefetchInterval = (data: PaginatedResponse<SyncQueue> | undefined): number =>
  (data?.data ?? []).some((j) => j.status === "PENDING" || j.status === "PROCESSING")
    ? SYNC_QUEUE_POLL_ACTIVE_MS
    : SYNC_QUEUE_POLL_IDLE_MS;

export const useSyncQueues = (params: SyncQueueListParams = {}) =>
  useQuery({
    queryKey:             ["syncQueues", params],
    queryFn:              () => fetchSyncQueues(params),
    staleTime:            0,     // selalu ambil ulang saat halaman dibuka
    refetchOnWindowFocus: true,
    refetchInterval:      (query) => syncQueueRefetchInterval(query.state.data),
  });

export const useRetrySyncQueue = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => retrySyncQueue(id),
    onSuccess:  () => { qc.invalidateQueries({ queryKey: ["syncQueues"] }); },
  });
};
