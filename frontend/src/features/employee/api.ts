import { api } from "@/lib/axios";
import type { ApiResponse, PaginatedResponse } from "@/types/api";
import type {
  Employee,
  EmployeeRole,
  SalarySetting,
  EmployeeListParams,
  CreateEmployeeInput,
  UpdateEmployeeInput,
  UploadEmployeeFilesInput,
  UpdateEmployeeBranchesInput,
  CreateSalarySettingInput,
  UpdateSalarySettingInput,
} from "./types";

// ── Employees ─────────────────────────────────────────────────────────────────

export async function fetchEmployees(
  params: EmployeeListParams = {},
): Promise<PaginatedResponse<Employee>> {
  const { data } = await api.get<ApiResponse<PaginatedResponse<Employee>>>(
    "/employees",
    { params },
  );
  return data.data;
}

export async function fetchEmployee(id: string): Promise<Employee> {
  const { data } = await api.get<ApiResponse<Employee>>(`/employees/${id}`);
  return data.data;
}

export type EmployeeFileKind = "ktp" | "contract";

/**
 * Link unduhan sementara file KTP / kontrak (no. 28). Bucket R2 tidak mengizinkan fetch dari
 * halaman (CORS), jadi backend memberi link yang membuat browser langsung menyimpan file.
 */
export async function fetchEmployeeFileDownloadUrl(id: string, kind: EmployeeFileKind): Promise<string> {
  const { data } = await api.get<ApiResponse<{ url: string }>>(`/employees/${id}/files/${kind}/download`);
  return data.data.url;
}

/** Mulai unduhan di tab yang sama (respons "attachment" tidak meninggalkan halaman) */
export function startDownload(url: string) {
  const a = document.createElement("a");
  a.href = url;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function createEmployee(input: CreateEmployeeInput): Promise<Employee> {
  const { data } = await api.post<ApiResponse<Employee>>("/employees", input);
  return data.data;
}

export async function updateEmployee(
  id: string,
  input: UpdateEmployeeInput,
): Promise<Employee> {
  const { data } = await api.put<ApiResponse<Employee>>(`/employees/${id}`, input);
  return data.data;
}

export async function uploadEmployeeFiles(
  id: string,
  input: UploadEmployeeFilesInput,
): Promise<Employee> {
  const fd = new FormData();
  if (input.ktpFile)      fd.append("ktpFile",      input.ktpFile);
  if (input.contractFile) fd.append("contractFile", input.contractFile);
  const { data } = await api.patch<ApiResponse<Employee>>(`/employees/${id}/files`, fd, {
    // Remove default Content-Type so browser sets multipart/form-data + boundary automatically
    transformRequest: [(reqData, headers) => {
      if (headers) {
        delete (headers as Record<string, unknown>)["Content-Type"];
        delete (headers as Record<string, unknown>)["content-type"];
      }
      return reqData;
    }],
  });
  return data.data;
}

export async function deactivateEmployee(id: string): Promise<void> {
  await api.patch(`/employees/${id}/deactivate`);
}

export async function deleteEmployee(id: string): Promise<void> {
  await api.delete(`/employees/${id}`);
}

export async function updateEmployeeBranches(
  id: string,
  input: UpdateEmployeeBranchesInput,
): Promise<Employee> {
  const { data } = await api.patch<ApiResponse<Employee>>(`/employees/${id}/branches`, input);
  return data.data;
}

// ── Impor Excel (EMP-037) ─────────────────────────────────────────────────────

export type ImportRows = Record<string, string | number | null>[];

export async function importEmployees(
  rows: ImportRows,
): Promise<{ count: number; employees: { id: string; employeeCode: string; name: string }[] }> {
  const { data } = await api.post<ApiResponse<{ count: number; employees: { id: string; employeeCode: string; name: string }[] }>>(
    "/employees/import", { rows },
  );
  return data.data;
}

export async function importSalarySettings(rows: ImportRows): Promise<{ count: number }> {
  const { data } = await api.post<ApiResponse<{ count: number }>>("/salary-settings/import", { rows });
  return data.data;
}

// ── Employee Roles ────────────────────────────────────────────────────────────

export async function fetchEmployeeRoles(): Promise<EmployeeRole[]> {
  const { data } = await api.get<ApiResponse<{ data: EmployeeRole[] }>>("/employee-roles");
  return data.data.data;
}

export async function fetchNextEmployeeCode(): Promise<string> {
  const { data } = await api.get<ApiResponse<{ code: string }>>("/employees/next-code");
  return data.data.code;
}

// ── Salary Settings ───────────────────────────────────────────────────────────

export async function fetchSalarySettings(employeeId: string): Promise<SalarySetting[]> {
  const { data } = await api.get<ApiResponse<SalarySetting[]>>(
    `/salary-settings/employee/${employeeId}`,
  );
  return data.data;
}

export async function fetchActiveSalarySetting(employeeId: string): Promise<SalarySetting | null> {
  try {
    const { data } = await api.get<ApiResponse<SalarySetting>>(
      `/salary-settings/employee/${employeeId}/active`,
    );
    return data.data;
  } catch {
    return null;
  }
}

export async function createSalarySetting(
  input: CreateSalarySettingInput,
): Promise<SalarySetting> {
  const { data } = await api.post<ApiResponse<SalarySetting>>("/salary-settings", input);
  return data.data;
}

export async function updateSalarySetting(
  id: string,
  input: UpdateSalarySettingInput,
): Promise<SalarySetting> {
  const { data } = await api.put<ApiResponse<SalarySetting>>(
    `/salary-settings/${id}`,
    input,
  );
  return data.data;
}
