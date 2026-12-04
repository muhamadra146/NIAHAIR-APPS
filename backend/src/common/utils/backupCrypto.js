// Pengunci file backup database (ADR-102; keputusan owner 2026-12-03: backup dikunci password).
//
// AES-256-GCM; kunci diturunkan dari BACKUP_ENCRYPTION_PASSWORD dengan scrypt + salt acak per file.
// Format file: "NHBAK1" | salt (16) | iv (12) | data terkunci | auth tag (16)
// Auth tag membuat file yang rusak/diubah, atau password yang salah, selalu ketahuan saat dibuka.
const crypto = require("crypto");
const fs     = require("fs");
const { Readable } = require("stream");
const { pipeline, finished } = require("stream/promises");

const MAGIC      = Buffer.from("NHBAK1", "ascii");
const SALT_LEN   = 16;
const IV_LEN     = 12;
const TAG_LEN    = 16;
const HEADER_LEN = MAGIC.length + SALT_LEN + IV_LEN;
const MIN_PASSWORD_LENGTH = 24;
const SCRYPT_OPTIONS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const deriveKey = (password, salt) => crypto.scryptSync(password, salt, 32, SCRYPT_OPTIONS);

const assertPassword = (password) => {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password backup minimal ${MIN_PASSWORD_LENGTH} karakter (BACKUP_ENCRYPTION_PASSWORD)`);
  }
};

/** Kunci file `src` menjadi `dest`. */
const encryptFile = async (src, dest, password) => {
  assertPassword(password);
  const salt   = crypto.randomBytes(SALT_LEN);
  const iv     = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv("aes-256-gcm", deriveKey(password, salt), iv);
  const out    = fs.createWriteStream(dest);
  out.write(Buffer.concat([MAGIC, salt, iv]));
  await pipeline(fs.createReadStream(src), cipher, out, { end: false });
  out.end(cipher.getAuthTag());
  await finished(out);
};

/**
 * Buka file terkunci `src` menjadi `dest`. Password salah / file rusak → error, `dest` dihapus.
 */
const decryptFile = async (src, dest, password) => {
  const { size } = await fs.promises.stat(src);
  if (size < HEADER_LEN + TAG_LEN) throw new Error("Bukan file backup NIAHAIR (terlalu kecil)");

  const fh = await fs.promises.open(src, "r");
  const header = Buffer.alloc(HEADER_LEN);
  const tag    = Buffer.alloc(TAG_LEN);
  try {
    await fh.read(header, 0, HEADER_LEN, 0);
    await fh.read(tag, 0, TAG_LEN, size - TAG_LEN);
  } finally {
    await fh.close();
  }
  if (!header.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("Bukan file backup NIAHAIR");

  const salt = header.subarray(MAGIC.length, MAGIC.length + SALT_LEN);
  const iv   = header.subarray(MAGIC.length + SALT_LEN);
  const decipher = crypto.createDecipheriv("aes-256-gcm", deriveKey(password ?? "", salt), iv);
  decipher.setAuthTag(tag);

  const dataEnd = size - TAG_LEN - 1;
  const input   = dataEnd >= HEADER_LEN
    ? fs.createReadStream(src, { start: HEADER_LEN, end: dataEnd })
    : Readable.from([]);
  try {
    await pipeline(input, decipher, fs.createWriteStream(dest));
  } catch (err) {
    await fs.promises.rm(dest, { force: true });
    if (/authenticate/i.test(err.message)) throw new Error("Password backup salah, atau file backup rusak");
    throw err;
  }
};

module.exports = { encryptFile, decryptFile, MIN_PASSWORD_LENGTH };
