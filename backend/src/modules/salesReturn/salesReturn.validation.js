'use strict';

const {
  object, string, number, boolean, array, nullable,
  pipe, minLength, maxLength, minValue, optional, trim,
} = require('valibot');

const returnItemSchema = object({
  invoiceItemId: pipe(string("Harus berupa teks"), minLength(1, "Baris invoice wajib dipilih")),
  qty:           pipe(number("Qty harus berupa angka"), minValue(0.0001, "Qty retur harus lebih dari 0")),
  // Barang (atau bahan baku layanan) kembali ke stok — Pengembalian Barang di Accurate
  goodsReturned: optional(boolean("Harus ya/tidak"), false),
});

// FIN-042: alasan wajib (menjadi keterangan Retur & Penerimaan di Accurate)
const createSalesReturnSchema = object({
  reason:          pipe(string("Alasan wajib diisi"), trim(), minLength(3, "Alasan minimal 3 karakter"), maxLength(300, "Alasan maksimal 300 karakter")),
  paymentMethodId: optional(nullable(string("Harus berupa teks"))),
  items:           pipe(array(returnItemSchema, "Daftar baris retur tidak valid"), minLength(1, "Pilih minimal satu baris yang diretur")),
});

const cancelSalesReturnSchema = object({
  reason: pipe(string("Alasan wajib diisi"), trim(), minLength(3, "Alasan minimal 3 karakter"), maxLength(300, "Alasan maksimal 300 karakter")),
});

const commissionReviewSchema = object({
  notes: pipe(string("Catatan wajib diisi"), trim(), minLength(3, "Catatan minimal 3 karakter"), maxLength(300, "Catatan maksimal 300 karakter")),
});

module.exports = { createSalesReturnSchema, cancelSalesReturnSchema, commissionReviewSchema };
