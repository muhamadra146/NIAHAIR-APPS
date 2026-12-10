import { CloudOff } from "lucide-react";
import { cn } from "@/lib/utils";
import type { InvoiceAccurateSync } from "../types";

// Penanda "Belum tersync" di samping nomor & status invoice (permintaan owner 2026-12-09).
// Muncul bila invoice atau pembayarannya belum berhasil masuk Accurate. Alasan ada di tooltip.

const RETRY_HINT = "Kirim ulang oleh Owner / Super Admin: Pengaturan → Accurate → Antrian Sync → Retry, setelah penyebabnya dibereskan.";

export function accurateSyncTooltip(sync: InvoiceAccurateSync): string {
  if (sync.status === "PENDING") return "Sedang menunggu dikirim ke Accurate (± 1 menit).";
  return `${sync.message ?? "Gagal dikirim ke Accurate."}\n\n${RETRY_HINT}`;
}

export function AccurateSyncBadge({ sync, className }: { sync?: InvoiceAccurateSync | null; className?: string }) {
  if (!sync || sync.synced) return null;
  const failed = sync.status === "FAILED";
  return (
    <span
      role="status"
      title={accurateSyncTooltip(sync)}
      aria-label={`Belum tersync ke Accurate. ${accurateSyncTooltip(sync)}`}
      className={cn(
        "inline-flex shrink-0 cursor-help items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
        failed ? "border-amber-400 bg-amber-50 text-amber-800" : "border-slate-300 bg-slate-50 text-slate-600",
        className,
      )}
    >
      <CloudOff className="h-3 w-3" aria-hidden="true" />
      Belum tersync
    </span>
  );
}
