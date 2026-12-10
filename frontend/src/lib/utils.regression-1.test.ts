import { describe, it, expect, vi, afterEach } from "vitest";
import { randomId } from "./utils";

// Regresi 2026-12-09: staf membuka aplikasi lewat IP LAN (http://192.168.x.x:5173) — bukan secure
// context — sehingga crypto.randomUUID tidak ada. Klik layanan/produk di dialog Buat Invoice
// melempar "crypto.randomUUID is not a function" dan baris tidak pernah masuk (tombol tetap mati).

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => vi.unstubAllGlobals());

describe("randomId", () => {
  it("tetap jalan tanpa crypto.randomUUID (http lewat IP LAN)", () => {
    const real = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: real.getRandomValues.bind(real) });
    const ids = Array.from({ length: 200 }, () => randomId());
    ids.forEach((id) => expect(id).toMatch(UUID_V4));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("memakai crypto.randomUUID bila tersedia (HTTPS / localhost)", () => {
    const real = globalThis.crypto;
    const randomUUID = vi.fn(() => "11111111-1111-4111-8111-111111111111");
    vi.stubGlobal("crypto", { getRandomValues: real.getRandomValues.bind(real), randomUUID });
    expect(randomId()).toBe("11111111-1111-4111-8111-111111111111");
    expect(randomUUID).toHaveBeenCalledOnce();
  });
});

describe("penjaga: crypto.randomUUID tidak dipanggil langsung", () => {
  it("kode aplikasi memakai randomId() dari lib/utils", () => {
    const sources = import.meta.glob(["/src/**/*.{ts,tsx}", "!/src/**/*.test.{ts,tsx}", "!/src/lib/utils.ts"], {
      query: "?raw", import: "default", eager: true,
    }) as Record<string, string>;
    const offenders = Object.entries(sources)
      .filter(([, code]) => /crypto\.randomUUID\s*\(/.test(code))
      .map(([file]) => file);
    expect(offenders).toEqual([]);
  });
});
