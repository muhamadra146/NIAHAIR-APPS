'use strict';

// Tarik Saldo DP dari Accurate (FIN-041 — keputusan owner 2026-12-04, rencana production no. 13b):
// hanya Faktur Uang Muka bersisa & LUNAS, dicatat sebesar sisa, tersambung ke faktur & penerimaan asli,
// tidak dikirim ulang ke Accurate, aman diulang.
jest.mock('../accurate/accurate.client', () => ({ accurateRequest: jest.fn() }));
jest.mock('./deposit.opening.repository');
jest.mock('../../utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));

const { accurateRequest } = require('../accurate/accurate.client');
const repo = require('./deposit.opening.repository');
const svc  = require('./deposit.opening.service');

// ── Data Accurate tiruan ─────────────────────────────────────────────────────
const LIST = [
  { id: 1, number: 'SID-1', availableDownPayment: 700000 },   // lunas, terpakai sebagian → siap
  { id: 2, number: 'SID-2', availableDownPayment: 500000 },   // belum lunas
  { id: 3, number: 'SID-3', availableDownPayment: 300000 },   // sudah ada di aplikasi
  { id: 4, number: 'SID-4', availableDownPayment: 0 },        // sudah habis → tidak diambil
  { id: 5, number: 'SID-5', availableDownPayment: 250000 },   // pelanggan belum ada di aplikasi
  { id: 6, number: 'SID-6', availableDownPayment: 150000 },   // gagal dibaca
];
const dp = (id, extra = {}) => ({
  id, number: `SID-${id}`, transDate: '02/10/2025', status: 'PAID', branchId: 50, branchName: 'NIAHAIR EXTENSION & COLORING',
  inputDownPayment: 1000000, downPaymentUsed: 300000, returnDownPayment: 0, availableDownPayment: 700000,
  customer: { customerNo: 'C.00001', name: 'Ani' },
  receiptHistory: [{ id: 900 + id, index: 0, historyNumber: `RCV-${id}`, historyDate: '03/10/2025', historyIsVoidReceipt: false }],
  ...extra,
});
const DETAILS = {
  1: dp(1),
  2: dp(2, { status: 'OUTSTANDING', availableDownPayment: 500000, downPaymentUsed: 0, inputDownPayment: 500000 }),
  5: dp(5, { availableDownPayment: 250000, customer: { customerNo: 'C.09999', name: 'Baru' } }),
};

const routeAccurate = (path) => {
  if (path.startsWith('/sales-invoice/list.do')) return { s: true, d: LIST, sp: { pageCount: 1 } };
  const inv = /sales-invoice\/detail\.do\?id=(\d+)/.exec(path);
  if (inv) {
    if (inv[1] === '6') return { s: false, d: ['Data tidak ditemukan'] };
    return { s: true, d: DETAILS[inv[1]] };
  }
  if (path.startsWith('/sales-receipt/detail.do')) return { s: true, d: { bankId: 550, bank: { name: 'BCA' }, paymentMethod: 'BANK_TRANSFER' } };
  throw new Error(`tidak terduga: ${path}`);
};

beforeEach(() => {
  jest.clearAllMocks();
  accurateRequest.mockImplementation(async (path) => routeAccurate(path));
  repo.findExistingAccurateDepositIds.mockResolvedValue(new Set([3]));
  repo.findUsedReceiptIds.mockResolvedValue(new Set());
  repo.findCustomersByNo.mockResolvedValue([{ id: 'cust-1', customerNo: 'C.00001', name: 'Ani' }]);
  repo.findActiveBranches.mockResolvedValue([
    { id: 'br-1', name: 'NIAHAIR', accurateBranchId: 50 },
    { id: 'br-2', name: 'Textuure', accurateBranchId: 350 },
  ]);
  repo.findActivePaymentMethods.mockResolvedValue([
    { id: 'pm-cash', code: 'CASH', name: 'Cash', cashAccount: { accurateAccountId: 550 } },
    { id: 'pm-bca', code: 'BCA_TRANSFER', name: 'BCA Transfer', cashAccount: { accurateAccountId: 550 } },
  ]);
  repo.findLastPaymentNo.mockResolvedValue(null);
  repo.createOpeningDeposit.mockResolvedValue({ id: 'dep-new' });
});

describe('pratinjau (hanya membaca)', () => {
  test('memilah siap / belum lunas / bermasalah / sudah ada; DP yang sudah habis tidak diambil; tidak ada yang disimpan', async () => {
    const r = await svc.previewOpeningDeposits();

    expect(r.ready).toHaveLength(1);
    expect(r.ready[0]).toMatchObject({
      number: 'SID-1', originalAmount: 1000000, usedAmount: 300000, remainingAmount: 700000,
      receiptNumber: 'RCV-1', paymentMethodName: 'BCA Transfer', branchName: 'NIAHAIR EXTENSION & COLORING',
    });
    expect(r.ready[0]).not.toHaveProperty('plan');
    expect(r.readyTotal).toBe(700000);
    expect(r.unpaid.map((x) => x.number)).toEqual(['SID-2']);
    expect(r.unpaidTotal).toBe(500000);
    expect(r.alreadyInApp).toBe(1);
    expect(r.problems).toEqual(expect.arrayContaining([
      expect.objectContaining({ number: 'SID-5', reason: expect.stringContaining('Pelanggan C.09999 belum ada di aplikasi') }),
      expect.objectContaining({ accurateId: 6, reason: expect.stringContaining('Gagal membaca dari Accurate') }),
    ]));
    // SID-4 (sisa 0) tidak dibaca detailnya sama sekali; SID-3 (sudah ada) juga tidak
    const detailCalls = accurateRequest.mock.calls.map(([p]) => p).filter((p) => p.includes('sales-invoice/detail'));
    expect(detailCalls.some((p) => /id=(3|4)$/.test(p))).toBe(false);
    expect(repo.createOpeningDeposit).not.toHaveBeenCalled();
  });

  test('daftar Accurate memakai filter faktur DP', async () => {
    await svc.previewOpeningDeposits();
    expect(accurateRequest.mock.calls[0][0]).toMatch(/\/sales-invoice\/list\.do\?.*filter\.invoiceDp=true/);
  });

  test('cabang Accurate belum dihubungkan / akun kas tanpa metode bayar → bermasalah, bukan ditebak', async () => {
    DETAILS[1] = dp(1, { branchId: 777, branchName: 'Cabang Lain' });
    try {
      const r = await svc.previewOpeningDeposits();
      expect(r.problems).toEqual(expect.arrayContaining([
        expect.objectContaining({ number: 'SID-1', reason: 'Cabang Accurate "Cabang Lain" belum dihubungkan ke cabang aplikasi' }),
      ]));
    } finally { DETAILS[1] = dp(1); }

    repo.findActivePaymentMethods.mockResolvedValue([{ id: 'pm-bri', code: 'BRI', name: 'BRI', cashAccount: { accurateAccountId: 650 } }]);
    const r2 = await svc.previewOpeningDeposits();
    expect(r2.problems).toEqual(expect.arrayContaining([
      expect.objectContaining({ number: 'SID-1', reason: expect.stringContaining('belum dipakai Metode Pembayaran mana pun') }),
    ]));
  });

  test('penerimaan yang sudah dipakai pembayaran lain di aplikasi tidak dipakai dua kali', async () => {
    repo.findUsedReceiptIds.mockResolvedValue(new Set([901]));
    const r = await svc.previewOpeningDeposits();
    expect(r.problems).toEqual(expect.arrayContaining([
      expect.objectContaining({ number: 'SID-1', reason: expect.stringContaining('Penerimaan pembayaran DP tidak ditemukan') }),
    ]));
  });

  test('Accurate menolak daftar → 502 dengan pesan jelas', async () => {
    accurateRequest.mockResolvedValue({ s: false, d: ['Token kedaluwarsa'] });
    await expect(svc.previewOpeningDeposits()).rejects.toMatchObject({ statusCode: 502, message: expect.stringContaining('Token kedaluwarsa') });
  });
});

describe('tarik & simpan', () => {
  test('deposit saldo awal = sisa, PAID, bertanda saldo awal, tersambung ke faktur & penerimaan asli', async () => {
    const r = await svc.pullOpeningDeposits({ employeeId: 'emp-owner' });

    expect(r.pulledCount).toBe(1);
    const { deposit, payment } = repo.createOpeningDeposit.mock.calls[0][0];
    expect(deposit).toMatchObject({
      customerId: 'cust-1', branchId: 'br-1', amount: 700000, status: 'PAID', isOpeningBalance: true,
      accurateDepositId: 1, accurateDepositNumber: 'SID-1', createdByEmployeeId: 'emp-owner',
      notes: 'Saldo awal dari Accurate (SID-1): DP Rp 1.000.000, terpakai Rp 300.000, sisa Rp 700.000.',
    });
    expect(deposit.paidAt.toISOString()).toBe('2025-10-01T17:00:00.000Z'); // 2 Okt 2025 00:00 WIB
    expect(payment).toMatchObject({
      paymentMethodId: 'pm-bca', amount: 700000, accurateReceiptId: 901, accurateReceiptNumber: 'RCV-1',
      paymentNo: expect.stringMatching(/^DPAY-\d{8}-0001$/),
    });
    expect(payment.paidAt.toISOString()).toBe('2025-10-02T17:00:00.000Z');
    // Belum lunas & bermasalah tetap dilaporkan
    expect(r.unpaid).toHaveLength(1);
    expect(r.problems.length).toBeGreaterThan(0);
  });

  test('satu gagal disimpan (sudah ditarik bersamaan) → dilaporkan, yang lain tetap masuk; nomor pembayaran berurutan', async () => {
    DETAILS[5] = dp(5, { availableDownPayment: 250000 });  // jadikan siap juga
    try {
      repo.createOpeningDeposit
        .mockRejectedValueOnce(Object.assign(new Error('unique'), { code: 'P2002' }))
        .mockResolvedValueOnce({ id: 'dep-5' });
      const r = await svc.pullOpeningDeposits({});
      expect(r.pulledCount).toBe(1);
      expect(r.ready.map((x) => x.number)).toEqual(['SID-5']);
      expect(r.problems).toEqual(expect.arrayContaining([
        expect.objectContaining({ number: 'SID-1', reason: 'Sudah tercatat di aplikasi (mungkin ditarik bersamaan)' }),
      ]));
      expect(r.problems.every((p) => !('plan' in p))).toBe(true);
      const nos = repo.createOpeningDeposit.mock.calls.map(([x]) => x.payment.paymentNo);
      expect(nos[0].slice(-4)).toBe('0001');
      expect(nos[1].slice(-4)).toBe('0001'); // nomor yang gagal tidak terpakai
    } finally { DETAILS[5] = dp(5, { availableDownPayment: 250000, customer: { customerNo: 'C.09999', name: 'Baru' } }); }
  });
});

describe('koneksi Accurate putus-sambung', () => {
  beforeEach(() => { svc.retryDelay = () => 0; });

  test('gangguan jaringan dicoba ulang → tetap terbaca', async () => {
    let failedOnce = false;
    accurateRequest.mockImplementation(async (path) => {
      if (!failedOnce && path.includes('sales-invoice/detail.do?id=1')) { failedOnce = true; throw new Error('fetch failed'); }
      return routeAccurate(path);
    });
    const r = await svc.previewOpeningDeposits();
    expect(r.ready.map((x) => x.number)).toEqual(['SID-1']);
  });

  test('ditolak karena batas 8 request/detik → dicoba ulang, tetap terbaca', async () => {
    let limited = false;
    accurateRequest.mockImplementation(async (path) => {
      if (!limited && path.includes('sales-invoice/detail.do?id=1')) { limited = true; return { s: false, d: ['Jumlah request per detik melebihi toleransi'] }; }
      return routeAccurate(path);
    });
    const r = await svc.previewOpeningDeposits();
    expect(r.ready.map((x) => x.number)).toEqual(['SID-1']);
  });

  test('gangguan terus-menerus → dilaporkan setelah 3 percobaan; penolakan Accurate (s:false) tidak dicoba ulang', async () => {
    accurateRequest.mockImplementation(async (path) => {
      if (path.includes('sales-invoice/detail.do?id=1')) throw new Error('terminated');
      return routeAccurate(path);
    });
    const r = await svc.previewOpeningDeposits();
    expect(r.problems).toEqual(expect.arrayContaining([expect.objectContaining({ accurateId: 1, reason: 'Gagal membaca dari Accurate: terminated' })]));
    const calls = (re) => accurateRequest.mock.calls.filter(([p]) => re.test(p)).length;
    expect(calls(/detail\.do\?id=1$/)).toBe(3);
    expect(calls(/detail\.do\?id=6$/)).toBe(1); // s:false → langsung dilaporkan
  });
});

describe('pencocokan metode bayar', () => {
  const methods = [
    { id: 'a', code: 'CASH', name: 'Cash', cashAccount: { accurateAccountId: 550 } },
    { id: 'b', code: 'BCA_TRANSFER', name: 'BCA Transfer', cashAccount: { accurateAccountId: 550 } },
    { id: 'c', code: 'BRI', name: 'BRI Debit', cashAccount: { accurateAccountId: 650 } },
  ];
  test('akun kas sama + jenis bayar mirip', () => {
    expect(svc.pickPaymentMethod(methods, 550, 'BANK_TRANSFER').id).toBe('b');
    expect(svc.pickPaymentMethod(methods, 550, 'CASH_OTHER').id).toBe('a');
    expect(svc.pickPaymentMethod(methods, 650, 'BANK_TRANSFER').id).toBe('c');
    expect(svc.pickPaymentMethod(methods, 999, 'CASH')).toBeNull();
  });
});
