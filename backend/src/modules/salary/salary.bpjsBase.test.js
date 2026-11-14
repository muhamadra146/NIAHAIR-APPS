'use strict';

// Dasar Upah BPJS di Setting Gaji (PAY-039): opsional, null = gaji pokok, harus > 0 bila diisi
const { safeParse } = require('valibot');
const { createSalarySchema, updateSalarySchema } = require('./salary.validation');

const BASE = { employeeId: 'e1', baseSalary: 5000000, effectiveDate: '2027-01-01' };

describe('validasi bpjsBaseSalary', () => {
  test.each([
    ['tidak dikirim', {}],
    ['null (kosongkan)', { bpjsBaseSalary: null }],
    ['3.500.000', { bpjsBaseSalary: 3500000 }],
  ])('%s → valid', (_l, extra) => {
    expect(safeParse(createSalarySchema, { ...BASE, ...extra }).success).toBe(true);
    expect(safeParse(updateSalarySchema, extra).success).toBe(true);
  });

  test.each([
    ['0', 0], ['negatif', -1], ['teks', '3500000'],
  ])('%s → ditolak', (_l, v) => {
    const r = safeParse(updateSalarySchema, { bpjsBaseSalary: v });
    expect(r.success).toBe(false);
    expect(r.issues[0].message).toMatch(/Dasar upah BPJS/);
  });
});
