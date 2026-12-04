/**
 * backup-database.js — backup database harian (ADR-102; keputusan owner 2026-12-03, rencana production no. 6)
 *
 * 1. pg_dump (format custom, sudah terkompresi) ke folder sementara
 * 2. dikunci password BACKUP_ENCRYPTION_PASSWORD (AES-256-GCM)
 * 3. diunggah ke bucket R2 khusus backup (BACKUP_R2_BUCKET) folder harian/, lalu dicek ukurannya
 * 4. backup pertama yang berhasil di suatu bulan (WIB) juga disalin ke folder bulanan/
 *    (keputusan owner 2026-12-04). Penghapusan otomatis oleh aturan bucket (lifecycle), bukan oleh
 *    skrip ini: harian/ setelah 30 hari, bulanan/ setelah 365 hari.
 * 5. gagal di langkah mana pun → email ke BACKUP_ALERT_EMAIL (Super Admin), kode keluar 1
 *
 * Server: dijalankan cron setiap hari 03.00 WIB. Laptop uji: manual; file masuk awalan R2_KEY_PREFIX (uji/).
 *
 * Pakai:  pnpm backup:db      (atau: node scripts/backup-database.js)
 */

"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });

const fs = require("fs");
const os = require("os");
const { PutObjectCommand, HeadObjectCommand, CopyObjectCommand, ListObjectsV2Command } = require("@aws-sdk/client-s3");
const { encryptFile } = require("../src/common/utils/backupCrypto");
const {
  backupConfig, backupClient, pgConnection, runPgTool, backupKey, monthlyFolder, listBackups,
  formatWib, formatSize, sendBackupAlert,
} = require("../src/common/utils/dbBackup");

// Salinan bulanan: hanya bila bulan ini (WIB) belum punya. Salin di sisi R2, tanpa unggah ulang.
async function ensureMonthlyCopy(client, cfg, dailyKey, startedAt, database) {
  const existing = await client.send(new ListObjectsV2Command({
    Bucket: cfg.bucket, Prefix: monthlyFolder(startedAt, cfg.prefix), MaxKeys: 1,
  }));
  if (existing.KeyCount) return null;
  const monthlyKey = backupKey(startedAt, cfg.prefix, database, "bulanan");
  await client.send(new CopyObjectCommand({
    Bucket: cfg.bucket, Key: monthlyKey, CopySource: `${cfg.bucket}/${dailyKey}`,
  }));
  return monthlyKey;
}

async function main() {
  const startedAt = new Date();
  const cfg  = backupConfig();
  const conn = pgConnection(cfg.databaseUrl);
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "niahair-backup-"));
  const dumpFile = path.join(tmpDir, "database.dump");
  const encFile  = `${dumpFile}.enc`;
  const client = backupClient(cfg);

  try {
    console.log(`[backup] mulai ${formatWib(startedAt)} — database ${conn.database}`);
    await runPgTool("pg_dump", [
      "--format=custom", "--no-owner", "--no-privileges",
      `--file=${dumpFile}`, `--dbname=${conn.uri}`,
    ], { password: conn.password });

    await encryptFile(dumpFile, encFile, cfg.password);
    const { size } = await fs.promises.stat(encFile);

    const key = backupKey(startedAt, cfg.prefix, conn.database);
    await client.send(new PutObjectCommand({
      Bucket: cfg.bucket, Key: key, Body: fs.createReadStream(encFile),
      ContentLength: size, ContentType: "application/octet-stream",
    }));
    const head = await client.send(new HeadObjectCommand({ Bucket: cfg.bucket, Key: key }));
    if (head.ContentLength !== size) {
      throw new Error(`Ukuran file di R2 (${head.ContentLength}) tidak sama dengan file backup (${size})`);
    }

    const seconds = ((Date.now() - startedAt.getTime()) / 1000).toFixed(1);
    console.log(`[backup] BERHASIL: ${key} (${formatSize(size)}, ${seconds} detik)`);

    let monthlyKey;
    try {
      monthlyKey = await ensureMonthlyCopy(client, cfg, key, startedAt, conn.database);
    } catch (err) {
      throw new Error(`Backup harian tersimpan (${key}), tetapi salinan bulanan gagal: ${err.message}`);
    }
    console.log(monthlyKey
      ? `[backup] salinan bulanan dibuat: ${monthlyKey}`
      : "[backup] salinan bulanan bulan ini sudah ada");
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
    client.destroy();
  }
}

// Gagal → beri tahu Super Admin, sertakan backup terakhir yang berhasil (bila bisa dibaca)
async function reportFailure(err) {
  console.error(`[backup] GAGAL: ${err.message}`);
  const lines = [
    "Backup database NIAHAIR ERP GAGAL.",
    `Waktu: ${formatWib(new Date())}`,
    `Server: ${os.hostname()}`,
    `Penyebab: ${err.message}`,
  ];
  let to = (process.env.BACKUP_ALERT_EMAIL ?? "").trim() || null;
  try {
    const cfg = backupConfig();
    to = cfg.alertEmail;
    const client = backupClient(cfg);
    const [last] = await listBackups(client, cfg);
    lines.push(last
      ? `Backup terakhir yang berhasil: ${formatWib(last.lastModified)} (${last.key})`
      : "Belum ada backup yang berhasil tersimpan.");
    client.destroy();
  } catch {
    lines.push("Backup terakhir yang berhasil: tidak dapat dicek.");
  }
  lines.push("Mohon segera diperiksa (panduan: docs/03_ARCHITECTURE_DECISIONS.md, ADR-102).");

  try {
    const res = await sendBackupAlert({ to, subject: "[NIAHAIR] Backup database GAGAL", lines });
    console.error(res.sent ? `[backup] email pemberitahuan terkirim ke Super Admin` : `[backup] email pemberitahuan TIDAK dikirim: ${res.reason}`);
  } catch (mailErr) {
    console.error(`[backup] email pemberitahuan juga gagal: ${mailErr.message}`);
  }
}

main()
  .catch(async (err) => {
    await reportFailure(err);
    process.exitCode = 1;
  });
