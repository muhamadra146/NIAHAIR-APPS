import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Download, FileSpreadsheet, Info, X } from "lucide-react";
import { PageContainer }  from "@/components/layout/PageContainer";
import { Button }         from "@/components/ui/button";
import { useAllBranches } from "@/features/settings/hooks";
import { fetchAppSetting, PPH21_ID_TKU_KEY } from "@/features/settings/api/appSetting.api";
import { useAuthStore }   from "@/stores/authStore";
import { exportXLSX, downloadTextFile, type XlsxColumn } from "@/lib/export";
import { toast }          from "@/lib/toast";
import { toWibDateStr }   from "@/lib/utils";
import { usePph21Monthly, usePph21Annual } from "../hooks";
import { fetchPph21CoretaxXml } from "../api/payroll.api";
import type { CoretaxDocument, CoretaxXmlResult } from "../types";
import { fmtTaxPeriod } from "../types";

// Laporan PPh 21 (PAY-037) — bukti potong e-Bupot di Coretax.
//   Bulanan : BPMP (pegawai tetap, masa Jan–Nov) / BP21 (tidak tetap)
//   Tahunan : A1 (masa terakhir: Desember / resign)
//   PPh 21 berlaku mulai masa Januari 2027; masa sebelumnya kosong (mode uji coba dihapus 2026-11-14)
// File XML dibuat backend sesuai template resmi DJP (BPMP v.3, BP21 v.4, BPA1) lalu diunggah ke Coretax.
// Excel berisi data yang sama untuk dicek; ID TKU pemotong diisi di Pengaturan → Tarif PPh 21.

const PPH21_START_PERIOD = "2027-01";

const fmtRp = (n: number) =>
  new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", minimumFractionDigits: 0 }).format(n);
const fmtDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-");
  return `${d}/${m}/${y}`;
};
const pct = (n: number | null) => (n == null ? "—" : `${String(n).replace(".", ",")}%`);

const filterCls =
  "h-9 rounded-xl border border-slate-200 bg-white shadow-sm text-sm transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-ring/30";
const thCls = "px-3 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap";
const tdCls = "px-3 py-3 whitespace-nowrap";

// ── Excel pengecekan ──────────────────────────────────────────────────────────
// Kolom = kolom converter resmi DJP (judul & urutan sama, key = nama elemen XML), lalu kolom bantu
// untuk dicek (tidak ada di template). Isinya sama persis dengan file XML.

