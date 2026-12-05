'use strict';

// Penyimpanan file di Cloudflare R2 (ADR-101, INT-013 — keputusan owner 2026-11-29):
// bucket privat + link sementara, foto dikecilkan & metadata (GPS) dibuang, HEIC → JPG.
jest.mock('heic-convert', () => jest.fn());
jest.mock('../../utils/logger', () => ({ warn: jest.fn(), error: jest.fn(), info: jest.fn() }));

const { Readable } = require('stream');
const sharp        = require('sharp');
const heicConvert  = require('heic-convert');
const { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const r2  = require('../../config/r2');
const fs  = require('./fileStorage');
const fileUrl = require('../../middlewares/fileUrl.middleware');

const KEY = 'employees/2026/11/0b6f2a52-1c1e-4b6e-9a1e-2f9d1c3e4a5b.pdf';
const ENV = {
  R2_ACCOUNT_ID: 'acc123', R2_ACCESS_KEY_ID: 'AKIDEXAMPLE',
  R2_SECRET_ACCESS_KEY: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY', R2_BUCKET: 'niahair-files',
};
const setEnv   = () => Object.assign(process.env, ENV);
const clearEnv = () => Object.keys(ENV).concat('R2_URL_TTL_SECONDS', 'R2_KEY_PREFIX').forEach((k) => delete process.env[k]);

const jpeg = (w, h, opts = {}) => {
  let img = sharp({ create: { width: w, height: h, channels: 3, background: '#c66' } });
  if (opts.exif) img = img.withExif(opts.exif);
  return img.jpeg().toBuffer();
};

let send;
beforeEach(() => {
  jest.clearAllMocks();
  setEnv();
  send = jest.fn().mockResolvedValue({});
  jest.spyOn(r2, 'client').mockReturnValue({ send });
});
afterEach(() => { clearEnv(); jest.restoreAllMocks(); });

// ── Link sementara ────────────────────────────────────────────────────────────

describe('link sementara (Signature V4)', () => {
  test.each([
    [KEY, ENV.R2_SECRET_ACCESS_KEY],
    ['appointments/2026/01/aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee.jpg', 's3cr3t+/=x'],
  ])('tanda tangan sama dengan library resmi AWS (%s)', async (key, secret) => {
    const cfg = { host: 'acc123.r2.cloudflarestorage.com', bucket: 'niahair-files', key, accessKeyId: 'AKIDEXAMPLE', secretAccessKey: secret, expiresIn: 4500, date: new Date('2026-11-29T05:15:00Z') };
    const client = new S3Client({
      region: 'auto', endpoint: `https://${cfg.host}`, forcePathStyle: true,
      credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: secret },
      requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
    });
    const official = new URL(await getSignedUrl(client, new GetObjectCommand({ Bucket: cfg.bucket, Key: key }), { expiresIn: cfg.expiresIn, signingDate: cfg.date }));
    const ours     = new URL(fs.presignGet(cfg));
    expect(ours.pathname).toBe(official.pathname);
    expect(Object.fromEntries(ours.searchParams)).toEqual(Object.fromEntries(official.searchParams));
  });

  test('link berlaku TTL + 15 menit, sama selama satu jendela 15 menit', () => {
    process.env.R2_URL_TTL_SECONDS = '600';
    const t0 = Date.parse('2026-11-29T05:16:00Z');
    const a = new URL(fs.signedUrl(`r2://${KEY}`, t0));
    expect(a.host).toBe('acc123.r2.cloudflarestorage.com');
    expect(a.pathname).toBe(`/niahair-files/${KEY}`);
    expect(a.searchParams.get('X-Amz-Date')).toBe('20261129T051500Z');
    expect(a.searchParams.get('X-Amz-Expires')).toBe('1500');
    expect(fs.signedUrl(`r2://${KEY}`, t0 + 10 * 60 * 1000)).toBe(a.href);            // 05:26 → jendela sama
    expect(fs.signedUrl(`r2://${KEY}`, t0 + 15 * 60 * 1000)).not.toBe(a.href);        // 05:31 → jendela baru
  });

  test('TTL bawaan 1 jam bila tidak diatur / tidak masuk akal', () => {
    process.env.R2_URL_TTL_SECONDS = 'abc';
    expect(new URL(fs.signedUrl(`r2://${KEY}`)).searchParams.get('X-Amz-Expires')).toBe(String(3600 + 900));
  });

  // No. 28: link unduhan — R2 mengirim "attachment" sehingga browser langsung menyimpan file
  test('link unduhan: tanda tangan sama dengan library resmi AWS (ResponseContentDisposition)', async () => {
    const date = new Date('2026-12-05T08:00:00Z');
    const disposition = 'attachment; filename="KTP_EMP021_Sari_Dewi.pdf"';
    const client = new S3Client({
      region: 'auto', endpoint: 'https://acc123.r2.cloudflarestorage.com', forcePathStyle: true,
      credentials: { accessKeyId: ENV.R2_ACCESS_KEY_ID, secretAccessKey: ENV.R2_SECRET_ACCESS_KEY },
      requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
    });
    const official = new URL(await getSignedUrl(client,
      new GetObjectCommand({ Bucket: 'niahair-files', Key: KEY, ResponseContentDisposition: disposition }),
      { expiresIn: 300, signingDate: date }));
    const ours = new URL(fs.signedDownloadUrl(`r2://${KEY}`, 'KTP EMP021 Sári Dewi', date.getTime()));
    expect(ours.pathname).toBe(official.pathname);
    expect(Object.fromEntries(ours.searchParams)).toEqual(Object.fromEntries(official.searchParams));
  });

  test('link unduhan: nama file dirapikan, ekstensi mengikuti file asli; bukan file R2 → null', () => {
    const url = new URL(fs.signedDownloadUrl('r2://employees/2026/11/0b6f2a52-1c1e-4b6e-9a1e-2f9d1c3e4a5b.jpg', 'Kontrak/../"Budi" Santoso.pdf'));
    expect(url.searchParams.get('response-content-disposition')).toBe('attachment; filename="Kontrak..Budi_Santoso.jpg"');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(fs.signedDownloadUrl('https://contoh.id/a.pdf', 'x')).toBeNull();
    expect(fs.signedDownloadUrl('r2://employees/../rahasia.pdf', 'x')).toBeNull();
    clearEnv();
    expect(fs.signedDownloadUrl(`r2://${KEY}`, 'x')).toBeNull();
  });

  test('URL biasa (bukan r2://) dikembalikan apa adanya; kunci asing / R2 belum diatur → null', () => {
    const old = 'https://contoh.id/foto/a.jpg';
    expect(fs.signedUrl(old)).toBe(old);
    expect(fs.signedUrl('r2://employees/../rahasia.pdf')).toBeNull();
    clearEnv();
    expect(fs.signedUrl(`r2://${KEY}`)).toBeNull();
  });
});

