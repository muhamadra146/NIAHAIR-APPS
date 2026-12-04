// Bantuan backup & pemulihan database (ADR-102; keputusan owner 2026-12-03, rencana production no. 6):
// backup harian 03.00 WIB → dikunci password → bucket R2 khusus backup → gagal: email ke Super Admin.
// Retensi (keputusan owner 2026-12-04) lewat aturan lifecycle bucket per folder:
//   harian/  → dihapus setelah 30 hari
//   bulanan/ → dihapus setelah 365 hari (backup pertama yang berhasil tiap bulan disalin ke sini)
// Dipakai scripts/backup-database.js & restore-database.js.
const fs   = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { S3Client, ListObjectsV2Command } = require("@aws-sdk/client-s3");
const { normalizeKeyPrefix } = require("../../config/r2");
const { WIB_OFFSET_MS } = require("../../utils/date");
const { MIN_PASSWORD_LENGTH } = require("./backupCrypto");
const { sendMail } = require("./mailer");

const REQUIRED_ENV = [
  "DATABASE_URL", "R2_ACCOUNT_ID", "BACKUP_R2_BUCKET",
  "BACKUP_R2_ACCESS_KEY_ID", "BACKUP_R2_SECRET_ACCESS_KEY", "BACKUP_ENCRYPTION_PASSWORD",
];
const BACKUP_EXT = ".dump.enc";

// ── Pengaturan ────────────────────────────────────────────────────────────────

/** Pengaturan backup dari .env. Kurang/salah → Error yang menyebut NAMA variabel, tidak pernah isinya. */
const backupConfig = (env = process.env) => {
  const val = (k) => (env[k] ?? "").trim();
  const missing = REQUIRED_ENV.filter((k) => !val(k));
  if (missing.length) throw new Error(`Pengaturan backup belum lengkap di .env: ${missing.join(", ")}`);
  if (env.BACKUP_ENCRYPTION_PASSWORD.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`BACKUP_ENCRYPTION_PASSWORD minimal ${MIN_PASSWORD_LENGTH} karakter`);
  }
  const prefix = normalizeKeyPrefix(env.R2_KEY_PREFIX);
  if (prefix === null) throw new Error("R2_KEY_PREFIX tidak valid (hanya huruf kecil, angka, strip)");
  return {
    databaseUrl:     val("DATABASE_URL"),
    accountId:       val("R2_ACCOUNT_ID"),
    bucket:          val("BACKUP_R2_BUCKET"),
    accessKeyId:     val("BACKUP_R2_ACCESS_KEY_ID"),
    secretAccessKey: val("BACKUP_R2_SECRET_ACCESS_KEY"),
    password:        env.BACKUP_ENCRYPTION_PASSWORD,
    prefix,
    alertEmail:      val("BACKUP_ALERT_EMAIL") || null,
  };
};