const CORETAX_COLUMNS: Record<CoretaxDocument, XlsxColumn[]> = {
  BPMP: [
    { key: "TaxPeriodMonth",            header: "Masa Pajak",           type: "number" },
    { key: "TaxPeriodYear",             header: "Tahun Pajak",          type: "number" },
    { key: "CounterpartOpt",            header: "Status Pegawai" },
    { key: "CounterpartTin",            header: "NPWP/NIK/TIN",         type: "text", width: 20 },
    { key: "CounterpartPassport",       header: "Nomor Passport" },
    { key: "StatusTaxExemption",        header: "Status" },
    { key: "Position",                  header: "Posisi",               width: 18 },
    { key: "TaxCertificate",            header: "Sertifikat/Fasilitas" },
    { key: "TaxObjectCode",             header: "Kode Objek Pajak",     type: "text" },
    { key: "Gross",                     header: "Penghasilan Kotor",    type: "money" },
    { key: "Rate",                      header: "Tarif",                type: "number" },
    { key: "IDPlaceOfBusinessActivity", header: "ID TKU",               type: "text", width: 26 },
    { key: "WithholdingDate",           header: "Tgl Pemotongan",       type: "text" },
  ],
  BP21: [
    { key: "TaxPeriodMonth",                             header: "Masa Pajak",                  type: "number" },
    { key: "TaxPeriodYear",                              header: "Tahun Pajak",                 type: "number" },
    { key: "CounterpartTin",                             header: "NPWP",                        type: "text", width: 20 },
    { key: "IDPlaceOfBusinessActivityOfIncomeRecipient", header: "ID TKU Penerima Penghasilan", type: "text", width: 26 },
    { key: "StatusTaxExemption",                         header: "Status PTKP" },
    { key: "TaxCertificate",                             header: "Fasilitas" },
    { key: "TaxObjectCode",                              header: "Kode Objek Pajak",            type: "text" },
    { key: "Gross",                                      header: "Penghasilan",                 type: "money" },
    { key: "Deemed",                                     header: "Deemed",                      type: "number" },
    { key: "Rate",                                       header: "Tarif",                       type: "number" },
    { key: "Document",                                   header: "Jenis Dok. Referensi" },
    { key: "DocumentNumber",                             header: "Nomor Dok. Referensi",        type: "text", width: 24 },
    { key: "DocumentDate",                               header: "Tanggal Dok. Referensi",      type: "text" },
    { key: "IDPlaceOfBusinessActivity",                  header: "ID TKU Pemotong",             type: "text", width: 26 },
    { key: "WithholdingDate",                            header: "Tanggal Pemotongan",          type: "text" },
  ],
  BPA1: [
    { key: "WorkForSecondEmployer",        header: "Pemberi Kerja Selanjutnya" },
    { key: "TaxPeriodMonthStart",          header: "Masa Pajak Awal",                    type: "number" },
    { key: "TaxPeriodMonthEnd",            header: "Masa Pajak Akhir",                   type: "number" },
    { key: "TaxPeriodYear",                header: "Tahun Pajak",                        type: "number" },
    { key: "CounterpartOpt",               header: "WNI/WNA" },
    { key: "CounterpartPassport",          header: "No. Paspor" },
    { key: "CounterpartTin",               header: "NPWP",                               type: "text", width: 20 },
    { key: "TaxExemptOpt",                 header: "Status PTKP" },
    { key: "CounterpartPosition",          header: "Posisi",                             width: 18 },
    { key: "TaxObjectCode",                header: "Kode Objek Pajak",                   type: "text" },
    { key: "StatusOfWithholding",          header: "Status Bukti Potong" },
    { key: "NumberOfMonths",               header: "Jumlah Bulan Bekerja",               type: "number" },
    { key: "SalaryPensionJhtTht",          header: "Gaji",                               type: "money" },
    { key: "GrossUpOpt",                   header: "Opsi Gross Up" },
    { key: "IncomeTaxBenefit",             header: "Tunjangan PPh",                      type: "money" },
    { key: "OtherBenefit",                 header: "Tunjangan Lainnya / Lembur",         type: "money" },
    { key: "Honorarium",                   header: "Honorarium",                         type: "money" },
    { key: "InsurancePaidByEmployer",      header: "Asuransi",                           type: "money" },
    { key: "Natura",                       header: "Natura",                             type: "money" },
    { key: "TantiemBonusThr",              header: "Tantiem, Bonus, Gratifikasi, THR",   type: "money" },
    { key: "PensionContributionJhtThtFee", header: "Iuran Pensiun atau Biaya THT/JHT",   type: "money" },
    { key: "Zakat",                        header: "Zakat",                              type: "money" },
    { key: "PrevWhTaxSlip",                header: "Nomor Bukti Potong Sebelumnya" },
    { key: "TaxCertificate",               header: "Fasilitas Pajak" },
    { key: "Article21IncomeTax",           header: "PPh Pasal 21*",                      type: "money" },
    { key: "IDPlaceOfBusinessActivity",    header: "ID TKU Pemotong",                    type: "text", width: 26 },
    { key: "WithholdingDate",              header: "Tanggal Pemotongan",                 type: "text" },
  ],
};

const MONTHLY_CHECK: XlsxColumn[] = [{ key: "chk_pph21", header: "PPh 21 hitungan aplikasi (cek)", type: "money" }];
const CHECK_COLUMNS: Record<CoretaxDocument, XlsxColumn[]> = {
  BPMP: MONTHLY_CHECK,
  BP21: MONTHLY_CHECK,
  BPA1: [
    { key: "chk_gross",          header: "Bruto Setahun (cek)",            type: "money" },
    { key: "chk_positionCost",   header: "Biaya Jabatan (cek)",            type: "money" },
    { key: "chk_neto",           header: "Neto Setahun (cek)",             type: "money" },
    { key: "chk_ptkp",           header: "PTKP (cek)",                     type: "money" },
    { key: "chk_pkp",            header: "PKP (cek)",                      type: "money" },
    { key: "chk_annualTax",      header: "PPh 21 Setahun (cek)",           type: "money" },
    { key: "chk_withheldBefore", header: "Dipotong Masa Sebelumnya (cek)", type: "money" },
    { key: "chk_finalPeriodTax", header: "PPh Masa Terakhir (cek)",        type: "money" },
  ],
};

