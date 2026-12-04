const { StatusCodes } = require("http-status-codes");
const AppError = require("../../common/errors/AppError");
const { paginate, paginationMeta } = require("../../utils/pagination");
const prisma = require("../../config/prisma");
const repo = require("./membership.repository");
const { wibDayEnd, wibDayStart, wibDateStr, addDaysDateOnly } = require("../../utils/date");
const { ROLES } = require("../../common/constants/role.constant");

/** Filter status paket: "true"/"false" (query string) atau boolean; kosong/"all" = semua */
const parseIsActive = (isActive) => {
  if (isActive === undefined || isActive === null || isActive === "" || isActive === "all") return undefined;
  return isActive === true || isActive === "true";
};

const getAll = async ({ page = 1, limit = 20, isActive } = {}) => {
  const { skip, take } = paginate(page, limit);
  const where = {};
  const active = parseIsActive(isActive);
  if (active !== undefined) where.isActive = active;
  const [rows, total] = await Promise.all([repo.findAll({ skip, take, where }), repo.count(where)]);
  return { data: rows, meta: paginationMeta(total, page, limit) };
};

const getById = async (id) => {
  const m = await repo.findById(id);
  if (!m) throw new AppError("Membership tidak ditemukan", StatusCodes.NOT_FOUND);
  return m;
};

/** Diskon persen maksimal 100% */
const assertDiscount = (discountType, discountValue) => {
  if (discountType === "PERCENTAGE" && Number(discountValue) > 100) {
    throw new AppError("Diskon persen tidak boleh lebih dari 100%", StatusCodes.BAD_REQUEST);
  }
};

/** Kategori diskon harus ada; duplikat dibuang */
const normalizeCategoryIds = async (categoryIds) => {
  if (categoryIds === undefined) return undefined;
  const ids = [...new Set(categoryIds)];
  if (ids.length > 0 && (await repo.countCategories(ids)) !== ids.length) {
    throw new AppError("Kategori item tidak ditemukan", StatusCodes.BAD_REQUEST);
  }
  return ids;
};

/** Nama paket unik tanpa beda huruf besar/kecil (B8) */
const assertUniqueName = async (name, excludeId = null) => {
  if (name === undefined) return;
  const dup = await repo.findByName(name, excludeId);
  if (dup) {
    throw new AppError(`Nama paket "${dup.name}" sudah dipakai`, StatusCodes.CONFLICT, [
      { field: "name", message: "Nama paket sudah dipakai" },
    ]);
  }
};

const create = async (body) => {
  const { name, price, durationDays, discountType, discountValue } = body;
  assertDiscount(discountType, discountValue);
  await assertUniqueName(name);
  // Tidak dikirim → default kategori JASA (semua treatment)
  let categoryIds = await normalizeCategoryIds(body.categoryIds);
  if (categoryIds === undefined) {
    const jasa = await repo.findDefaultDiscountCategory();
    categoryIds = jasa ? [jasa.id] : [];
  }
  return repo.create({ name, price, durationDays, discountType, discountValue, categoryIds });
};

const update = async (id, body) => {
  const existing = await getById(id);
  const { name, price, durationDays, discountType, discountValue } = body;
  assertDiscount(discountType ?? existing.discountType, discountValue ?? existing.discountValue);
  await assertUniqueName(name, id);
  const data = {};
  if (name          !== undefined) data.name          = name;
  if (price         !== undefined) data.price         = price;
  if (durationDays  !== undefined) data.durationDays  = durationDays;
  if (discountType  !== undefined) data.discountType  = discountType;
  if (discountValue !== undefined) data.discountValue = discountValue;
  // Paket nonaktif tidak bisa dipilih untuk pelanggan; langganan berjalan tetap berlaku sampai habis
  if (body.isActive !== undefined) data.isActive      = body.isActive;
  data.categoryIds = await normalizeCategoryIds(body.categoryIds);
  return repo.update(id, data);
};

// Paket yang sudah dipakai dinonaktifkan, bukan dihapus (keputusan user 2026-10-19)
const DEACTIVATE_HINT = "Gunakan tombol Nonaktifkan agar paket tidak bisa dipilih lagi.";

const remove = async (id) => {
  await getById(id);

  // Guard: customer yang FK-nya masih menunjuk ke membership ini
  const activeCustomerCount = await repo.countCustomers(id);
  if (activeCustomerCount > 0) {
    throw new AppError(
      `Tidak bisa dihapus: ${activeCustomerCount} pelanggan masih menggunakan membership ini. ${DEACTIVATE_HINT}`,
      StatusCodes.CONFLICT
    );
  }

  // Guard: subscription ACTIVE (bukan expired/cancelled)
  const activeSubscriptionCount = await prisma.customerMembership.count({
    where: { membershipId: id, status: "ACTIVE" },
  });
  if (activeSubscriptionCount > 0) {
    throw new AppError(
      `Tidak bisa dihapus: ${activeSubscriptionCount} pelanggan masih memiliki subscription membership aktif. ${DEACTIVATE_HINT}`,
      StatusCodes.CONFLICT
    );
  }

  // Guard: invoice yang masih menggunakan membership ini
  const invoiceCount = await prisma.invoice.count({ where: { membershipId: id } });
  if (invoiceCount > 0) {
    throw new AppError(
      `Tidak bisa dihapus: ${invoiceCount} invoice masih terhubung ke membership ini. ${DEACTIVATE_HINT}`,
      StatusCodes.CONFLICT
    );
  }

  // Keputusan owner 2026-10-18: paket yang pernah dipakai (ada riwayat langganan apa pun
  // statusnya) tidak boleh dihapus — riwayat pelanggan harus tetap ada.
  if ((await repo.countUsageHistory(id)) > 0) {
    throw new AppError(
      "Paket sudah pernah dipakai pelanggan sehingga tidak bisa dihapus (riwayat membership harus tetap tersimpan). " + DEACTIVATE_HINT,
      StatusCodes.CONFLICT
    );
  }

  // Paket yang belum pernah dipakai: hapus (deleteMany hanya pengaman bila ada data baru di antara cek & hapus)
  return prisma.$transaction(async (tx) => {
    await tx.membershipHistory.deleteMany({ where: { membershipId: id } });
    await tx.customerMembership.deleteMany({ where: { membershipId: id } });
    await tx.membership.delete({ where: { id } });
  });
};

