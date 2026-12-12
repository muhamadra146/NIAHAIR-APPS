const bcrypt          = require("bcryptjs");
const { StatusCodes } = require("http-status-codes");
const AppError        = require("../../common/errors/AppError");
const { ROLES }       = require("../../common/constants/role.constant");
const { paginate, paginationMeta } = require("../../utils/pagination");
const {
  findAll, count, findById, findByEmail, findByUsername, findByEmployeeId, findByIdWithPassword,
  findUserRoleById, findEmployeeById, findEmployeeByEmail,
  create, update, updatePassword, deactivate, deleteById,
} = require("./user.repository");
// Cabut sesi (refresh token) saat password diganti — fungsi data-access domain auth
const { deleteAllUserRefreshTokens } = require("../auth/auth.repository");

const SALT_ROUNDS = 12;

// Owner boleh mengelola user (keputusan owner 2026-11-15), tetapi hanya Super Admin yang boleh
// membuat / mengubah / mereset / menonaktifkan / menghapus akun SUPER_ADMIN (cegah menaikkan hak akses).
// actorRoleCode kosong = panggilan internal, tidak dibatasi.
const assertCanManageRole = (actorRoleCode, targetRoleCode) => {
  if (actorRoleCode && actorRoleCode !== ROLES.SUPER_ADMIN && targetRoleCode === ROLES.SUPER_ADMIN) {
    throw new AppError("Hanya Super Admin yang dapat mengelola akun Super Admin", StatusCodes.FORBIDDEN);
  }
};

/** Email login disimpan & dibandingkan tanpa beda huruf besar/kecil */
const normalizeEmail = (email) => (typeof email === "string" ? email.trim().toLowerCase() : email);

// ── List ──────────────────────────────────────────────────────────────

const getAll = async ({ page, limit, search, isActive, branchId }) => {
  const { skip, take, page: pageNum, limit: limitNum } = paginate(page, limit);

  const where = {};
  if (search) {
    where.OR = [
      { email:    { contains: search, mode: "insensitive" } },
      { username: { contains: search, mode: "insensitive" } },
      { employee: { name: { contains: search, mode: "insensitive" } } },
    ];
  }
  if (isActive !== undefined && isActive !== "") {
    where.isActive = isActive === "true" || isActive === true;
  }
  if (branchId) {
    where.employee = {
      employeeBranches: { some: { branchId, isActive: true } },
    };
  }

  const [users, total] = await Promise.all([findAll({ skip, take, where }), count(where)]);
  return { data: users, meta: paginationMeta(total, pageNum, limitNum) };
};

// ── Single — SUPER_ADMIN sees all; others only their own ──────────────

const getById = async (id, requestingUserId, requestingRoleCode) => {
  // Super Admin & Owner (pengelola user, keputusan owner 2026-11-15) melihat semua; lainnya hanya diri sendiri
  if (![ROLES.SUPER_ADMIN, ROLES.OWNER].includes(requestingRoleCode) && requestingUserId !== id) {
    throw new AppError("Forbidden", StatusCodes.FORBIDDEN);
  }
  const user = await findById(id);
  if (!user) throw new AppError("User tidak ditemukan", StatusCodes.NOT_FOUND);
  return user;
};

// ── Create ────────────────────────────────────────────────────────────

const createUser = async ({ username, email: rawEmail, password, userRoleId, employeeId }, actorRoleCode = null) => {
  const email = normalizeEmail(rawEmail);
  const existingUsername = await findByUsername(username);
  if (existingUsername) throw new AppError("Username sudah digunakan", StatusCodes.CONFLICT);

  const existing = await findByEmail(email);
  if (existing) throw new AppError("Email sudah digunakan", StatusCodes.CONFLICT);

  const role = await findUserRoleById(userRoleId);
  if (!role) throw new AppError("Role user tidak ditemukan", StatusCodes.NOT_FOUND);
  if (role.isActive === false) throw new AppError("Role user sudah nonaktif", StatusCodes.UNPROCESSABLE_ENTITY);
  assertCanManageRole(actorRoleCode, role.code);

  const employee = await findEmployeeById(employeeId);
  if (!employee) throw new AppError("Karyawan tidak ditemukan", StatusCodes.NOT_FOUND);

  const taken = await findByEmployeeId(employeeId);
  if (taken) throw new AppError("Karyawan ini sudah punya akun user", StatusCodes.CONFLICT);

  // Email login juga jadi email karyawan — tidak boleh dipakai karyawan lain
  const emailOwner = await findEmployeeByEmail(email);
  if (emailOwner && emailOwner.id !== employeeId) throw new AppError("Email sudah dipakai karyawan lain", StatusCodes.CONFLICT);

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  return create({ username, email, passwordHash, userRoleId, employeeId });
};

// ── Update ────────────────────────────────────────────────────────────

