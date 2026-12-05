'use strict';

// FIN-042: perhitungan retur penjualan (nilai baris, sisa qty, bahan baku, uang kembali)

const calc = require('./salesReturn.calc');

const line = (o) => ({
  id: o.id, itemId: `item-${o.id}`, unitId: 'u1', qty: o.qty ?? 1, price: o.price, discount: o.discount ?? 0,
  subtotal: o.subtotal ?? (o.price * (o.qty ?? 1) - (o.discount ?? 0)), taxable: o.taxable ?? false,
  isMaterial: o.isMaterial ?? false, lineGroup: o.lineGroup ?? null,
  item: { name: o.name ?? o.id, itemCode: o.code ?? o.id, itemType: o.itemType ?? 'SERVICE', commissionCategoryId: o.cat ?? null },
  unit: { name: 'PCS' }, commissions: o.commissions ?? [],
});

const invoice = (items, o = {}) => ({
  id: 'inv1', status: o.status ?? 'PAID', grandTotal: o.grandTotal, subtotal: o.subtotal ?? o.grandTotal,
  totalTax: o.totalTax ?? 0, membershipDiscountTotal: o.member ?? 0, taxable: o.taxable ?? false,
  inclusiveTax: o.inclusiveTax ?? false, outstandingAmount: o.outstanding ?? 0, membership: o.membership ?? null,
  items, salesReturns: o.salesReturns ?? [],
});

const n = (d) => Number(d);

describe('invoiceLineValues — harga yang dibayar client per baris', () => {
  test('tanpa PPN: harga × qty − diskon; Σ = grand total', () => {
    const inv = invoice([line({ id: 'a', price: 1000000, qty: 2, discount: 100000 }), line({ id: 'b', price: 500000 })], { grandTotal: 2400000 });
    const v = calc.invoiceLineValues(inv);
    expect(n(v.get('a').value)).toBe(1900000);
    expect(n(v.get('b').value)).toBe(500000);
  });

  test('PPN di luar harga: PPN dokumen (dibulatkan) dibagi sebanding; Σ = grand total', () => {
    // dasar 1.000.000 + 333.333 → PPN 11% = 146.667 (bulat)
    const items = [line({ id: 'a', price: 1000000, taxable: true }), line({ id: 'b', price: 333333, taxable: true })];
    const inv = invoice(items, { taxable: true, subtotal: 1333333, totalTax: 146667, grandTotal: 1480000 });
    const v = calc.invoiceLineValues(inv);
    expect(n(v.get('a').value) + n(v.get('b').value)).toBe(1480000);
    expect(n(v.get('a').tax)).toBe(110000);
    expect(n(v.get('a').value)).toBe(1110000);
  });

  test('PPN termasuk harga: nilai = harga × qty − diskon (PPN sudah di dalam)', () => {
    const items = [line({ id: 'a', price: 1110000, taxable: true, subtotal: 1000000 })];
    const inv = invoice(items, { taxable: true, inclusiveTax: true, subtotal: 1000000, totalTax: 110000, grandTotal: 1110000 });
    const v = calc.invoiceLineValues(inv);
    expect(n(v.get('a').value)).toBe(1110000);
    expect(n(v.get('a').tax)).toBe(110000);
  });

  test('diskon membership nominal dibagi sebanding harga × qty (sama dengan sync Accurate)', () => {
    const membership = { discountCategories: [{ categoryId: 'cat' }] };
    const a = line({ id: 'a', price: 300000 }); a.item.categoryId = 'cat';
    const b = line({ id: 'b', price: 100000 }); b.item.categoryId = 'cat';
    const inv = invoice([a, b], { subtotal: 400000, member: 40000, grandTotal: 360000, membership });
    const v = calc.invoiceLineValues(inv);
    expect(n(v.get('a').value)).toBe(270000);
    expect(n(v.get('b').value)).toBe(90000);
  });

  test('bahan baku tidak punya nilai sendiri (nilainya bagian layanan)', () => {
    const inv = invoice([
      line({ id: 's', price: 3000000, lineGroup: 'g1' }),
      line({ id: 'm', price: 1200000, qty: 100, isMaterial: true, lineGroup: 'g1', itemType: 'INVENTORY' }),
    ], { grandTotal: 3000000 });
    const v = calc.invoiceLineValues(inv);
    expect(v.has('m')).toBe(false);
    expect(n(v.get('s').value)).toBe(3000000);
  });
});

