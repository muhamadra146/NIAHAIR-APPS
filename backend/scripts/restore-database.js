/**
 * restore-database.js — pulihkan database dari backup R2 (ADR-102; keputusan owner 2026-12-03, no. 6)
 *
 * Pakai:
 *   pnpm restore:db --daftar
 *       Daftar backup harian (30 hari) & bulanan (12 bulan) yang tersedia, terbaru dulu.
 *       Backup lama dipilih dengan --kunci <key> (mis. untuk data yang terhapus berminggu-minggu lalu).
 *   pnpm restore:db --uji
 *       Uji pemulihan (server: sebulan sekali lewat cron). Backup terbaru dipulihkan ke database
 *       sementara "<database>_uji_pulih", isinya dicek, lalu database sementara dihapus.
 *       Database utama tidak disentuh. Gagal → email ke Super Admin.
 *   pnpm restore:db --ke <nama_database> [--kunci <key backup>]
 *       Pulihkan ke database BARU (dibuat oleh skrip; ditolak bila sudah ada).
 *   pnpm restore:db --ke <database utama> --timpa-database-utama [--kunci <key backup>]
 *       Timpa database utama (mis. server pengganti). Hentikan backend dulu. Semua dalam satu
 *       transaksi: kalau gagal, database utama tidak berubah.
 */

"use strict";

const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env"), quiet: true });

const fs = require("fs");
const os = require("os");
const { pipeline } = require("stream/promises");
const { GetObjectCommand } = require("@aws-sdk/client-s3");
const { decryptFile } = require("../src/common/utils/backupCrypto");
const {
  backupConfig, backupClient, pgConnection, withDatabase, runPgTool, listBackups,
  formatWib, formatSize, sendBackupAlert,
} = require("../src/common/utils/dbBackup");

const DB_NAME_RE = /^[a-z0-9_]+$/;

const argValue = (args, flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};

// Perintah SQL lewat psql ke database "postgres" (untuk buat/hapus/cek database lain)
const psql = async (conn, sql, database = "postgres") => {
  const { stdout } = await runPgTool("psql", [
    `--dbname=${withDatabase(conn.uri, database)}`, "-v", "ON_ERROR_STOP=1", "-tA", "-c", sql,
  ], { password: conn.password });
  return stdout.trim();
};

const databaseExists = async (conn, name) => (await psql(conn, `SELECT 1 FROM pg_database WHERE datname = '${name}'`)) === "1";

const countOf = async (conn, database, sql) => Number(await psql(conn, sql, database));

const TABLES_SQL     = "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'";
const MIGRATIONS_SQL = "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL";
const USERS_SQL      = "SELECT count(*) FROM users";

async function downloadAndDecrypt(client, cfg, key, tmpDir) {
  const encFile  = path.join(tmpDir, "backup.dump.enc");
  const dumpFile = path.join(tmpDir, "backup.dump");
  const res = await client.send(new GetObjectCommand({ Bucket: cfg.bucket, Key: key }));
  await pipeline(res.Body, fs.createWriteStream(encFile));
  await decryptFile(encFile, dumpFile, cfg.password);
  return dumpFile;
}

async function pickBackup(client, cfg, args) {
  const wanted = argValue(args, "--kunci");
  const all = await listBackups(client, cfg);
  if (wanted) {
    const found = all.find((b) => b.key === wanted);
    if (!found) throw new Error(`Backup tidak ditemukan: ${wanted}`);
    return found;
  }
  if (!all.length) throw new Error(`Belum ada backup di bucket ${cfg.bucket} untuk lingkungan ini${cfg.prefix ? ` (${cfg.prefix})` : ""}`);
  return all[0];
}

async function restoreInto(conn, dumpFile, database, { overwrite = false } = {}) {
  await runPgTool("pg_restore", [
    "--no-owner", "--no-privileges", "--exit-on-error", "--single-transaction",
    ...(overwrite ? ["--clean", "--if-exists"] : []),
    `--dbname=${withDatabase(conn.uri, database)}`, dumpFile,
  ], { password: conn.password });
}

async function cmdList(client, cfg) {
  const all = await listBackups(client, cfg);
  if (!all.length) return console.log(`Belum ada backup untuk lingkungan ini${cfg.prefix ? ` (${cfg.prefix})` : ""}.`);
  all.forEach((b) => console.log(`${formatWib(b.lastModified)}  ${b.kind.padEnd(7)}  ${formatSize(b.size).padStart(9)}  ${b.key}`));
}

