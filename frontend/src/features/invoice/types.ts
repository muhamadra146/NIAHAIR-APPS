// PARTIAL = sudah ada uang masuk (deposit/pembayaran), masih ada sisa tagihan (FIN-015)
export type InvoiceStatus = "UNPAID" | "PARTIAL" | "PAID" | "CANCELLED";

/** Invoice yang masih punya sisa tagihan (bisa dibayar / masih bisa diedit) */
export const isOpenInvoice = (status: string) => status === "UNPAID" || status === "PARTIAL";
export type DepositStatus = "PENDING" | "UNPAID" | "PARTIAL" | "PAID" | "PARTIAL_USED" | "USED" | "REFUNDED" | "CANCELLED";

export interface InvoiceCustomer {
  id:          string;
  name:        string;
  customerNo:  string | null;
  mobilePhone: string | null;
}

export interface InvoiceBranch {
  id:   string;
  code: string;
  name: string;
}

export interface InvoiceItemRef extends MemberEligibilityItem {
  id:       string;
  name:     string;
  itemCode: string;
  itemType?: string;
}

/** Field item untuk menentukan apakah item dapat diskon membership */
export interface MemberEligibilityItem {
  categoryId?:            string | null;
  /** true = tidak pernah kena diskon membership (Ongkos PP, Charge, dll.) */
  excludeMemberDiscount?: boolean;
  category?:              { parentId?: string | null } | null;
}

/** Paket membership — kategori item yang dapat diskon */
export interface MemberDiscountConfig {
  discountCategories?: { categoryId: string }[];
}

export interface InvoiceUnitRef {
  id:   string;
  name: string;
}

export interface InvoiceLineItem {
  id:              string;
  itemId:          string;
  unitId:          string;
  qty:             string;
  /** null = HPP bahan baku disembunyikan server untuk peran ini (hanya OWNER/SUPER_ADMIN/FINANCE, FIN-043) */
  price:           string | null;
  discount:        string | null;
  discountType:    string;
  discountPercent: string | null;
  subtotal:        string | null;
  taxable:         boolean;
  taxName:         string | null;
  taxRate:         string;
  /** true = bahan baku (internal COGS, tidak tampil di struk client) */
  isMaterial:      boolean;
  /** UUID shared antara layanan dan bahan bakunya */
  lineGroup:       string | null;
  item?:           InvoiceItemRef;
  unit?:           InvoiceUnitRef;
}

export interface InvoiceDeposit {
  id:            string;
  depositId:     string;
  amountApplied: string;
  deposit?:      {
    id:                     string;
    amount:                 string;
    notes?:                 string | null;
    paidAt?:                string | null;
    createdAt?:             string;
    accurateDepositNumber?: string | null;
  };
}

export interface InvoicePayment {
  id:              string;
  invoiceId:       string;
  paymentNo:       string;
  paymentMethodId: string;
  amount:          string;
  paymentDate:     string;
  referenceNo:     string | null;
  notes:           string | null;
  branchId:        string | null;
  createdAt:       string;
  paymentMethod?:  { id: string; name: string; code: string };
  invoice?:        {
    id: string; invoiceNo: string; status: string; grandTotal: string;
    customer?: { id: string; name: string; customerNo: string; mobilePhone: string | null };
  };
  branch?:         { id: string; code: string; name: string };
}

export interface Invoice {
  id:                  string;
  invoiceNo:           string;
  customerId:          string;
  branchId:            string;
  appointmentId:       string | null;
  invoiceDate:         string;
  subtotal:            string;
  totalDiscount:       string;
  /** Diskon membership (persen: sudah termasuk di totalDiscount; nominal: dipotong dari total) */
  membershipDiscountTotal?: string | null;
  membership?:         ({ id: string; name: string; discountType: "PERCENTAGE" | "FIXED_AMOUNT"; discountValue: string } & MemberDiscountConfig) | null;
  totalTax:            string;
  grandTotal:          string;
  totalDeposit:        string;
  paidAmount:          string;
  outstandingAmount:   string;
  /** FIN-042: total retur penjualan & uang yang dikembalikan (Penerimaan minus) */
  returnTotal?:        string;
  refundTotal?:        string;
  status:              InvoiceStatus;
  taxable:             boolean;
  inclusiveTax:        boolean;
  notes:               string | null;
  createdAt:           string;
  updatedAt:           string;
  customer?:           InvoiceCustomer;
  branch?:             InvoiceBranch;
  items?:              InvoiceLineItem[];
  invoiceDeposits?:    InvoiceDeposit[];
  payments?:           InvoicePayment[];
  /** Status kirim ke Accurate (invoice + pembayarannya) — hanya di respons detail GET /invoices/:id */
  accurateSync?:       InvoiceAccurateSync;
}

