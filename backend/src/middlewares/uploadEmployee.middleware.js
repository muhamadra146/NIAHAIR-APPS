const multer = require("multer");
const AppError = require("../common/errors/AppError");
const { multerStorage, IMAGE_MIMES, PDF_MIME } = require("../common/utils/fileStorage");

const ALLOWED_EMPLOYEE_MIMES = [...IMAGE_MIMES, PDF_MIME];

// KTP & kontrak karyawan → R2 privat (ADR-101). Foto dikecilkan maks. 1600 px, PDF apa adanya.
const uploadEmployee = multer({
  storage:    multerStorage({ folder: "employees", maxSize: 1600, allowPdf: true }),
  limits:     { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_EMPLOYEE_MIMES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(`Tipe file tidak diizinkan: ${file.mimetype}. Hanya JPG, PNG, WEBP, HEIC, PDF.`, 400));
    }
  },
});

module.exports = uploadEmployee;
