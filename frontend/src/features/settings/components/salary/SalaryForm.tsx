import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod/v4";
import { Button } from "@/components/ui/button";
import { Input }  from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Label }  from "@/components/ui/label";
import type { SalarySetting, Employee } from "../../types";
import { toWibDateStr } from "@/lib/utils";

const schema = z.object({
  baseSalary:                    z.number({ error: "Wajib diisi" }).min(0),
  mealAllowancePerDay:           z.number().min(0).optional().default(0),
  tunjangan:                     z.number().min(0).optional().default(0),
  transportAllowance:            z.number().min(0).optional().default(0),
  overtimeRatePerHour:           z.number().min(0).optional().default(0),
  holidayRatePerDay:           z.number().min(0).optional().default(0),
  lateDeductionBracket1:         z.number().min(0).optional().default(25000),
  lateDeductionBracket2:         z.number().min(0).optional().default(50000),
  lateDeductionBracket3:         z.number().min(0).optional().default(75000),
  absentDeductionPerDay:         z.number().min(0).optional().default(0),
  earlyLeaveDeductionPerMinute:  z.number().min(0).optional().default(0),
  bpjsJhtPercent:                z.number().min(0).max(100).optional().default(2),
  bpjsJhtEmployerPercent:        z.number().min(0).max(100).optional().default(3.7),
  bpjsJpPercent:                 z.number().min(0).max(100).optional().default(1),
  bpjsJpEmployerPercent:         z.number().min(0).max(100).optional().default(2),
  bpjsKesehatanEmployeePercent:  z.number().min(0).max(100).optional().default(1),
  bpjsKesehatanEmployerPercent:  z.number().min(0).max(100).optional().default(4),
  bpjsJkkEmployerPercent:        z.number().min(0).max(100).optional().default(0),
  bpjsJkmEmployerPercent:        z.number().min(0).max(100).optional().default(0),
  bpjsJkpEmployerPercent:        z.number().min(0).max(100).optional().default(0),
  // Dasar Upah BPJS (PAY-039): 0 / kosong → null = iuran dari gaji pokok
  bpjsBaseSalary:                z.number().min(0).optional().default(0).transform((v) => (v > 0 ? v : null)),
  effectiveDate:               z.string().min(1, "Tanggal berlaku wajib diisi"),
  notes:                         z.string().optional(),
});

export type SalaryFormValues = z.infer<typeof schema>;
type SalaryFormInput = z.input<typeof schema>;

interface Props {
  employee:   Employee;
  editing:    SalarySetting | null;
  isPending:  boolean;
  onSubmit:   (values: SalaryFormValues) => void;
  onCancel:   () => void;
}

const CURRENCY_FIELDS: { key: keyof SalaryFormValues; label: string; hint?: string }[] = [
  { key: "baseSalary",                   label: "Gaji Pokok (Rp)" },
  { key: "mealAllowancePerDay",          label: "Uang Makan / Hari (Rp)" },
  { key: "tunjangan",                    label: "Tunjangan / Bulan (Rp)" },
  { key: "transportAllowance",           label: "Transport / Bulan (Rp)" },
  { key: "overtimeRatePerHour",          label: "Rate Lembur / Jam (Rp)" },
  { key: "holidayRatePerDay",            label: "Rate Kerja Hari Libur / Hari (Rp)", hint: "Dibayar per hari hadir di hari libur nasional (daftar di Pengaturan → Hari Libur)." },
];

const DEDUCTION_FIELDS: { key: keyof SalaryFormValues; label: string; step?: number; hint?: string }[] = [
  { key: "lateDeductionBracket1",        label: "Potongan Terlambat 1–30 menit (Rp)", step: 5000 },
  { key: "lateDeductionBracket2",        label: "Potongan Terlambat 31–60 menit (Rp)", step: 5000 },
  { key: "lateDeductionBracket3",        label: "Potongan Terlambat 61+ menit (Rp)", step: 5000 },
  { key: "absentDeductionPerDay",        label: "Potongan Alpha / Hari (Rp)", hint: "Hanya tidak masuk tanpa keterangan. Cuti, sakit, izin, OFF & libur nasional tidak dipotong." },
];

const fmt = (v: number) => new Intl.NumberFormat("id-ID").format(v);

