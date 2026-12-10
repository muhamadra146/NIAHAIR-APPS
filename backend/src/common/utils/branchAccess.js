const { StatusCodes } = require("http-status-codes");
const AppError = require("../errors/AppError");
const { ROLES } = require("../constants/role.constant");
const prisma = require("../../config/prisma");

// Lingkup akses cabang untuk data operasional (invoice, booking, DP, pembayaran).
// Keputusan owner 2026-12-07 (Model B):
//   · Semua cabang          → SUPER_ADMIN, OWNER, FINANCE.
//   · Hanya cabang keanggotaan (EmployeeBranch aktif) → MANAGER, CASHIER,
//     STAFF_OPERASIONAL, INVENTORY, OFFICE.
const ALL_BRANCH_ROLES = [ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.FINANCE];

const seesAllBranches = (user) => ALL_BRANCH_ROLES.includes(user?.roleCode);

/** Daftar branchId keanggotaan aktif user (untuk peran non-all-branch). */
const allowedBranchIds = async (user) => {
  if (!user?.employeeId) return [];
  const rows = await prisma.employeeBranch.findMany({
    where:  { employeeId: user.employeeId, isActive: true },
    select: { branchId: true },
  });
  return rows.map((r) => r.branchId);
};

/**
 * Pastikan user boleh mengakses record yang berada di `recordBranchId`.
 * `user` kosong = panggilan internal sistem (tidak dibatasi).
 * `recordBranchId` kosong = record tanpa cabang → tidak dibatasi di sini.
 */
const assertBranchAccess = async (user, recordBranchId) => {
  if (!user) return;
  if (seesAllBranches(user)) return;
  if (!recordBranchId) return;
  const allowed = await allowedBranchIds(user);
  if (!allowed.includes(recordBranchId)) {
    throw new AppError("Anda tidak memiliki akses ke data cabang ini", StatusCodes.FORBIDDEN);
  }
};

/**
 * Tegakkan akses lewat cabang record induk (mis. daftar bersarang) tanpa memuat DB
 * bila tak perlu (peran all-branch, panggilan internal, atau id kosong).
 */
const assertRecordBranch = async (user, loadBranchId, id) => {
  if (!user || seesAllBranches(user) || !id) return;
  const branchId = await loadBranchId(id);
  if (branchId) await assertBranchAccess(user, branchId);
};

/**
 * Guard daftar data per-cabang. Peran all-branch bebas (termasuk tanpa branchId =
 * semua cabang). Peran lain WAJIB meminta satu cabang keanggotaannya.
 * `user` kosong = panggilan internal/tes → dilewati (produksi selalu lewat authenticate).
 */
const assertListBranchAccess = async (user, requestedBranchId) => {
  if (!user || seesAllBranches(user)) return;
  if (!requestedBranchId) {
    throw new AppError("Pilih cabang terlebih dahulu", StatusCodes.BAD_REQUEST);
  }
  const allowed = await allowedBranchIds(user);
  if (!allowed.includes(requestedBranchId)) {
    throw new AppError("Anda tidak memiliki akses ke cabang ini", StatusCodes.FORBIDDEN);
  }
};

/**
 * Cabang efektif untuk daftar data per-cabang, sekaligus menegakkan aksesnya.
 * - Peran all-branch: ?branchId apa adanya (kosong = semua cabang; header diabaikan).
 * - Peran terkunci: ?branchId, atau bila kosong cabang aktif dari header X-Branch-Id
 *   (cabang yang dipilih di aplikasi, selalu dikirim frontend) — wajib cabang keanggotaannya.
 * Controller WAJIB meneruskan nilai kembaliannya ke service sebagai filter branchId.
 */
const resolveListBranchId = async (req) => {
  const requested = req.query?.branchId || undefined;
  if (!req.user || seesAllBranches(req.user)) return requested;
  const branchId = requested || req.headers?.["x-branch-id"] || undefined;
  await assertListBranchAccess(req.user, branchId);
  return branchId;
};

/**
 * Pembaca branchId sebuah record berdasarkan id. `via` = nama relasi induk bila
 * record tidak punya kolom branchId langsung (mis. AppointmentPhoto → appointment).
 */
const recordBranchLoader = (model, via = null) => async (id) => {
  if (!via) {
    const r = await prisma[model].findUnique({ where: { id }, select: { branchId: true } });
    return r?.branchId ?? null;
  }
  const r = await prisma[model].findUnique({
    where:  { id },
    select: { [via]: { select: { branchId: true } } },
  });
  return r?.[via]?.branchId ?? null;
};

/**
 * Middleware route untuk operasi by-id data per-cabang. Memuat branchId record lalu
 * menegakkan akses cabang. Peran all-branch dilewatkan tanpa query tambahan.
 * Record tidak ditemukan → diteruskan agar handler membalas 404 (tidak membocorkan).
 */
const requireRecordBranch = (loadBranchId, param = "id") => async (req, res, next) => {
  try {
    if (seesAllBranches(req.user)) return next();
    const id = req.params[param];
    if (id) {
      const branchId = await loadBranchId(id);
      if (branchId) await assertBranchAccess(req.user, branchId);
    }
    next();
  } catch (err) {
    next(err);
  }
};

module.exports = {
  ALL_BRANCH_ROLES,
  seesAllBranches,
  allowedBranchIds,
  assertBranchAccess,
  assertRecordBranch,
  assertListBranchAccess,
  resolveListBranchId,
  recordBranchLoader,
  requireRecordBranch,
};
