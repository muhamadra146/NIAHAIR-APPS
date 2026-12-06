// Akun Saya — semua peran: info akun + ganti password sendiri (EMP-038, keputusan owner 2026-12-06).
// Dibuka dari nama/avatar di pojok kanan atas untuk peran yang tidak punya akses halaman karyawan
// (Kasir, Staf Operasional, Inventory) atau akun tanpa data karyawan.
import { User } from "lucide-react";
import { PageContainer } from "@/components/layout/PageContainer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuthStore } from "@/stores/authStore";
import { ChangePasswordCard } from "../components/ChangePasswordCard";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:gap-4">
      <span className="w-36 shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-medium break-all">{value || "—"}</span>
    </div>
  );
}

export function MyAccountPage() {
  const { user } = useAuthStore();

  return (
    <PageContainer title="Akun Saya" subtitle="Data akun login dan ganti password">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2 pt-4">
            <CardTitle className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <User className="h-4 w-4" />
              Akun
            </CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border pb-4">
            <Row label="Nama" value={user?.employee?.name} />
            <Row label="Kode Karyawan" value={user?.employee?.employeeCode} />
            <Row label="Email login" value={user?.email} />
            <Row label="Peran" value={user?.role?.name} />
            <Row label="Cabang" value={user?.branches.map((b) => b.name).join(", ")} />
            <p className="pt-3 text-xs text-muted-foreground">
              Data di atas diubah oleh Owner / Super Admin. Lupa password saat akan masuk? Pakai <b>Lupa password?</b> di halaman masuk.
            </p>
          </CardContent>
        </Card>

        <ChangePasswordCard />
      </div>
    </PageContainer>
  );
}
