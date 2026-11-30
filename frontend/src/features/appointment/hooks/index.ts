import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import { linkDepositToAppointment } from "@/features/invoice/api";
import {
  fetchAppointments,
  fetchAppointment,
  createAppointment,
  updateAppointment,
  changeAppointmentStatus,
  rescheduleAppointment,
  deleteAppointment,
  uploadAppointmentPhoto,
} from "../api/appointment.api";
import type { PendingPhoto } from "../components/AppointmentForm";
import type { CreateAppointmentFormValues } from "../schemas/appointment.schema";
import type {
  AppointmentListParams,
  CreateAppointmentInput,
  UpdateAppointmentInput,
  ChangeStatusInput,
  RescheduleInput,
} from "../types";

export const useAppointments = (params: AppointmentListParams, enabled = true) =>
  useQuery({
    queryKey: ["appointments", params],
    queryFn:  () => fetchAppointments(params),
    enabled,
  });

export const useAppointment = (id: string) =>
  useQuery({
    queryKey: ["appointments", id],
    queryFn:  () => fetchAppointment(id),
    enabled:  Boolean(id),
    staleTime: 0,
  });

export const useCreateAppointment = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateAppointmentInput) => createAppointment(input),
    onSuccess:  () => { qc.invalidateQueries({ queryKey: ["appointments"] }); },
  });
};

/**
 * Simpan form "Booking Baru" (AppointmentCreateForm): buat booking, lalu unggah foto & tautkan deposit.
 * Dipakai halaman Booking dan tombol "+ Booking" di detail pelanggan.
 * submit() → true bila booking berhasil dibuat; pesan gagal ada di `error`.
 */
export const useSubmitNewAppointment = () => {
  const createMutation = useCreateAppointment();
  const [error, setError] = useState<string | null>(null);

  async function submit(values: CreateAppointmentFormValues, photos: PendingPhoto[], depositId: string | null): Promise<boolean> {
    setError(null);
    try {
      const appointment = await createMutation.mutateAsync({
        customerId:         values.customerId,
        visitDate:          values.visitDate,
        startTime:          values.startTime,
        endTime:            values.endTime,
        type:               values.type,
        homeServiceAddress: values.homeServiceAddress || undefined,
        notes:              values.notes || undefined,
        estimatedTotal:     (values.services?.length ?? 0) > 0 ? undefined : values.estimatedTotal,
        services:           values.services?.map((s) => ({
          itemId: s.itemId,
          qty:    Number(s.qty),
          price:  Number(s.price),
        })),
        staffsBySlot: values.staffsBySlot?.length ? values.staffsBySlot : undefined,
      });

      if (appointment?.id) {
        photos.forEach((p) => uploadAppointmentPhoto(appointment.id, p.file, p.type).catch(() => {}));
        if (depositId) linkDepositToAppointment(depositId, appointment.id).catch(() => {});
      }
      return true;
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Gagal membuat booking");
      return false;
    }
  }

  return { submit, isPending: createMutation.isPending, error, clearError: () => setError(null) };
};

export const useUpdateAppointment = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateAppointmentInput) => updateAppointment(id, input),
    onSuccess:  (data) => {
      qc.setQueryData(["appointments", id], data);
      qc.invalidateQueries({ queryKey: ["appointments"] });
    },
  });
};

export const useChangeAppointmentStatus = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: ChangeStatusInput) => changeAppointmentStatus(id, input),
    onSuccess:  (data) => {
      qc.setQueryData(["appointments", id], data);
      qc.invalidateQueries({ queryKey: ["appointments"] });
    },
  });
};

export const useRescheduleAppointment = (id: string) => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RescheduleInput) => rescheduleAppointment(id, input),
    onSuccess:  (data) => {
      qc.setQueryData(["appointments", id], data);
      qc.invalidateQueries({ queryKey: ["appointments"] });
    },
  });
};

export const useDeleteAppointment = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteAppointment(id),
    onSuccess:  () => { qc.invalidateQueries({ queryKey: ["appointments"] }); },
    onError:    (err: Error) => toast.error(err.message),
  });
};