describe('buildReturnPlan', () => {
  const baseInvoice = (o = {}) => invoice([
    line({ id: 'svc', price: 3000000, lineGroup: 'g1', cat: 'COLOR', commissions: [{ id: 'c1' }] }),
    line({ id: 'hair', price: 0, qty: 100, isMaterial: true, lineGroup: 'g1', itemType: 'INVENTORY' }),
    line({ id: 'shampo', price: 150000, qty: 3, itemType: 'INVENTORY', code: 'SHAMPO' }),
  ], { grandTotal: 3450000, ...o });

  test('retur sebagian qty barang: nilai sebanding, barang kembali ke stok', () => {
    const plan = calc.buildReturnPlan(baseInvoice(), [{ invoiceItemId: 'shampo', qty: 1, goodsReturned: true }]);
    expect(n(plan.returnAmount)).toBe(150000);
    expect(plan.goodsStatus).toBe('RETURNED');
    expect(plan.hasStockReturn).toBe(true);
    expect(plan.needsCommissionReview).toBe(false);
    expect(plan.items).toHaveLength(1);
  });

  test('retur layanan: bahan baku ikut sebanding qty, bernilai 0; jasa → tinjauan komisi', () => {
    const plan = calc.buildReturnPlan(baseInvoice(), [{ invoiceItemId: 'svc', qty: 1, goodsReturned: false }]);
    expect(n(plan.returnAmount)).toBe(3000000);
    const hair = plan.items.find((i) => i.invoiceItemId === 'hair');
    expect(hair).toMatchObject({ isMaterial: true, goodsReturned: false });
    expect(n(hair.qty)).toBe(100);
    expect(n(hair.amount)).toBe(0);
    expect(plan.goodsStatus).toBe('NOT_RETURNED');
    expect(plan.needsCommissionReview).toBe(true);
  });

  test('barang kembali + bahan baku tidak kembali → Sebagian Barang Dikembalikan', () => {
    const plan = calc.buildReturnPlan(baseInvoice(), [
      { invoiceItemId: 'svc', qty: 1, goodsReturned: false },
      { invoiceItemId: 'shampo', qty: 3, goodsReturned: true },
    ]);
    expect(plan.goodsStatus).toBe('PARTIALLY_RETURNED');
    expect(n(plan.returnAmount)).toBe(3450000);
  });

  test('hanya jasa tanpa bahan baku → RETURNED (sama dengan retur jasa tim di Accurate)', () => {
    const inv = invoice([line({ id: 'cut', price: 200000 })], { grandTotal: 200000 });
    expect(calc.buildReturnPlan(inv, [{ invoiceItemId: 'cut', qty: 1 }]).goodsStatus).toBe('RETURNED');
  });

  test('retur terakhir sebuah baris mengambil sisa nilai (tidak ada selisih pembulatan)', () => {
    const inv = invoice([line({ id: 'x', price: 100000, qty: 3 })], {
      grandTotal: 100000 * 3 - 1, // grand total ganjil → baris bernilai 299.999
      salesReturns: [{ status: 'POSTED', items: [{ invoiceItemId: 'x', qty: 2, amount: 199999.33, taxAmount: 0, accurateCashDiscount: 0 }] }],
    });
    const plan = calc.buildReturnPlan(inv, [{ invoiceItemId: 'x', qty: 1 }]);
    expect(n(plan.returnAmount)).toBeCloseTo(99999.67, 2);
  });

  test('retur yang dibatalkan tidak menahan qty', () => {
    const inv = invoice([line({ id: 'x', price: 100000, qty: 1 })], {
      grandTotal: 100000,
      salesReturns: [{ status: 'CANCELLED', items: [{ invoiceItemId: 'x', qty: 1, amount: 100000, taxAmount: 0, accurateCashDiscount: 0 }] }],
    });
    expect(n(calc.buildReturnPlan(inv, [{ invoiceItemId: 'x', qty: 1 }]).returnAmount)).toBe(100000);
  });

  test.each([
    [[{ invoiceItemId: 'shampo', qty: 4 }], /melebihi sisa/],
    [[{ invoiceItemId: 'hair', qty: 1 }], /Bahan baku/],
    [[{ invoiceItemId: 'nope', qty: 1 }], /tidak ada di invoice/],
    [[{ invoiceItemId: 'shampo', qty: 1 }, { invoiceItemId: 'shampo', qty: 1 }], /dua kali/],
    [[], /minimal satu/],
  ])('permintaan tidak valid ditolak %#', (req, msg) => {
    expect(() => calc.buildReturnPlan(baseInvoice(), req)).toThrow(msg);
  });

  test('qty yang sudah diretur (PENDING / POSTED) mengurangi sisa', () => {
    const inv = baseInvoice({ salesReturns: [{ status: 'PENDING', items: [{ invoiceItemId: 'shampo', qty: 2, amount: 300000, taxAmount: 0, accurateCashDiscount: 0 }] }] });
    expect(() => calc.buildReturnPlan(inv, [{ invoiceItemId: 'shampo', qty: 2 }])).toThrow(/sisa 1/);
  });

  test('invoice lama: bahan baku tanpa kelompok layanan → ditolak', () => {
    const inv = invoice([
      line({ id: 's', price: 100000 }),
      line({ id: 'm', price: 10000, isMaterial: true, itemType: 'INVENTORY' }),
    ], { grandTotal: 100000 });
    expect(() => calc.buildReturnPlan(inv, [{ invoiceItemId: 's', qty: 1 }])).toThrow(/tanpa kelompok/);
  });
});