describe('signFileRefs (respons API)', () => {
  const ref = `r2://${KEY}`;
  const payload = () => ({
    success: true,
    data: {
      ktpFileUrl: ref, notes: ref, grandTotal: { d: [1] }, at: new Date('2026-11-29T00:00:00Z'),
      photos: [{ url: ref, publicId: KEY }, { url: 'https://contoh.id/a.jpg' }],
      sickLeave: { letterPhotoUrl: null },
    },
  });

  test('field *url berisi r2:// diganti link sementara; field lain & nilai lain tetap', () => {
    const input = payload();
    const out = fs.signFileRefs(input);
    expect(out.data.ktpFileUrl).toMatch(/^https:\/\/acc123\.r2\.cloudflarestorage\.com\/niahair-files\/employees\/.+X-Amz-Signature=/);
    expect(out.data.photos[0].url).toMatch(/X-Amz-Signature=/);
    expect(out.data.photos[0].publicId).toBe(KEY);
    expect(out.data.photos[1].url).toBe('https://contoh.id/a.jpg');
    expect(out.data.notes).toBe(ref);                 // bukan field URL → tidak ditandatangani
    expect(out.data.at).toBeInstanceOf(Date);
    expect(out.data.sickLeave).toBe(input.data.sickLeave);  // tidak berubah → tidak disalin
    expect(input.data.ktpFileUrl).toBe(ref);          // objek asli tidak diubah
  });

  test('middleware fileUrl mengganti isi res.json', () => {
    const res = { json: jest.fn((b) => b) };
    fileUrl({}, res, jest.fn());
    const sent = res.json(payload());
    expect(sent.data.ktpFileUrl).toMatch(/X-Amz-Signature=/);
  });
});

// ── Olah file ─────────────────────────────────────────────────────────────────

