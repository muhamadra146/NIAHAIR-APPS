import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { OVERRIDE_COMPONENTS } from "../types";
import type { OverrideCategory, OverrideInput, PayrollItem, PayrollOverride } from "../types";

// Koreksi komponen otomatis (PAY-040): slip transisi saat aplikasi mulai dipakai di tengah periode,
// atau absensi sebelum tanggal mulai belum ada. Angka koreksi tetap dipakai saat Hitung Ulang
// sampai dikembalikan ke otomatis. Alasan wajib (jejak audit).

const fmtRp = (n: number) => `Rp ${new Intl.NumberFormat("id-ID").format(n)}`;

interface Props {
  open:       boolean;
  /** Komponen yang dipilih dari baris slip; kosong = pilih dari daftar */
  category?:  OverrideCategory | null;
  items:      PayrollItem[];
  overrides:  PayrollOverride[];
  isPending:  boolean;
  onClose:    () => void;
  onSubmit:   (category: OverrideCategory, input: OverrideInput) => Promise<boolean>;
}

export function OverrideDialog({ open, category: preset, items, overrides, isPending, onClose, onSubmit }: Props) {
  const existingOf = (c: OverrideCategory | "") => overrides.find((o) => o.category === c);
  const [category, setCategory] = useState<OverrideCategory | "">(preset ?? "");
  const [amount, setAmount] = useState(() => {
    const ex = existingOf(preset ?? "");
    return ex ? String(Number(ex.amount)) : "";
  });
  const [reason, setReason] = useState(() => existingOf(preset ?? "")?.reason ?? "");
  const [error, setError]   = useState<string | null>(null);

  const existing  = existingOf(category);
  const slipItem  = items.find((i) => i.isAuto && i.category === category);
  const slipValue = Number(slipItem?.amount ?? 0);
  // Angka otomatis: dari catatan koreksi bila sudah dikoreksi, selain itu angka slip saat ini
  const autoValue = existing ? Number(existing.autoAmount) : slipValue;
  const def = OVERRIDE_COMPONENTS.find((c) => c.value === category);

  const pick = (c: OverrideCategory | "") => {
    setCategory(c);
    const ex = existingOf(c);
    setAmount(ex ? String(Number(ex.amount)) : "");
    setReason(ex?.reason ?? "");
    setError(null);
  };

  const submit = async () => {
    const value = Number(amount);
    if (!category) return setError("Pilih komponen");
    if (amount.trim() === "" || !Number.isFinite(value) || value < 0) return setError("Nominal harus 0 atau lebih");
    if (reason.trim().length < 3) return setError("Alasan wajib diisi (minimal 3 karakter)");
    setError(null);
    const ok = await onSubmit(category, { amount: value, reason: reason.trim() });
    if (ok) onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{existing ? "Ubah Koreksi Komponen" : "Koreksi Komponen"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="override-category">Komponen <span className="text-destructive">*</span></Label>
            <select
              id="override-category"
              value={category}
              disabled={!!preset}
              onChange={(e) => pick(e.target.value as OverrideCategory)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm disabled:opacity-60"
            >
              <option value="">— Pilih komponen —</option>
              <optgroup label="Penghasilan">
                {OVERRIDE_COMPONENTS.filter((c) => c.type === "INCOME").map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </optgroup>
              <optgroup label="Potongan">
                {OVERRIDE_COMPONENTS.filter((c) => c.type === "DEDUCTION").map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </optgroup>
            </select>
          </div>

          {def && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600 space-y-0.5">
              <p>Hitungan otomatis: <span className="font-semibold tabular-nums">{fmtRp(autoValue)}</span></p>
              {existing && <p>Di slip sekarang (sudah dikoreksi): <span className="font-semibold tabular-nums">{fmtRp(Number(existing.amount))}</span></p>}
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="override-amount">Angka yang benar (Rp) <span className="text-destructive">*</span></Label>
            <Input id="override-amount" type="number" min={0} step={1000} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="cth: 675000 (isi 0 untuk menghapus)" />
            {amount.trim() !== "" && Number(amount) >= 0 && <p className="text-xs text-muted-foreground">{fmtRp(Number(amount))}</p>}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="override-reason">Alasan <span className="text-destructive">*</span></Label>
            <textarea
              id="override-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              maxLength={300}
              placeholder="cth: 1–9 Jan belum pakai aplikasi, hadir penuh 27 hari × Rp 25.000 (rekap absen manual)"
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>

          <p className="text-xs text-muted-foreground">
            Slip dihitung ulang (total & PPh 21). Angka ini tetap dipakai saat Hitung Ulang sampai Anda klik "Kembalikan ke otomatis".
          </p>
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose} disabled={isPending}>Batal</Button>
          <Button size="sm" onClick={submit} disabled={isPending}>{isPending ? "Menyimpan…" : "Simpan Koreksi"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
