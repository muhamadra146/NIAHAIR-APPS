// ── Branch ────────────────────────────────────────────────────────────
export interface Branch {
  id:               string;
  code:             string;
  name:             string;
  address:          string | null;
  city:             string | null;
  province:         string | null;
  phone:            string | null;
  latitude:         number | null;
  longitude:        number | null;
  radiusMeters:     number;
  isActive:         boolean;
  accurateBranchId: number | null;
  lastSyncAt:       string | null;
}

// ── Employee Role (job title) ──────────────────────────────────────────
export interface EmployeeRole {
  id:       string;
  code:     string;
  name:     string;
  isActive: boolean;
}

// ── Employee ──────────────────────────────────────────────────────────
export interface EmployeeBranchItem {
  id:        string;
  branchId:  string;
  isPrimary: boolean;
  isActive:  boolean;
  branch:    Pick<Branch, "id" | "code" | "name">;
}

export interface Employee {
  id:               string;
  name:             string;
  employeeCode:     string | null;
  phone:            string | null;
  email:            string | null;
  roleId:           string;
  homeBranchId:     string | null;
  isActive:         boolean;
  createdAt:        string;
  updatedAt:        string;
  role:             Pick<EmployeeRole, "id" | "code" | "name">;
  homeBranch:       Pick<Branch, "id" | "code" | "name"> | null;
  employeeBranches: EmployeeBranchItem[];
}

// ── User Role (system permission) ─────────────────────────────────────
export interface UserRole {
  id:       string;
  code:     string;
  name:     string;
  isActive: boolean;
}

// ── User (system account) ─────────────────────────────────────────────
export interface User {
  id:         string;
  email:      string;
  username:   string | null;
  employeeId: string;
  isActive:   boolean;
  role:       Pick<UserRole, "id" | "code" | "name">;
  employee:   Pick<Employee, "id" | "name" | "employeeCode">;
}

// ── Cash Account ──────────────────────────────────────────────────────
export interface CashAccount {
  id:                string;
  code:              string;
  name:              string;
  accurateAccountId: number | null;
  accurateAccountNo: string | null;
  isActive:          boolean;
  paymentMethods?:   { id: string; code: string; name: string }[];
}

// ── Payment Method ────────────────────────────────────────────────────
export interface PaymentMethod {
  id:            string;
  code:          string;
  name:          string;
  cashAccountId: string | null;
  isActive:      boolean;
  cashAccount:   Pick<CashAccount, "id" | "code" | "name"> | null;
}

// ── Warehouse ─────────────────────────────────────────────────────────
export interface Warehouse {
  id:                  string;
  name:                string;
  accurateWarehouseId: number | null;
  branchId:            string | null;
  isActive:            boolean;
  lastSyncAt:          string | null;
  branch:              Pick<Branch, "id" | "code" | "name"> | null;
}

// ── Shift (master data) ───────────────────────────────────────────────────────
export interface ShiftMaster {
  id:        string;
  code:      string;
  name:      string;
  startTime: string | null;
  endTime:   string | null;
  color:     string | null;
  isWorking: boolean;
  isActive:  boolean;
  isUsed:    boolean;
}
export interface CreateShiftInput {
  code:       string;
  name:       string;
  startTime?: string;
  endTime?:   string;
  color?:     string;
  isWorking?: boolean;
}
export type UpdateShiftInput = Partial<CreateShiftInput> & { isActive?: boolean };