const getActiveMembership = (customerId) => repo.findActiveMembership(customerId);

const getCustomerMembership = async (customerId) => {
  const [customer, activeRecord] = await Promise.all([
    prisma.customer.findUnique({ where: { id: customerId }, select: { id: true, name: true } }),
    repo.findActiveMembership(customerId),
  ]);
  if (!customer) throw new AppError("Customer tidak ditemukan", StatusCodes.NOT_FOUND);
  return {
    customer: { id: customer.id, name: customer.name },
    activeMembership: activeRecord?.membership ?? null,
    activeRecord: activeRecord ?? null,
  };
};

/**
 * Masa berlaku membership berakhir di AKHIR HARI WIB (23:59:59.999 WIB) tanggal kedaluwarsa
 * = tanggal mulai (WIB) + durationDays, sehingga berlaku sepanjang hari pada tanggal tsb
 * (keputusan owner 2026-10-23). Pengecekan aktif (endDate > sekarang) dan worker kedaluwarsa
 * (endDate <= sekarang) otomatis mengikuti tanggal WIB.
 */
const membershipEndDate = (start, durationDays) =>
  wibDayEnd(addDaysDateOnly(start, durationDays).toISOString().slice(0, 10));

// Tanggal mulai khusus member lama (CRM-014, keputusan owner 2026-12-04) — hanya Owner / Super Admin
const START_DATE_ROLES = [ROLES.SUPER_ADMIN, ROLES.OWNER];
const fmtDate = (date) => wibDateStr(date).split("-").reverse().join("/");

const assignMembership = async (customerId, membershipId, createdBy, { startDate = null, actorRoleCode = null } = {}) => {
  if (startDate && !START_DATE_ROLES.includes(actorRoleCode)) {
    throw new AppError("Tanggal mulai hanya boleh diisi Owner atau Super Admin", StatusCodes.FORBIDDEN);
  }
  const [customer, membership] = await Promise.all([
    prisma.customer.findUnique({ where: { id: customerId } }),
    repo.findById(membershipId),
  ]);
  if (!customer)   throw new AppError("Customer tidak ditemukan", StatusCodes.NOT_FOUND);
  if (!membership) throw new AppError("Membership tidak ditemukan", StatusCodes.NOT_FOUND);
  // Paket nonaktif tidak bisa ditetapkan / diperpanjang (keputusan user 2026-10-19)
  if (membership.isActive === false) {
    throw new AppError("Paket membership tidak aktif", StatusCodes.UNPROCESSABLE_ENTITY);
  }

  const now = new Date();
  let start = now;
  if (startDate) {
    if (startDate > wibDateStr(now)) {
      throw new AppError("Tanggal mulai tidak boleh di masa depan", StatusCodes.UNPROCESSABLE_ENTITY);
    }
    start = wibDayStart(startDate);
  }
  const endDate = membershipEndDate(start, membership.durationDays);
  if (endDate <= now) {
    throw new AppError(
      `Dengan tanggal mulai ${fmtDate(start)}, masa berlaku paket ini sudah habis pada ${fmtDate(endDate)} — tidak perlu ditetapkan`,
      StatusCodes.UNPROCESSABLE_ENTITY,
    );
  }

  return prisma.$transaction(async (tx) => {
    // Expire any existing active membership record
    await tx.customerMembership.updateMany({
      where: { customerId, status: "ACTIVE" },
      data:  { status: "EXPIRED" },
    });

    // Create new CustomerMembership record
    const record = await tx.customerMembership.create({
      data: { customerId, membershipId, startDate: start, endDate, status: "ACTIVE" },
      include: { membership: true },
    });

    // Update customer's active membershipId FK
    await tx.customer.update({ where: { id: customerId }, data: { membershipId } });

    // Log to history
    await tx.membershipHistory.create({
      data: { customerId, membershipId, startDate: start, endDate, createdBy: createdBy ?? null },
    });

    return record;
  });
};

const cancelMembership = async (customerId) => {
  const active = await repo.findActiveCustomerMembership(customerId);
  if (!active) throw new AppError("Customer tidak memiliki membership aktif", StatusCodes.BAD_REQUEST);

  return prisma.$transaction(async (tx) => {
    const updated = await tx.customerMembership.update({
      where: { id: active.id },
      data:  { status: "CANCELLED" },
      include: { membership: true },
    });
    await tx.customer.update({ where: { id: customerId }, data: { membershipId: null } });
    return updated;
  });
};

module.exports = { getAll, getById, create, update, remove, getActiveMembership, getCustomerMembership, assignMembership, cancelMembership, membershipEndDate };
