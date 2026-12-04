'use strict';

// Backup database harian ke R2 terpisah (ADR-102 — keputusan owner 2026-12-03, rencana production no. 6)
jest.mock('./mailer', () => ({ sendMail: jest.fn().mockResolvedValue() }));

const { ListObjectsV2Command } = require('@aws-sdk/client-s3');
const { sendMail } = require('./mailer');
const b = require('./dbBackup');

const ENV = {
  DATABASE_URL: 'postgresql://app:p%40ss%3Aw0rd@localhost:5432/salon_erp?schema=public&connection_limit=5',
  R2_ACCOUNT_ID: 'acc123',
  BACKUP_R2_BUCKET: 'niahair-backup',
  BACKUP_R2_ACCESS_KEY_ID: 'AKIDBACKUP',
  BACKUP_R2_SECRET_ACCESS_KEY: 'secretbackup',
  BACKUP_ENCRYPTION_PASSWORD: 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6',
  BACKUP_ALERT_EMAIL: 'superadmin@contoh.id',
};

beforeEach(() => jest.clearAllMocks());

describe('backupConfig', () => {
  test('lengkap → pengaturan terbaca; laptop uji memakai awalan uji/', () => {
    const cfg = b.backupConfig({ ...ENV, R2_KEY_PREFIX: 'uji/' });
    expect(cfg).toMatchObject({ bucket: 'niahair-backup', prefix: 'uji/', alertEmail: 'superadmin@contoh.id' });
    expect(b.backupConfig(ENV).prefix).toBe('');
  });

  test('kurang → pesan menyebut NAMA variabel, tidak pernah isinya', () => {
    const env = { ...ENV, BACKUP_R2_SECRET_ACCESS_KEY: '', BACKUP_R2_BUCKET: '  ' };
    expect(() => b.backupConfig(env)).toThrow('Pengaturan backup belum lengkap di .env: BACKUP_R2_BUCKET, BACKUP_R2_SECRET_ACCESS_KEY');
    try { b.backupConfig({ ...ENV, BACKUP_R2_BUCKET: '' }); } catch (e) {
      expect(e.message).not.toContain(ENV.BACKUP_R2_SECRET_ACCESS_KEY);
      expect(e.message).not.toContain(ENV.BACKUP_ENCRYPTION_PASSWORD);
    }
  });

  test('password terlalu pendek / awalan salah → ditolak', () => {
    expect(() => b.backupConfig({ ...ENV, BACKUP_ENCRYPTION_PASSWORD: 'pendek' })).toThrow('minimal 24 karakter');
    expect(() => b.backupConfig({ ...ENV, R2_KEY_PREFIX: 'Uji Coba' })).toThrow('R2_KEY_PREFIX tidak valid');
  });
});

describe('pgConnection', () => {
  test('password dipisah (lewat PGPASSWORD), parameter khusus Prisma dibuang', () => {
    const c = b.pgConnection(ENV.DATABASE_URL);
    expect(c.password).toBe('p@ss:w0rd');
    expect(c.database).toBe('salon_erp');
    expect(c.uri).toBe('postgresql://app@localhost:5432/salon_erp');
  });

  test('parameter libpq (sslmode) tetap; database lain lewat withDatabase', () => {
    const c = b.pgConnection('postgres://app:x@db.local/salon_erp?sslmode=require&schema=public');
    expect(c.uri).toBe('postgres://app@db.local/salon_erp?sslmode=require');
    expect(b.withDatabase(c.uri, 'salon_erp_uji_pulih')).toBe('postgres://app@db.local/salon_erp_uji_pulih?sslmode=require');
  });

  test('bukan PostgreSQL / tanpa nama database → ditolak', () => {
    expect(() => b.pgConnection('mysql://a:b@h/db')).toThrow('bukan alamat PostgreSQL');
    expect(() => b.pgConnection('postgresql://a:b@h/')).toThrow('tidak menyebut nama database');
  });
});

describe('pgToolPath', () => {
  test('PG_BIN_DIR diisi → dipakai', () => {
    expect(b.pgToolPath('pg_dump', { env: { PG_BIN_DIR: '/opt/pg/bin' }, platform: 'linux' })).toBe(require('path').join('/opt/pg/bin', 'pg_dump'));
  });

  test('Windows → versi PostgreSQL terbaru di Program Files', () => {
    const exists = (p) => p === 'C:\\Program Files\\PostgreSQL' || p.includes('\\18\\bin\\') || p.includes('\\16\\bin\\');
    const readdir = () => ['16', '18', 'pgAdmin 4'];
    expect(b.pgToolPath('pg_dump', { env: {}, platform: 'win32', exists, readdir }))
      .toBe('C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe');
  });

  test('Linux tanpa PG_BIN_DIR → dari PATH', () => {
    expect(b.pgToolPath('pg_restore', { env: {}, platform: 'linux' })).toBe('pg_restore');
  });
});

