// File KTP/kontrak karyawan kini di R2 privat (ADR-101, keputusan owner 2026-11-29):
// PDF dikenali dari link sementara, dan dibuka langsung (tidak lewat Google Docs Viewer).
import { describe, expect, test } from "vitest";
import { isPdfUrl } from "./employeeInput";

describe("isPdfUrl", () => {
  test("link sementara R2 untuk PDF", () => {
    expect(isPdfUrl("https://acc.r2.cloudflarestorage.com/niahair-files/employees/2026/11/x.pdf?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=abc")).toBe(true);
  });

  test("foto (JPG) bukan PDF", () => {
    expect(isPdfUrl("https://acc.r2.cloudflarestorage.com/niahair-files/employees/2026/11/x.jpg?X-Amz-Signature=abc")).toBe(false);
  });
});
