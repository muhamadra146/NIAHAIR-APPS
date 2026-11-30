'use strict';

// CRM-026 (keputusan owner 2026-11-24): Staff Operasional melihat data pelanggan tanpa kontak & data pribadi.

jest.mock('./customer.repository', () => ({
  findAll:           jest.fn(),
  count:             jest.fn(),
  findById:          jest.fn(),
  findByCustomerNo:  jest.fn(),
  findByPhone:       jest.fn(),
  findByEmail:       jest.fn(),
  findMaxCustomerNo: jest.fn(),
  create:            jest.fn(),
  update:            jest.fn(),
}));
jest.mock('../syncQueue/syncQueue.service', () => ({ createSyncJob: jest.fn().mockResolvedValue({}) }));

const repo = require('./customer.repository');
const { getAll, getById } = require('./customer.service');
const {
  HIDDEN_CONTACT_FIELDS, canSeeCustomerContact, omitCustomerContact, omitNestedCustomerContact,
} = require('./customer.privacy');
const customerPrivacy = require('../../middlewares/customerPrivacy.middleware');

const STAFF  = { id: 'u1', roleCode: 'STAFF_OPERASIONAL' };
const KASIR  = { id: 'u2', roleCode: 'CASHIER' };

const FULL = {
  id: 'c1', customerNo: 'C.00001', name: 'Ani', gender: 'FEMALE', isActive: true,
  membership: { id: 'm1', name: 'GOLD' },
  mobilePhone: '6281234567890', email: 'ani@mail.com', address: 'Jl. Mawar 1', city: 'Jakarta',
  province: 'DKI', birthDate: new Date('1990-01-01'), notes: 'IG @ani', syncError: 'HP 62812 dipakai',
};

beforeEach(() => jest.clearAllMocks());

describe('aturan peran', () => {
  test('hanya Staff Operasional yang tidak boleh melihat kontak', () => {
    expect(canSeeCustomerContact('STAFF_OPERASIONAL')).toBe(false);
    for (const r of ['SUPER_ADMIN', 'OWNER', 'MANAGER', 'CASHIER', 'OFFICE', 'FINANCE']) {
      expect(canSeeCustomerContact(r)).toBe(true);
    }
  });

  test('omitCustomerContact membuang kolom kontak & pribadi, sisanya utuh, data asli tidak diubah', () => {
    const out = omitCustomerContact(FULL);
    for (const f of HIDDEN_CONTACT_FIELDS) expect(out).not.toHaveProperty(f);
    // Catatan kartu pelanggan tetap terlihat Staff OP (keputusan owner 2026-11-24)
    expect(out).toMatchObject({ id: 'c1', customerNo: 'C.00001', name: 'Ani', gender: 'FEMALE', notes: 'IG @ani', membership: { name: 'GOLD' } });
    expect(FULL.mobilePhone).toBe('6281234567890');
  });

  test('omitNestedCustomerContact membersihkan customer bertingkat di kedalaman berapa pun', () => {
    const body = {
      success: true,
      data: {
        data: [
          { id: 'inv1', invoiceNo: 'INV-1', customer: { id: 'c1', name: 'Ani', mobilePhone: '62812' } },
          { id: 'n1', invoice: { customer: { id: 'c2', name: 'Budi', mobilePhone: '62813', email: 'b@x.id' } } },
        ],
        meta: { total: 2 },
      },
    };
    const out = omitNestedCustomerContact(body);
    expect(out.data.data[0].customer).toEqual({ id: 'c1', name: 'Ani' });
    expect(out.data.data[1].invoice.customer).toEqual({ id: 'c2', name: 'Budi' });
    expect(out.data.data[0].invoiceNo).toBe('INV-1');
    expect(out.data.meta).toEqual({ total: 2 });
  });

  test('kunci customer berisi teks / angka / null dibiarkan', () => {
    expect(omitNestedCustomerContact({ customer: 'Ani', customers: 12, x: { customer: null } }))
      .toEqual({ customer: 'Ani', customers: 12, x: { customer: null } });
  });
});

