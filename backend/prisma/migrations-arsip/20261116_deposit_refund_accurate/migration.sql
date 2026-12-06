-- FIN-040: refund / batal DP yang sudah dibayar dikirim ke Accurate seperti cara manual tim
-- (Retur Penjualan dari Faktur Uang Muka + Penerimaan minus). Hanya menambah kolom.

ALTER TABLE "deposits" ADD COLUMN "refundReason" TEXT;
ALTER TABLE "deposits" ADD COLUMN "refundPaymentMethodId" TEXT;
ALTER TABLE "deposits" ADD COLUMN "accurateReturnId" INTEGER;
ALTER TABLE "deposits" ADD COLUMN "accurateReturnNumber" TEXT;
ALTER TABLE "deposits" ADD COLUMN "accurateRefundReceiptId" INTEGER;
ALTER TABLE "deposits" ADD COLUMN "accurateRefundReceiptNumber" TEXT;

CREATE UNIQUE INDEX "deposits_accurateReturnId_key" ON "deposits"("accurateReturnId");
CREATE UNIQUE INDEX "deposits_accurateRefundReceiptId_key" ON "deposits"("accurateRefundReceiptId");

ALTER TABLE "deposits" ADD CONSTRAINT "deposits_refundPaymentMethodId_fkey"
  FOREIGN KEY ("refundPaymentMethodId") REFERENCES "payment_methods"("id") ON DELETE SET NULL ON UPDATE CASCADE;
