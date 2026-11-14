import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { salarySettingSchema } from "../schemas/employee.schema";
import type { SalarySettingFormValues, SalarySettingFormInput } from "../schemas/employee.schema";
import type { SalarySetting } from "../types";

interface Props {
  open:         boolean;
  onOpenChange: (v: boolean) => void;
  onSubmit:     (v: SalarySettingFormValues) => Promise<void>;
  isPending:    boolean;
  error:        string | null;
  defaultValues?: SalarySetting | null;
}

const EMPTY_DEFAULTS: SalarySettingFormValues = {
  baseSalary: 0, mealAllowancePerDay: 0, tunjangan: 0, transportAllowance: 0,
  overtimeRatePerHour: 0, holidayRatePerDay: 0,
  lateDeductionBracket1: 25000, lateDeductionBracket2: 50000, lateDeductionBracket3: 75000,
  absentDeductionPerDay: 0, earlyLeaveDeductionPerMinute: 0,
  bpjsJhtPercent: 2, bpjsJhtEmployerPercent: 3.7,
  bpjsJpPercent: 1,  bpjsJpEmployerPercent: 2,
  bpjsKesehatanEmployeePercent: 1, bpjsKesehatanEmployerPercent: 4,
  bpjsJkkEmployerPercent: 0, bpjsJkmEmployerPercent: 0, bpjsJkpEmployerPercent: 0, bpjsBaseSalary: 0,
  effectiveDate: "", endDate: "", isActive: true, notes: "",
};

function settingToForm(s: SalarySetting): SalarySettingFormValues {
  return {
    baseSalary:                   Number(s.baseSalary),
    mealAllowancePerDay:          Number(s.mealAllowancePerDay),
    tunjangan:                    Number(s.tunjangan ?? 0),
    transportAllowance:           Number(s.transportAllowance),
    overtimeRatePerHour:          Number(s.overtimeRatePerHour),
    holidayRatePerDay:            Number(s.holidayRatePerDay),
    lateDeductionBracket1:        Number(s.lateDeductionBracket1 ?? 25000),
    lateDeductionBracket2:        Number(s.lateDeductionBracket2 ?? 50000),
    lateDeductionBracket3:        Number(s.lateDeductionBracket3 ?? 75000),
    absentDeductionPerDay:        Number(s.absentDeductionPerDay),
    earlyLeaveDeductionPerMinute: Number(s.earlyLeaveDeductionPerMinute),
    bpjsJhtPercent:               Number(s.bpjsJhtPercent),
    bpjsJhtEmployerPercent:       Number(s.bpjsJhtEmployerPercent ?? 3.7),
    bpjsJpPercent:                Number(s.bpjsJpPercent),
    bpjsJpEmployerPercent:        Number(s.bpjsJpEmployerPercent ?? 2),
    bpjsKesehatanEmployeePercent: Number(s.bpjsKesehatanEmployeePercent ?? 1),
    bpjsKesehatanEmployerPercent: Number(s.bpjsKesehatanEmployerPercent ?? 4),
    bpjsJkkEmployerPercent:       Number(s.bpjsJkkEmployerPercent ?? 0),
    bpjsJkmEmployerPercent:       Number(s.bpjsJkmEmployerPercent ?? 0),
    bpjsJkpEmployerPercent:       Number(s.bpjsJkpEmployerPercent ?? 0),
    bpjsBaseSalary:               Number(s.bpjsBaseSalary ?? 0),
    effectiveDate:              s.effectiveDate.split("T")[0],
    endDate:                      s.endDate ? s.endDate.split("T")[0] : "",
    isActive:                     s.isActive,
    notes:                        s.notes ?? "",
  };
}

