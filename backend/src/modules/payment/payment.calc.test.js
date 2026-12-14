'use strict';

// Perhitungan saldo invoice sesudah pembayaran (#4c). Logika ini dipanggil di dalam
// transaksi yang mengunci baris invoice, jadi akumulasi di atas paidAmount SAAT INI
// mencegah lost-update saat dua kasir membayar invoice yang sama bersamaan.

const { computePaymentUpdate } = require('./payment.calc');

const inv = (o = {}) => ({ grandTotal: '500000', totalDeposit: '0', paidAmount: '0', ...o });

describe('computePaymentUpdate', () => {
  test('pembayaran sebagian → PARTIAL, saldo benar', () => {
    const r = computePaymentUpdate(inv(), 200000);
    expect(Number(r.newPaidAmount)).toBe(200000);
    expect(Number(r.newOutstanding)).toBe(300000);
    expect(r.newStatus).toBe('PARTIAL');
  });

  test('pembayaran penuh → PAID, sisa 0', () => {
    const r = computePaymentUpdate(inv(), 500000);
    expect(Number(r.newPaidAmount)).toBe(500000);
    expect(Number(r.newOutstanding)).toBe(0);
    expect(r.newStatus).toBe('PAID');
  });

  test('melebihi sisa tagihan → 422 dengan nominal sisa', () => {
    expect(() => computePaymentUpdate(inv(), 500001))
      .toThrow('Pembayaran melebihi sisa tagihan (Rp 500.000)');
    try { computePaymentUpdate(inv(), 500001); } catch (e) { expect(e.statusCode).toBe(422); }
  });

  test('memperhitungkan deposit & pembayaran sebelumnya — bayar pas sisa → PAID', () => {
    // grandTotal 300rb − deposit 100rb − sudah bayar 50rb = sisa 150rb; bayar 150rb
    const r = computePaymentUpdate(inv({ grandTotal: '300000', totalDeposit: '100000', paidAmount: '50000' }), 150000);
    expect(Number(r.newPaidAmount)).toBe(200000);
    expect(Number(r.newOutstanding)).toBe(0);
    expect(r.newStatus).toBe('PAID');
  });

  test('menambah di atas pembayaran sebelumnya, bukan menimpa (cegah lost-update)', () => {
    const r = computePaymentUpdate(inv({ grandTotal: '300000', totalDeposit: '100000', paidAmount: '50000' }), 100000);
    expect(Number(r.newPaidAmount)).toBe(150000); // 50rb + 100rb, bukan 100rb
    expect(Number(r.newOutstanding)).toBe(50000);
    expect(r.newStatus).toBe('PARTIAL');
  });
});
