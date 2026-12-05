'use strict';

// FIN-042: payload Accurate retur penjualan + urutan kirim (retur → penerimaan minus)

jest.mock('../accurate/accurate.document', () => ({
  requestWithRetry:       jest.fn(),
  deleteAccurateDocument: jest.fn().mockResolvedValue({ deleted: true }),
}));

const { Prisma } = require('@prisma/client');
const { requestWithRetry, deleteAccurateDocument } = require('../accurate/accurate.document');
const mapper = require('./salesReturn.sync.mapper');
const { pushSalesReturnToAccurate, deleteSalesReturnFromAccurate } = require('./salesReturn.accurate.service');

const D = (v) => new Prisma.Decimal(String(v));

// Baris faktur di Accurate: layanan (harga sudah dikurangi alokasi bahan) + bahan baku harga modal
const siLines = [
  { id: 501, item: { no: 'SVC' }, quantity: 1, unitPrice: 1800000, itemCashDiscount: 100000, useTax1: false, itemUnitId: 7 },
  { id: 502, item: { no: 'HAIR' }, quantity: 100, unitPrice: 12000, itemCashDiscount: 0, warehouseId: 50, itemUnitId: 8 },
  { id: 503, item: { no: 'SHAMPO' }, quantity: 3, unitPrice: 150000, itemCashDiscount: 30000, warehouseId: 50, itemUnitId: 9 },
];

const retItem = (o) => ({
  id: o.id, invoiceItemId: o.invoiceItemId, qty: D(o.qty), isMaterial: o.isMaterial ?? false, goodsReturned: o.goodsReturned ?? false,
  invoiceItem: { qty: D(o.lineQty), accurateInvoiceDetailId: o.detailId, item: { itemCode: o.code, itemType: o.type ?? 'SERVICE' } },
});

describe('buildReturnLines', () => {
  test('baris dicocokkan lewat salesInvoiceDetailId; harga faktur dipakai; diskon sebanding', () => {
    const items = [retItem({ id: 'r3', invoiceItemId: 'shampo', qty: 1, lineQty: 3, detailId: 503, code: 'SHAMPO', type: 'INVENTORY', goodsReturned: true })];
    const { detailItem, cashDiscounts, missing } = mapper.buildReturnLines({ items, siLines, prior: new Map(), goodsStatus: 'RETURNED' });
    expect(missing).toEqual([]);
    expect(detailItem[0]).toEqual({
      salesInvoiceDetailId: 503, itemNo: 'SHAMPO', quantity: 1, unitPrice: 150000, itemUnitId: 9, itemCashDiscount: 10000, warehouseId: 50,
    });
    expect(Number(cashDiscounts.get('r3'))).toBe(10000);
  });

  test('retur terakhir baris mengambil sisa diskon faktur', () => {
    const items = [retItem({ id: 'r3', invoiceItemId: 'shampo', qty: 1, lineQty: 3, detailId: 503, code: 'SHAMPO', type: 'INVENTORY' })];
    const prior = new Map([['shampo', { qty: D(2), cashDiscount: D(20001) }]]);
    const { detailItem } = mapper.buildReturnLines({ items, siLines, prior, goodsStatus: 'RETURNED' });
    expect(detailItem[0].itemCashDiscount).toBe(9999);
  });

  test('Sebagian Barang Dikembalikan: status per baris; jasa RETURNED, bahan tidak kembali NOT_RETURNED', () => {
    const items = [
      retItem({ id: 'r1', invoiceItemId: 'svc', qty: 1, lineQty: 1, detailId: 501, code: 'SVC' }),
      retItem({ id: 'r2', invoiceItemId: 'hair', qty: 100, lineQty: 100, detailId: 502, code: 'HAIR', type: 'INVENTORY', isMaterial: true, goodsReturned: false }),
      retItem({ id: 'r3', invoiceItemId: 'shampo', qty: 3, lineQty: 3, detailId: 503, code: 'SHAMPO', type: 'INVENTORY', goodsReturned: true }),
    ];
    const { detailItem } = mapper.buildReturnLines({ items, siLines, prior: new Map(), goodsStatus: 'PARTIALLY_RETURNED' });
    expect(detailItem.map((d) => d.returnDetailStatusType)).toEqual(['RETURNED', 'NOT_RETURNED', 'RETURNED']);
    // total = layanan 1.700.000 + bahan 1.200.000 + shampo 420.000
    expect(Number(mapper.expectedAccurateTotal({ detailItem, taxable: false, inclusiveTax: false }))).toBe(3320000);
  });

  test('baris yang tidak ada di faktur Accurate dilaporkan', () => {
    const items = [retItem({ id: 'r9', invoiceItemId: 'x', qty: 1, lineQty: 1, detailId: 999, code: 'X' })];
    expect(mapper.buildReturnLines({ items, siLines, prior: new Map(), goodsStatus: 'RETURNED' }).missing).toEqual(['X']);
  });

  test('PPN di luar harga: total perkiraan + PPN 11% dibulatkan sekali', () => {
    const detailItem = [{ quantity: 1, unitPrice: 1000000, useTax1: true }, { quantity: 1, unitPrice: 333333, useTax1: true }];
    expect(Number(mapper.expectedAccurateTotal({ detailItem, taxable: true, inclusiveTax: false }))).toBe(1480000);
  });
});