function exportCoretaxExcel(res: CoretaxXmlResult, baseName: string) {
  const rows = res.records.map((r) => ({
    ...r.fields,
    name:         r.employee.name,
    employeeCode: r.employee.employeeCode,
    ...Object.fromEntries(Object.entries(r.check).map(([k, v]) => [`chk_${k}`, Math.round(v)])),
  }));
  return exportXLSX(rows, `${baseName}-cek`, [
    ...CORETAX_COLUMNS[res.document],
    { key: "name",         header: "Nama (cek)",          width: 28 },
    { key: "employeeCode", header: "Kode Karyawan (cek)", type: "text" },
    ...CHECK_COLUMNS[res.document],
  ], { sheetName: res.document });
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

type ServerError = { response?: { data?: { message?: string; errors?: { message: string }[] } } };

// ── Page ──────────────────────────────────────────────────────────────────────

type Tab = "monthly" | "annual";

export function Pph21ReportPage() {
  const { branchId: sessionBranchId } = useAuthStore();
  const { data: branches = [] }       = useAllBranches();

  const today       = toWibDateStr();
  const currentYear = Number(today.slice(0, 4));
  const yearOptions = Array.from({ length: 4 }, (_, i) => String(Math.max(currentYear, 2027) - i)).filter((y) => Number(y) >= 2027);

  const [tab,       setTab]       = useState<Tab>("monthly");
  const [taxPeriod, setTaxPeriod] = useState(today.slice(0, 7));
  const [year,      setYear]      = useState(yearOptions[0] ?? "2027");
  const [branchId,  setBranchId]  = useState(sessionBranchId ?? "");
  const [busy,      setBusy]      = useState<string | null>(null);
  const [problems,  setProblems]  = useState<{ title: string; items: string[] } | null>(null);

  const monthly = usePph21Monthly({ taxPeriod, branchId: branchId || undefined }, tab === "monthly");
  const annual  = usePph21Annual({ year, branchId: branchId || undefined }, tab === "annual");
  const tkuQuery = useQuery({
    queryKey: ["app-setting", PPH21_ID_TKU_KEY],
    queryFn:  () => fetchAppSetting(PPH21_ID_TKU_KEY),
  });
  const idTku = tkuQuery.data?.value && /^\d{22}$/.test(tkuQuery.data.value) ? tkuQuery.data.value : null;

  // File XML (unggah ke Coretax) atau Excel pengecekan — isi sama, dari backend
  async function runExport(document: CoretaxDocument, format: "xml" | "xlsx") {
    setBusy(`${document}-${format}`);
    setProblems(null);
    try {
      const res = await fetchPph21CoretaxXml(
        document === "BPA1"
          ? { document, year, branchId: branchId || undefined }
          : { document, taxPeriod, branchId: branchId || undefined },
      );
      const branchName = branches.find((b) => b.id === branchId)?.name;
      const baseName   = res.fileName.replace(/\.xml$/, "") + (branchName ? `-${slug(branchName)}` : "");
      if (format === "xml") {
        downloadTextFile(res.xml, `${baseName}.xml`, "application/xml");
        toast.success(`${res.count} bukti potong ${document} — ${baseName}.xml`);
      } else {
        await exportCoretaxExcel(res, baseName);
      }
      if (res.skipped.length > 0) {
        toast.warning(`Tidak dibuatkan bukti potong (bruto Rp0): ${res.skipped.map((s) => s.employee).join(", ")}`, { duration: 10000 });
      }
    } catch (err) {
      const data  = (err as ServerError).response?.data;
      const items = (data?.errors ?? []).map((e) => e.message);
      if (items.length > 0) setProblems({ title: data?.message ?? "Data belum lengkap", items });
      else toast.error(data?.message ?? (err as Error).message ?? "Gagal membuat file");
    } finally {
      setBusy(null);
    }
  }

  const exportButtons = (document: CoretaxDocument, label: string, disabled: boolean) => (
    <div className="flex gap-1.5">
      <Button size="sm" className="gap-1.5" disabled={disabled || !idTku || busy !== null} onClick={() => runExport(document, "xml")}>
        <Download className="h-4 w-4" /> {busy === `${document}-xml` ? "Membuat…" : `XML ${label}`}
      </Button>
      <Button variant="outline" size="sm" className="gap-1.5" disabled={disabled || !idTku || busy !== null} onClick={() => runExport(document, "xlsx")}>
        <FileSpreadsheet className="h-4 w-4" /> {busy === `${document}-xlsx` ? "Membuat…" : `Excel ${label}`}
      </Button>
    </div>
  );

  const beforeStart = taxPeriod < PPH21_START_PERIOD;
  const mData = monthly.data;
  const aData = annual.data;
  const bpmpCount = mData?.data.filter((r) => r.document === "BPMP").length ?? 0;
  const bp21Count = mData?.data.filter((r) => r.document === "BP21").length ?? 0;
  const a1InMonth = mData?.data.filter((r) => r.document === "A1").length ?? 0;
  const missingNik  = (tab === "monthly" ? mData?.data : aData?.data)?.filter((r) => !r.employee.nikKtp).length ?? 0;

  return (
    <PageContainer>
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">Laporan PPh 21</h1>
          <p className="text-sm text-muted-foreground">File XML bukti potong e-Bupot untuk Coretax — bulanan (BPMP / BP21) dan tahunan (A1)</p>
        </div>

        {/* Tabs */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 shadow-sm">
          {([["monthly", "Bulanan (BPMP)"], ["annual", "Tahunan (A1)"]] as const).map(([value, label]) => (
            <button key={value} type="button" onClick={() => setTab(value)}
              className={`h-8 rounded-lg px-3 text-sm font-medium transition-colors ${
                tab === value ? "bg-primary text-primary-foreground" : "text-slate-500 hover:text-slate-700"
              }`}>
              {label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400 mb-1">{tab === "monthly" ? "Masa Pajak" : "Tahun Pajak"}</p>
            {tab === "monthly" ? (
              <input type="month" value={taxPeriod} onChange={(e) => setTaxPeriod(e.target.value)} className={`${filterCls} px-3 w-auto`} />
            ) : (
              <select value={year} onChange={(e) => setYear(e.target.value)} className={`${filterCls} px-3 w-28`}>
                {yearOptions.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            )}
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400 mb-1">Cabang</p>
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className={`${filterCls} px-3 w-44`}>
              <option value="">Semua Cabang</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            {tab === "monthly" && mData && (
              <>
                {exportButtons("BPMP", "BPMP", bpmpCount === 0)}
                {bp21Count > 0 && exportButtons("BP21", "BP21", false)}
              </>
            )}
            {tab === "annual" && aData && exportButtons("BPA1", "A1", aData.data.length === 0)}
          </div>
        </div>

        {/* Info */}
        <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-xs text-blue-800">
          <Info className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p>
              Dari slip yang sudah <strong>disetujui/dibayar</strong>. <strong>XML</strong> diunggah ke Coretax (menu eBupot → Impor Data);
              formatnya mengikuti template resmi DJP (BPMP v.3, BP21 v.4, BPA1 — diperbarui 20 Nov 2026).
              <strong> Excel</strong> berisi data yang sama untuk dicek sebelum diunggah.
            </p>
            {tab === "monthly"
              ? <p>Masa Januari–November: bukti potong bulanan (BPMP pegawai tetap, BP21 tidak tetap). Masa terakhir (Desember / resign) dilaporkan lewat bukti potong A1 — lihat tab Tahunan.</p>
              : <p>A1 dibuat untuk karyawan tetap yang sudah punya slip masa terakhir (Desember atau resign) di tahun ini. PPh yang sudah dipotong diisi 0 sesuai petunjuk DJP — Coretax mengambilnya dari BPMP yang sudah dilaporkan.</p>}
            <p>File mengikuti filter cabang. Pilih <strong>Semua Cabang</strong> agar semua karyawan masuk satu file.</p>
            {idTku
              ? <p>ID TKU pemotong: <span className="font-medium tabular-nums">{idTku}</span> (Pengaturan → Tarif PPh 21)</p>
              : !tkuQuery.isLoading && <p className="font-medium text-amber-700">ID TKU pemotong belum diisi — Owner/Super Admin mengisinya di Pengaturan → Tarif PPh 21. Tanpa itu file XML belum bisa dibuat.</p>}
            {missingNik > 0 && <p className="font-medium text-amber-700">{missingNik} karyawan belum punya NIK — lengkapi di data karyawan.</p>}
          </div>
        </div>

        {/* Kekurangan data dari server — file belum dibuat */}
        {problems && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{problems.title} — file belum dibuat</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs">
                {problems.items.map((m) => <li key={m}>{m}</li>)}
              </ul>
              <p className="mt-1 text-xs">Lengkapi di data karyawan, lalu klik lagi.</p>
            </div>
            <button type="button" onClick={() => setProblems(null)} className="text-amber-700 hover:text-amber-900" aria-label="Tutup">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {tab === "monthly" && a1InMonth > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
            {a1InMonth} karyawan berada di masa terakhir (hitung ulang tahunan) — dilaporkan lewat A1, tidak ikut Export BPMP.
          </div>
        )}

        {/* Summary */}
        {tab === "monthly" && mData && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { label: "Karyawan",          value: String(mData.data.length) },
              { label: "Total Bruto",       value: fmtRp(mData.totals.gross) },
              { label: "PPh 21 Dipotong", value: fmtRp(mData.totals.pph21) },
            ].map(({ label, value }) => (
              <div key={label} className="rounded-xl border border-slate-100 bg-white px-4 py-3.5 shadow-sm">
                <p className="text-xs font-medium text-slate-500">{label}</p>
                <p className="mt-1 text-base font-bold tabular-nums">{value}</p>
              </div>
            ))}
          </div>
        )}

        {/* Table */}
        <div className="rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            {tab === "monthly" ? (
              <table className="w-full text-sm min-w-[1100px]">
                <thead className="border-b border-slate-200 bg-slate-50">
                  <tr>
                    <th className={`${thCls} text-left`}>Karyawan</th>
                    <th className={`${thCls} text-left`}>NIK</th>
                    <th className={`${thCls} text-left`}>PTKP</th>
                    <th className={`${thCls} text-left`}>Dokumen</th>
                    <th className={`${thCls} text-left`}>Kode Objek</th>
                    <th className={`${thCls} text-right`}>Bruto</th>
                    <th className={`${thCls} text-right`}>Tarif</th>
                    <th className={`${thCls} text-right`}>PPh 21</th>
                    <th className={`${thCls} text-left`}>Tgl Potong</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monthly.isLoading ? (
                    <tr><td colSpan={9} className="py-12 text-center text-sm text-muted-foreground">Memuat data...</td></tr>
                  ) : !mData || mData.data.length === 0 ? (
                    <tr><td colSpan={9} className="py-12 text-center text-sm text-muted-foreground">
                      {beforeStart
                        ? `PPh 21 dipotong mulai gaji yang dibayar Januari 2027 — belum ada PPh 21 untuk masa ${fmtTaxPeriod(taxPeriod)}.`
                        : "Tidak ada slip disetujui/dibayar di masa pajak ini"}
                    </td></tr>
                  ) : (
                    <>
                      {mData.data.map((r) => (
                        <tr key={r.employee.id} className="hover:bg-slate-50/60">
                          <td className={tdCls}>
                            <p className="font-medium">{r.employee.name}</p>
                            <p className="text-xs text-muted-foreground">{r.employee.position}</p>
                          </td>
                          <td className={`${tdCls} text-xs tabular-nums`}>{r.employee.nikKtp ?? <span className="text-amber-600">Belum diisi</span>}</td>
                          <td className={tdCls}>{r.ptkpLabel ?? <span className="text-amber-600">Belum diisi</span>}</td>
                          <td className={tdCls}>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">{r.document}</span>
                          </td>
                          <td className={`${tdCls} text-xs tabular-nums`}>{r.taxObjectCode}</td>
                          <td className={`${tdCls} text-right tabular-nums`}>
                            {fmtRp(r.gross)}
                            {/* Pembayaran terpisah di luar aplikasi pada masa ini (PAY-041, mis. THR) — sudah termasuk */}
                            {(r.outsideGross ?? 0) > 0 && (
                              <p className="text-[11px] font-normal text-amber-700">termasuk di luar aplikasi {fmtRp(r.outsideGross!)}</p>
                            )}
                          </td>
                          <td className={`${tdCls} text-right tabular-nums`}>{r.method === "ANNUAL" ? "Tahunan" : pct(r.terRate)}</td>
                          <td className={`${tdCls} text-right tabular-nums font-semibold`}>
                            {fmtRp(r.pph21)}
                            {(r.outsidePph21 ?? 0) > 0 && (
                              <p className="text-[11px] font-normal text-amber-700">termasuk di luar aplikasi {fmtRp(r.outsidePph21!)}</p>
                            )}
                          </td>
                          <td className={`${tdCls} text-xs`}>{fmtDate(r.withholdingDate)}</td>
                        </tr>
                      ))}
                      <tr className="border-t-2 border-slate-200 bg-slate-50/80 font-semibold">
                        <td className={tdCls} colSpan={5}>Total</td>
                        <td className={`${tdCls} text-right tabular-nums`}>{fmtRp(mData.totals.gross)}</td>
                        <td />
                        <td className={`${tdCls} text-right tabular-nums`}>{fmtRp(mData.totals.pph21)}</td>
                        <td />
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-sm min-w-[1500px]">
                <thead className="border-b border-slate-200 bg-slate-50">
                  <tr>
                    <th className={`${thCls} text-left`}>Karyawan</th>
                    <th className={`${thCls} text-left`}>NIK</th>
                    <th className={`${thCls} text-left`}>PTKP</th>
                    <th className={`${thCls} text-left`}>Masa</th>
                    <th className={`${thCls} text-right`}>Bruto</th>
                    <th className={`${thCls} text-right`}>Biaya Jabatan</th>
                    <th className={`${thCls} text-right`}>Iuran JHT/JP</th>
                    <th className={`${thCls} text-right`}>Neto</th>
                    <th className={`${thCls} text-right`}>PTKP</th>
                    <th className={`${thCls} text-right`}>PKP</th>
                    <th className={`${thCls} text-right`}>PPh Setahun</th>
                    <th className={`${thCls} text-right`}>Dipotong Sebelumnya</th>
                    <th className={`${thCls} text-right`}>Masa Terakhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {annual.isLoading ? (
                    <tr><td colSpan={13} className="py-12 text-center text-sm text-muted-foreground">Memuat data...</td></tr>
                  ) : !aData || aData.data.length === 0 ? (
                    <tr><td colSpan={13} className="py-12 text-center text-sm text-muted-foreground">Belum ada karyawan dengan slip masa terakhir di tahun {year}</td></tr>
                  ) : (
                    aData.data.map((r) => (
                      <tr key={r.employee.id} className="hover:bg-slate-50/60">
                        <td className={tdCls}>
                          <p className="font-medium">{r.employee.name}</p>
                          <p className="text-xs text-muted-foreground">{r.employee.position}</p>
                        </td>
                        <td className={`${tdCls} text-xs tabular-nums`}>{r.employee.nikKtp ?? <span className="text-amber-600">Belum diisi</span>}</td>
                        <td className={tdCls}>{r.ptkpLabel}</td>
                        <td className={`${tdCls} text-xs`}>{r.periodFrom.slice(5)}–{r.periodTo.slice(5)}</td>
                        <td className={`${tdCls} text-right tabular-nums`}>{fmtRp(r.gross)}</td>
                        <td className={`${tdCls} text-right tabular-nums`}>{fmtRp(r.positionCost)}</td>
                        <td className={`${tdCls} text-right tabular-nums`}>{fmtRp(r.pension)}</td>
                        <td className={`${tdCls} text-right tabular-nums`}>{fmtRp(r.neto)}</td>
                        <td className={`${tdCls} text-right tabular-nums`}>{fmtRp(r.ptkp)}</td>
                        <td className={`${tdCls} text-right tabular-nums`}>{fmtRp(r.pkp)}</td>
                        <td className={`${tdCls} text-right tabular-nums font-semibold`}>{fmtRp(r.annualTax)}</td>
                        <td className={`${tdCls} text-right tabular-nums`}>{fmtRp(r.withheldBefore)}</td>
                        <td className={`${tdCls} text-right tabular-nums font-semibold ${r.finalPeriodTax < 0 ? "text-emerald-700" : ""}`}>
                          {fmtRp(r.finalPeriodTax)}{r.finalPeriodTax < 0 && <span className="block text-[11px] font-normal">lebih potong dikembalikan</span>}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