async function cmdTest(client, cfg, conn, args) {
  const testDb = `${conn.database}_uji_pulih`.toLowerCase();
  if (!DB_NAME_RE.test(testDb)) throw new Error(`Nama database uji tidak valid: ${testDb}`);
  const backup = await pickBackup(client, cfg, args);
  console.log(`[uji pulih] backup ${backup.key} (${formatWib(backup.lastModified)}, ${formatSize(backup.size)})`);

  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "niahair-pulih-"));
  try {
    const dumpFile = await downloadAndDecrypt(client, cfg, backup.key, tmpDir);
    await psql(conn, `DROP DATABASE IF EXISTS "${testDb}" WITH (FORCE)`);
    await psql(conn, `CREATE DATABASE "${testDb}"`);
    await restoreInto(conn, dumpFile, testDb);

    const restored = {
      tables:     await countOf(conn, testDb, TABLES_SQL),
      migrations: await countOf(conn, testDb, MIGRATIONS_SQL),
      users:      await countOf(conn, testDb, USERS_SQL),
    };
    const live = {
      tables:     await countOf(conn, conn.database, TABLES_SQL),
      migrations: await countOf(conn, conn.database, MIGRATIONS_SQL),
    };
    console.log(`[uji pulih] tabel ${restored.tables} (database utama ${live.tables}), migration ${restored.migrations} (utama ${live.migrations}), user ${restored.users}`);

    const problems = [];
    if (restored.tables === 0) problems.push("tidak ada tabel yang terpulihkan");
    if (restored.users === 0) problems.push("tabel users kosong");
    if (restored.migrations > live.migrations) problems.push("backup lebih baru dari database utama (aneh)");
    if (problems.length) throw new Error(`Hasil pemulihan tidak wajar: ${problems.join("; ")}`);
    if (restored.migrations < live.migrations) {
      console.log("[uji pulih] catatan: ada migration baru sesudah backup ini dibuat — wajar bila baru ada pembaruan aplikasi.");
    }
    console.log("[uji pulih] BERHASIL: backup bisa dibuka dan dipulihkan.");
  } finally {
    await psql(conn, `DROP DATABASE IF EXISTS "${testDb}" WITH (FORCE)`).catch((e) => console.error(`[uji pulih] gagal menghapus database sementara: ${e.message}`));
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  }
}

async function cmdRestore(client, cfg, conn, args) {
  const target = (argValue(args, "--ke") ?? "").trim();
  if (!DB_NAME_RE.test(target)) throw new Error("Nama database tujuan tidak valid (huruf kecil, angka, garis bawah)");
  const isMain = target === conn.database;
  if (isMain && !args.includes("--timpa-database-utama")) {
    throw new Error(`"${target}" adalah database utama. Tambahkan --timpa-database-utama bila memang ingin menimpanya (hentikan backend dulu).`);
  }
  if (!isMain && await databaseExists(conn, target)) {
    throw new Error(`Database "${target}" sudah ada. Pilih nama lain agar tidak menimpa data.`);
  }

  const backup = await pickBackup(client, cfg, args);
  console.log(`[pulih] backup ${backup.key} (${formatWib(backup.lastModified)}) → database "${target}"`);
  const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "niahair-pulih-"));
  try {
    const dumpFile = await downloadAndDecrypt(client, cfg, backup.key, tmpDir);
    if (!isMain) await psql(conn, `CREATE DATABASE "${target}"`);
    await restoreInto(conn, dumpFile, target, { overwrite: isMain });
    console.log(`[pulih] BERHASIL. Database "${target}" berisi data per ${formatWib(backup.lastModified)}.`);
  } finally {
    await fs.promises.rm(tmpDir, { recursive: true, force: true });
  }
}

async function main(args) {
  const cfg    = backupConfig();
  const conn   = pgConnection(cfg.databaseUrl);
  const client = backupClient(cfg);
  try {
    if (args.includes("--daftar")) return await cmdList(client, cfg);
    if (args.includes("--uji")) return await cmdTest(client, cfg, conn, args);
    if (args.includes("--ke")) return await cmdRestore(client, cfg, conn, args);
    console.log("Pilih salah satu: --daftar | --uji | --ke <nama_database> (lihat keterangan di atas file ini)");
    process.exitCode = 1;
  } finally {
    client.destroy();
  }
}

const args = process.argv.slice(2);
main(args).catch(async (err) => {
  console.error(`[pulih] GAGAL: ${err.message}`);
  process.exitCode = 1;
  // Uji pemulihan berjalan otomatis lewat cron → Super Admin perlu tahu bila gagal
  if (!args.includes("--uji")) return;
  try {
    const res = await sendBackupAlert({
      to: (process.env.BACKUP_ALERT_EMAIL ?? "").trim() || null,
      subject: "[NIAHAIR] Uji pemulihan backup GAGAL",
      lines: [
        "Uji pemulihan backup database NIAHAIR ERP GAGAL.",
        `Waktu: ${formatWib(new Date())}`,
        `Server: ${os.hostname()}`,
        `Penyebab: ${err.message}`,
        "Artinya backup mungkin tidak bisa dipakai bila server rusak. Mohon segera diperiksa (docs/03_ARCHITECTURE_DECISIONS.md, ADR-102).",
      ],
    });
    console.error(res.sent ? "[pulih] email pemberitahuan terkirim ke Super Admin" : `[pulih] email pemberitahuan TIDAK dikirim: ${res.reason}`);
  } catch (mailErr) {
    console.error(`[pulih] email pemberitahuan juga gagal: ${mailErr.message}`);
  }
});