export function SalarySettingForm({ open, onOpenChange, onSubmit, isPending, error, defaultValues }: Props) {
  const isEdit = !!defaultValues;
  const form = useForm<SalarySettingFormInput, unknown, SalarySettingFormValues>({
    resolver: zodResolver(salarySettingSchema),
    defaultValues: defaultValues ? settingToForm(defaultValues) : EMPTY_DEFAULTS,
  });

  useEffect(() => {
    if (open) form.reset(defaultValues ? settingToForm(defaultValues) : EMPTY_DEFAULTS);
  }, [open, defaultValues, form]);

  const { register, formState: { errors }, watch, setValue } = form;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Edit Setting Gaji" : "Tambah Setting Gaji"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 py-2">

          {/* Tanggal berlaku */}
          <div className="grid grid-cols-2 gap-4">
            <Field label="Tanggal Berlaku *" error={errors.effectiveDate?.message}>
              <Input {...register("effectiveDate")} type="date" />
            </Field>
            <Field label="Tanggal Berakhir" error={errors.endDate?.message}>
              <Input {...register("endDate")} type="date" />
            </Field>
          </div>

          {/* Pendapatan */}
          <Section title="Pendapatan">
            <p className="text-xs text-muted-foreground">Gaji pokok, tunjangan & transport otomatis proporsional bila karyawan masuk atau resign di tengah periode gaji.</p>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Gaji Pokok *" error={errors.baseSalary?.message}>
                <Controller control={form.control} name="baseSalary" render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
              </Field>
              <Field label="Uang Makan / Hari" error={errors.mealAllowancePerDay?.message}>
                <Controller control={form.control} name="mealAllowancePerDay" render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
              </Field>
              <Field label="Tunjangan / Bulan" error={errors.tunjangan?.message}>
                <Controller control={form.control} name="tunjangan" render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
              </Field>
              <Field label="Transport / Bulan" error={errors.transportAllowance?.message}>
                <Controller control={form.control} name="transportAllowance" render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
              </Field>
              <Field label="Lembur / Jam" error={errors.overtimeRatePerHour?.message}>
                <Controller control={form.control} name="overtimeRatePerHour" render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
              </Field>
              <Field label="Kerja Hari Libur / Hari" error={errors.holidayRatePerDay?.message}>
                <Controller control={form.control} name="holidayRatePerDay" render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
                <p className="text-xs text-muted-foreground">Dibayar per hari hadir di hari libur nasional (daftar di Pengaturan → Hari Libur).</p>
              </Field>
            </div>
          </Section>

          {/* Potongan */}
          <Section title="Potongan">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Potongan Alpha / Hari" error={errors.absentDeductionPerDay?.message}>
                <Controller control={form.control} name="absentDeductionPerDay" render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
                <p className="text-xs text-muted-foreground">Hanya tidak masuk tanpa keterangan. Cuti, sakit, izin, OFF & libur nasional tidak dipotong.</p>
              </Field>
              <Field label="Pot. Terlambat 1–30 menit" error={errors.lateDeductionBracket1?.message}>
                <Controller control={form.control} name="lateDeductionBracket1" render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
              </Field>
              <Field label="Pot. Terlambat 31–60 menit" error={errors.lateDeductionBracket2?.message}>
                <Controller control={form.control} name="lateDeductionBracket2" render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
              </Field>
              <Field label="Pot. Terlambat 61+ menit" error={errors.lateDeductionBracket3?.message}>
                <Controller control={form.control} name="lateDeductionBracket3" render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
              </Field>
            </div>
          </Section>

          {/* Dasar Upah BPJS (PAY-039) */}
          <Section title="Dasar Upah BPJS">
            <Field label="Dasar Upah BPJS / Bulan" error={errors.bpjsBaseSalary?.message}>
              <Controller control={form.control} name="bpjsBaseSalary" render={({ field }) => <CurrencyInput {...field} value={field.value as number} />} />
              <p className="text-xs text-muted-foreground">Semua iuran BPJS (karyawan & perusahaan) dihitung dari angka ini. Kosongkan (0) bila sama dengan gaji pokok.</p>
            </Field>
          </Section>

          {/* BPJS Ketenagakerjaan */}
          <Section title="BPJS Ketenagakerjaan (%)">
            <div className="grid grid-cols-2 gap-4">
              <Field label="JHT Karyawan %" error={errors.bpjsJhtPercent?.message}>
                <Input {...register("bpjsJhtPercent")} type="number" min="0" max="100" step="0.1" />
                <p className="text-xs text-muted-foreground">Dipotong dari gaji (def. 2%)</p>
              </Field>
              <Field label="JHT Perusahaan %" error={errors.bpjsJhtEmployerPercent?.message}>
                <Input {...register("bpjsJhtEmployerPercent")} type="number" min="0" max="100" step="0.1" />
                <p className="text-xs text-muted-foreground">Tanggungan perusahaan (def. 3.7%)</p>
              </Field>
              <Field label="JP Karyawan %" error={errors.bpjsJpPercent?.message}>
                <Input {...register("bpjsJpPercent")} type="number" min="0" max="100" step="0.1" />
                <p className="text-xs text-muted-foreground">Dipotong dari gaji (def. 1%)</p>
              </Field>
              <Field label="JP Perusahaan %" error={errors.bpjsJpEmployerPercent?.message}>
                <Input {...register("bpjsJpEmployerPercent")} type="number" min="0" max="100" step="0.1" />
                <p className="text-xs text-muted-foreground">Tanggungan perusahaan (def. 2%)</p>
              </Field>
            </div>
          </Section>

          {/* BPJS Kesehatan */}
          <Section title="BPJS Kesehatan (%)">
            <div className="grid grid-cols-2 gap-4">
              <Field label="Kesehatan Karyawan %" error={errors.bpjsKesehatanEmployeePercent?.message}>
                <Input {...register("bpjsKesehatanEmployeePercent")} type="number" min="0" max="100" step="0.1" />
                <p className="text-xs text-muted-foreground">Dipotong dari gaji (def. 1%)</p>
              </Field>
              <Field label="Kesehatan Perusahaan %" error={errors.bpjsKesehatanEmployerPercent?.message}>
                <Input {...register("bpjsKesehatanEmployerPercent")} type="number" min="0" max="100" step="0.1" />
                <p className="text-xs text-muted-foreground">Tanggungan perusahaan (def. 4%)</p>
              </Field>
            </div>
          </Section>

          {/* JKK & JKM — dibayar perusahaan (PAY-037) */}
          <Section title="BPJS JKK, JKM & JKP Perusahaan (%)">
            <div className="grid grid-cols-2 gap-4">
              <Field label="JKK Perusahaan %" error={errors.bpjsJkkEmployerPercent?.message}>
                <Input {...register("bpjsJkkEmployerPercent")} type="number" min="0" max="100" step="0.01" />
                <p className="text-xs text-muted-foreground">Ikut JKP: 0,10%. Tidak ikut JKP: 0,24% (tingkat risiko rendah)</p>
              </Field>
              <Field label="JKM Perusahaan %" error={errors.bpjsJkmEmployerPercent?.message}>
                <Input {...register("bpjsJkmEmployerPercent")} type="number" min="0" max="100" step="0.01" />
                <p className="text-xs text-muted-foreground">Umumnya 0,30%</p>
              </Field>
              <Field label="JKP Perusahaan %" error={errors.bpjsJkpEmployerPercent?.message}>
                <Input {...register("bpjsJkpEmployerPercent")} type="number" min="0" max="100" step="0.01" />
                <p className="text-xs text-muted-foreground">Umumnya 0,14%; 0 bila tidak ikut JKP. Dari upah maks batas upah JKP (Pengaturan → Gaji Karyawan)</p>
              </Field>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Dasar = Dasar Upah BPJS (atau gaji pokok bila kosong). Ikut dihitung sebagai penghasilan bruto PPh 21.</p>
          </Section>

          {/* Catatan + aktif */}
          <Field label="Catatan" error={errors.notes?.message}>
            <textarea
              {...register("notes")}
              rows={2}
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </Field>
          <div className="flex items-center gap-3">
            <Switch
              id="ss-isActive"
              checked={watch("isActive") ?? true}
              onCheckedChange={(v) => setValue("isActive", v)}
            />
            <Label htmlFor="ss-isActive">Jadikan setting aktif</Label>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Batal</Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Menyimpan…" : "Simpan"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
      {children}
    </div>
  );
}
