export type CustomerGender = "MALE" | "FEMALE";

export interface MembershipOption {
  id:   string;
  name: string;
}
export type CustomerSyncStatus = "PENDING" | "SYNCED" | "FAILED";

export interface CustomerNote {
  id:         string;
  customerId: string;
  note:       string;
  createdBy:  string | null;
  createdAt:  string;
}

export interface CustomerMembership {
  id:   string;
  name: string;
}

// Kolom bertanda "?" tidak dikirim server untuk Staff Operasional (CRM-026: tanpa kontak & data pribadi)
export interface Customer {
  id:                  string;
  customerNo:          string | null;
  name:                string;
  mobilePhone?:        string | null;
  email?:              string | null;
  address?:            string | null;
  city?:               string | null;
  province?:           string | null;
  birthDate?:          string | null;
  gender:              CustomerGender | null;
  membershipId:        string | null;
  notes?:              string | null;
  isActive:            boolean;
  accurateCustomerId:  number | null;
  syncStatus:          CustomerSyncStatus;
  syncError?:          string | null;
  lastVisitAt:         string | null;
  lastSyncAt:          string | null;
  createdAt:           string;
  updatedAt:           string;
  membership:          CustomerMembership | null;
}

export interface CustomerListParams {
  page?:         number;
  limit?:        number;
  search?:       string;
  isActive?:     boolean;
  syncStatus?:   CustomerSyncStatus;
  membershipId?: string; // UUID | "none" (tanpa membership)
  hasDeposit?:   "true" | "false"; // "true" = ada sisa, "false" = tidak ada
}

export interface CreateCustomerInput {
  name:        string;
  mobilePhone?: string;
  email?:       string;
  gender?:      CustomerGender;
  birthDate?:   string;
  address?:     string;
  city?:        string;
  province?:    string;
  notes?:       string;
}

// null = kosongkan kolom opsional (B4)
export interface UpdateCustomerInput {
  name?:        string;
  mobilePhone?: string;
  email?:       string | null;
  gender?:      CustomerGender | null;
  birthDate?:   string | null;
  address?:     string | null;
  city?:        string | null;
  province?:    string | null;
  notes?:       string | null;
  isActive?:    boolean;
}
