// Cloudflare R2 — tempat penyimpanan semua file (ADR-101, keputusan owner 2026-11-29).
// Bucket privat: file hanya bisa dibuka lewat link bertanda tangan yang dibuat backend.
// Kunci dibaca dari .env saat dipakai, bukan saat start, supaya server tetap jalan walau R2
// belum diatur (upload akan ditolak dengan pesan jelas).
const { S3Client } = require("@aws-sdk/client-s3");

const DEFAULT_URL_TTL_SECONDS = 3600;

// Awalan folder untuk lingkungan ini (keputusan owner 2026-12-03): laptop uji "uji/", server kosong,
// agar file uji tidak tercampur file asli di bucket yang sama. Nilai tidak valid → null.
const normalizeKeyPrefix = (value) => {
  const v = (value ?? "").trim().replace(/^\/+|\/+$/g, "");
  if (!v) return "";
  return /^[a-z0-9-]+$/.test(v) ? `${v}/` : null;
};

const settings = () => {
  const accountId       = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId     = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket          = process.env.R2_BUCKET?.trim();
  const ttl             = Number(process.env.R2_URL_TTL_SECONDS);
  return {
    accountId, accessKeyId, secretAccessKey, bucket,
    host:          accountId ? `${accountId}.r2.cloudflarestorage.com` : null,
    urlTtlSeconds: Number.isInteger(ttl) && ttl >= 60 && ttl <= 604800 ? ttl : DEFAULT_URL_TTL_SECONDS,
    keyPrefix:     normalizeKeyPrefix(process.env.R2_KEY_PREFIX),
    isConfigured:  Boolean(accountId && accessKeyId && secretAccessKey && bucket),
  };
};

let cachedClient = null;
let cachedFor    = null;

const client = () => {
  const s = settings();
  const fingerprint = `${s.accountId}|${s.accessKeyId}|${s.secretAccessKey}`;
  if (!cachedClient || cachedFor !== fingerprint) {
    cachedClient = new S3Client({
      region:         "auto",
      endpoint:       `https://${s.host}`,
      forcePathStyle: true,
      credentials:    { accessKeyId: s.accessKeyId, secretAccessKey: s.secretAccessKey },
      // Checksum tambahan SDK baru tidak diperlukan R2 — kirim hanya bila wajib
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
    cachedFor = fingerprint;
  }
  return cachedClient;
};

module.exports = { settings, client, normalizeKeyPrefix, DEFAULT_URL_TTL_SECONDS };
