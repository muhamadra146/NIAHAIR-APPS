const multer = require("multer");
const AppError = require("../common/errors/AppError");
const { multerStorage, IMAGE_MIMES } = require("../common/utils/fileStorage");

// Foto booking → R2 (ADR-101), dikecilkan maks. 1200 px
const upload = multer({
  storage:    multerStorage({ folder: "appointments", maxSize: 1200 }),
  limits:     { fileSize: 10 * 1024 * 1024 }, // 10 MB
  fileFilter: (_req, file, cb) => {
    if (IMAGE_MIMES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError(`Tipe file tidak diizinkan: ${file.mimetype}. Hanya JPG, PNG, WEBP, HEIC.`, 400));
    }
  },
});

module.exports = upload;
