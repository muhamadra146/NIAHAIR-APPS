const multer = require("multer");
const AppError = require("../common/errors/AppError");
const { multerStorage, IMAGE_MIMES, PDF_MIME } = require("../common/utils/fileStorage");

// Surat sakit → R2 privat (ADR-101). Foto dikecilkan maks. 1600 px, PDF apa adanya.
const uploadSickLeave = multer({
  storage: multerStorage({ folder: "sick-leave-documents", maxSize: 1600, allowPdf: true }),
  limits:  { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (_req, file, cb) => {
    if (IMAGE_MIMES.includes(file.mimetype) || file.mimetype === PDF_MIME) cb(null, true);
    else cb(new AppError(`Tipe file tidak diizinkan: ${file.mimetype}. Hanya JPG, PNG, WEBP, HEIC, PDF.`, 400));
  },
});

module.exports = uploadSickLeave;
