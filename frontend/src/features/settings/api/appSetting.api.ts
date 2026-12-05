import { api } from "@/lib/axios";
import type { ApiResponse } from "@/types/api";

/** ID TKU pemotong PPh 21 (22 digit) untuk file XML Coretax — Pengaturan → Tarif PPh 21 */
export const PPH21_ID_TKU_KEY = "pph21_id_tku";

export interface AppSetting {
  key:   string;
  value: string | null;
}

export const fetchAppSetting = async (key: string): Promise<AppSetting> => {
  const { data } = await api.get<ApiResponse<AppSetting>>(`/app-settings/${key}`);
  return data.data;
};

export const updateAppSetting = async (key: string, value: string): Promise<AppSetting> => {
  const { data } = await api.put<ApiResponse<AppSetting>>(`/app-settings/${key}`, { value });
  return data.data;
};
