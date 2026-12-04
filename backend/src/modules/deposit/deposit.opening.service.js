// Tarik Saldo DP dari Accurate (FIN-041; rencana production no. 13b, keputusan owner 2026-12-04).
//
// - Diambil hanya Faktur Uang Muka yang MASIH BERSISA (availableDownPayment > 0) dan SUDAH LUNAS
//   (status PAID). DP yang sudah habis tidak diambil; yang Belum Lunas hanya dilaporkan.
// - Dicatat sebagai deposit SALDO AWAL sebesar sisa DP, tersambung ke faktur DP & penerimaan aslinya
//   di Accurate (accurateDepositId / accurateReceiptId) — TIDAK dikirim ulang ke Accurate. Pemakaian
//   di invoice, refund, dan batal tetap memakai faktur DP yang sama.
// - Aman diulang: faktur DP yang sudah ada di aplikasi dilewati.
// - Pratinjau hanya membaca Accurate; tidak ada yang disimpan.
const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const logger   = require("../../utils/logger");
const { accurateRequest } = require("../accurate/accurate.client");
const { isRateLimited } = require("../accurate/accurate.document");
const { wibDayStart } = require("../../utils/date");
const { dailyPrefix, nextDailyNumber } = require("../../utils/dailyNumber");
const repo = require("./deposit.opening.repository");

const ACCURATE_LIST           = "/sales-invoice/list.do";
const ACCURATE_DETAIL         = "/sales-invoice/detail.do";
const ACCURATE_RECEIPT_DETAIL = "/sales-receipt/detail.do";
const LIST_FIELDS = "id,number,availableDownPayment";
const PAGE_SIZE   = 100;
// Ramah untuk Accurate: 6 permintaan bersamaan; gangguan jaringan dicoba ulang 2× (jeda 1 & 3 detik)
const CONCURRENCY   = 6;
const RETRY_DELAYS  = [1000, 3000];
const NETWORK_ERROR = /fetch failed|terminated|ECONNRESET|ETIMEDOUT|ECONNREFUSED|socket|network|timeout/i;

const money  = (v) => Number(v ?? 0);
const rupiah = (n) => `Rp ${Math.round(n).toLocaleString("id-ID")}`;

/** Penanda deposit saldo awal (diblokir dari kirim ulang / hapus pembayaran — lihat deposit.service) */
const OPENING_MARK = { isOpeningBalance: true };

/** "15/11/2026" (format tanggal Accurate) → 00:00 WIB tanggal itu */
const parseAccurateDate = (value) => {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(String(value ?? ""));
  return m ? wibDayStart(`${m[3]}-${m[2]}-${m[1]}`) : null;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Panggil Accurate. Dicoba ulang: gangguan jaringan & penolakan karena batas 8 request/detik.
 * Penolakan lain dari Accurate (s:false) tidak dicoba ulang.
 */
const accurateData = async (path) => {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await accurateRequest(path);
      if (isRateLimited(res) && attempt < RETRY_DELAYS.length) {
        await sleep(module.exports.retryDelay(attempt));
        continue;
      }
      if (!res?.s) throw Object.assign(new Error([].concat(res?.d ?? "Accurate menolak permintaan").join(", ")), { rejected: true });
      return res;
    } catch (err) {
      const retryable = !err.rejected && NETWORK_ERROR.test(String(err?.message ?? err)) && attempt < RETRY_DELAYS.length;
      if (!retryable) throw err;
      await sleep(module.exports.retryDelay(attempt));
    }
  }
};

const inBatches = async (list, fn) => {
  const out = [];
  for (let i = 0; i < list.length; i += CONCURRENCY) {
    out.push(...await Promise.all(list.slice(i, i + CONCURRENCY).map(fn)));
  }
  return out;
};

/** Semua Faktur Uang Muka di Accurate yang masih bersisa */
const listDpWithBalance = async () => {
  const out = [];
  let page = 1;
  let pageCount = 1;
  do {
    let res;
    try {
      res = await accurateData(`${ACCURATE_LIST}?fields=${LIST_FIELDS}&filter.invoiceDp=true&sp.pageSize=${PAGE_SIZE}&sp.page=${page}`);
    } catch (err) {
      throw new AppError(`Gagal membaca daftar Faktur Uang Muka dari Accurate: ${err.message}`, StatusCodes.BAD_GATEWAY);
    }
    out.push(...(res.d ?? []).filter((x) => money(x.availableDownPayment) > 0));
    pageCount = res.sp?.pageCount ?? 1;
    page += 1;
  } while (page <= pageCount);
  return out;
};

