import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { AccurateSyncBadge } from "./AccurateSyncBadge";

afterEach(cleanup);

// Permintaan owner 2026-12-09: penanda "Belum tersync" di samping nomor & status invoice.

const PPN_ERR = "Invoice: PPN belum diatur di master item Accurate: 101302 WESTERN FULL COLOR 1.";

describe("AccurateSyncBadge", () => {
  it("tersync / data tidak ada → tidak tampil", () => {
    const { container: a } = render(<AccurateSyncBadge sync={{ synced: true, status: "SUCCESS", message: null }} />);
    expect(a.innerHTML).toBe("");
    const { container: b } = render(<AccurateSyncBadge sync={undefined} />);
    expect(b.innerHTML).toBe("");
  });

  it("gagal → 'Belum tersync' dengan alasan & cara kirim ulang di tooltip", () => {
    render(<AccurateSyncBadge sync={{ synced: false, status: "FAILED", message: PPN_ERR }} />);
    const badge = screen.getByRole("status");
    expect(badge.textContent).toContain("Belum tersync");
    expect(badge.getAttribute("title")).toContain(PPN_ERR);
    expect(badge.getAttribute("title")).toContain("Antrian Sync");
  });

  it("menunggu → 'Belum tersync' dengan keterangan menunggu", () => {
    render(<AccurateSyncBadge sync={{ synced: false, status: "PENDING", message: null }} />);
    const badge = screen.getByRole("status");
    expect(badge.textContent).toContain("Belum tersync");
    expect(badge.getAttribute("title")).toMatch(/menunggu/i);
  });
});
