import { api } from "@/lib/axios";
import type { ApiResponse, PaginatedResponse } from "@/types/api";
import type {
  Customer,
  CustomerListParams,
  CreateCustomerInput,
  UpdateCustomerInput,
  MembershipOption,
} from "../types";

export async function fetchCustomers(params: CustomerListParams = {}): Promise<PaginatedResponse<Customer>> {
  const { data } = await api.get<ApiResponse<PaginatedResponse<Customer>>>("/customers", { params });
  return data.data;
}

export async function fetchCustomer(id: string): Promise<Customer> {
  const { data } = await api.get<ApiResponse<Customer>>(`/customers/${id}`);
  return data.data;
}

export async function createCustomer(input: CreateCustomerInput): Promise<Customer> {
  // Backend mengirim pelanggan langsung di `data` (created(res, customer, message))
  const { data } = await api.post<ApiResponse<Customer>>("/customers", input);
  return data.data;
}

export async function updateCustomer(id: string, input: UpdateCustomerInput): Promise<Customer> {
  const { data } = await api.put<ApiResponse<Customer>>(`/customers/${id}`, input);
  return data.data;
}

/** Kirim ulang pelanggan ke Accurate (tombol "Coba lagi") */
export async function syncCustomerToAccurate(id: string): Promise<string> {
  const { data } = await api.post<ApiResponse<unknown>>(`/customers/${id}/sync/accurate`);
  return data.message;
}

export async function fetchMembershipOptions(): Promise<MembershipOption[]> {
  const { data } = await api.get<ApiResponse<PaginatedResponse<MembershipOption>>>("/memberships", {
    params: { limit: 100 },
  });
  return data.data.data ?? [];
}
