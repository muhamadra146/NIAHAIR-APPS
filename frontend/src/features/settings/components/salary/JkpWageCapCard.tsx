import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Label } from "@/components/ui/label";
import { toast } from "@/lib/toast";
import { useAuthStore } from "@/stores/authStore";
import { fetchAppSetting, updateAppSetting } from "../../api/appSetting.api";

// Batas upah iuran JKP (PAY-039) — key settings; diubah oleh Super Admin / Owner
const JKP_WAGE_CAP_KEY = "bpjs_jkp_wage_cap";
const DEFAULT_CAP = 5000000;
const EDIT_ROLES = ["SUPER_ADMIN", "OWNER"];

const fmt = (n: number) => new Intl.NumberFormat("id-ID").format(n);

export function JkpWageCapCard() {
  const qc = useQueryClient();
  const canEdit = EDIT_ROLES.includes(useAuthStore((s) => s.user?.roleCode) ?? "");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["app-setting", JKP_WAGE_CAP_KEY],
    queryFn:  () => fetchAppSetting(JKP_WAGE_CAP_KEY),
  });
  const saved = Number(data?.value) > 0 ? Number(data?.value) : DEFAULT_CAP;

  const [editing, setEditing] = useState(false);
  const [value, setValue]     = useState(saved);
  const [saving, setSaving]   = useState(false);
  const startEdit = () => { setValue(saved); setEditing(true); };

  async function handleSave() {
    if (!(value > 0)) { toast.error("Batas upah JKP harus lebih dari 0"); return; }
    setSaving(true);
    try {
      await updateAppSetting(JKP_WAGE_CAP_KEY, String(Math.round(value)));
      await qc.invalidateQueries({ queryKey: ["app-setting", JKP_WAGE_CAP_KEY] });
      toast.success("Batas upah JKP disimpan");
      setEditing(false);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
      toast.error(msg ?? "Gagal menyimpan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Batas Upah JKP</Label>
          {isLoading ? (
            <p className="mt-1 text-sm text-muted-foreground">Memuat…</p>
          ) : isError ? (
            <p className="mt-1 text-sm text-destructive">Gagal memuat batas upah JKP</p>
          ) : editing ? (
            <div className="mt-1 w-48">
              <CurrencyInput value={value} onChange={setValue} />
            </div>
          ) : (
            <p className="mt-1 text-sm font-semibold tabular-nums">Rp {fmt(saved)}</p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            Iuran JKP perusahaan dihitung dari upah maksimal angka ini. Bagian JKP dari upah di atas batas ikut JKK (sesuai Formulir 2a BPJS).
          </p>
        </div>
        {canEdit && !isLoading && !isError && (
          editing ? (
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)} disabled={saving}>Batal</Button>
              <Button type="button" size="sm" onClick={handleSave} disabled={saving}>{saving ? "Menyimpan…" : "Simpan"}</Button>
            </div>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={startEdit}>Ubah</Button>
          )
        )}
      </div>
    </div>
  );
}
