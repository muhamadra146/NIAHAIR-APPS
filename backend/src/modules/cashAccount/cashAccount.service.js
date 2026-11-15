const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const { paginate, paginationMeta } = require("../../utils/pagination");
const { findAll, count, findById, findByCode, create, update, remove, findPaymentMethodsUsing } = require("./cashAccount.repository");

const listCashAccounts = async ({ page, limit, isActive }) => {
  const { skip, take, page: pageNum, limit: limitNum } = paginate(page, limit);

  const where = {};
  if (isActive !== undefined && isActive !== "") {
    where.isActive = isActive === "true" || isActive === true;
  }

  const [data, total] = await Promise.all([
    findAll({ skip, take, where }),
    count(where),
  ]);

  return { data, meta: paginationMeta(total, pageNum, limitNum) };
};

const getCashAccountById = async (id) => {
  const account = await findById(id);
  if (!account) throw new AppError("Akun kas tidak ditemukan", StatusCodes.NOT_FOUND);
  return account;
};

const createCashAccount = async (body) => {
  const code = body.code.toUpperCase();

  const existing = await findByCode(code);
  if (existing) throw new AppError("Kode akun kas sudah digunakan", StatusCodes.CONFLICT);

  return create({
    code,
    name:              body.name,
    accurateAccountId: body.accurateAccountId ?? null,
    accurateAccountNo: body.accurateAccountNo ?? null,
  });
};

const updateCashAccount = async (id, body) => {
  const account = await findById(id);
  if (!account) throw new AppError("Akun kas tidak ditemukan", StatusCodes.NOT_FOUND);

  const data = {};
  if (body.name              !== undefined) data.name              = body.name;
  if (body.accurateAccountId !== undefined) data.accurateAccountId = body.accurateAccountId;
  if (body.accurateAccountNo !== undefined) data.accurateAccountNo = body.accurateAccountNo;
  if (body.isActive          !== undefined) data.isActive          = body.isActive;

  if (Object.keys(data).length === 0) {
    throw new AppError("Tidak ada data yang diubah", StatusCodes.UNPROCESSABLE_ENTITY);
  }

  return update(id, data);
};

// Hard delete — blocked if used by active payment methods
const deleteCashAccount = async (id) => {
  const account = await findById(id);
  if (!account) throw new AppError("Akun kas tidak ditemukan", StatusCodes.NOT_FOUND);

  // Termasuk metode nonaktif — dulu hanya yang aktif dicek, sehingga metode nonaktif diam-diam
  // kehilangan akun kasnya (uji tombol 2026-11-15)
  const usedBy = await findPaymentMethodsUsing(id);
  if (usedBy.length > 0) {
    const names = usedBy.map((m) => (m.isActive ? m.name : `${m.name} (nonaktif)`)).join(", ");
    throw new AppError(
      `Tidak dapat dihapus — akun ini digunakan oleh metode pembayaran: ${names}`,
      StatusCodes.CONFLICT
    );
  }

  return remove(id);
};

module.exports = { listCashAccounts, getCashAccountById, createCashAccount, updateCashAccount, deleteCashAccount };