const backupClient = (cfg) => new S3Client({
  region:         "auto",
  endpoint:       `https://${cfg.accountId}.r2.cloudflarestorage.com`,
  forcePathStyle: true,
  credentials:    { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

// ── Koneksi PostgreSQL ────────────────────────────────────────────────────────

// Parameter khusus Prisma yang tidak dikenal pg_dump / pg_restore / psql
const PRISMA_ONLY_PARAMS = [
  "schema", "connection_limit", "pool_timeout", "pgbouncer", "socket_timeout", "statement_cache_size", "sslaccept",
];

/**
 * DATABASE_URL (gaya Prisma) → URL untuk alat PostgreSQL TANPA password.
 * Password dikirim lewat PGPASSWORD agar tidak terlihat di daftar proses server.
 */
const pgConnection = (databaseUrl) => {
  const u = new URL(databaseUrl);
  if (!/^postgres(?:ql)?:$/.test(u.protocol)) throw new Error("DATABASE_URL bukan alamat PostgreSQL");
  const password = decodeURIComponent(u.password);
  u.password = "";
  PRISMA_ONLY_PARAMS.forEach((p) => u.searchParams.delete(p));
  const database = decodeURIComponent(u.pathname.replace(/^\//, ""));
  if (!database) throw new Error("DATABASE_URL tidak menyebut nama database");
  return { uri: u.toString(), password, database };
};

/** URL yang sama untuk database lain (mis. database uji pemulihan). */
const withDatabase = (uri, database) => {
  const u = new URL(uri);
  u.pathname = `/${encodeURIComponent(database)}`;
  return u.toString();
};

/**
 * Lokasi program PostgreSQL (pg_dump, pg_restore, psql): PG_BIN_DIR bila diisi; di Windows dicari di
 * "C:\Program Files\PostgreSQL\<versi>\bin" (versi terbaru); selain itu dari PATH (server Linux).
 */
const pgToolPath = (name, { env = process.env, platform = process.platform, exists = fs.existsSync, readdir = fs.readdirSync } = {}) => {
  const exe = platform === "win32" ? `${name}.exe` : name;
  const dir = (env.PG_BIN_DIR ?? "").trim();
  if (dir) return path.join(dir, exe);
  if (platform === "win32") {
    const base = "C:\\Program Files\\PostgreSQL";
    const versions = exists(base) ? readdir(base).filter((v) => /^\d+$/.test(v)).sort((a, b) => b - a) : [];
    for (const v of versions) {
      const candidate = path.win32.join(base, v, "bin", exe);
      if (exists(candidate)) return candidate;
    }
  }
  return exe;
};

/** Jalankan program PostgreSQL. Gagal → Error berisi potongan akhir pesan program (tanpa password). */
const runPgTool = (name, args, { password, env = process.env } = {}) => new Promise((resolve, reject) => {
  const child = spawn(pgToolPath(name, { env }), args, {
    env:   { ...env, PGPASSWORD: password ?? "" },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (d) => { stdout += d; });
  child.stderr.on("data", (d) => { stderr += d; });
  child.on("error", (err) => reject(err.code === "ENOENT"
    ? new Error(`${name} tidak ditemukan. Pasang PostgreSQL client atau isi PG_BIN_DIR di .env`)
    : err));
  child.on("close", (code) => (code === 0
    ? resolve({ stdout, stderr })
    : reject(new Error(`${name} gagal (kode ${code}): ${stderr.trim().split(/\r?\n/).slice(-5).join(" | ")}`))));
});

// ── Nama & daftar file backup di R2 ───────────────────────────────────────────

const KINDS = ["harian", "bulanan"];
// <harian|bulanan>/[<awalan lingkungan>/]<tahun>/<bulan>/<file>.dump.enc
const KEY_RE = /^(harian|bulanan)\/(?:([a-z0-9-]+)\/)?(\d{4})\/(\d{2})\/[^/]+\.dump\.enc$/;

const wibIso = (date) => new Date(date.getTime() + WIB_OFFSET_MS).toISOString();

/**
 * <harian|bulanan>/[<awalan>]<tahun>/<bulan>/<database>-<YYYYMMDD>-<HHMMSS>-WIB.dump.enc (jam WIB).
 * Folder retensi di depan agar aturan lifecycle bucket cukup dua (harian/, bulanan/).
 */
const backupKey = (date, prefix, database, kind = "harian") => {
  if (!KINDS.includes(kind)) throw new Error(`Jenis backup tidak dikenal: ${kind}`);
  const iso = wibIso(date);
  const ymd = iso.slice(0, 10).replace(/-/g, "");
  const hms = iso.slice(11, 19).replace(/:/g, "");
  const db  = database.replace(/[^A-Za-z0-9_-]/g, "_");
  return `${kind}/${prefix}${iso.slice(0, 4)}/${iso.slice(5, 7)}/${db}-${ymd}-${hms}-WIB${BACKUP_EXT}`;
};

/** Folder backup bulanan untuk bulan (WIB) dari `date` — dipakai untuk cek "sudah ada salinan bulan ini?" */
const monthlyFolder = (date, prefix) => {
  const iso = wibIso(date);
  return `bulanan/${prefix}${iso.slice(0, 4)}/${iso.slice(5, 7)}/`;
};

/** Kunci milik lingkungan ini? Server (tanpa awalan) tidak boleh ikut membaca backup laptop (uji/). */
const parseBackupKey = (key, prefix) => {
  const m = KEY_RE.exec(key);
  if (!m) return null;
  if ((m[2] ? `${m[2]}/` : "") !== prefix) return null;
  return { kind: m[1] };
};

/** Semua backup (harian & bulanan) milik lingkungan ini, terbaru dulu. */
const listBackups = async (client, cfg) => {
  const out = [];
  for (const kind of KINDS) {
    let token;
    do {
      const r = await client.send(new ListObjectsV2Command({
        Bucket: cfg.bucket, Prefix: `${kind}/${cfg.prefix}`, ContinuationToken: token,
      }));
      for (const o of r.Contents ?? []) {
        const parsed = parseBackupKey(o.Key, cfg.prefix);
        if (parsed) out.push({ key: o.Key, kind: parsed.kind, size: o.Size, lastModified: new Date(o.LastModified) });
      }
      token = r.IsTruncated ? r.NextContinuationToken : undefined;
    } while (token);
  }
  return out.sort((a, b) => b.lastModified - a.lastModified);
};

// ── Tampilan & pemberitahuan ──────────────────────────────────────────────────

const formatWib = (date) => {
  const iso = new Date(date.getTime() + WIB_OFFSET_MS).toISOString();
  return `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)} ${iso.slice(11, 16)} WIB`;
};

const formatSize = (bytes) => `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Email pemberitahuan ke Super Admin (BACKUP_ALERT_EMAIL). Tidak dikirim bila email/SMTP belum diatur. */
const sendBackupAlert = async ({ to, subject, lines }, env = process.env) => {
  if (!to) return { sent: false, reason: "BACKUP_ALERT_EMAIL kosong" };
  if (!env.SMTP_HOST) return { sent: false, reason: "SMTP belum diatur" };
  await sendMail({ to, subject, html: `<p>${lines.map(escapeHtml).join("<br>")}</p>`, text: lines.join("\n") });
  return { sent: true };
};

module.exports = {
  backupConfig, backupClient, pgConnection, withDatabase, pgToolPath, runPgTool,
  backupKey, monthlyFolder, parseBackupKey, listBackups, formatWib, formatSize, sendBackupAlert, BACKUP_EXT,
};
