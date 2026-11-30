import { useState, useRef } from "react";
import { Search, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { fetchCustomers } from "@/features/customer/api/customer.api";
import { formatCurrency, toWibDateStr } from "@/lib/utils";

interface CustomerRef {
  id:   string;
  name: string;
}

// ── Form tambah deposit ───────────────────────────────────────────────────────
// Dipakai halaman Deposit dan tombol "+ Deposit" di detail pelanggan (pelanggan sudah terisi).
export function CreateDepositDialog({
  open, onOpenChange, onSubmit, isPending, preselectedCustomer,
}: {
  open:         boolean;
  onOpenChange: (v: boolean) => void;
  onSubmit:     (customerId: string, customerName: string, amount: number, notes: string, payDate: string) => Promise<void>;
  isPending:    boolean;
  preselectedCustomer?: CustomerRef | null;
}) {
  const todayStr = toWibDateStr();
  const [custSearch, setCustSearch]     = useState("");
  const [custResults, setCustResults]   = useState<{ id: string; name: string; mobilePhone?: string | null }[]>([]);
  // Pelanggan terpilih awal = pelanggan dari detail pelanggan (bila ada); reset() kembali ke sini
  const initialCust = preselectedCustomer ? { id: preselectedCustomer.id, name: preselectedCustomer.name } : null;
  const [selectedCust, setSelectedCust] = useState<CustomerRef | null>(initialCust);
  const [amount, setAmount]             = useState("");
  const [payDate, setPayDate]           = useState(todayStr);
  const [notes, setNotes]               = useState("");
  const [error, setError]               = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  function reset() {
    setCustSearch(""); setCustResults([]); setSelectedCust(initialCust);
    setAmount(""); setPayDate(todayStr); setNotes(""); setError(null);
  }
  function handleClose(v: boolean) { if (!v) reset(); onOpenChange(v); }

  function handleCustSearch(e: React.ChangeEvent<HTMLInputElement>) {
    const q = e.target.value; setCustSearch(q); setSelectedCust(null);
    clearTimeout(timerRef.current);
    if (q.length < 2) { setCustResults([]); return; }
    timerRef.current = setTimeout(async () => {
      const res = await fetchCustomers({ search: q, limit: 8 });
      setCustResults((res.data as unknown as typeof custResults) ?? []);
    }, 300);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCust) { setError("Pilih customer"); return; }
    const amt = parseFloat(amount);
    if (isNaN(amt) || amt <= 0) { setError("Jumlah harus > 0"); return; }
    setError(null);
    try { await onSubmit(selectedCust.id, selectedCust.name, amt, notes, payDate); reset(); }
    catch (err: unknown) { setError(err instanceof Error ? err.message : "Gagal membuat deposit"); }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl sm:rounded-2xl">
        <DialogHeader><DialogTitle>Tambah Deposit</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="flex flex-col gap-1.5">
            <Label>Customer *</Label>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <Input
                value={selectedCust ? selectedCust.name : custSearch}
                onChange={handleCustSearch}
                onClick={() => { if (selectedCust) { setSelectedCust(null); setCustSearch(""); } }}
                placeholder="Cari customer..."
                className="pl-8 rounded-xl border-slate-200 shadow-sm"
              />
            </div>
            {!selectedCust && custResults.length > 0 && (
              <div className="rounded-xl border border-slate-100 bg-white shadow-lg">
                {custResults.map((c) => (
                  <button key={c.id} type="button"
                    onClick={() => { setSelectedCust(c); setCustSearch(""); setCustResults([]); }}
                    className="w-full px-3 py-2.5 text-left text-sm hover:bg-slate-50 first:rounded-t-xl last:rounded-b-xl transition-colors">
                    <span className="font-medium">{c.name}</span>
                    {c.mobilePhone && <span className="ml-2 text-xs text-slate-400">{c.mobilePhone}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Jumlah *</Label>
              <CurrencyInput
                className="rounded-xl border-slate-200 shadow-sm"
                value={amount}
                onValueChange={setAmount}
                placeholder="0"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Tanggal *</Label>
              <Input
                type="date"
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="rounded-xl border-slate-200 shadow-sm"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>Catatan</Label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm transition-shadow focus:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30"
            />
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => handleClose(false)} className="flex-1 sm:flex-none">Batal</Button>
            <Button type="submit" disabled={isPending} className="flex-1 sm:flex-none">
              {isPending ? "Menyimpan…" : "Simpan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Konfirmasi setelah deposit dibuat → lanjut catat pembayaran ───────────────
export interface CreatedDeposit {
  id:     string;
  name:   string;
  amount: string;
  date:   string;
}

export function DepositCreatedDialog({
  deposit, onClose, onPay,
}: {
  deposit: CreatedDeposit | null;
  onClose: () => void;
  onPay:   (deposit: CreatedDeposit) => void;
}) {
  return (
    <Dialog open={!!deposit} onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader><DialogTitle>Deposit Berhasil Dibuat</DialogTitle></DialogHeader>
        <div className="py-2 space-y-1 text-sm">
          <p className="text-muted-foreground">
            Deposit untuk <span className="font-medium text-foreground">{deposit?.name}</span> sebesar{" "}
            <span className="font-medium text-foreground">{formatCurrency(deposit?.amount ?? "0")}</span> berhasil dibuat.
          </p>
          <p className="text-muted-foreground mt-2">Lanjut catat pembayaran sekarang?</p>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Nanti</Button>
          <Button onClick={() => { if (deposit) onPay(deposit); }}>
            <ArrowRight className="mr-1.5 h-4 w-4" />
            Catat Pembayaran
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