// ── Salary Settings ───────────────────────────────────────────────────
export interface SalarySetting {
  id:                              string;
  employeeId:                      string;
  baseSalary:                      number;
  mealAllowancePerDay:             number;
  tunjangan:                       number;
  transportAllowance:              number;
  overtimeRatePerHour:             number;
  holidayRatePerDay:               number;
  lateDeductionPerMinute:          number;
  lateDeductionBracket1:           number;
  lateDeductionBracket2:           number;
  lateDeductionBracket3:           number;
  absentDeductionPerDay:           number;
  earlyLeaveDeductionPerMinute:    number;
  bpjsJhtPercent:                  number;
  bpjsJhtEmployerPercent:          number;
  bpjsJpPercent:                   number;
  bpjsJpEmployerPercent:           number;
  bpjsKesehatanEmployeePercent:    number;
  bpjsKesehatanEmployerPercent:    number;
  bpjsJkkEmployerPercent?:         number;
  bpjsJkmEmployerPercent?:         number;
  bpjsJkpEmployerPercent?:         number;
  bpjsBaseSalary?:                 number | string | null;
  effectiveDate:                   string;
  endDate:                         string | null;
  isActive:                        boolean;
  notes:                           string | null;
  createdAt:                       string;
  updatedAt:                       string;
}

export interface CreateSalaryInput {
  employeeId:                      string;
  baseSalary:                      number;
  mealAllowancePerDay?:            number;
  tunjangan?:                      number;
  transportAllowance?:             number;
  overtimeRatePerHour?:            number;
  holidayRatePerDay?:              number;
  lateDeductionPerMinute?:         number;
  lateDeductionBracket1?:          number;
  lateDeductionBracket2?:          number;
  lateDeductionBracket3?:          number;
  absentDeductionPerDay?:          number;
  earlyLeaveDeductionPerMinute?:   number;
  bpjsJhtPercent?:                 number;
  bpjsJhtEmployerPercent?:         number;
  bpjsJpPercent?:                  number;
  bpjsJpEmployerPercent?:          number;
  bpjsKesehatanEmployeePercent?:   number;
  bpjsKesehatanEmployerPercent?:   number;
  bpjsJkkEmployerPercent?:         number;
  bpjsJkmEmployerPercent?:         number;
  bpjsJkpEmployerPercent?:         number;
  bpjsBaseSalary?:                 number | null;
  effectiveDate:                   string;
  endDate?:                        string;
  isActive?:                       boolean;
  notes?:                          string;
}
export type UpdateSalaryInput = Partial<Omit<CreateSalaryInput, "employeeId">>;

