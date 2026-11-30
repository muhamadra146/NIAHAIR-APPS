const { canSeeCustomerContact, omitNestedCustomerContact } = require("../modules/customer/customer.privacy");

/**
 * CRM-026: untuk peran tanpa akses kontak pelanggan (Staff Operasional), kolom kontak pelanggan
 * dibuang dari SEMUA respons JSON API — invoice, booking, catatan klien, deposit, treatment, dst.
 * req.user baru diisi oleh authenticate di tiap route, jadi perannya diperiksa saat respons dikirim.
 */
const customerPrivacy = (req, res, next) => {
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    if (body === undefined || !req.user || canSeeCustomerContact(req.user.roleCode)) return sendJson(body);
    // Lewat JSON dulu agar Decimal/Date berbentuk sama dengan yang dikirim ke browser
    return sendJson(omitNestedCustomerContact(JSON.parse(JSON.stringify(body))));
  };
  next();
};

module.exports = customerPrivacy;