/** Metode bayar aplikasi untuk penerimaan Accurate: akun kas yang sama, lalu jenis bayar yang mirip */
const pickPaymentMethod = (methods, bankId, accuratePaymentMethod) => {
  const sameBank = methods.filter((m) => m.cashAccount?.accurateAccountId === bankId);
  if (sameBank.length <= 1) return sameBank[0] ?? null;
  const hint = String(accuratePaymentMethod ?? "").toUpperCase();
  const keyword = hint.includes("TRANSFER") ? "TRANSFER" : hint.includes("CASH") ? "CASH" : null;
  const byKind = keyword && sameBank.find((m) => `${m.code} ${m.name}`.toUpperCase().includes(keyword));
  return byKind ?? sameBank[0];
};

const summaryOf = (d) => ({
  accurateId:      d.id,
  number:          d.number,
  date:            d.transDate ?? null,
  customerNo:      d.customer?.customerNo ?? null,
  customerName:    d.customer?.name ?? null,
  // detail.do memakai branchId/branchName (list.do memakai objek branch)
  branchName:      d.branchName ?? d.branch?.name ?? null,
  originalAmount:  money(d.inputDownPayment),
  usedAmount:      money(d.downPaymentUsed),
  returnedAmount:  money(d.returnDownPayment),
  remainingAmount: money(d.availableDownPayment),
});

/**
 * Pilah semua DP bersisa: siap ditarik / Belum Lunas / bermasalah / sudah ada di aplikasi.
 * Hanya membaca (Accurate & database).
 */
const analyze = async () => {
  const candidates = await listDpWithBalance();
  const existing   = await repo.findExistingAccurateDepositIds(candidates.map((c) => c.id));
  const fresh      = candidates.filter((c) => !existing.has(c.id));

  const details = await inBatches(fresh, async (c) => {
    try {
      return { id: c.id, d: (await accurateData(`${ACCURATE_DETAIL}?id=${c.id}`)).d };
    } catch (err) {
      logger.warn(`[saldo DP] detail gagal id=${c.id}: ${err.message}`);
      return { id: c.id, number: c.number, error: err.message };
    }
  });

  const unpaid   = [];
  const problems = [];
  const paid     = [];
  for (const x of details) {
    if (x.error) {
      problems.push({ accurateId: x.id, number: x.number, reason: `Gagal membaca dari Accurate: ${x.error}` });
      continue;
    }
    // Sisa dibaca ulang dari detail (lebih baru dari daftar)
    if (money(x.d.availableDownPayment) <= 0) continue;
    if (x.d.status !== "PAID") unpaid.push(summaryOf(x.d));
    else paid.push(x.d);
  }

  const [customers, branches, methods] = await Promise.all([
    repo.findCustomersByNo([...new Set(paid.map((d) => d.customer?.customerNo).filter(Boolean))]),
    repo.findActiveBranches(),
    repo.findActivePaymentMethods(),
  ]);
  const customerByNo = new Map(customers.map((c) => [c.customerNo, c]));
  const branchByAccurateId = new Map(branches.filter((b) => b.accurateBranchId).map((b) => [b.accurateBranchId, b]));

  // Penerimaan yang membayar DP (bukan yang dibatalkan), terbaru dulu
  const receiptsOf = (d) => (d.receiptHistory ?? [])
    .filter((h) => h?.id && !h.historyIsVoidReceipt)
    .sort((a, b) => (b.index ?? 0) - (a.index ?? 0));
  const usedReceipts = await repo.findUsedReceiptIds(paid.flatMap((d) => receiptsOf(d).map((h) => h.id)));

  const ready = [];
  for (const d of paid) {
    const item = summaryOf(d);
    const fail = (reason) => problems.push({ ...item, reason });

    const customer = customerByNo.get(d.customer?.customerNo);
    if (!customer) { fail(`Pelanggan ${d.customer?.customerNo ?? "-"} belum ada di aplikasi — jalankan Sync Pelanggan dulu`); continue; }

    const accurateBranchId = d.branchId ?? d.branch?.id ?? null;
    const branch = accurateBranchId ? branchByAccurateId.get(accurateBranchId) : (branches.length === 1 ? branches[0] : null);
    if (!branch) { fail(`Cabang Accurate "${item.branchName ?? "(kosong)"}" belum dihubungkan ke cabang aplikasi`); continue; }

    const receipt = receiptsOf(d).find((h) => !usedReceipts.has(h.id));
    if (!receipt) { fail("Penerimaan pembayaran DP tidak ditemukan di Accurate (atau sudah dipakai DP lain di aplikasi)"); continue; }
    usedReceipts.add(receipt.id);

    let receiptDetail;
    try {
      receiptDetail = (await accurateData(`${ACCURATE_RECEIPT_DETAIL}?id=${receipt.id}`)).d;
    } catch (err) {
      fail(`Gagal membaca penerimaan ${receipt.historyNumber} dari Accurate: ${err.message}`);
      continue;
    }
    const method = pickPaymentMethod(methods, receiptDetail?.bankId ?? receiptDetail?.bank?.id, receiptDetail?.paymentMethod);
    if (!method) {
      fail(`Akun kas Accurate "${receiptDetail?.bank?.name ?? "-"}" belum dipakai Metode Pembayaran mana pun — atur di Pengaturan → Metode Pembayaran`);
      continue;
    }

    ready.push({
      ...item,
      receiptNumber:     receipt.historyNumber,
      paymentMethodName: method.name,
      plan: {
        customerId: customer.id, branchId: branch.id, paymentMethodId: method.id,
        dpDate: parseAccurateDate(d.transDate), receiptDate: parseAccurateDate(receipt.historyDate) ?? parseAccurateDate(d.transDate),
        receiptId: receipt.id, receiptNumber: receipt.historyNumber,
      },
    });
  }

  return { ready, unpaid, problems, alreadyInApp: existing.size };
};