const updateUser = async (id, body, actorRoleCode = null) => {
  const user = await findById(id);
  if (!user) throw new AppError("User tidak ditemukan", StatusCodes.NOT_FOUND);
  assertCanManageRole(actorRoleCode, user.role?.code);

  if (body.username !== undefined && body.username !== user.username) {
    const taken = await findByUsername(body.username);
    if (taken && taken.id !== id) throw new AppError("Username sudah digunakan", StatusCodes.CONFLICT);
  }

  if (body.roleId) {
    const role = await findUserRoleById(body.roleId);
    if (!role) throw new AppError("Role user tidak ditemukan", StatusCodes.NOT_FOUND);
    assertCanManageRole(actorRoleCode, role.code);
    if (role.isActive === false && body.roleId !== user.role?.id) {
      throw new AppError("Role user sudah nonaktif", StatusCodes.UNPROCESSABLE_ENTITY);
    }
  }

  if (body.email !== undefined) body.email = normalizeEmail(body.email);

  if (body.employeeId !== undefined && body.employeeId !== user.employeeId) {
    if (body.employeeId !== null) {
      const employee = await findEmployeeById(body.employeeId);
      if (!employee) throw new AppError("Karyawan tidak ditemukan", StatusCodes.NOT_FOUND);

      const taken = await findByEmployeeId(body.employeeId);
      if (taken) throw new AppError("Karyawan ini sudah punya akun user", StatusCodes.CONFLICT);
    }
  }

  // Email login = email karyawan: cek unik di kedua tabel, lalu sinkronkan
  if (body.email !== undefined && body.email !== user.email) {
    const userOwner = await findByEmail(body.email);
    if (userOwner && userOwner.id !== id) throw new AppError("Email sudah digunakan", StatusCodes.CONFLICT);
    const employeeId = body.employeeId ?? user.employeeId;
    const emailOwner = await findEmployeeByEmail(body.email);
    if (emailOwner && emailOwner.id !== employeeId) throw new AppError("Email sudah dipakai karyawan lain", StatusCodes.CONFLICT);
    return update(id, body, employeeId);
  }

  return update(id, body);
};

// ── Reset password (admin) ────────────────────────────────────────────

const resetPassword = async (id, { password }, actorRoleCode = null) => {
  const user = await findById(id);
  if (!user) throw new AppError("User tidak ditemukan", StatusCodes.NOT_FOUND);
  assertCanManageRole(actorRoleCode, user.role?.code);

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  await updatePassword(id, passwordHash);
  // Keamanan: cabut semua sesi user agar perangkat/sesi lama tidak bisa dipakai setelah reset admin
  await deleteAllUserRefreshTokens(id);
  return { id, message: "Password updated" };
};

// ── Change own password (self) ────────────────────────────────────────

const changeOwnPassword = async (id, { currentPassword, newPassword }) => {
  const user = await findByIdWithPassword(id);
  if (!user) throw new AppError("User tidak ditemukan", StatusCodes.NOT_FOUND);

  const match = await bcrypt.compare(currentPassword, user.passwordHash);
  // 422, bukan 401: user sudah login, ini salah isi form. 401 dibaca frontend sebagai sesi habis
  // → refresh token → user dikeluarkan ke halaman login (EMP-038).
  if (!match) throw new AppError("Password lama tidak sesuai", StatusCodes.UNPROCESSABLE_ENTITY);

  const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
  await updatePassword(id, passwordHash);
  // Keamanan: cabut sesi lain (refresh token) sesudah ganti password. Access token saat ini tetap
  // berlaku sampai kedaluwarsa, jadi sesi aktif tidak langsung terputus; hanya refresh yang gagal.
  await deleteAllUserRefreshTokens(id);
  return { message: "Password berhasil diubah" };
};

// ── Soft deactivate ───────────────────────────────────────────────────

const deactivateUser = async (id, actorRoleCode = null) => {
  const user = await findById(id);
  if (!user) throw new AppError("User tidak ditemukan", StatusCodes.NOT_FOUND);
  assertCanManageRole(actorRoleCode, user.role?.code);

  if (!user.isActive) throw new AppError("User sudah nonaktif", StatusCodes.UNPROCESSABLE_ENTITY);

  return deactivate(id);
};

// ── Hard delete ───────────────────────────────────────────────────────

const deleteUser = async (id, requestingUserId, actorRoleCode = null) => {
  if (id === requestingUserId) {
    throw new AppError("Tidak bisa menghapus akun sendiri", StatusCodes.UNPROCESSABLE_ENTITY);
  }

  const user = await findById(id);
  if (!user) throw new AppError("User tidak ditemukan", StatusCodes.NOT_FOUND);
  assertCanManageRole(actorRoleCode, user.role?.code);

  await deleteById(id);
  return { id, message: "User berhasil dihapus" };
};

module.exports = { getAll, getById, createUser, updateUser, resetPassword, changeOwnPassword, deactivateUser, deleteUser };
