import { describe, it, expect, vi, afterEach } from "vitest";
import { createElement, type ReactNode } from "react";
import { renderHook, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { syncQueueRefetchInterval, useSyncQueues, SYNC_QUEUE_POLL_ACTIVE_MS, SYNC_QUEUE_POLL_IDLE_MS } from "./useSyncQueue";
import { fetchSyncQueues } from "../api/syncQueue.api";
import type { SyncQueue, SyncStatus } from "../types";

vi.mock("../api/syncQueue.api", () => ({ fetchSyncQueues: vi.fn(), retrySyncQueue: vi.fn() }));
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks(); });

// Regresi 2026-12-10: setelah Retry, Antrian Sync membeku di PENDING (cache global React Query
// 5 menit, tanpa refetch). Data yang diinput sesudahnya ikut tampil PENDING / tidak muncul sampai
// halaman di-refresh, padahal worker sudah memprosesnya tiap ±1 menit.

const job = (status: SyncStatus): SyncQueue => ({
  id: status, entityType: "INVOICE", entityId: "x", direction: "APP_TO_ACCURATE", status,
  attempt: 0, maxAttempt: 3, errorMessage: null, startedAt: null, processedAt: null, createdAt: "2026-12-10T04:00:00Z",
});
const page = (...statuses: SyncStatus[]) => ({
  data: statuses.map(job),
  meta: { page: 1, limit: 20, total: statuses.length, totalPages: 1 },
});

describe("syncQueueRefetchInterval", () => {
  it.each<SyncStatus>(["PENDING", "PROCESSING"])("ada job %s di layar → cek ulang cepat sampai selesai", (s) => {
    expect(syncQueueRefetchInterval(page("SUCCESS", s, "FAILED"))).toBe(SYNC_QUEUE_POLL_ACTIVE_MS);
  });

  it("semua job selesai → tetap cek berkala (job baru dari halaman lain ikut muncul)", () => {
    expect(syncQueueRefetchInterval(page("SUCCESS", "FAILED"))).toBe(SYNC_QUEUE_POLL_IDLE_MS);
  });

  it("belum ada data → cek berkala", () => {
    expect(syncQueueRefetchInterval(undefined)).toBe(SYNC_QUEUE_POLL_IDLE_MS);
  });

  it("cek cepat lebih sering dari siklus worker (±60 dtk), cek santai tetap berjalan", () => {
    expect(SYNC_QUEUE_POLL_ACTIVE_MS).toBeLessThan(60_000);
    expect(SYNC_QUEUE_POLL_IDLE_MS).toBeGreaterThan(SYNC_QUEUE_POLL_ACTIVE_MS);
  });
});

describe("useSyncQueues (dengan pengaturan global aplikasi: cache 5 menit, tanpa refetch on focus)", () => {
  const appLikeClient = () => new QueryClient({
    defaultOptions: { queries: { staleTime: 5 * 60_000, retry: false, refetchOnWindowFocus: false } },
  });
  const wrapperFor = (client: QueryClient) => ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);

  it("PENDING setelah Retry → dimuat ulang sendiri sampai SUCCESS, tanpa refresh browser", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(fetchSyncQueues)
      .mockResolvedValueOnce(page("PENDING"))
      .mockResolvedValue(page("SUCCESS"));
    const { result } = renderHook(() => useSyncQueues({ page: 1 }), { wrapper: wrapperFor(appLikeClient()) });
    await waitFor(() => expect(result.current.data?.data[0].status).toBe("PENDING"));

    await vi.advanceTimersByTimeAsync(SYNC_QUEUE_POLL_ACTIVE_MS + 100);
    await waitFor(() => expect(result.current.data?.data[0].status).toBe("SUCCESS"));
    expect(fetchSyncQueues).toHaveBeenCalledTimes(2);
  });

  it("buka ulang halaman → data diambil ulang walau cache global masih 'baru'", async () => {
    const client = appLikeClient();
    vi.mocked(fetchSyncQueues)
      .mockResolvedValueOnce(page("PENDING"))
      .mockResolvedValue(page("SUCCESS", "PENDING"));
    const first = renderHook(() => useSyncQueues({ page: 1 }), { wrapper: wrapperFor(client) });
    await waitFor(() => expect(first.result.current.data).toBeDefined());
    first.unmount();

    // Kembali ke halaman (mis. setelah input data di halaman lain) dalam < 5 menit
    const second = renderHook(() => useSyncQueues({ page: 1 }), { wrapper: wrapperFor(client) });
    await waitFor(() => expect(second.result.current.data?.data).toHaveLength(2));
    expect(fetchSyncQueues).toHaveBeenCalledTimes(2);
  });
});