describe('computeRefund — uang kembali = nilai retur − sisa tagihan', () => {
  test('invoice Lunas: semua nilai retur dikembalikan', () => {
    expect(n(calc.computeRefund({ status: 'PAID', outstandingAmount: 0 }, 500000))).toBe(500000);
  });
  test('invoice Sebagian: retur menutup sisa tagihan dulu, kelebihannya dikembalikan', () => {
    expect(n(calc.computeRefund({ status: 'PARTIAL', outstandingAmount: 400000 }, 500000))).toBe(100000);
  });
  test('invoice Sebagian: retur lebih kecil dari sisa tagihan → ubah invoice saja', () => {
    expect(() => calc.computeRefund({ status: 'PARTIAL', outstandingAmount: 400000 }, 300000)).toThrow(/ubah invoice/);
  });
});

describe('invoiceBalanceAfter', () => {
  test('sisa tagihan = grand total − DP − dibayar − (retur − dikembalikan)', () => {
    const inv = { grandTotal: 1000000, totalDeposit: 200000, paidAmount: 400000 };
    const r = calc.invoiceBalanceAfter(inv, { returnTotal: 500000, refundTotal: 100000 });
    expect(n(r.outstanding)).toBe(0);
    expect(n(r.received)).toBe(500000);
  });
});

describe('returnableLines', () => {
  test('menampilkan sisa qty/nilai, bahan baku layanan, tanda komisi', () => {
    const inv = invoice([
      line({ id: 'svc', price: 1000000, lineGroup: 'g', cat: 'CAT' }),
      line({ id: 'm', price: 0, qty: 50, isMaterial: true, lineGroup: 'g', itemType: 'INVENTORY' }),
    ], { grandTotal: 1000000 });
    const [row] = calc.returnableLines(inv);
    expect(row).toMatchObject({ invoiceItemId: 'svc', hasCommission: true });
    expect(n(row.remainingQty)).toBe(1);
    expect(n(row.remainingValue)).toBe(1000000);
    expect(row.materials).toHaveLength(1);
  });
});
