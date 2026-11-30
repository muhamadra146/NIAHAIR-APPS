const multer = require("multer");
const { multerStorage } = require("../common/utils/fileStorage");

// Bukti transfer DP → R2 privat (ADR-101), dikecilkan maks. 1200 px
const uploadDeposit = multer({
  storage: multerStorage({ folder: "deposits", maxSize: 1200 }),
  limits:  { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

module.exports = uploadDeposit;