describe('customer.service', () => {
  beforeEach(() => {
    repo.findAll.mockResolvedValue([FULL]);
    repo.count.mockResolvedValue(1);
    repo.findById.mockResolvedValue(FULL);
  });

  test('Staff OP mencari hanya lewat nama & nomor pelanggan (tidak bisa menebak pemilik nomor HP)', async () => {
    await getAll({ search: '081234' }, STAFF);
    const { where } = repo.findAll.mock.calls[0][0];
    expect(where.OR).toEqual([
      { name:       { contains: '081234', mode: 'insensitive' } },
      { customerNo: { contains: '081234', mode: 'insensitive' } },
    ]);
  });

  test('peran lain tetap bisa mencari lewat HP & email', async () => {
    await getAll({ search: '081234' }, KASIR);
    const { where } = repo.findAll.mock.calls[0][0];
    expect(where.OR).toContainEqual({ mobilePhone: { contains: '081234', mode: 'insensitive' } });
    expect(where.OR).toContainEqual({ email: { contains: '081234', mode: 'insensitive' } });
    expect(where.OR).toContainEqual({ mobilePhone: { contains: '6281234' } });
  });

  test('Staff OP tidak bisa memfilter pelanggan berdasarkan deposit', async () => {
    await getAll({ hasDeposit: 'true' }, STAFF);
    expect(repo.findAll.mock.calls[0][0].where).not.toHaveProperty('deposits');
    await getAll({ hasDeposit: 'true' }, KASIR);
    expect(repo.findAll.mock.calls[1][0].where).toHaveProperty('deposits');
  });

  test('daftar & detail untuk Staff OP tanpa kolom kontak; peran lain lengkap', async () => {
    const list = await getAll({}, STAFF);
    const one  = await getById('c1', STAFF);
    for (const f of HIDDEN_CONTACT_FIELDS) {
      expect(list.data[0]).not.toHaveProperty(f);
      expect(one).not.toHaveProperty(f);
    }
    expect(one).toMatchObject({ name: 'Ani', customerNo: 'C.00001', membership: { name: 'GOLD' } });

    expect((await getAll({}, KASIR)).data[0].mobilePhone).toBe('6281234567890');
    expect((await getById('c1', KASIR)).email).toBe('ani@mail.com');
  });
});

describe('customerPrivacy middleware', () => {
  const run = (user, body) => {
    const sent = [];
    const res = { json: (b) => { sent.push(b); return res; } };
    const req = {};
    customerPrivacy(req, res, () => {});
    req.user = user;          // authenticate mengisi req.user setelah middleware ini dipasang
    res.json(body);
    return sent[0];
  };
  const body = () => ({ success: true, data: { id: 'a1', total: '150000.00', customer: { id: 'c1', name: 'Ani', mobilePhone: '62812' } } });

  test('respons untuk Staff OP: HP pelanggan bertingkat dibuang, data lain utuh', () => {
    const out = run(STAFF, body());
    expect(out.data.customer).toEqual({ id: 'c1', name: 'Ani' });
    expect(out.data.total).toBe('150000.00');
  });

  test('alamat home service di booking tetap terlihat Staff OP (tim perlu tahu tujuan HS)', () => {
    const out = run(STAFF, {
      success: true,
      data: { id: 'apt1', type: 'HOME_SERVICE', homeServiceAddress: 'Jl. Mawar 1, Cimahi', customer: { id: 'c1', name: 'Ani', mobilePhone: '62812', address: 'Jl. Mawar 1' } },
    });
    expect(out.data.homeServiceAddress).toBe('Jl. Mawar 1, Cimahi');
    expect(out.data.customer).toEqual({ id: 'c1', name: 'Ani' });
  });

  test('peran lain & request tanpa login tidak diubah', () => {
    expect(run(KASIR, body()).data.customer.mobilePhone).toBe('62812');
    expect(run(undefined, body()).data.customer.mobilePhone).toBe('62812');
  });
});
