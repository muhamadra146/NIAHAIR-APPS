// Kepala formulir Catatan Klien: nama tim yang mengerjakan (keputusan owner 2026-11-26).
// Sebelumnya selalu kosong karena hanya membaca penugasan lama yang tidak lagi diisi.
import { describe, expect, test } from "vitest";
import { noteTeamNames } from "./teamNames";

const emp = (name: string) => ({ employee: { id: name, name, employeeCode: name }, slotKey: null });

describe("noteTeamNames", () => {
  test("nama dari Input Pekerjaan tampil walau penugasan lama kosong", () => {
    const invoice = {
      treatmentSessions: [{ treatmentItems: [
        { assignments: [], jobAssignments: [{ employee: { id: "e1", name: "SARI" } }, { employee: { id: "e2", name: "DEWI" } }] },
        { assignments: [], jobAssignments: [{ employee: { id: "e1", name: "SARI" } }] },
      ] }],
    };
    expect(noteTeamNames(invoice as never)).toEqual(["SARI", "DEWI"]);
  });

  test("penugasan lama tetap terbaca, nama ganda ditulis sekali", () => {
    const invoice = {
      treatmentSessions: [{ treatmentItems: [
        { assignments: [emp("RINA"), emp("SARI")], jobAssignments: [{ employee: { id: "e1", name: "SARI" } }] },
      ] }],
    };
    expect(noteTeamNames(invoice as never)).toEqual(["SARI", "RINA"]);
  });

  test("belum ada Input Pekerjaan / data lama tanpa jobAssignments → kosong", () => {
    expect(noteTeamNames({ treatmentSessions: [{ treatmentItems: [{ assignments: [] }] }] } as never)).toEqual([]);
    expect(noteTeamNames({ treatmentSessions: [] } as never)).toEqual([]);
    expect(noteTeamNames(undefined)).toEqual([]);
  });
});
