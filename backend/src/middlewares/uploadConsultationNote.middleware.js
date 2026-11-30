const multer = require("multer");
const { multerStorage } = require("../common/utils/fileStorage");

// Foto sebelum/sesudah Catatan Klien → R2 (ADR-101), dikecilkan maks. 1200 px
const uploadConsultationNote = multer({
  storage: multerStorage({ folder: "consultation-notes", maxSize: 1200 }),
  limits:  { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

module.exports = uploadConsultationNote;
