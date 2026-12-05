// Penyimpanan file di Cloudflare R2 (ADR-101, INT-013; keputusan owner 2026-11-29).
//
// - Foto dikecilkan & dikompres sebelum disimpan (JPG), arah foto diluruskan, metadata
//   (termasuk lokasi GPS) dibuang. Foto HEIC dari iPhone diubah ke JPG.
// - PDF disimpan apa adanya (dicek benar-benar PDF).
// - Bucket privat. Database menyimpan referensi "r2://<key>" di kolom URL dan <key> di kolom
//   PublicId. Saat dikirim ke pengguna, referensi diganti link bertanda tangan yang kedaluwarsa
//   (lihat signFileRefs + middleware fileUrl).
const crypto      = require("crypto");
const sharp       = require("sharp");
const heicConvert = require("heic-convert");
const { PutObjectCommand, DeleteObjectCommand } = require("@aws-sdk/client-s3");
const { StatusCodes } = require("http-status-codes");
const AppError  = require("../errors/AppError");
const r2        = require("../../config/r2");
const { wibParts } = require("../../utils/date");
const logger    = require("../../utils/logger");

const REF_PREFIX = "r2://";
// [<awalan lingkungan>/]<folder>/<tahun>/<bulan>/<uuid>.<jpg|pdf> — hanya kunci buatan sistem ini
// yang dikenali. Awalan = R2_KEY_PREFIX (laptop uji: "uji/", server: tanpa awalan).
const KEY_RE = /^(?:[a-z0-9-]+\/)?[a-z0-9-]+\/\d{4}\/\d{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:jpg|pdf)$/;

const IMAGE_MIMES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const PDF_MIME    = "application/pdf";
const JPEG_QUALITY = 82;
// Link disejajarkan ke jendela 15 menit agar URL sama selama jendela itu (cache browser jalan);
// masa berlaku = TTL + 15 menit sehingga tiap link berlaku minimal sepanjang TTL.
const SIGN_WINDOW_SECONDS = 15 * 60;
const MAX_EXPIRES_SECONDS = 604800;

const invalidFile   = () => new AppError("File tidak valid atau formatnya tidak didukung", StatusCodes.BAD_REQUEST);
const notConfigured = () => new AppError("Penyimpanan file belum diatur. Hubungi admin.", StatusCodes.SERVICE_UNAVAILABLE);

const toKey = (keyOrRef) =>
  typeof keyOrRef === "string" && keyOrRef.startsWith(REF_PREFIX) ? keyOrRef.slice(REF_PREFIX.length) : keyOrRef;

const isR2Key = (keyOrRef) => KEY_RE.test(toKey(keyOrRef) ?? "");

// ── Olah file ─────────────────────────────────────────────────────────────────

// Kontainer ISO-BMFF (HEIC/HEIF/AVIF): "ftyp" di byte 4–8
const isIsoBmff = (buffer) => buffer.length > 12 && buffer.toString("ascii", 4, 8) === "ftyp";

