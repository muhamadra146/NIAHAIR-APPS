'use strict';

// FIN-042 (keputusan owner 2026-12-05): retur penjualan mengurangi omzet di menu Laporan,
// pada tanggal retur (sama dengan bonus omset Manager).

const { netSummary, netDailyRevenue, netSalesByItem, netCustomerAnalytics } = require('./report.returns');

const ret = (o = {}) => ({
  id: o.id ?? 'r1', returnNo: 'RJ-1', returnDate: new Date(o.date ?? '2026-12-05T10:00:00+07:00'),
  returnAmount: o.amount ?? 780000, customerId: o.customerId ?? 'c1', customer: { id: o.customerId ?? 'c1', name: 'Ani' },
  items: o.items ?? [],
});
const item = (itemId, qty, lineQty, subtotal, extra = {}) => ({
  itemId, qty, isMaterial: false, invoiceItem: { qty: lineQty, subtotal },
  item: { itemCode: itemId.toUpperCase(), name: itemId, itemType: 'INVENTORY', category: { id: 'cat', name: 'Retail', parent: null } },
  ...extra,
});

describe('netSummary', () => {
  test('pendapatan = invoice lunas − retur pada periode', () => {
    const s = netSummary({ invoices: { total: 3, paid: 2, totalRevenue: '1500000' }, deposits: {} }, [ret({ amount: 200000 }), ret({ amount: 50000 })]);
    expect(s.invoices).toEqual({ total: 3, paid: 2, grossRevenue: 1500000, returnTotal: 250000, returnCount: 2, totalRevenue: 1250000 });
  });
  test('tanpa retur angka tidak berubah', () => {
    expect(netSummary({ invoices: { totalRevenue: '900000' } }, []).invoices.totalRevenue).toBe(900000);
  });
});

describe('netDailyRevenue', () => {
  test('retur dikurangkan di hari retur (WIB); hari yang hanya ada retur ikut tampil', () => {
    const rows = [
      { date: '2026-12-01', invoiceCount: 2, revenue: '1000000' },
      { date: '2026-12-05', invoiceCount: 1, revenue: '300000' },
    ];
    const out = netDailyRevenue(rows, [
      ret({ amount: 100000, date: '2026-12-05T23:30:00+07:00' }), // 23.30 WIB tetap 5 Des
      ret({ amount: 50000, date: '2026-12-07T09:00:00+07:00' }),
    ]);
    expect(out).toEqual([
      { date: '2026-12-01', invoiceCount: 2, grossRevenue: 1000000, returnAmount: 0, returnCount: 0, revenue: 1000000 },
      { date: '2026-12-05', invoiceCount: 1, grossRevenue: 300000, returnAmount: 100000, returnCount: 1, revenue: 200000 },
      { date: '2026-12-07', invoiceCount: 0, grossRevenue: 0, returnAmount: 50000, returnCount: 1, revenue: -50000 },
    ]);
  });
});

describe('netSalesByItem', () => {
  const sold = [
    { itemId: 'sampo', itemCode: 'SAMPO', name: 'sampo', totalQty: 200, totalRevenue: '144144.14', invoiceCount: 1, cumPct: 80 },
    { itemId: 'color', itemCode: 'COLOR', name: 'color', totalQty: 50, totalRevenue: '630630.63', invoiceCount: 1, cumPct: 100 },
  ];

  test('qty & nilai dikurangi sebanding qty diretur (nilai = subtotal baris × qty ÷ qty baris)', () => {
    const out = netSalesByItem(sold, [ret({ items: [item('sampo', 100, 200, 144144.14)] })]);
    const sampo = out.find((r) => r.itemId === 'sampo');
    expect(sampo).toMatchObject({ totalQty: 100, returnedQty: 100, returnedRevenue: 72072.07, totalRevenue: 72072.07, invoiceCount: 1 });
  });

  test('baris bahan baku yang ikut diretur tidak masuk penjualan per item (FIN-043)', () => {
    const out = netSalesByItem(sold, [ret({ items: [item('cat-rambut', 50, 100, 30000, { isMaterial: true })] })]);
    expect(out.find((r) => r.itemId === 'cat-rambut')).toBeUndefined();
    expect(out).toHaveLength(2);
  });

  test('urutan & Pareto dihitung ulang dari qty bersih', () => {
    const out = netSalesByItem(sold, [ret({ items: [item('sampo', 180, 200, 144144.14)] })]);
    expect(out.map((r) => r.itemId)).toEqual(['color', 'sampo']);
    expect(out.map((r) => r.cumPct)).toEqual([71.4, 100]);
  });

  test('item yang hanya diretur pada periode tampil minus, invoiceCount 0', () => {
    const out = netSalesByItem(sold, [ret({ items: [item('serum', 1, 2, 300000)] })]);
    expect(out.find((r) => r.itemId === 'serum')).toMatchObject({ totalQty: -1, totalRevenue: -150000, invoiceCount: 0, categoryName: 'Retail' });
    expect(out.at(-1).itemId).toBe('serum');
  });
});

describe('netCustomerAnalytics', () => {
  const base = {
    summary: { totalCustomers: 2, totalRevenue: 1500000, avgPerCustomer: 750000, totalInvoices: 3 },
    topCustomers: [],
    customers: [
      { customerId: 'c1', customer: { name: 'Ani' }, totalSpent: 1000000, visitCount: 2, avgSpentPerVisit: 500000 },
      { customerId: 'c2', customer: { name: 'Budi' }, totalSpent: 500000, visitCount: 1, avgSpentPerVisit: 500000 },
    ],
  };

  test('belanja pelanggan dikurangi returnya; ringkasan & urutan dihitung ulang', () => {
    const out = netCustomerAnalytics(base, [ret({ customerId: 'c1', amount: 600000 })]);
    expect(out.topCustomers.map((c) => [c.customerId, c.totalSpent, c.returnTotal, c.avgSpentPerVisit])).toEqual([
      ['c2', 500000, 0, 500000],
      ['c1', 400000, 600000, 200000],
    ]);
    expect(out.summary).toEqual({ totalCustomers: 2, totalRevenue: 900000, returnTotal: 600000, avgPerCustomer: 450000, totalInvoices: 3 });
  });

  test('pelanggan yang hanya retur pada periode tidak dihitung sebagai pelanggan, tetapi mengurangi pendapatan', () => {
    const out = netCustomerAnalytics(base, [ret({ customerId: 'c3', amount: 100000 })]);
    expect(out.summary.totalCustomers).toBe(2);
    expect(out.summary.totalRevenue).toBe(1400000);
    expect(out.topCustomers.at(-1)).toMatchObject({ customerId: 'c3', totalSpent: -100000, visitCount: 0 });
  });
});
