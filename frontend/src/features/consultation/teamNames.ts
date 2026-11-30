import type { ConsultationNote } from "./types";

/**
 * Nama tim yang mengerjakan invoice catatan ini, untuk kepala formulir Catatan Klien.
 * Sumber utama: Input Pekerjaan (jobAssignments). Penugasan lama (assignments) tetap dibaca
 * bila ada. Nama yang sama hanya ditulis sekali, urut sesuai data.
 */
export function noteTeamNames(invoice: ConsultationNote["invoice"] | null | undefined): string[] {
  const names = (invoice?.treatmentSessions ?? []).flatMap((s) =>
    s.treatmentItems.flatMap((ti) => [
      ...(ti.jobAssignments ?? []).map((a) => a.employee?.name),
      ...(ti.assignments ?? []).map((a) => a.employee?.name),
    ]),
  );
  return [...new Set(names.filter((n): n is string => !!n))];
}