describe('payload', () => {
  const invoice = { accurateInvoiceId: 17054, taxable: false, inclusiveTax: false, customer: { customerNo: 'C.001' } };
  const ret = { goodsStatus: 'RETURNED', reason: 'Client komplain warna', refundAmount: D(3360000) };

  test('Retur Penjualan dari Faktur — keterangan = alasan', () => {
    expect(mapper.buildReturnPayload({ ret, invoice, detailItem: [], transDate: '05/12/2026', accurateBranchId: 50 })).toEqual({
      customerNo: 'C.001', transDate: '05/12/2026', returnType: 'INVOICE', invoiceId: 17054, returnStatusType: 'RETURNED',
      description: 'Client komplain warna', taxable: false, inclusiveTax: false, branchId: 50, detailItem: [],
    });
  });

  test('Penerimaan minus atas faktur yang sama, Tunai/Lainnya', () => {
    expect(mapper.buildRefundReceiptPayload({ ret, invoice, bankId: 88, transDate: '05/12/2026', accurateBranchId: null })).toEqual({
      customerNo: 'C.001', transDate: '05/12/2026', description: 'Client komplain warna', bankId: 88, paymentMethod: 'CASH_OTHER',
      chequeAmount: -3360000, totalPayment: -3360000, detailInvoice: [{ invoiceId: 17054, paymentAmount: -3360000 }],
    });
  });
});