describe('prepareFile', () => {
  test('foto besar dikecilkan ke batas & jadi JPG', async () => {
    const { body, ext, contentType } = await fs.prepareFile({ buffer: await jpeg(2400, 1800), mimetype: 'image/jpeg', maxSize: 1200 });
    const meta = await sharp(body).metadata();
    expect([ext, contentType, meta.format, meta.width, meta.height]).toEqual(['jpg', 'image/jpeg', 'jpeg', 1200, 900]);
  });

  test('foto kecil tidak diperbesar; PNG jadi JPG', async () => {
    const png = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#fff' } }).png().toBuffer();
    const meta = await sharp((await fs.prepareFile({ buffer: png, mimetype: 'image/png', maxSize: 1200 })).body).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 300, 200]);
  });

  test('metadata foto (termasuk lokasi GPS) dibuang', async () => {
    const withGps = await jpeg(400, 300, { exif: { IFD0: { Make: 'iPhone' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '6/1 12/1 0/1' } } });
    expect((await sharp(withGps).metadata()).exif).toBeDefined();
    const out = await fs.prepareFile({ buffer: withGps, mimetype: 'image/jpeg', maxSize: 1200 });
    expect((await sharp(out.body).metadata()).exif).toBeUndefined();
  });

  test('HEIC (tidak terbaca sharp) diubah ke JPG dulu', async () => {
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(32)]);
    heicConvert.mockResolvedValue(await jpeg(800, 600));
    const out = await fs.prepareFile({ buffer: heic, mimetype: 'image/heic', maxSize: 1200 });
    expect(heicConvert).toHaveBeenCalledWith(expect.objectContaining({ buffer: heic, format: 'JPEG' }));
    expect((await sharp(out.body).metadata()).format).toBe('jpeg');
  });

  test('PDF disimpan apa adanya bila diizinkan', async () => {
    const pdf = Buffer.from('%PDF-1.7\n...');
    expect(await fs.prepareFile({ buffer: pdf, mimetype: 'application/pdf', allowPdf: true })).toEqual({ body: pdf, ext: 'pdf', contentType: 'application/pdf' });
  });

  test.each([
    ['bukan gambar walau mengaku JPG', Buffer.from('bukan gambar'), 'image/jpeg', false],
    ['PDF palsu', Buffer.from('MZ....'), 'application/pdf', true],
    ['PDF di tempat yang hanya menerima foto', Buffer.from('%PDF-1.7'), 'application/pdf', false],
    ['tipe tidak didukung', Buffer.from('GIF89a'), 'image/gif', false],
    ['HEIC rusak', Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(8)]), 'image/heic', false],
  ])('%s → 400', async (_label, buffer, mimetype, allowPdf) => {
    heicConvert.mockRejectedValue(new Error('rusak'));
    await expect(fs.prepareFile({ buffer, mimetype, maxSize: 1200, allowPdf }))
      .rejects.toMatchObject({ statusCode: 400, message: 'File tidak valid atau formatnya tidak didukung' });
  });
});

// ── Upload / hapus ────────────────────────────────────────────────────────────

