'use strict';

const { ROLES } = require("../../common/constants/role.constant");

// HPP bahan baku di invoice (FIN-043). Sejak revisi 2026-12-10 harga bahan baku invoice baru selalu
// Rp 0; invoice lama masih menyimpan HPP yang diisi kasir / diambil dari Master Item. Nilai itu
// hanya untuk OWNER, SUPER_ADMIN, FINANCE. Peran lain — termasuk MANAGER dan CASHIER — tidak
// menerimanya dari server sama sekali (bukan hanya disembunyikan di layar).
// Perhitungan internal (sync Accurate, stok, laporan) tidak lewat helper ini.
const MATERIAL_COST_ROLES = [ROLES.SUPER_ADMIN, ROLES.OWNER, ROLES.FINANCE];

const canSeeMaterialCost = (user) => MATERIAL_COST_ROLES.includes(user?.roleCode);

const hideLine = (line) => (line?.isMaterial
  ? { ...line, price: null, subtotal: null, discount: null, discountPercent: null }
  : line);

/** Invoice untuk respons API: harga baris bahan baku dikosongkan bila peran tidak berhak. */
const hideMaterialCost = (invoice, user) => {
  if (!invoice || !Array.isArray(invoice.items) || canSeeMaterialCost(user)) return invoice;
  return { ...invoice, items: invoice.items.map(hideLine) };
};

/** Versi daftar ({ data, meta }). */
const hideMaterialCostInList = (result, user) => {
  if (!result || canSeeMaterialCost(user)) return result;
  return { ...result, data: (result.data ?? []).map((inv) => hideMaterialCost(inv, user)) };
};

module.exports = { MATERIAL_COST_ROLES, canSeeMaterialCost, hideMaterialCost, hideMaterialCostInList };
