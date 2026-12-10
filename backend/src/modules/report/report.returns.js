'use strict';

// ── FIN-042: retur penjualan mengurangi omzet di menu Laporan (pure) ──────────
// Keputusan owner 2026-12-05: "retur mengurangi omzet". Sama dengan bonus omset Manager (27h),
// retur dikurangkan pada TANGGAL RETUR (bukan tanggal invoice), hanya retur POSTED.
//   · Pendapatan (ringkasan, harian, analitik pelanggan) − nilai retur (termasuk PPN, = grand total)
//   · Penjualan per item: qty & nilai baris (subtotal, sama dengan dasar laporan) sebanding qty diretur

const { wibDateStr } = require("../../utils/date");

const num    = (v) => Number(v ?? 0);
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const returnSum = (returns) => round2(returns.reduce((s, r) => s + num(r.returnAmount), 0));

/** Ringkasan: pendapatan = invoice lunas − retur pada periode */
function netSummary(summary, returns) {
  const grossRevenue = num(summary.invoices.totalRevenue);
  const returnTotal  = returnSum(returns);
  return {
    ...summary,
    invoices: {
      ...summary.invoices,
      grossRevenue,
      returnTotal,
      returnCount:  returns.length,
      totalRevenue: round2(grossRevenue - returnTotal),
    },
  };
}

/** Pendapatan harian: retur dikurangkan di hari retur; hari yang hanya ada retur ikut tampil */
function netDailyRevenue(rows, returns) {
  const map = new Map(rows.map((r) => [r.date, {
    date: r.date, invoiceCount: r.invoiceCount, grossRevenue: num(r.revenue), returnAmount: 0, returnCount: 0,
  }]));
  for (const ret of returns) {
    const date = wibDateStr(ret.returnDate);
    const day  = map.get(date) ?? { date, invoiceCount: 0, grossRevenue: 0, returnAmount: 0, returnCount: 0 };
    day.returnAmount += num(ret.returnAmount);
    day.returnCount  += 1;
    map.set(date, day);
  }
  return [...map.values()]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({ ...d, returnAmount: round2(d.returnAmount), revenue: round2(d.grossRevenue - d.returnAmount) }));
}

/**
 * Penjualan per item: qty & nilai dikurangi bagian yang diretur (nilai = subtotal baris invoice
 * × qty diretur ÷ qty baris, sama dengan dasar laporan). Item yang hanya diretur pada periode
 * ikut tampil dengan angka minus. Urutan & persentase kumulatif (Pareto) dihitung ulang.
 */
function netSalesByItem(rows, returns) {
  const map = new Map(rows.map((r) => [r.itemId, {
    ...r, totalQty: num(r.totalQty), totalRevenue: num(r.totalRevenue), returnedQty: 0, returnedRevenue: 0,
  }]));
  for (const ret of returns) {
    for (const it of ret.items) {
      if (it.isMaterial) continue; // bahan baku tidak termasuk penjualan per item (FIN-043)
      const lineQty = num(it.invoiceItem?.qty);
      const revenue = lineQty > 0 ? (num(it.invoiceItem.subtotal) * num(it.qty)) / lineQty : 0;
      const row = map.get(it.itemId) ?? {
        itemId:             it.itemId,
        itemCode:           it.item.itemCode,
        name:               it.item.name,
        itemType:           it.item.itemType,
        categoryId:         it.item.category?.id ?? null,
        categoryName:       it.item.category?.name ?? null,
        parentCategoryId:   it.item.category?.parent?.id ?? null,
        parentCategoryName: it.item.category?.parent?.name ?? null,
        totalQty: 0, totalRevenue: 0, invoiceCount: 0, cumPct: 0, returnedQty: 0, returnedRevenue: 0,
      };
      row.returnedQty     += num(it.qty);
      row.returnedRevenue += revenue;
      map.set(it.itemId, row);
    }
  }

  const sorted = [...map.values()]
    .map((r) => ({
      ...r,
      totalQty:        round2(r.totalQty - r.returnedQty),
      totalRevenue:    round2(r.totalRevenue - r.returnedRevenue),
      returnedQty:     round2(r.returnedQty),
      returnedRevenue: round2(r.returnedRevenue),
    }))
    .sort((a, b) => b.totalQty - a.totalQty);

  const positive = sorted.reduce((s, r) => s + Math.max(0, r.totalQty), 0);
  let cum = 0;
  return sorted.map((r) => {
    cum += Math.max(0, r.totalQty);
    return { ...r, cumPct: positive > 0 ? Math.round((cum / positive) * 1000) / 10 : 0 };
  });
}

/** Analitik pelanggan: belanja pelanggan dikurangi retur miliknya pada periode */
function netCustomerAnalytics(result, returns) {
  const map = new Map((result.customers ?? []).map((c) => [c.customerId, { ...c, returnTotal: 0 }]));
  for (const ret of returns) {
    const c = map.get(ret.customerId) ?? {
      customerId: ret.customerId, customer: ret.customer, totalSpent: 0, visitCount: 0,
      avgSpentPerVisit: 0, firstVisit: null, lastVisit: null, returnTotal: 0,
    };
    c.returnTotal += num(ret.returnAmount);
    map.set(ret.customerId, c);
  }

  const customers = [...map.values()]
    .map((c) => {
      const totalSpent = round2(c.totalSpent - c.returnTotal);
      return {
        ...c,
        totalSpent,
        returnTotal:      round2(c.returnTotal),
        avgSpentPerVisit: c.visitCount > 0 ? Math.round(totalSpent / c.visitCount) : 0,
      };
    })
    .sort((a, b) => b.totalSpent - a.totalSpent);

  // Pelanggan = yang bertransaksi (lunas) pada periode, sama dengan sebelumnya
  const totalCustomers = customers.filter((c) => c.visitCount > 0).length;
  const totalRevenue   = round2(customers.reduce((s, c) => s + c.totalSpent, 0));
  return {
    summary: {
      ...result.summary,
      totalCustomers,
      totalRevenue,
      returnTotal:    returnSum(returns),
      avgPerCustomer: totalCustomers > 0 ? Math.round(totalRevenue / totalCustomers) : 0,
    },
    topCustomers: customers.slice(0, 30),
  };
}

module.exports = { netSummary, netDailyRevenue, netSalesByItem, netCustomerAnalytics };
