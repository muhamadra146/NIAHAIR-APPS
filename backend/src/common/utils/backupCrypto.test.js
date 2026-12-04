'use strict';

// Backup database dikunci password (ADR-102 — keputusan owner 2026-12-03, rencana production no. 6)
const fs   = require('fs');
const os   = require('os');
const path = require('path');
const crypto = require('crypto');
const { encryptFile, decryptFile } = require('./backupCrypto');

const PASSWORD = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6';
let dir;
const file = (name) => path.join(dir, name);

beforeEach(async () => { dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'backupcrypto-')); });
afterEach(async () => { await fs.promises.rm(dir, { recursive: true, force: true }); });

describe('kunci & buka file backup', () => {
  test('file dikunci lalu dibuka kembali → isinya sama persis; file terkunci tidak memuat isi aslinya', async () => {
    const original = Buffer.concat([Buffer.from('PGDMP data pelanggan 0812xxxx '), crypto.randomBytes(200_000)]);
    await fs.promises.writeFile(file('db.dump'), original);

    await encryptFile(file('db.dump'), file('db.dump.enc'), PASSWORD);
    const locked = await fs.promises.readFile(file('db.dump.enc'));
    expect(locked.subarray(0, 6).toString()).toBe('NHBAK1');
    expect(locked.includes(Buffer.from('data pelanggan'))).toBe(false);

    await decryptFile(file('db.dump.enc'), file('hasil.dump'), PASSWORD);
    expect((await fs.promises.readFile(file('hasil.dump'))).equals(original)).toBe(true);
  });

  test('dua kali dikunci dengan password sama → hasil berbeda (salt & iv acak)', async () => {
    await fs.promises.writeFile(file('db.dump'), 'sama');
    await encryptFile(file('db.dump'), file('a.enc'), PASSWORD);
    await encryptFile(file('db.dump'), file('b.enc'), PASSWORD);
    expect((await fs.promises.readFile(file('a.enc'))).equals(await fs.promises.readFile(file('b.enc')))).toBe(false);
  });

  test('file kosong tetap bisa dikunci & dibuka', async () => {
    await fs.promises.writeFile(file('kosong.dump'), '');
    await encryptFile(file('kosong.dump'), file('kosong.enc'), PASSWORD);
    await decryptFile(file('kosong.enc'), file('kosong.out'), PASSWORD);
    expect((await fs.promises.readFile(file('kosong.out'))).length).toBe(0);
  });

  test('password salah → ditolak, file hasil tidak ditinggalkan', async () => {
    await fs.promises.writeFile(file('db.dump'), 'rahasia');
    await encryptFile(file('db.dump'), file('db.enc'), PASSWORD);
    await expect(decryptFile(file('db.enc'), file('out.dump'), `${PASSWORD}x`))
      .rejects.toThrow('Password backup salah, atau file backup rusak');
    expect(fs.existsSync(file('out.dump'))).toBe(false);
  });

  test('file terkunci diubah 1 byte → ketahuan rusak', async () => {
    await fs.promises.writeFile(file('db.dump'), 'isi database yang panjang '.repeat(100));
    await encryptFile(file('db.dump'), file('db.enc'), PASSWORD);
    const buf = await fs.promises.readFile(file('db.enc'));
    buf[60] ^= 0xff;
    await fs.promises.writeFile(file('db.enc'), buf);
    await expect(decryptFile(file('db.enc'), file('out.dump'), PASSWORD)).rejects.toThrow('rusak');
  });

  test('bukan file backup NIAHAIR → ditolak', async () => {
    await fs.promises.writeFile(file('lain.enc'), crypto.randomBytes(100));
    await expect(decryptFile(file('lain.enc'), file('out'), PASSWORD)).rejects.toThrow('Bukan file backup NIAHAIR');
    await fs.promises.writeFile(file('kecil.enc'), 'NHBAK1');
    await expect(decryptFile(file('kecil.enc'), file('out'), PASSWORD)).rejects.toThrow('terlalu kecil');
  });

  test('password kurang dari 24 karakter → tidak mau mengunci', async () => {
    await fs.promises.writeFile(file('db.dump'), 'x');
    await expect(encryptFile(file('db.dump'), file('db.enc'), 'pendek123')).rejects.toThrow('minimal 24 karakter');
  });
});
