import { toWibDateStr } from "@/lib/utils";

interface InvoiceLike {
  invoiceDate:       string;
  status:            string;
  grandTotal:        string;
  outstandingAmount: string;
}

interface DepositLike {
  status:          string;
  remainingAmount: string;
}

export interface CustomerStats {
  /** Jumlah hari (WIB) pelanggan datang = hari dengan invoice yang tidak dibatalkan */
  visits:           number;
  /** Tanggal invoice terakhir yang tidak dibatalkan */
  lastVisit:        string | null;
  /** Total invoice lunas */
  lifetimeSpending: number;
  /** Sisa tagihan invoice yang belum lunas */
  outstanding:      number;
  /** Sisa saldo deposit yang masih bisa dipakai */
  depositBalance:   number;
}

/**
 * Angka ringkasan di atas detail pelanggan.
 * Kunjungan dihitung dari invoice (bukan booking selesai) agar pelanggan walk-in tanpa booking ikut terhitung;
 * dua invoice di hari yang sama dihitung satu kunjungan.
 */
export function customerStats(invoices: InvoiceLike[], deposits: DepositLike[] = []): CustomerStats {
  const active = invoices.filter((i) => i.status !== "CANCELLED");
  const days = new Set(active.map((i) => toWibDateStr(new Date(i.invoiceDate))));
  const lastVisit = active.reduce<string | null>(
    (latest, i) => (!latest || new Date(i.invoiceDate) > new Date(latest) ? i.invoiceDate : latest),
    null,
  );

  return {
    visits:           days.size,
    lastVisit,
    lifetimeSpending: invoices.filter((i) => i.status === "PAID").reduce((s, i) => s + Number(i.grandTotal), 0),
    outstanding:      invoices.filter((i) => i.status === "UNPAID" || i.status === "PARTIAL").reduce((s, i) => s + Number(i.outstandingAmount), 0),
    depositBalance:   deposits.filter((d) => d.status === "PAID" || d.status === "PARTIAL_USED").reduce((s, d) => s + Number(d.remainingAmount), 0),
  };
}
