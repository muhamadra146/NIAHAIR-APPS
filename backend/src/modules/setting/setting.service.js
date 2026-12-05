'use strict';

const { StatusCodes } = require('http-status-codes');
const AppError        = require('../../common/errors/AppError');
const { findByKey, upsert, findAll } = require('./setting.repository');

// Nama kunci setting: huruf kecil, angka, garis bawah; maks 80 karakter (G5-16b)
const KEY_PATTERN = /^[a-z0-9_]{1,80}$/;

// Batas upah JKP (PAY-039) dipakai hitung BPJS perusahaan di payroll
const POSITIVE_AMOUNT_KEYS = ['bpjs_jkp_wage_cap'];

// ID TKU pemotong PPh 21 (PAY-037) untuk file XML Coretax: NITKU 22 digit = NPWP perusahaan 16 digit +
// kode TKU 6 digit (pusat 000000). Titik, strip, dan spasi pemisah dibuang sebelum disimpan.
const PPH21_ID_TKU_KEY = 'pph21_id_tku';

const getByKey = async (key) => {
  const setting = await findByKey(key);
  return setting ?? { key, value: null };
};

const upsertSetting = async (key, { value, description }) => {
  if (typeof key !== 'string' || !KEY_PATTERN.test(key)) {
    throw new AppError(
      'Nama kunci setting hanya boleh huruf kecil, angka, dan garis bawah (maks 80 karakter)',
      StatusCodes.BAD_REQUEST,
    );
  }
  // Kunci angka rupiah (PAY-039): harus bilangan bulat > 0
  if (POSITIVE_AMOUNT_KEYS.includes(key)) {
    const amount = String(value).trim();
    if (!/^[1-9]\d{0,12}$/.test(amount)) {
      throw new AppError('Nilai harus angka rupiah lebih dari 0, tanpa titik/koma', StatusCodes.BAD_REQUEST);
    }
    return upsert(key, amount, description);
  }
  if (key === PPH21_ID_TKU_KEY) {
    const idTku = String(value).replace(/[\s.-]/g, '');
    if (!/^\d{22}$/.test(idTku)) {
      throw new AppError(
        'ID TKU harus 22 digit angka: NPWP perusahaan 16 digit + kode TKU 6 digit (pusat 000000)',
        StatusCodes.BAD_REQUEST,
      );
    }
    return upsert(key, idTku, description);
  }
  return upsert(key, String(value), description);
};

const getAllSettings = () => findAll();

module.exports = { getByKey, upsertSetting, getAllSettings };