const compressImage = (input, maxSize) =>
  sharp(input)
    .rotate()
    .resize(maxSize, maxSize, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
    .toBuffer();

const processImage = async (buffer, maxSize) => {
  try {
    return await compressImage(buffer, maxSize);
  } catch {
    // sharp tidak bisa membaca HEIC (HEVC) → ubah ke JPG dulu
    if (!isIsoBmff(buffer)) throw invalidFile();
    try {
      const jpg = await heicConvert({ buffer, format: "JPEG", quality: 0.92 });
      return await compressImage(Buffer.from(jpg), maxSize);
    } catch {
      throw invalidFile();
    }
  }
};

const prepareFile = async ({ buffer, mimetype, maxSize, allowPdf }) => {
  if (mimetype === PDF_MIME) {
    if (!allowPdf || buffer.subarray(0, 5).toString("ascii") !== "%PDF-") throw invalidFile();
    return { body: buffer, ext: "pdf", contentType: PDF_MIME };
  }
  if (!IMAGE_MIMES.includes(mimetype)) throw invalidFile();
  return { body: await processImage(buffer, maxSize), ext: "jpg", contentType: "image/jpeg" };
};

// ── Upload / hapus ────────────────────────────────────────────────────────────

/**
 * Simpan file ke R2. Mengembalikan { key, ref, size, contentType }.
 * Gagal → AppError (400 file tidak valid, 503 R2 belum diatur, 502 R2 gagal) dan tidak ada yang tersimpan.
 */
const upload = async ({ folder, buffer, mimetype, maxSize = 1600, allowPdf = false }) => {
  const s = r2.settings();
  if (!s.isConfigured) throw notConfigured();
  if (s.keyPrefix === null) {
    // Awalan salah ketik → tolak, jangan sampai file uji masuk ke folder file asli
    logger.error("R2_KEY_PREFIX tidak valid (hanya huruf kecil, angka, strip)");
    throw notConfigured();
  }

  const { body, ext, contentType } = await prepareFile({ buffer, mimetype, maxSize, allowPdf });
  const { year, month } = wibParts();
  const key = `${s.keyPrefix}${folder}/${year}/${String(month).padStart(2, "0")}/${crypto.randomUUID()}.${ext}`;

  try {
    await r2.client().send(new PutObjectCommand({
      Bucket:       s.bucket,
      Key:          key,
      Body:         body,
      ContentType:  contentType,
      CacheControl: "private, max-age=3600",
    }));
  } catch (err) {
    logger.error("Upload file ke R2 gagal", { message: err.message, key });
    throw new AppError("Gagal menyimpan file, silakan coba lagi", StatusCodes.BAD_GATEWAY);
  }
  return { key, ref: REF_PREFIX + key, size: body.length, contentType };
};

/**
 * Hapus file dari R2. Melempar error bila gagal (pemanggil yang menentukan apakah
 * data di database tetap dihapus — INT-014). Nilai yang bukan key R2 diabaikan.
 */
const remove = async (keyOrRef) => {
  if (!keyOrRef) return;
  const key = toKey(keyOrRef);
  if (!KEY_RE.test(key)) {
    logger.warn("Hapus file dilewati: bukan file R2", { key });
    return;
  }
  const s = r2.settings();
  if (!s.isConfigured) throw notConfigured();
  await r2.client().send(new DeleteObjectCommand({ Bucket: s.bucket, Key: key }));
};

// ── Link bertanda tangan (AWS Signature V4, query string) ─────────────────────

const rfc3986 = (str) =>
  encodeURIComponent(str).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const hmac   = (key, data) => crypto.createHmac("sha256", key).update(data).digest();
const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");

// responseParams: penimpa header respons GetObject yang ikut ditandatangani,
// mis. { "response-content-disposition": "attachment; filename=\"a.pdf\"" } (link unduhan)
const presignGet = ({ host, bucket, key, accessKeyId, secretAccessKey, expiresIn, date, responseParams = {} }) => {
  const amzDate = date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const day     = amzDate.slice(0, 8);
  const scope   = `${day}/auto/s3/aws4_request`;
  const path    = `/${rfc3986(bucket)}/${key.split("/").map(rfc3986).join("/")}`;
  const params  = {
    "X-Amz-Algorithm":      "AWS4-HMAC-SHA256",
    "X-Amz-Content-Sha256": "UNSIGNED-PAYLOAD",
    "X-Amz-Credential":     `${accessKeyId}/${scope}`,
    "X-Amz-Date":           amzDate,
    "X-Amz-Expires":        String(expiresIn),
    "X-Amz-SignedHeaders":  "host",
    "x-id":                 "GetObject",
    ...responseParams,
  };
  const query = Object.keys(params).sort().map((k) => `${rfc3986(k)}=${rfc3986(params[k])}`).join("&");
  const canonicalRequest = ["GET", path, query, `host:${host}\n`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const stringToSign     = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonicalRequest)].join("\n");
  const signingKey = ["auto", "s3", "aws4_request"].reduce((k, part) => hmac(k, part), hmac(`AWS4${secretAccessKey}`, day));
  const signature  = crypto.createHmac("sha256", signingKey).update(stringToSign).digest("hex");
  return `https://${host}${path}?${query}&X-Amz-Signature=${signature}`;
};

/**
 * Link sementara untuk referensi "r2://<key>". Nilai lain (mis. URL biasa) dikembalikan
 * apa adanya. R2 belum diatur → null (file tidak bisa ditampilkan).
 */
const signedUrl = (ref, now = Date.now()) => {
  if (typeof ref !== "string" || !ref.startsWith(REF_PREFIX)) return ref;
  const key = toKey(ref);
  if (!KEY_RE.test(key)) return null;
  const s = r2.settings();
  if (!s.isConfigured) return null;
  const windowStart = Math.floor(now / 1000 / SIGN_WINDOW_SECONDS) * SIGN_WINDOW_SECONDS;
  return presignGet({
    host:            s.host,
    bucket:          s.bucket,
    key,
    accessKeyId:     s.accessKeyId,
    secretAccessKey: s.secretAccessKey,
    expiresIn:       Math.min(s.urlTtlSeconds + SIGN_WINDOW_SECONDS, MAX_EXPIRES_SECONDS),
    date:            new Date(windowStart * 1000),
  });
};

