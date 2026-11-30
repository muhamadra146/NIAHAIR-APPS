const multer = require("multer");
const { multerStorage } = require("../common/utils/fileStorage");

// Surat sakit → R2 privat (ADR-101). Foto dikecilkan maks. 1600 px, PDF apa adanya.
const uploadSickLeave = multer({
  storage: multerStorage({ folder: "sick-leave-documents", maxSize: 1600, allowPdf: true }),
  limits:  { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

module.exports = uploadSickLeave;
