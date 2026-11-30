const { ROLES } = require("../../common/constants/role.constant");

// ── CRM-026 Customer Privacy (keputusan owner 2026-11-24) ─────────────
// Staff Operasional boleh melihat data pelanggan (nama, nomor pelanggan, membership, catatan pelanggan,
// riwayat booking/treatment/invoice, foto) TANPA data kontak & pribadi. Kolom tersebut dibuang
// dari respons server — bukan sekadar disembunyikan di layar.
// Kolom "notes" (Catatan di kartu pelanggan Accurate) boleh terlihat — keputusan owner 2026-11-24.
const CONTACT_HIDDEN_ROLES = [ROLES.STAFF_OPERASIONAL];

// syncError = pesan penolakan Accurate (bisa memuat nomor HP)
const HIDDEN_CONTACT_FIELDS = ["mobilePhone", "email", "address", "city", "province", "birthDate", "syncError"];

// Objek pelanggan bertingkat di respons modul lain: invoice.customer, appointment.customer, dst.
const NESTED_CUSTOMER_KEYS = ["customer", "customers"];

const canSeeCustomerContact = (roleCode) => !CONTACT_HIDDEN_ROLES.includes(roleCode);

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);

/** Salinan pelanggan tanpa kolom kontak & pribadi (data asli tidak diubah) */
const omitCustomerContact = (customer) => {
  if (!isPlainObject(customer)) return customer;
  const copy = { ...customer };
  for (const field of HIDDEN_CONTACT_FIELDS) delete copy[field];
  return copy;
};

/**
 * Salinan data respons dengan kolom kontak dibuang dari setiap objek pelanggan bertingkat
 * (kunci "customer" / "customers"), di kedalaman berapa pun.
 */
const omitNestedCustomerContact = (value) => {
  if (Array.isArray(value)) return value.map(omitNestedCustomerContact);
  if (!isPlainObject(value)) return value;
  const out = {};
  for (const [key, child] of Object.entries(value)) {
    const cleaned = omitNestedCustomerContact(child);
    if (!NESTED_CUSTOMER_KEYS.includes(key)) out[key] = cleaned;
    else out[key] = Array.isArray(cleaned) ? cleaned.map(omitCustomerContact) : omitCustomerContact(cleaned);
  }
  return out;
};

module.exports = {
  HIDDEN_CONTACT_FIELDS,
  canSeeCustomerContact,
  omitCustomerContact,
  omitNestedCustomerContact,
};