export function SalaryForm({ employee, editing, isPending, onSubmit, onCancel }: Props) {
  const { register, control, handleSubmit, reset, formState: { errors } } = useForm<SalaryFormInput, unknown, SalaryFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      baseSalary:                    0,
      mealAllowancePerDay:           0,
      tunjangan:                     0,
      transportAllowance:            0,
      overtimeRatePerHour:           0,
      holidayRatePerDay:           0,
      lateDeductionBracket1:         25000,
      lateDeductionBracket2:         50000,
      lateDeductionBracket3:         75000,
      absentDeductionPerDay:         0,
      earlyLeaveDeductionPerMinute:  0,
      bpjsJhtPercent:                2,
      bpjsJhtEmployerPercent:        3.7,
      bpjsJpPercent:                 1,
      bpjsJpEmployerPercent:         2,
      bpjsKesehatanEmployeePercent:  1,
      bpjsKesehatanEmployerPercent:  4,
      bpjsJkkEmployerPercent:        0,
      bpjsJkmEmployerPercent:        0,
      bpjsJkpEmployerPercent:        0,
      bpjsBaseSalary:                0,
      effectiveDate:               toWibDateStr(),
      notes:                         "",
    },
  });

  useEffect(() => {
    if (editing) {
      reset({
        baseSalary:                    Number(editing.baseSalary),
        mealAllowancePerDay:           Number(editing.mealAllowancePerDay),
        tunjangan:                     Number(editing.tunjangan ?? 0),
        transportAllowance:            Number(editing.transportAllowance),
        overtimeRatePerHour:           Number(editing.overtimeRatePerHour),
        holidayRatePerDay:           Number(editing.holidayRatePerDay),
        lateDeductionBracket1:         Number(editing.lateDeductionBracket1 ?? 25000),
        lateDeductionBracket2:         Number(editing.lateDeductionBracket2 ?? 50000),
        lateDeductionBracket3:         Number(editing.lateDeductionBracket3 ?? 75000),
        absentDeductionPerDay:         Number(editing.absentDeductionPerDay),
        earlyLeaveDeductionPerMinute:  Number(editing.earlyLeaveDeductionPerMinute),
        bpjsJhtPercent:                Number(editing.bpjsJhtPercent),
        bpjsJhtEmployerPercent:        Number(editing.bpjsJhtEmployerPercent ?? 3.7),
        bpjsJpPercent:                 Number(editing.bpjsJpPercent),
        bpjsJpEmployerPercent:         Number(editing.bpjsJpEmployerPercent ?? 2),
        bpjsKesehatanEmployeePercent:  Number(editing.bpjsKesehatanEmployeePercent ?? 1),
        bpjsKesehatanEmployerPercent:  Number(editing.bpjsKesehatanEmployerPercent ?? 4),
        bpjsJkkEmployerPercent:        Number(editing.bpjsJkkEmployerPercent ?? 0),
        bpjsJkmEmployerPercent:        Number(editing.bpjsJkmEmployerPercent ?? 0),
        bpjsJkpEmployerPercent:        Number(editing.bpjsJkpEmployerPercent ?? 0),
        bpjsBaseSalary:                Number(editing.bpjsBaseSalary ?? 0),
        effectiveDate:               editing.effectiveDate.split("T")[0],
        notes:                         editing.notes ?? "",
      });
    }
  }, [editing, reset]);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <div className="rounded-lg border border-border bg-muted/30 px-4 py-2.5 text-sm">
        <span className="font-medium">{employee.name}</span>
        <span className="ml-2 text-muted-foreground">· {employee.role.name}</span>
      </div>

      {/* Pendapatan */}
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Pendapatan</p>
        <p className="mb-2 text-xs text-muted-foreground">Gaji pokok, tunjangan & transport otomatis proporsional bila karyawan masuk atau resign di tengah periode gaji.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {CURRENCY_FIELDS.map(({ key, label, hint }) => (
            <div key={key}>
              <Label className="text-xs">{label}</Label>
              <div className="mt-1">
                <Controller control={control} name={key} render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
              </div>
              {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
              {errors[key] && <p className="mt-0.5 text-xs text-destructive">{errors[key]?.message as string}</p>}
            </div>
          ))}
        </div>
      </div>

      {/* Potongan */}
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Potongan Kehadiran</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {DEDUCTION_FIELDS.map(({ key, label, hint }) => (
            <div key={key}>
              <Label className="text-xs">{label}</Label>
              <div className="mt-1">
                <Controller control={control} name={key} render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
              </div>
              {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
              {errors[key] && <p className="mt-0.5 text-xs text-destructive">{errors[key]?.message as string}</p>}
            </div>
          ))}
        </div>
      </div>

      {/* BPJS */}
      <div>
        {/* Dasar Upah BPJS (PAY-039) */}
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Dasar Upah BPJS</p>
        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs">Dasar Upah BPJS / Bulan (Rp)</Label>
            <div className="mt-1">
              <Controller control={control} name="bpjsBaseSalary" render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">Semua iuran BPJS (karyawan &amp; perusahaan) dihitung dari angka ini. Kosongkan (0) bila sama dengan gaji pokok.</p>
            {errors.bpjsBaseSalary && <p className="mt-0.5 text-xs text-destructive">{errors.bpjsBaseSalary.message}</p>}
          </div>
        </div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">BPJS Ketenagakerjaan (%)</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs">JHT Karyawan (%)</Label>
            <Input type="number" min={0} max={100} step={0.1}
              {...register("bpjsJhtPercent", { valueAsNumber: true })} className="mt-1" />
            <p className="mt-0.5 text-xs text-muted-foreground">Dipotong dari gaji (default 2%)</p>
          </div>
          <div>
            <Label className="text-xs">JHT Perusahaan (%)</Label>
            <Input type="number" min={0} max={100} step={0.1}
              {...register("bpjsJhtEmployerPercent", { valueAsNumber: true })} className="mt-1" />
            <p className="mt-0.5 text-xs text-muted-foreground">Tanggungan perusahaan (default 3.7%)</p>
          </div>
          <div>
            <Label className="text-xs">JP Karyawan (%)</Label>
            <Input type="number" min={0} max={100} step={0.1}
              {...register("bpjsJpPercent", { valueAsNumber: true })} className="mt-1" />
            <p className="mt-0.5 text-xs text-muted-foreground">Dipotong dari gaji (default 1%)</p>
          </div>
          <div>
            <Label className="text-xs">JP Perusahaan (%)</Label>
            <Input type="number" min={0} max={100} step={0.1}
              {...register("bpjsJpEmployerPercent", { valueAsNumber: true })} className="mt-1" />
            <p className="mt-0.5 text-xs text-muted-foreground">Tanggungan perusahaan (default 2%)</p>
          </div>
        </div>
        <p className="mt-3 mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">BPJS Kesehatan (%)</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs">Kesehatan Karyawan (%)</Label>
            <Input type="number" min={0} max={100} step={0.1}
              {...register("bpjsKesehatanEmployeePercent", { valueAsNumber: true })} className="mt-1" />
            <p className="mt-0.5 text-xs text-muted-foreground">Dipotong dari gaji (default 1%)</p>
          </div>
          <div>
            <Label className="text-xs">Kesehatan Perusahaan (%)</Label>
            <Input type="number" min={0} max={100} step={0.1}
              {...register("bpjsKesehatanEmployerPercent", { valueAsNumber: true })} className="mt-1" />
            <p className="mt-0.5 text-xs text-muted-foreground">Tanggungan perusahaan (default 4%)</p>
          </div>
        </div>
        {/* JKK & JKM — dibayar perusahaan (PAY-037) */}
        <p className="mt-3 mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">BPJS JKK, JKM &amp; JKP Perusahaan (%)</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs">JKK Perusahaan (%)</Label>
            <Input type="number" min={0} max={100} step={0.01}
              {...register("bpjsJkkEmployerPercent", { valueAsNumber: true })} className="mt-1" />
            <p className="mt-0.5 text-xs text-muted-foreground">Ikut JKP: 0,10%. Tidak ikut JKP: 0,24% (tingkat risiko rendah)</p>
          </div>
          <div>
            <Label className="text-xs">JKP Perusahaan (%)</Label>
            <Input type="number" min={0} max={100} step={0.01}
              {...register("bpjsJkpEmployerPercent", { valueAsNumber: true })} className="mt-1" />
            <p className="mt-0.5 text-xs text-muted-foreground">Umumnya 0,14%; 0 bila tidak ikut JKP. Dari upah maks batas upah JKP</p>
          </div>
          <div>
            <Label className="text-xs">JKM Perusahaan (%)</Label>
            <Input type="number" min={0} max={100} step={0.01}
              {...register("bpjsJkmEmployerPercent", { valueAsNumber: true })} className="mt-1" />
            <p className="mt-0.5 text-xs text-muted-foreground">Umumnya 0,30%</p>
          </div>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Dasar = Dasar Upah BPJS (atau gaji pokok bila kosong). Ikut dihitung sebagai penghasilan bruto PPh 21.</p>
      </div>

      {/* Tanggal berlaku + catatan */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label className="text-xs">Berlaku Mulai <span className="text-destructive">*</span></Label>
          <Input type="date" {...register("effectiveDate")} className="mt-1" />
          {errors.effectiveDate && <p className="mt-0.5 text-xs text-destructive">{errors.effectiveDate.message}</p>}
        </div>
        <div>
          <Label className="text-xs">Catatan</Label>
          <Input {...register("notes")} placeholder="Opsional" className="mt-1" />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={isPending}>Batal</Button>
        <Button type="submit" size="sm" disabled={isPending}>
          {isPending ? "Menyimpan…" : editing ? "Simpan Perubahan" : "Simpan Setting"}
        </Button>
      </div>
    </form>
  );
}

export { fmt };