describe('upload', () => {
  test('simpan ke R2 dengan kunci <folder>/<tahun>/<bulan>/<uuid>.jpg', async () => {
    const res = await fs.upload({ folder: 'deposits', buffer: await jpeg(100, 100), mimetype: 'image/jpeg', maxSize: 1200 });
    expect(res.key).toMatch(/^deposits\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.jpg$/);
    expect(res.ref).toBe(`r2://${res.key}`);
    expect(fs.isR2Key(res.ref)).toBe(true);
    const cmd = send.mock.calls[0][0];
    expect(cmd).toBeInstanceOf(PutObjectCommand);
    expect(cmd.input).toMatchObject({ Bucket: 'niahair-files', Key: res.key, ContentType: 'image/jpeg' });
  });

  // Keputusan owner 2026-12-03: file dari laptop uji masuk folder uji/ di bucket yang sama
  test('laptop uji (R2_KEY_PREFIX=uji/) → kunci diawali uji/, tetap dikenali, ditandatangani & bisa dihapus', async () => {
    process.env.R2_KEY_PREFIX = 'uji/';
    const res = await fs.upload({ folder: 'deposits', buffer: await jpeg(10, 10), mimetype: 'image/jpeg' });
    expect(res.key).toMatch(/^uji\/deposits\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.jpg$/);
    expect(fs.isR2Key(res.ref)).toBe(true);
    expect(fs.signedUrl(res.ref)).toContain('/niahair-files/uji/deposits/');
    await fs.remove(res.ref);
    expect(send.mock.calls[1][0].input).toEqual({ Bucket: 'niahair-files', Key: res.key });
  });

  test('R2_KEY_PREFIX salah ketik → 503, tidak ada yang dikirim (file uji tidak boleh masuk folder asli)', async () => {
    process.env.R2_KEY_PREFIX = 'Uji Coba/';
    await expect(fs.upload({ folder: 'deposits', buffer: await jpeg(10, 10), mimetype: 'image/jpeg' }))
      .rejects.toMatchObject({ statusCode: 503 });
    expect(send).not.toHaveBeenCalled();
  });

  test('normalisasi awalan: kosong = tanpa awalan; garis miring dirapikan; huruf besar/spasi/bertingkat ditolak', () => {
    expect(r2.normalizeKeyPrefix(undefined)).toBe('');
    expect(r2.normalizeKeyPrefix('  ')).toBe('');
    expect(r2.normalizeKeyPrefix('uji')).toBe('uji/');
    expect(r2.normalizeKeyPrefix('/uji/')).toBe('uji/');
    expect(r2.normalizeKeyPrefix('Uji')).toBeNull();
    expect(r2.normalizeKeyPrefix('uji coba')).toBeNull();
    expect(r2.normalizeKeyPrefix('a/b')).toBeNull();
  });

  test('R2 belum diatur → 503, tidak ada yang dikirim', async () => {
    clearEnv();
    await expect(fs.upload({ folder: 'deposits', buffer: await jpeg(10, 10), mimetype: 'image/jpeg' }))
      .rejects.toMatchObject({ statusCode: 503 });
    expect(send).not.toHaveBeenCalled();
  });

  test('R2 gagal → 502 "Gagal menyimpan file"', async () => {
    send.mockRejectedValue(new Error('network'));
    await expect(fs.upload({ folder: 'deposits', buffer: await jpeg(10, 10), mimetype: 'image/jpeg' }))
      .rejects.toMatchObject({ statusCode: 502, message: 'Gagal menyimpan file, silakan coba lagi' });
  });
});

describe('remove', () => {
  test('hapus file R2 (kunci atau r2://)', async () => {
    await fs.remove(KEY);
    await fs.remove(`r2://${KEY}`);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0]).toBeInstanceOf(DeleteObjectCommand);
    expect(send.mock.calls[1][0].input).toEqual({ Bucket: 'niahair-files', Key: KEY });
  });

  test('nilai yang bukan key R2 / kosong dilewati', async () => {
    await fs.remove('appointments/abc123');
    await fs.remove(null);
    expect(send).not.toHaveBeenCalled();
  });

  test('R2 gagal → error diteruskan ke pemanggil (INT-014)', async () => {
    send.mockRejectedValue(new Error('R2 down'));
    await expect(fs.remove(KEY)).rejects.toThrow('R2 down');
  });
});

describe('multerStorage', () => {
  const handle = (stream, mimetype = 'image/jpeg') => new Promise((resolve) => {
    fs.multerStorage({ folder: 'appointments', maxSize: 1200 })
      ._handleFile({}, { stream, mimetype }, (err, info) => resolve({ err, info }));
  });

  test('hasil sama seperti sebelumnya: path = r2://<key>, filename = <key>', async () => {
    const { err, info } = await handle(Readable.from([await jpeg(50, 50)]));
    expect(err).toBeNull();
    expect(info.path).toBe(`r2://${info.filename}`);
    expect(info.filename).toMatch(/^appointments\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.jpg$/);
  });

  test('file melebihi batas (terpotong) tidak disimpan', async () => {
    const stream = Readable.from([await jpeg(50, 50)]);
    stream.truncated = true;
    const { info } = await handle(stream);
    expect(info).toEqual({});
    expect(send).not.toHaveBeenCalled();
  });

  test('file tidak valid → error, tidak disimpan (EXP-017)', async () => {
    const { err } = await handle(Readable.from([Buffer.from('bukan gambar')]));
    expect(err).toMatchObject({ statusCode: 400 });
    expect(send).not.toHaveBeenCalled();
  });
});