// ── Holiday ────────────────────────────────────────────────────────────
export interface Holiday {
  id:        string;
  date:      string;
  name:      string;
  year:      number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateHolidayInput {
  date: string;
  name: string;
}

export interface UpdateHolidayInput {
  date?: string;
  name?: string;
}

// ── Loan (Kasbon) ─────────────────────────────────────────────────────
export type LoanStatus = "ACTIVE" | "PAID_OFF" | "CANCELLED";

export interface LoanRepayment {
  id:        string;
  loanId:    string;
  payrollId: string | null;
  amount:    number;
  paidAt:    string;
  notes:     string | null;
  createdAt: string;
}

export interface Loan {
  id:               string;
  employeeId:       string;
  branchId:         string;
  loanNo:           string;
  totalAmount:      number;
  remainingAmount:  number;
  monthlyDeduction: number;
  startDate:        string;
  endDate:          string | null;
  status:           LoanStatus;
  notes:            string | null;
  createdAt:        string;
  updatedAt:        string;
  employee: {
    id:           string;
    name:         string;
    employeeCode: string | null;
    role:         { id: string; code: string; name: string };
  };
  branch: { id: string; code: string; name: string };
  repayments: LoanRepayment[];
}

export interface CreateLoanInput {
  employeeId:       string;
  branchId:         string;
  totalAmount:      number;
  monthlyDeduction: number;
  startDate:        string;
  endDate?:         string;
  notes?:           string;
}

export interface UpdateLoanInput {
  monthlyDeduction?: number;
  endDate?:          string;
  notes?:            string;
}

export interface AddRepaymentInput {
  amount:    number;
  paidAt:    string;
  notes?:    string;
  payrollId?: string;
}

export interface LoanListParams {
  page?:       number;
  limit?:      number;
  employeeId?: string;
  branchId?:   string;
  status?:     LoanStatus;
}

// ── List params ───────────────────────────────────────────────────────
export interface EmployeeListParams   { page?: number; limit?: number; search?: string; isActive?: boolean; branchId?: string }
export interface EmployeeRoleListParams { page?: number; limit?: number; search?: string }
export interface UserListParams       { page?: number; limit?: number; search?: string; branchId?: string }
export interface BranchListParams     { page?: number; limit?: number }
export interface PaymentMethodListParams { page?: number; limit?: number; isActive?: boolean }
export interface CashAccountListParams   { page?: number; limit?: number }
export interface WarehouseListParams     { page?: number; limit?: number; branchId?: string; isActive?: boolean }

// ── Create / Update inputs ────────────────────────────────────────────
export interface CreateEmployeeInput {
  name:          string;
  roleId:        string;
  employeeCode?: string;
  phone?:        string;
  email?:        string;
  homeBranchId?: string | null;
  ktpFile?:      File | null;
  contractFile?: File | null;
}
export type UpdateEmployeeInput = Partial<CreateEmployeeInput> & { isActive?: boolean };
export interface UpdateEmployeeBranchesInput { branchIds: string[] }

export interface CreateEmployeeRoleInput { code: string; name: string }
export type UpdateEmployeeRoleInput = Partial<CreateEmployeeRoleInput> & { isActive?: boolean };

export interface CreateUserInput { username: string; employeeId: string; email: string; password: string; userRoleId: string }
// Backend menerima roleId (bukan userRoleId); email ikut tersimpan di data karyawan
export interface UpdateUserInput { username?: string; email?: string; roleId?: string }
export interface ResetPasswordInput { password: string }

export interface CreateBranchInput { code: string; name: string; address?: string; city?: string; province?: string; phone?: string; latitude?: number | null; longitude?: number | null; radiusMeters?: number }
export type UpdateBranchInput = Partial<CreateBranchInput> & { isActive?: boolean };

export interface CreatePaymentMethodInput { code: string; name: string; cashAccountId?: string }
export type UpdatePaymentMethodInput = Partial<CreatePaymentMethodInput> & { isActive?: boolean };

export interface CreateCashAccountInput { code: string; name: string; accurateAccountId?: number; accurateAccountNo?: string }
export type UpdateCashAccountInput = Partial<CreateCashAccountInput> & { isActive?: boolean };

export interface UpdateWarehouseBranchInput   { branchId: string }
export interface UpdateWarehouseAccurateInput { accurateWarehouseId: number }

// ── Leave Type ─────────────────────────────────────────────────────────
export type QuotaType = "ANNUAL" | "EVENT_BASED" | "LIFETIME";

export interface LeaveType {
  id:                  string;
  code:                string;
  name:                string;
  quotaType:           QuotaType;
  maxDaysPerYear:      number;
  isPaid:              boolean;
  unusedDayPayoutRate: number;
  isActive:            boolean;
}
export interface CreateLeaveTypeInput {
  code:                string;
  name:                string;
  quotaType?:          QuotaType;
  maxDaysPerYear?:     number;
  isPaid?:             boolean;
  unusedDayPayoutRate?: number;
}
export type UpdateLeaveTypeInput = Partial<Omit<CreateLeaveTypeInput, "code">> & { isActive?: boolean };

// ── Leave Quota ────────────────────────────────────────────────────────
export interface LeaveQuota {
  id:          string;
  employeeId:  string;
  leaveTypeId: string;
  year:        number;
  totalDays:   number;
  usedDays:    number;
  /** Hari kerja cuti yang masih menunggu persetujuan */
  pendingDays?:   number;
  /** Sisa jatah = jatah − terpakai − menunggu persetujuan */
  remainingDays?: number;
  employee:    { id: string; name: string; employeeCode: string | null };
  leaveType:   { id: string; code: string; name: string; quotaType: QuotaType; maxDaysPerYear: number; isPaid: boolean };
}
export interface AssignQuotaInput {
  employeeId:  string;
  leaveTypeId: string;
  year:        number;
  totalDays:   number;
}
export interface LeaveQuotaParams {
  employeeId?: string;
  year?:       number;
}

// ── Membership ─────────────────────────────────────────────────────────
export type DiscountType = "PERCENTAGE" | "FIXED_AMOUNT";

export interface Membership {
  id:           string;
  name:         string;
  price:        string;
  durationDays: number;
  discountType:  DiscountType;
  discountValue: string;
  /** Kategori item yang dapat diskon (kategori induk mencakup sub-kategorinya) */
  discountCategories?: { categoryId: string; category: { id: string; name: string; parentId: string | null } }[];
  /** Paket nonaktif tidak bisa dipilih untuk pelanggan (CRM-014, 2026-10-19) */
  isActive:     boolean;
  createdAt:    string;
  updatedAt:    string;
}

export interface CreateMembershipInput {
  name:         string;
  price:        number;
  durationDays: number;
  discountType:  DiscountType;
  discountValue: number;
  categoryIds?:  string[];
}

export type UpdateMembershipInput = Partial<CreateMembershipInput> & { isActive?: boolean };

export interface MembershipListParams {
  page?:  number;
  limit?: number;
  /** Kosong = semua paket */
  isActive?: boolean;
}

export interface CustomerMembershipRecord {
  id:          string;
  customerId:  string;
  membershipId: string;
  startDate:   string;
  endDate:     string;
  status:      "ACTIVE" | "EXPIRED" | "CANCELLED";
  membership:  Membership;
}

// ── Omset Bonus Tier ──────────────────────────────────────────────────
export interface OmsetBonusTier {
  id:           string;
  employeeId:   string;
  minimumOmset: number;
  percentage:   number;
  sortOrder:    number;
  createdAt:    string;
  updatedAt:    string;
}

export interface CreateOmsetBonusTierInput {
  minimumOmset: number;
  percentage:   number;
  sortOrder?:   number;
}

export interface UpdateOmsetBonusTierInput {
  minimumOmset?: number;
  percentage?:   number;
  sortOrder?:    number;
}

// ── Tarif PPh 21 per tahun pajak (PAY-037) ─────────────────────────────
/** Satu baris tarif: batas atas bruto/PKP (null = di atas batas terakhir) & tarif % */
export interface TaxBracket {
  upTo: number | null;
  rate: number;
}

export interface TaxSettingInput {
  year:                   number;
  ptkpSelf:               number;
  ptkpMarried:            number;
  ptkpDependent:          number;
  maxDependents:          number;
  positionCostPercent:    number;
  positionCostMonthlyMax: number;
  pasal17Brackets:        TaxBracket[];
  terA:                   TaxBracket[];
  terB:                   TaxBracket[];
  terC:                   TaxBracket[];
}

/** Dari API: kolom Decimal dikirim sebagai string */
export interface TaxSetting extends Omit<TaxSettingInput, "ptkpSelf" | "ptkpMarried" | "ptkpDependent" | "positionCostPercent" | "positionCostMonthlyMax"> {
  id:                     string;
  ptkpSelf:               string | number;
  ptkpMarried:            string | number;
  ptkpDependent:          string | number;
  positionCostPercent:    string | number;
  positionCostMonthlyMax: string | number;
  updatedAt:              string;
}

// ── Payroll GL Account Mapping ─────────────────────────────────────────
export type PayrollGlCategory =
  | "gaji"
  | "tunjangan_makan"
  | "tunjangan_transport"
  | "tunjangan_lain"
  | "bpjs_perusahaan"
  | "beban_thr"
  | "beban_bonus"
  | "beban_rapel"
  | "hutang_bpjs"
  | "hutang_pph21"
  | "kasbon"
  | "koreksi_gaji"
  | "potongan_lain"
  | "kas_bank";

export interface PayrollGlAccount {
  id:          string;
  category:    PayrollGlCategory;
  label:       string;
  type:        "DEBIT" | "CREDIT";
  glAccountId: string | null;
  glAccount:   { id: string; number: string | null; name: string; category: string | null } | null;
}

export interface SavePayrollGlAccountsInput {
  mappings: Array<{
    category:    PayrollGlCategory;
    glAccountId: string | null;
  }>;
}