describe('pushSalesReturnToAccurate', () => {
  const invoice = { accurateInvoiceId: 17054, taxable: false, inclusiveTax: false, customer: { customerNo: 'C.001' } };
  const baseRet = () => ({
    id: 'ret1', returnDate: new Date('2026-12-05T03:00:00Z'), goodsStatus: 'RETURNED', reason: 'Komplain',
    returnAmount: D(420000), refundAmount: D(420000), accurateReturnId: null, accurateRefundReceiptId: null,
    items: [retItem({ id: 'r3', invoiceItemId: 'shampo', qty: 3, lineQty: 3, detailId: 503, code: 'SHAMPO', type: 'INVENTORY', goodsReturned: true })],
  });
  const store = () => ({
    saveReturnDoc: jest.fn(), saveReceiptDoc: jest.fn(), saveAmounts: jest.fn(), saveCashDiscounts: jest.fn(),
  });

  beforeEach(() => jest.clearAllMocks());

  test('urutan: baca faktur → retur → penerimaan minus; nomor dokumen disimpan tiap langkah', async () => {
    requestWithRetry
      .mockResolvedValueOnce({ s: true, d: { detailItem: siLines } })
      .mockResolvedValueOnce({ s: true, r: { id: 900, number: 'SRT.2026.12.00001', totalAmount: 420000 } })
      .mockResolvedValueOnce({ s: true, r: { id: 901, number: '1109.2026.12.00001' } });
    const st = store();
    const res = await pushSalesReturnToAccurate({ ret: baseRet(), invoice, prior: new Map(), bankId: 88, accurateBranchId: 50, store: st });

    expect(requestWithRetry.mock.calls.map((c) => c[0])).toEqual([
      '/sales-invoice/detail.do?id=17054', '/sales-return/save.do', '/sales-receipt/save.do',
    ]);
    expect(st.saveReturnDoc).toHaveBeenCalledWith({ accurateReturnId: 900, accurateReturnNumber: 'SRT.2026.12.00001' });
    expect(st.saveReceiptDoc).toHaveBeenCalledWith({ accurateRefundReceiptId: 901, accurateRefundReceiptNumber: '1109.2026.12.00001' });
    expect(Number(res.refundAmount)).toBe(420000);
  });

  test('nilai Accurate beda > Rp 2 sebelum kirim → tidak ada yang dikirim', async () => {
    requestWithRetry.mockResolvedValueOnce({ s: true, d: { detailItem: siLines } });
    const ret = { ...baseRet(), returnAmount: D(450000), refundAmount: D(450000) };
    await expect(pushSalesReturnToAccurate({ ret, invoice, prior: new Map(), bankId: 88, store: store() }))
      .rejects.toThrow(/berbeda dengan nilai retur aplikasi/);
    expect(requestWithRetry).toHaveBeenCalledTimes(1);
  });

  test('selisih pembulatan ≤ Rp 2 → angka Accurate dipakai agar faktur kembali Rp 0', async () => {
    requestWithRetry
      .mockResolvedValueOnce({ s: true, d: { detailItem: siLines } })
      .mockResolvedValueOnce({ s: true, r: { id: 900, number: 'SRT', totalAmount: 420001 } })
      .mockResolvedValueOnce({ s: true, r: { id: 901, number: 'PN' } });
    const st = store();
    const ret = { ...baseRet(), returnAmount: D(420000.5), refundAmount: D(420000.5) };
    const res = await pushSalesReturnToAccurate({ ret, invoice, prior: new Map(), bankId: 88, store: st });
    expect(Number(res.returnAmount)).toBe(420001);
    expect(Number(res.refundAmount)).toBe(420001);
    expect(st.saveAmounts).toHaveBeenCalled();
    expect(requestWithRetry.mock.calls[2][1].body.chequeAmount).toBe(-420001);
  });

  test('penerimaan minus ditolak → retur yang baru dibuat dihapus lagi', async () => {
    requestWithRetry
      .mockResolvedValueOnce({ s: true, d: { detailItem: siLines } })
      .mockResolvedValueOnce({ s: true, r: { id: 900, number: 'SRT', totalAmount: 420000 } })
      .mockResolvedValueOnce({ s: false, d: ['Akun kas tidak valid'] });
    const st = store();
    await expect(pushSalesReturnToAccurate({ ret: baseRet(), invoice, prior: new Map(), bankId: 88, store: st }))
      .rejects.toThrow(/Akun kas tidak valid/);
    expect(deleteAccurateDocument).toHaveBeenCalledWith(expect.objectContaining({ resource: 'sales-return', id: 900 }));
    expect(st.saveReturnDoc).toHaveBeenLastCalledWith({ accurateReturnId: null, accurateReturnNumber: null });
  });

  test('kirim ulang: retur sudah ada → hanya penerimaan minus', async () => {
    requestWithRetry.mockResolvedValueOnce({ s: true, r: { id: 901, number: 'PN' } });
    const ret = { ...baseRet(), accurateReturnId: 900 };
    await pushSalesReturnToAccurate({ ret, invoice, prior: new Map(), bankId: 88, store: store() });
    expect(requestWithRetry.mock.calls.map((c) => c[0])).toEqual(['/sales-receipt/save.do']);
  });

  test('tanpa uang kembali (retur menutup sisa tagihan) → tidak ada penerimaan minus', async () => {
    requestWithRetry
      .mockResolvedValueOnce({ s: true, d: { detailItem: siLines } })
      .mockResolvedValueOnce({ s: true, r: { id: 900, number: 'SRT', totalAmount: 420000 } });
    const ret = { ...baseRet(), refundAmount: D(0) };
    await pushSalesReturnToAccurate({ ret, invoice, prior: new Map(), bankId: null, store: store() });
    expect(requestWithRetry).toHaveBeenCalledTimes(2);
  });
});

describe('deleteSalesReturnFromAccurate', () => {
  test('penerimaan minus dihapus dulu, lalu retur; tiap langkah disimpan', async () => {
    jest.clearAllMocks();
    const st = { saveReturnDoc: jest.fn(), saveReceiptDoc: jest.fn() };
    await deleteSalesReturnFromAccurate({ ret: { accurateReturnId: 900, accurateRefundReceiptId: 901 }, store: st });
    expect(deleteAccurateDocument.mock.calls.map((c) => c[0].resource)).toEqual(['sales-receipt', 'sales-return']);
    expect(st.saveReceiptDoc).toHaveBeenCalledWith({ accurateRefundReceiptId: null, accurateRefundReceiptNumber: null });
    expect(st.saveReturnDoc).toHaveBeenCalledWith({ accurateReturnId: null, accurateReturnNumber: null });
  });
});
