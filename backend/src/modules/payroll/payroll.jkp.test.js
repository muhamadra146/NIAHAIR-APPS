'use strict';

// JKP dibayar pemberi kerja (PAY-039) — angka harapan dari Formulir 2a BPJS Ketenagakerjaan periode 10/2026
const { computeEmployerBpjs, employerBpjsFields } = require('./payroll.calc');
const { computeTaxGross } = require('./payroll.tax');

// Tarif owner: JHT 3,7%, JP 2%, JKK 0,10%, JKM 0,30%, JKP 0,14%
const RATES = {
  bpjsJhtEmployerPercent: '3.7', bpjsJpEmployerPercent: '2', bpjsKesehatanEmployerPercent: '0',
  bpjsJkkEmployerPercent: '0.1', bpjsJkmEmployerPercent: '0.3', bpjsJkpEmployerPercent: '0.14',
};
const slip = (upah, extra = {}) => computeEmployerBpjs({
  items:      [{ type: 'INCOME', category: 'gaji', amount: String(upah), quantity: null }],
  setting:    { baseSalary: String(upah), ...RATES, ...extra },
  forNewSlip: true,
  jkpWageCap: 5000000,
});

describe('JKP & JKK sesuai Formulir 2a', () => {
  test.each([
    // [nama, upah, JKK, JKM, JHT perusahaan, JP perusahaan, JKP]
    ['KEVIN',    3500000,  3500,  10500, 129500, 70000,  4900],
    ['HENY',     3120000,  3120,  9360,  115440, 62400,  4368],
    ['DINI',     3720000,  3720,  11160, 137640, 74400,  5208],
    ['ADAM',     1400000,  1400,  4200,  51800,  28000,  1960],
    // upah > 5 jt: JKP dari 5 jt, sisa 0,14% ikut JKK
    ['INDAH',    7200000,  10280, 21600, 266400, 144000, 7000],
    ['YUNIS',    6800000,  9320,  20400, 251600, 136000, 7000],
    ['TRI',      11000000, 19400, 33000, 407000, 220000, 7000],
  ])('%s upah %d', (_n, upah, jkk, jkm, jht, jp, jkp) => {
    expect(slip(upah)).toMatchObject({ jkk, jkm, jht, jp, jkp });
  });

  test('tidak ikut JKP (Muhamad Aji): JKK 0,24%, JKP 0', () => {
    expect(slip(1500000, { bpjsJkkEmployerPercent: '0.24', bpjsJkpEmployerPercent: '0' })).toMatchObject({ jkk: 3600, jkp: 0 });
  });

  test('total iuran KEVIN = 323.400 (bagian perusahaan 218.400 + karyawan 105.000)', () => {
    expect(slip(3500000).total + 70000 + 35000).toBe(323400);
  });

  test('batas upah JKP dari Pengaturan dipakai; kosong → 5 jt', () => {
    const at = (cap) => computeEmployerBpjs({
      items: [], setting: { baseSalary: '7200000', ...RATES }, forNewSlip: true, jkpWageCap: cap,
    });
    expect(at(6000000)).toMatchObject({ jkp: 8400, jkk: 8880 });
    expect(at(null)).toMatchObject({ jkp: 7000, jkk: 10280 });
  });
});

describe('JKP tersimpan di slip & ikut bruto PPh 21', () => {
  test('simpanan slip memuat bpjsJkpEmployer dan dibaca kembali', () => {
    const fields = employerBpjsFields(slip(3500000));
    expect(fields.bpjsJkpEmployer).toBe(4900);
    expect(computeEmployerBpjs({ payroll: fields })).toMatchObject({ jkp: 4900, total: 218400 });
  });

  test('slip lama tanpa simpanan: JKP tidak dihitung (laporan lama tetap)', () => {
    const e = computeEmployerBpjs({
      items: [{ type: 'INCOME', category: 'gaji', amount: '3500000' }],
      setting: { baseSalary: '3500000', ...RATES },
    });
    expect(e).toMatchObject({ jkp: 0, jkk: 3500 });
  });

  test('bruto = penghasilan + JKK + JKM + JKP (keputusan owner)', () => {
    const items = [{ type: 'INCOME', category: 'gaji', amount: '3500000' }];
    expect(computeTaxGross({ items, employer: slip(3500000) })).toBe(3500000 + 3500 + 10500 + 4900);
  });
});
