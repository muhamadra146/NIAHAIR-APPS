import { useState } from "react";
import { Plus, Search, ChevronDown } from "lucide-react";
import { PageContainer } from "@/components/layout/PageContainer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Pagination } from "@/components/common/Pagination";
import { useCustomers } from "../hooks/useCustomers";
import { useCreateCustomer } from "../hooks/useCreateCustomer";
import { useMembershipOptions } from "../hooks/useMembershipOptions";
import { CustomerTable } from "../components/CustomerTable";
import { CustomerForm } from "../components/CustomerForm";
import type { CustomerFormValues } from "../schemas/customer.schema";
import type { CustomerListParams } from "../types";
import { useViewOnly } from "@/hooks/useViewOnly";
import { toast } from "@/lib/toast";
import { useAuthStore } from "@/stores/authStore";
import { toCreateCustomerInput } from "../customerInput";
import { customerPermissions } from "../permissions";

/* ── Compact select (reusable locally) ──────────────────────────── */
function FilterSelect({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="relative inline-flex items-center">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-9 appearance-none rounded-xl border border-slate-200 bg-white pl-3 pr-8 text-sm shadow-sm transition-shadow hover:shadow-md focus:outline-none focus:ring-2 focus:ring-primary/30 text-slate-700"
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-slate-400" />
    </div>
  );
}

export function CustomerListPage() {
  const isViewOnly = useViewOnly();
  const perm = customerPermissions(useAuthStore((s) => s.user?.roleCode));
  const [page, setPage]           = useState(1);
  const [search, setSearch]       = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [membershipFilter, setMembershipFilter] = useState("");
  const [depositFilter, setDepositFilter]       = useState("");
  const [formOpen, setFormOpen]   = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  /* ── Query params ──────────────────────────────────────────────── */
  const queryParams: CustomerListParams = {
    page,
    limit: 15,
    search: debouncedSearch || undefined,
  };
  if (membershipFilter)                    queryParams.membershipId = membershipFilter;
  if (depositFilter === "true" || depositFilter === "false")
    queryParams.hasDeposit = depositFilter as "true" | "false";

  const { data, isLoading } = useCustomers(queryParams);
  const createMutation = useCreateCustomer();
  const { data: memberships = [] } = useMembershipOptions();

  const customers  = data?.data ?? [];
  const meta       = data?.meta;
  const totalPages = meta?.totalPages ?? 1;

  /* ── Handlers ──────────────────────────────────────────────────── */
  function handleSearchChange(e: React.ChangeEvent<HTMLInputElement>) {
    setSearch(e.target.value);
    setPage(1);
    clearTimeout((window as unknown as { _searchTimer?: ReturnType<typeof setTimeout> })._searchTimer);
    (window as unknown as { _searchTimer?: ReturnType<typeof setTimeout> })._searchTimer = setTimeout(() => {
      setDebouncedSearch(e.target.value);
    }, 400);
  }

  function handleMembershipFilter(v: string) {
    setMembershipFilter(v);
    setPage(1);
  }

  function handleDepositFilter(v: string) {
    setDepositFilter(v);
    setPage(1);
  }

  async function handleCreate(values: CustomerFormValues) {
    setFormError(null);
    try {
      const created = await createMutation.mutateAsync(toCreateCustomerInput(values));
      toast.success(`Pelanggan ${created.name} berhasil ditambahkan`);
      setFormOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : "Gagal menambah pelanggan");
    }
  }

  const hasActiveFilter = membershipFilter || depositFilter;
  // Saat mencari / memfilter, jumlah = hasil yang ditemukan, bukan total pelanggan terdaftar
  const isFiltered = !!debouncedSearch || !!hasActiveFilter;
  const subtitle = !meta
    ? "Memuat data..."
    : isFiltered
      ? (meta.total === 0
          ? "Tidak ada pelanggan yang cocok"
          : `${meta.total.toLocaleString("id-ID")} pelanggan ditemukan`)
      : `${meta.total.toLocaleString("id-ID")} pelanggan terdaftar`;

  return (
    <PageContainer
      title="Pelanggan"
      subtitle={subtitle}
      action={
        !isViewOnly ? (
          <Button onClick={() => { setFormError(null); setFormOpen(true); }} size="sm">
            <Plus className="mr-2 h-4 w-4" />
            Tambah Pelanggan
          </Button>
        ) : undefined
      }
    >
      <div className="space-y-5">

        {/* Search + Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Search */}
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder={perm.canSeeContact ? "Cari nama, telepon, email..." : "Cari nama atau no. pelanggan..."}
              value={search}
              onChange={handleSearchChange}
              className="pl-9 h-9 rounded-xl border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md focus-visible:shadow-md"
            />
          </div>

          {/* Membership filter */}
          <FilterSelect value={membershipFilter} onChange={handleMembershipFilter}>
            <option value="">Semua Membership</option>
            <option value="none">Tanpa Membership</option>
            {memberships.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </FilterSelect>

          {/* Deposit filter */}
          {perm.canSeeFinance && (
            <FilterSelect value={depositFilter} onChange={handleDepositFilter}>
              <option value="">Semua Deposit</option>
              <option value="true">Ada Deposit (sisa)</option>
              <option value="false">Tidak Ada Deposit</option>
            </FilterSelect>
          )}

          {/* Reset filter */}
          {hasActiveFilter && (
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-muted-foreground h-9"
              onClick={() => { setMembershipFilter(""); setDepositFilter(""); setPage(1); }}
            >
              Reset Filter
            </Button>
          )}
        </div>

        {/* Table */}
        <Card className="overflow-hidden">
          <CardContent className="p-0">
            <CustomerTable customers={customers} isLoading={isLoading} showContact={perm.canSeeContact} />
          </CardContent>
        </Card>

        {/* Pagination */}
        {totalPages > 1 && (
          <Pagination
            page={page}
            limit={15}
            total={meta?.total ?? 0}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        )}
      </div>

      <CustomerForm
        open={formOpen}
        onOpenChange={setFormOpen}
        onSubmit={handleCreate}
        isPending={createMutation.isPending}
        title="Tambah Pelanggan"
        error={formError}
      />
    </PageContainer>
  );
}
