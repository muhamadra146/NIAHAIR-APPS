// File di R2 privat (INT-013, ADR-101): sebelum respons dikirim, referensi "r2://<key>" pada
// field berakhiran "url" diganti link sementara. Hanya pengguna yang boleh melihat data
// tersebut (sudah dijaga route & service) yang menerima link-nya.
const { signFileRefs } = require("../common/utils/fileStorage");

const fileUrl = (_req, res, next) => {
  const json = res.json.bind(res);
  res.json = (body) => json(signFileRefs(body));
  next();
};

module.exports = fileUrl;