describe('nama & daftar backup', () => {
  // Folder retensi di depan (keputusan owner 2026-12-04): harian/ 30 hari, bulanan/ 365 hari
  test('nama file: folder harian/bulanan di depan, lalu awalan lingkungan, jam WIB', () => {
    const at = new Date('2026-12-03T20:00:05Z'); // = 4 Des 2026 03:00:05 WIB
    expect(b.backupKey(at, '', 'salon_erp')).toBe('harian/2026/12/salon_erp-20261204-030005-WIB.dump.enc');
    expect(b.backupKey(at, 'uji/', 'salon_erp', 'bulanan')).toBe('bulanan/uji/2026/12/salon_erp-20261204-030005-WIB.dump.enc');
    expect(() => b.backupKey(at, '', 'salon_erp', 'mingguan')).toThrow('Jenis backup tidak dikenal');
    expect(b.formatWib(at)).toBe('04-12-2026 03:00 WIB');
  });

  test('folder bulanan mengikuti bulan WIB (31 Des 20:00 UTC = 1 Jan WIB)', () => {
    expect(b.monthlyFolder(new Date('2026-12-31T18:00:00Z'), '')).toBe('bulanan/2027/01/');
    expect(b.monthlyFolder(new Date('2026-12-31T16:00:00Z'), 'uji/')).toBe('bulanan/uji/2026/12/');
  });

  test('server (tanpa awalan) tidak ikut membaca backup laptop (uji/), dan sebaliknya', () => {
    expect(b.parseBackupKey('harian/2026/12/salon_erp-20261204-030000-WIB.dump.enc', '')).toEqual({ kind: 'harian' });
    expect(b.parseBackupKey('harian/uji/2026/12/salon_erp-20261204-030000-WIB.dump.enc', '')).toBeNull();
    expect(b.parseBackupKey('bulanan/uji/2026/12/salon_erp-20261204-030000-WIB.dump.enc', 'uji/')).toEqual({ kind: 'bulanan' });
    expect(b.parseBackupKey('bulanan/2026/12/salon_erp-20261204-030000-WIB.dump.enc', 'uji/')).toBeNull();
    expect(b.parseBackupKey('harian/2026/12/catatan.txt', '')).toBeNull();
  });

  test('daftar = harian + bulanan milik lingkungan sendiri, semua halaman, terbaru dulu', async () => {
    const send = jest.fn()
      // harian/ halaman 1 & 2 (server: "harian/" juga memuat "harian/uji/…" milik laptop → disaring)
      .mockResolvedValueOnce({
        IsTruncated: true, NextContinuationToken: 't2',
        Contents: [
          { Key: 'harian/2026/12/salon_erp-20261202-030000-WIB.dump.enc', Size: 10, LastModified: '2026-12-01T20:00:00Z' },
          { Key: 'harian/uji/2026/12/salon_erp-20261205-010000-WIB.dump.enc', Size: 9, LastModified: '2026-12-04T18:00:00Z' },
        ],
      })
      .mockResolvedValueOnce({
        IsTruncated: false,
        Contents: [{ Key: 'harian/2026/12/salon_erp-20261204-030000-WIB.dump.enc', Size: 12, LastModified: '2026-12-03T20:00:00Z' }],
      })
      // bulanan/
      .mockResolvedValueOnce({
        IsTruncated: false,
        Contents: [{ Key: 'bulanan/2026/12/salon_erp-20261201-030000-WIB.dump.enc', Size: 8, LastModified: '2026-11-30T20:00:00Z' }],
      });
    const list = await b.listBackups({ send }, { bucket: 'niahair-backup', prefix: '' });
    expect(list.map((x) => [x.kind, x.key])).toEqual([
      ['harian', 'harian/2026/12/salon_erp-20261204-030000-WIB.dump.enc'],
      ['harian', 'harian/2026/12/salon_erp-20261202-030000-WIB.dump.enc'],
      ['bulanan', 'bulanan/2026/12/salon_erp-20261201-030000-WIB.dump.enc'],
    ]);
    expect(send.mock.calls[0][0]).toBeInstanceOf(ListObjectsV2Command);
    expect(send.mock.calls[0][0].input).toMatchObject({ Bucket: 'niahair-backup', Prefix: 'harian/' });
    expect(send.mock.calls[1][0].input.ContinuationToken).toBe('t2');
    expect(send.mock.calls[2][0].input).toMatchObject({ Prefix: 'bulanan/' });
  });
});

describe('sendBackupAlert (email ke Super Admin bila gagal)', () => {
  const alert = { to: 'superadmin@contoh.id', subject: '[NIAHAIR] Backup database GAGAL', lines: ['Penyebab: <pg_dump> gagal'] };

  test('SMTP belum diatur / email kosong → tidak dikirim, alasan jelas', async () => {
    expect(await b.sendBackupAlert(alert, {})).toEqual({ sent: false, reason: 'SMTP belum diatur' });
    expect(await b.sendBackupAlert({ ...alert, to: null }, { SMTP_HOST: 'smtp' })).toEqual({ sent: false, reason: 'BACKUP_ALERT_EMAIL kosong' });
    expect(sendMail).not.toHaveBeenCalled();
  });

  test('SMTP ada → email dikirim, isi pesan aman untuk HTML', async () => {
    expect(await b.sendBackupAlert(alert, { SMTP_HOST: 'smtp' })).toEqual({ sent: true });
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({
      to: 'superadmin@contoh.id',
      subject: '[NIAHAIR] Backup database GAGAL',
      html: '<p>Penyebab: &lt;pg_dump&gt; gagal</p>',
    }));
  });
});