const publicResult = ({ ready, unpaid, problems, alreadyInApp }) => ({
  ready:        ready.map(({ plan, ...rest }) => rest), // eslint-disable-line no-unused-vars
  unpaid,
  problems,
  alreadyInApp,
  readyTotal:   ready.reduce((a, x) => a + x.remainingAmount, 0),
  unpaidTotal:  unpaid.reduce((a, x) => a + x.remainingAmount, 0),
});

/** Pratinjau — hanya membaca */
const previewOpeningDeposits = async () => publicResult(await analyze());

const openingNote = (x) => [
  `Saldo awal dari Accurate (${x.number}): DP ${rupiah(x.originalAmount)}`,
  x.usedAmount > 0 ? `, terpakai ${rupiah(x.usedAmount)}` : "",
  x.returnedAmount > 0 ? `, dikembalikan ${rupiah(x.returnedAmount)}` : "",
  `, sisa ${rupiah(x.remainingAmount)}.`,
].join("");

/** Tarik & simpan. Setiap DP disimpan sendiri-sendiri; yang gagal dilaporkan, yang lain tetap masuk. */
const pullOpeningDeposits = async (actor) => {
  const result = await analyze();
  const now    = new Date();
  const prefix = dailyPrefix("DPAY", now);
  let lastNo   = await repo.findLastPaymentNo(prefix);

  const pulled = [];
  for (const x of result.ready) {
    const paymentNo = nextDailyNumber(prefix, lastNo);
    try {
      await repo.createOpeningDeposit({
        deposit: {
          customerId: x.plan.customerId, branchId: x.plan.branchId, amount: x.remainingAmount, status: "PAID",
          paidAt: x.plan.dpDate ?? now, accurateDepositId: x.accurateId, accurateDepositNumber: x.number,
          lastSyncAt: now, createdByEmployeeId: actor?.employeeId ?? null, notes: openingNote(x),
          ...OPENING_MARK,
        },
        payment: {
          paymentMethodId: x.plan.paymentMethodId, amount: x.remainingAmount, paymentNo,
          accurateReceiptId: x.plan.receiptId, accurateReceiptNumber: x.plan.receiptNumber,
          lastSyncAt: now, paidAt: x.plan.receiptDate ?? now, notes: "Saldo awal dari Accurate",
        },
      });
      lastNo = paymentNo;
      pulled.push(x);
    } catch (err) {
      logger.error(`[saldo DP] gagal simpan ${x.number}: ${err.message}`);
      const { plan, ...item } = x; // eslint-disable-line no-unused-vars
      result.problems.push({
        ...item,
        reason: err?.code === "P2002" ? "Sudah tercatat di aplikasi (mungkin ditarik bersamaan)" : `Gagal disimpan: ${err.message}`,
      });
    }
  }

  const out = publicResult({ ...result, ready: pulled });
  return { ...out, pulledCount: pulled.length };
};

module.exports = {
  previewOpeningDeposits, pullOpeningDeposits, pickPaymentMethod, parseAccurateDate,
  // jeda coba ulang — bisa diganti di tes
  retryDelay: (attempt) => RETRY_DELAYS[attempt],
};
