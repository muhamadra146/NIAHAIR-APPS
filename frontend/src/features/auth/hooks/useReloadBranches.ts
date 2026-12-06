// Muat ulang daftar cabang dari GET /auth/me tanpa login ulang — dipakai di instalasi baru
// sesudah cabang pertama dibuat / disinkron di Pengaturan → Cabang (EMP-035).
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/axios";
import { toast } from "@/lib/toast";
import { useAuthStore } from "@/stores/authStore";
import type { ApiResponse } from "@/types/api";
import type { AuthUser } from "@/types/auth";

export function useReloadBranches() {
  const navigate    = useNavigate();
  const setBranches = useAuthStore((s) => s.setBranches);
  const setBranch   = useAuthStore((s) => s.setBranch);
  const [loading, setLoading] = useState(false);

  async function reload() {
    setLoading(true);
    try {
      const { data } = await api.get<ApiResponse<AuthUser>>("/auth/me");
      const branches = data.data.branches ?? [];
      setBranches(branches);
      if (branches.length === 0) {
        toast.error("Belum ada cabang. Buat atau sinkronkan cabang dulu di Pengaturan → Cabang.");
        return;
      }
      // Sama dengan login (useLogin): satu cabang langsung dipilih, lebih dari satu → layar pilih cabang
      if (branches.length === 1) {
        setBranch(branches[0].id);
        toast.success(`${branches[0].name} siap dipakai.`);
        navigate("/dashboard", { replace: true });
        return;
      }
      toast.success(`${branches.length} cabang tersedia. Pilih cabang untuk mulai.`);
      navigate("/branch-select", { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal memuat daftar cabang");
    } finally {
      setLoading(false);
    }
  }

  return { reload, loading };
}