/** synced=false → penanda "Belum tersync". PENDING = menunggu worker; FAILED = ditolak, message = alasannya. */
export interface InvoiceAccurateSync {
  synced:  boolean;
  status:  "SUCCESS" | "PENDING" | "FAILED";
  message: string | null;
}

export interface Deposit {
  id:                    string;
  customerId:            string;
  appointmentId:         string | null;
  amount:                string;
  status:                DepositStatus;
  notes:                 string | null;
  /** Tanggal deposit (diisi user saat tambah; diganti tanggal bayar saat DP dibayar); null jika belum ada */
  paidAt?:               string | null;
  createdAt:             string;
  updatedAt:             string;
  usedAmount:            string;
  remainingAmount:       string;
  accurateDepositId:     string | null | undefined;
  accurateDepositNumber: string | null | undefined;
  /** FIN-041: saldo awal yang ditarik dari Accurate — tidak dikirim ulang, pembayarannya tidak bisa dihapus */
  isOpeningBalance?:     boolean;
  /** FIN-040: refund / batal setelah dibayar */
  refundedAmount?:              string | null;
  refundedAt?:                  string | null;
  refundReason?:                string | null;
  refundPaymentMethod?:         { id: string; name: string } | null;
  accurateReturnNumber?:        string | null;
  accurateRefundReceiptNumber?: string | null;
  customer?:             InvoiceCustomer;
  invoiceDeposits?:      { invoiceId: string; amountApplied: string }[];
}

// ── Input types ───────────────────────────────────────────────────────────────

export interface CreateInvoiceItemInput {
  itemId:          string;
  unitId:          string;
  qty:             number;
  price?:          number;
  discountType?:   "AMOUNT" | "PERCENT";
  discountAmount?: number;
  discountPercent?: number;
  taxable?:        boolean;
  /** true = bahan baku (internal COGS) */
  isMaterial?:     boolean;
  /** UUID shared antara layanan dan bahan bakunya */
  lineGroup?:      string | null;
}

export interface CreateInvoiceInput {
  customerId:              string;
  appointmentId?:          string;
  treatmentSessionIds?:    string[];
  items:                   CreateInvoiceItemInput[];
  deposits?:               { depositId: string; amount: number }[];
  notes?:                  string;
  taxable?:                boolean;
  inclusiveTax?:           boolean;
  membershipDiscountTotal?: number;
}

export interface UpdateInvoiceInput {
  items:         CreateInvoiceItemInput[];
  notes?:        string;
  taxable?:      boolean;
  inclusiveTax?: boolean;
  /** Sama dengan create: ada = diskon membership sudah ada di baris, backend tidak menambah lagi */
  membershipDiscountTotal?: number;
}

export interface AddPaymentInput {
  paymentMethodId: string;
  amount:          number;
  paymentDate?:    string;
  referenceNo?:    string;
  notes?:          string;
}

export interface ApplyDepositInput {
  depositId: string;
  amount:    number;
}

export interface CreateDepositInput {
  customerId:    string;
  amount:        number;
  appointmentId?: string;
  notes?:        string;
  paidAt?:       string; // YYYY-MM-DD — tanggal deposit (opsional)
}

export interface UpdateDepositInput {
  notes?:  string | null;
  amount?: number;
}

export interface CreateDepositPaymentInput {
  paymentMethodId: string;
  paidAt?:         string;
  referenceNo?:    string;
  notes?:          string;
  transferProof?:  File;
}

export interface DepositPayment {
  id:                    string;
  depositId:             string;
  paymentMethodId:       string;
  paymentNo:             string;
  amount:                string;
  paidAt:                string;
  referenceNo:           string | null;
  notes:                 string | null;
  transferProofUrl:      string | null;
  transferProofPublicId: string | null;
  accurateReceiptId:     string | null | undefined;
  createdAt:             string;
  paymentMethod?:        { id: string; name: string };
  deposit?:              Deposit;
}

export interface InvoiceListParams {
  page?:          number;
  limit?:         number;
  customerId?:    string;
  branchId?:      string;
  appointmentId?: string;
  status?:        InvoiceStatus | "";
  startDate?:     string;
  endDate?:       string;
}

export interface DepositListParams {
  page?:          number;
  limit?:         number;
  customerId?:    string;
  appointmentId?: string;
  branchId?:      string;
  status?:        DepositStatus | "";
  startDate?:     string;
  endDate?:       string;
}