/** Nama file aman untuk header: huruf/angka/titik/strip/garis bawah saja (spasi → _) */
const safeFileName = (name) =>
  String(name ?? "")
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, "_").replace(/[^A-Za-z0-9._-]/g, "").replace(/_+/g, "_")
    .slice(0, 120) || "file";

/**
 * Link UNDUHAN sementara: R2 mengirim file dengan Content-Disposition "attachment" sehingga
 * browser langsung menyimpannya dengan nama yang ditentukan — tanpa fetch dari halaman
 * (bucket tidak mengizinkan CORS) dan tanpa jendela baru. Ekstensi mengikuti file aslinya.
 * Referensi bukan R2 / R2 belum diatur → null.
 */
const signedDownloadUrl = (ref, fileName, now = Date.now()) => {
  if (typeof ref !== "string" || !ref.startsWith(REF_PREFIX)) return null;
  const key = toKey(ref);
  if (!KEY_RE.test(key)) return null;
  const s = r2.settings();
  if (!s.isConfigured) return null;
  const ext  = key.slice(key.lastIndexOf("."));
  const base = safeFileName(fileName).replace(/\.(pdf|jpg|jpeg)$/i, "");
  return presignGet({
    host:            s.host,
    bucket:          s.bucket,
    key,
    accessKeyId:     s.accessKeyId,
    secretAccessKey: s.secretAccessKey,
    // Link unduhan dipakai seketika → masa berlaku pendek (5 menit)
    expiresIn:       300,
    date:            new Date(Math.floor(now / 1000) * 1000),
    responseParams:  { "response-content-disposition": `attachment; filename="${base}${ext}"` },
  });
};

// ── Ganti referensi di respons API ────────────────────────────────────────────

const URL_FIELD_RE = /url$/i;
const isPlainObject = (v) => {
  if (v === null || typeof v !== "object") return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
};

/**
 * Salinan payload dengan setiap field berakhiran "url" yang berisi "r2://…" diganti link
 * sementara. Objek yang tidak berubah tidak disalin; objek asli tidak diubah.
 */
const signFileRefs = (payload, now = Date.now()) => {
  const seen = new WeakSet();
  const walk = (value) => {
    if (Array.isArray(value)) {
      if (seen.has(value)) return value;
      seen.add(value);
      let out = value;
      value.forEach((item, i) => {
        const next = walk(item);
        if (next !== item) {
          if (out === value) out = [...value];
          out[i] = next;
        }
      });
      return out;
    }
    if (isPlainObject(value)) {
      if (seen.has(value)) return value;
      seen.add(value);
      let out = value;
      for (const [k, item] of Object.entries(value)) {
        const next = typeof item === "string"
          ? (URL_FIELD_RE.test(k) && item.startsWith(REF_PREFIX) ? signedUrl(item, now) : item)
          : walk(item);
        if (next !== item) {
          if (out === value) out = { ...value };
          out[k] = next;
        }
      }
      return out;
    }
    return value;
  };
  return walk(payload);
};

// ── Multer storage engine ─────────────────────────────────────────────────────

/**
 * Storage multer: file → olah → R2. Hasil di req.file sama seperti sebelumnya:
 *   path = "r2://<key>" (disimpan di kolom URL), filename = <key> (kolom PublicId).
 */
const multerStorage = ({ folder, maxSize, allowPdf = false }) => ({
  _handleFile(_req, file, cb) {
    const chunks = [];
    file.stream.on("data", (chunk) => chunks.push(chunk));
    file.stream.on("error", cb);
    file.stream.on("end", () => {
      // Melebihi batas ukuran → multer membatalkan request; jangan simpan potongan file
      if (file.stream.truncated) return cb(null, {});
      upload({ folder, buffer: Buffer.concat(chunks), mimetype: file.mimetype, maxSize, allowPdf })
        .then(({ key, ref, size, contentType }) => cb(null, { path: ref, filename: key, size, mimetype: contentType }))
        .catch(cb);
    });
  },
  _removeFile(_req, file, cb) {
    remove(file.filename).then(() => cb(null), () => cb(null));
  },
});

module.exports = {
  REF_PREFIX, IMAGE_MIMES, PDF_MIME,
  isR2Key, upload, remove, signedUrl, signedDownloadUrl, signFileRefs, multerStorage,
  // untuk tes
  presignGet, prepareFile, safeFileName,
};
