// Banner di Pengaturan selama belum ada cabang sama sekali (instalasi baru, EMP-035)
import { Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/stores/authStore";
import { useReloadBranches } from "../hooks/useReloadBranches";

export function NoBranchSetupBanner() {
  const user = useAuthStore((s) => s.user);
  const { reload, loading } = useReloadBranches();
  if (!user || user.branches.length > 0) return null;

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <Building2 className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <b>Belum ada cabang.</b> Buat atau sinkronkan cabang dari Accurate di tab <b>Cabang</b>.
          Sesudah cabang tersedia, tekan <b>Muat Ulang Daftar Cabang</b> untuk mulai memakai menu lain.
        </p>
      </div>
      <Button size="sm" variant="outline" className="shrink-0 bg-white" onClick={reload} disabled={loading}>
        {loading ? "Memuat…" : "Muat Ulang Daftar Cabang"}
      </Button>
    </div>
  );
}
