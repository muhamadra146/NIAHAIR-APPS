import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/lib/toast";
import { useAuthStore } from "@/stores/authStore";
import { isFullAccess } from "@/lib/access";
import { fetchAppSetting, updateAppSetting, PPH21_ID_TKU_KEY } from "../../api/appSetting.api";

// ID TKU pemotong PPh 21 untuk file XML impor bukti potong Coretax (PAY-037).
// NITKU 22 digit = NPWP perusahaan 16 digit + kode TKU 6 digit (kantor pusat 000000).
// Diisi sekali oleh Owner / Super Admin; berlaku untuk semua pengguna Laporan PPh 21.

const digitsOnly = (v: string) => v.replace(/[\s.-]/g, "");

export function CoretaxIdTkuCard() {
  const qc = useQueryClient();
  const canEdit = isFullAccess(useAuthStore((s) => s.user));
  const { data, isLoading, isError } = useQuery({
    queryKey: ["app-setting", PPH21_ID_TKU_KEY],
    queryFn:  () => fetchAppSetting(PPH21_ID_TKU_KEY),
  });
  const saved = data?.value && /^\d{22}$/.test(data.value) ? data.value : null;

  const [editing, setEditing] = useState(false);
  const [value, setValue]     = useState("");
  const [saving, setSaving]   = useState(false);
  const startEdit = () => { setValue(saved ?? ""); setEditing(true); };

  const typed = digitsOnly(value);
  const hint =
    typed.length === 16 ? "Ini baru NPWP 16 digit. Untuk kantor pusat tambahkan 000000 di belakangnya." :
    typed.length > 0 && !/^\d+$/.test(typed) ? "Hanya angka (titik, strip, dan spasi boleh, akan dibuang)." :
    typed.length > 0 && typed.length !== 22 ? `${typed.length} dari 22 digit` : null;

  async function handleSave() {
    if (!/^\d{22}$/.test(typed)) { toast.error("ID TKU harus 22 digit angka"); return; }
    setSaving(true);
    try {
      await updateAppSetting(PPH21_ID_TKU_KEY, typed);
      await qc.invalidateQueries({ queryKey: ["app-setting", PPH21_ID_TKU_KEY] });
      toast.success("ID TKU pemotong disimpan");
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
          <Label htmlFor="pph21-id-tku" className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            ID TKU Pemotong (Coretax)
          </Label>
          {isLoading ? (
            <p className="mt-1 text-sm text-muted-foreground">Memuat…</p>
          ) : isError ? (
            <p className="mt-1 text-sm text-destructive">Gagal memuat ID TKU</p>
          ) : editing ? (
            <div className="mt-1 w-72">
              <Input id="pph21-id-tku" value={value} inputMode="numeric" maxLength={30} autoFocus
                placeholder="NPWP 16 digit + 000000" onChange={(e) => setValue(e.target.value)} className="tabular-nums" />
              {hint && <p className="mt-1 text-xs text-amber-700">{hint}</p>}
            </div>
          ) : saved ? (
            <p className="mt-1 text-sm font-semibold tabular-nums">
              {saved}
              <span className="ml-2 text-xs font-normal text-muted-foreground">
                NPWP {saved.slice(0, 16)} · kode TKU {saved.slice(16)}
              </span>
            </p>
          ) : (
            <p className="mt-1 text-sm font-medium text-amber-700">Belum diisi — file XML Coretax belum bisa dibuat</p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            Dipakai di file XML bukti potong (Laporan PPh 21). 16 digit pertama = NPWP pemotong; harus sama dengan NPWP yang login di Coretax.
          </p>
        </div>
        {canEdit && !isLoading && !isError && (
          editing ? (
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setEditing(false)} disabled={saving}>Batal</Button>
              <Button type="button" size="sm" onClick={handleSave} disabled={saving}>{saving ? "Menyimpan…" : "Simpan"}</Button>
            </div>
          ) : (
            <Button type="button" variant="outline" size="sm" onClick={startEdit}>{saved ? "Ubah" : "Isi"}</Button>
          )
        )}
      </div>
    </div>
  );
}
