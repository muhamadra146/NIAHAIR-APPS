// Dialog impor Excel (EMP-037, keputusan owner 2026-12-04): unduh contoh → isi → unggah.
// Semua atau tidak sama sekali: bila ada kesalahan, daftar baris & kolom ditampilkan dan tidak ada yang disimpan.
import { useRef, useState } from "react";
import { Download, FileSpreadsheet, Upload, AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { readImportFile, type ImportKind, type ImportRowError } from "../employeeImport";
import type { ImportRows } from "../api";

interface Props {
  open:         boolean;
  onOpenChange: (open: boolean) => void;
  kind:         ImportKind;
  title:        string;
  description:  string;
  /** Buat & unduh template berisi daftar pilihan terbaru */
  onDownloadTemplate: () => Promise<void>;
  /** Kirim baris ke server; resolve = jumlah yang tersimpan */
  onImport:     (rows: ImportRows) => Promise<number>;
  /** Kata untuk jumlah baris, mis. "karyawan" */
  unit:         string;
}

type ServerError = Error & { response?: { status?: number; data?: { message?: string; errors?: ImportRowError[] } } };

export function ImportExcelDialog({ open, onOpenChange, kind, title, description, onDownloadTemplate, onImport, unit }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName]       = useState<string | null>(null);
  const [rows, setRows]               = useState<ImportRows>([]);
  const [problems, setProblems]       = useState<ImportRowError[]>([]);
  const [message, setMessage]         = useState<string | null>(null);
  const [reading, setReading]         = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [importing, setImporting]     = useState(false);

  function reset() {
    setFileName(null);
    setRows([]);
    setProblems([]);
    setMessage(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function handleOpenChange(next: boolean) {
    if (importing) return;
    if (!next) reset();
    onOpenChange(next);
  }

  async function handleDownload() {
    setDownloading(true);
    try {
      await onDownloadTemplate();
    } catch (err) {
      setMessage(`Gagal membuat contoh Excel: ${(err as Error).message}`);
    } finally {
      setDownloading(false);
    }
  }

  async function handleFile(file: File | undefined) {
    if (!file) return;
    reset();
    setFileName(file.name);
    setReading(true);
    try {
      const parsed = await readImportFile(file, kind);
      setRows(parsed.fileError ? [] : parsed.rows);
      setProblems(parsed.problems);
      setMessage(parsed.fileError ?? null);
    } finally {
      setReading(false);
    }
  }

  async function handleImport() {
    setImporting(true);
    setMessage(null);
    setProblems([]);
    try {
      await onImport(rows);
      reset();
      onOpenChange(false);
    } catch (err) {
      const e = err as ServerError;
      const errors = e.response?.data?.errors;
      // Kesalahan per baris hanya dari server impor (punya nomor baris); selain itu tampilkan pesan saja
      if (Array.isArray(errors) && errors.every((x) => typeof x?.row === "number")) setProblems(errors);
      setMessage(e.response?.data?.message ?? e.message);
    } finally {
      setImporting(false);
    }
  }

  const ready = rows.length > 0 && problems.length === 0 && !message;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Langkah 1 */}
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-sm font-medium text-slate-800">1. Unduh contoh Excel</p>
            <p className="mt-1 text-xs text-slate-500">
              Berisi petunjuk, baris contoh, dan daftar pilihan terbaru dari aplikasi. Hapus baris CONTOH sebelum diunggah.
            </p>
            <Button variant="outline" size="sm" className="mt-3" onClick={handleDownload} disabled={downloading}>
              {downloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Unduh Contoh Excel
            </Button>
          </div>

          {/* Langkah 2 */}
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="text-sm font-medium text-slate-800">2. Pilih file yang sudah diisi</p>
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => handleFile(e.target.files?.[0])}
            />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()} disabled={reading || importing}>
                {reading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
                Pilih File (.xlsx)
              </Button>
              {fileName && <span className="truncate text-xs text-slate-500">{fileName}</span>}
            </div>
            {ready && (
              <p className="mt-3 flex items-center gap-1.5 text-sm text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> {rows.length} {unit} siap diimpor.
              </p>
            )}
          </div>

          {/* Kesalahan */}
          {(message || problems.length > 0) && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4">
              <p className="flex items-start gap-1.5 text-sm font-medium text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {message ?? `Ada ${problems.length} kesalahan di file. Perbaiki lalu pilih file lagi.`}
              </p>
              {problems.length > 0 && (
                <div className="mt-3 max-h-64 overflow-auto rounded-lg border border-red-100 bg-white">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-slate-50 text-left text-slate-500">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Baris</th>
                        <th className="px-3 py-2 font-semibold">Kolom</th>
                        <th className="px-3 py-2 font-semibold">Masalah</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {problems.map((p, i) => (
                        <tr key={`${p.row}-${p.field}-${i}`}>
                          <td className="px-3 py-1.5 tabular-nums text-slate-700">{p.row}</td>
                          <td className="px-3 py-1.5 text-slate-700">{p.field}</td>
                          <td className="px-3 py-1.5 text-slate-600">{p.message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={importing}>Tutup</Button>
          <Button onClick={handleImport} disabled={!ready || importing}>
            {importing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
            {rows.length > 0 ? `Impor ${rows.length} ${unit}` : "Impor"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
