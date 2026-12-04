import type { UserRole } from "@/types/auth";
import {
  LayoutDashboard,
  CalendarDays,
  KanbanSquare,
  Receipt,
  Wallet,
  Users,
  Package,
  UserCog,
  ClipboardList,
  BarChart3,
  Settings,
  BadgeDollarSign,
  CalendarRange,
  DollarSign,
  Banknote,
  NotebookPen,
  FileText,
  Sparkles,
  ShoppingCart,
  AlertCircle,
  Truck,
  Archive,
  Crown,
  Cog,
  RotateCcw,
  ArrowLeftRight,
  LineChart,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label:          string;
  href:           string;
  icon:           LucideIcon;
  roles:          UserRole[];       // siapa yang BISA LIHAT menu ini
  viewOnlyRoles?: UserRole[];       // subset dari roles yang hanya read-only (hide write buttons di page)
  group?:         string;
  children?: Omit<NavItem, "children" | "icon" | "group">[];
}

// ── Role Groups ──────────────────────────────────────────────────────────────
const ADMIN_ROLES: UserRole[] = [
  "SUPER_ADMIN", "OWNER",
];

const MANAGEMENT_ROLES: UserRole[] = [
  "SUPER_ADMIN", "OWNER", "MANAGER",
];

const POS_ROLES: UserRole[] = [
  "SUPER_ADMIN", "OWNER", "MANAGER", "CASHIER",
];

const ALL_ROLES: UserRole[] = [
  "SUPER_ADMIN", "OWNER", "MANAGER", "CASHIER",
  "STAFF_OPERASIONAL", "INVENTORY", "OFFICE", "FINANCE",
];

// ── Sidebar Nav ──────────────────────────────────────────────────────────────
export const sidebarNav: NavItem[] = [

  // ── Overview ──────────────────────────────────────────────────────────────
  {
    label: "Dashboard",
    href:  "/dashboard",
    icon:  LayoutDashboard,
    roles: ALL_ROLES,
    group: "Overview",
  },

  {
    label: "Dashboard Keuangan",
    href:  "/finance",
    icon:  BarChart3,
    roles: [...ADMIN_ROLES, "MANAGER", "FINANCE"],
    group: "Overview",
  },

  // ── Operasional ───────────────────────────────────────────────────────────
  {
    label:          "Deposit",
    href:           "/deposits",
    icon:           Wallet,
    roles:          [...POS_ROLES, "OFFICE", "FINANCE"],
    viewOnlyRoles:  ["OFFICE", "FINANCE"],
    group:          "Operasional",
    children: [
      {
        label:         "Deposit",
        href:          "/deposits",
        roles:         [...POS_ROLES, "OFFICE", "FINANCE"],
        viewOnlyRoles: ["OFFICE", "FINANCE"],
      },
      {
        label:         "Pembayaran Deposit",
        href:          "/deposit-payments",
        roles:         [...POS_ROLES, "OFFICE", "FINANCE"],
        viewOnlyRoles: ["OFFICE", "FINANCE"],
      },
    ],
  },

  {
    label:         "Booking",
    href:          "/appointments",
    icon:          CalendarDays,
    roles:         [...POS_ROLES, "OFFICE", "FINANCE"],
    viewOnlyRoles: ["OFFICE", "FINANCE"],
    group:         "Operasional",
  },

  {
    label:         "Booking Harian",
    href:          "/booking-harian",
    icon:          KanbanSquare,
    roles:         [...POS_ROLES, "STAFF_OPERASIONAL", "OFFICE", "FINANCE"],
    viewOnlyRoles: ["STAFF_OPERASIONAL", "OFFICE", "FINANCE"],
    group:         "Operasional",
  },

  {
    label: "POS",
    href:  "/invoices",
    icon:  Receipt,
    roles: [...POS_ROLES, "FINANCE"],
    // Finance hanya melihat invoice & pembayaran (data di balik Dashboard Keuangan)
    viewOnlyRoles: ["FINANCE"],
    group: "Operasional",
    children: [
      { label: "Daftar Invoice",           href: "/invoices",          roles: [...POS_ROLES, "FINANCE"], viewOnlyRoles: ["FINANCE"] },
      { label: "Pembayaran Invoice", href: "/invoice-payments",  roles: [...POS_ROLES, "FINANCE"], viewOnlyRoles: ["FINANCE"] },
    ],
  },

  {
    label:         "Catatan Klien",
    href:          "/consultation-notes",
    icon:          NotebookPen,
    roles:         [...POS_ROLES, "STAFF_OPERASIONAL", "OFFICE", "FINANCE"],
    viewOnlyRoles: ["OFFICE", "FINANCE"],
    group:         "Operasional",
  },

  {
    label:         "Komplain Klien",
    href:          "/complaints",
    icon:          AlertCircle,
    roles:         [...POS_ROLES, "OFFICE", "FINANCE"],
    viewOnlyRoles: ["OFFICE", "FINANCE"],
    group:         "Operasional",
  },

  // ── Keuangan ──────────────────────────────────────────────────────────────
  {
    label:         "Komisi",
    href:          "/commissions",
    icon:          BadgeDollarSign,
    roles:         [...ADMIN_ROLES, "MANAGER", "FINANCE"],
    viewOnlyRoles: ["MANAGER"],
    group:         "Keuangan",
  },

  {
    label: "Input Pekerjaan",
    href:  "/generate-komisi",
    icon:  Sparkles,
    roles: [...ADMIN_ROLES, "FINANCE", "STAFF_OPERASIONAL"],
    group: "Keuangan",
  },

  {
    label:         "Kasbon",
    href:          "/loans",
    icon:          Banknote,
    roles:         [...ADMIN_ROLES, "MANAGER", "FINANCE"],
    viewOnlyRoles: ["MANAGER"],
    group:         "Keuangan",
  },

  {
    label: "Penggajian",
    href:  "/payroll",
    icon:  DollarSign,
    roles: [...ADMIN_ROLES, "FINANCE"],
    group: "Keuangan",
  },

  {
    label: "Laporan BPJS",
    href:  "/payroll/bpjs",
    icon:  FileText,
    roles: [...ADMIN_ROLES, "FINANCE"],
    group: "Keuangan",
  },

  {
    label: "Rekap Penghasilan",
    href:  "/payroll/income-recap",
    icon:  FileText,
    roles: [...ADMIN_ROLES, "FINANCE"],
    group: "Keuangan",
  },

  {
    label: "Laporan PPh 21",
    href:  "/payroll/pph21",
    icon:  FileText,
    roles: [...ADMIN_ROLES, "FINANCE"],
    group: "Keuangan",
  },

  // Gaji Sebelum Aplikasi (PAY-041): bahan PPh 21 masa terakhir & A1
  {
    label: "Gaji Sebelum Aplikasi",
    href:  "/payroll/prior-income",
    icon:  FileText,
    roles: [...ADMIN_ROLES, "FINANCE"],
    group: "Keuangan",
  },

  // ── Data ──────────────────────────────────────────────────────────────────
  {
    label:         "Pelanggan",
    href:          "/customers",
    icon:          Users,
    roles:         [...POS_ROLES, "OFFICE", "FINANCE", "STAFF_OPERASIONAL"],
    viewOnlyRoles: ["FINANCE", "STAFF_OPERASIONAL"],
    group:         "Data",
  },

  {
    label: "Membership",
    href:  "/memberships",
    icon:  Crown,
    roles: MANAGEMENT_ROLES,
    group: "Data",
  },

  {
    label:         "Karyawan",
    href:          "/employees",
    icon:          UserCog,
    roles:         [...MANAGEMENT_ROLES, "OFFICE", "FINANCE"],
    // EMP-036 (keputusan owner 2026-12-04): Office hanya lihat, Finance boleh tambah/ubah/impor
    viewOnlyRoles: ["OFFICE"],
    group:         "Data",
  },

  {
    label:         "Stok Barang",
    href:          "/inventory",
    icon:          Package,
    roles:         [...MANAGEMENT_ROLES, "INVENTORY", "OFFICE", "FINANCE"],
    viewOnlyRoles: ["OFFICE"],
    group:         "Data",
  },

  {
    label:         "Pembelian",
    href:          "/purchases",
    icon:          ShoppingCart,
    roles:         [...MANAGEMENT_ROLES, "INVENTORY", "FINANCE", "OFFICE"],
    viewOnlyRoles: ["OFFICE"],
    group:         "Data",
  },

  {
    label:         "Supplier",
    href:          "/suppliers",
    icon:          Truck,
    roles:         [...MANAGEMENT_ROLES, "INVENTORY", "FINANCE", "OFFICE"],
    group:         "Data",
  },

  {
    label:         "Retur Pembelian",
    href:          "/purchase-returns",
    icon:          RotateCcw,
    roles:         [...MANAGEMENT_ROLES, "INVENTORY", "FINANCE", "OFFICE"],
    viewOnlyRoles: ["OFFICE"],
    group:         "Data",
  },

  {
    label: "Transfer Stok",
    href:  "/stock-transfers",
    icon:  ArrowLeftRight,
    roles: [...MANAGEMENT_ROLES, "INVENTORY"],
    group: "Data",
  },

  {
    label: "Stock Opname",
    href:  "/stock-opname",
    icon:  Archive,
    roles: [...MANAGEMENT_ROLES, "INVENTORY", "FINANCE"],
    group: "Data",
  },

  {
    label: "Produksi",
    href:  "/production",
    icon:  Cog,
    roles: [...MANAGEMENT_ROLES, "INVENTORY"],
    group: "Data",
  },

  // ── Kehadiran ─────────────────────────────────────────────────────────────
  {
    label:         "Jadwal Karyawan",
    href:          "/schedule",
    icon:          CalendarRange,
    // Semua role: lihat jadwal divisi sendiri; ubah hanya manager divisi / Owner / SA
    roles:         ALL_ROLES,
    group:         "Kehadiran",
  },

  {
    label: "Jadwal Saya",
    href:  "/my-schedule",
    icon:  CalendarDays,
    roles: ALL_ROLES,
    group: "Kehadiran",
  },

  {
    label:         "Absensi",
    href:          "/attendance",
    icon:          ClipboardList,
    // Semua role: self check-in; SUPER_ADMIN/OWNER hanya monitor tim (lihat TeamPage)
    roles:         ALL_ROLES,
    viewOnlyRoles: ["FINANCE"],
    group:         "Kehadiran",
  },

  {
    label:         "Laporan Kehadiran",
    href:          "/attendance-report",
    icon:          LineChart,
    roles:         [...MANAGEMENT_ROLES, "OFFICE", "FINANCE"],
    viewOnlyRoles: ["FINANCE"],
    group:         "Kehadiran",
  },

  // Pengajuan: Cuti, Izin, Sakit (tab Cuti & Izin) + Koreksi Jam Kerja — satu menu
  {
    label: "Pengajuan",
    href:  "/pengajuan",
    icon:  FileText,
    roles: ALL_ROLES,
    group: "Kehadiran",
  },

  // ── Keuangan Saya ─────────────────────────────────────────────────────────
  {
    label: "Slip Gaji",
    href:  "/my-payslip",
    icon:  FileText,
    roles: ALL_ROLES,
    group: "Keuangan Saya",
  },

  {
    label: "Komisi Saya",
    href:  "/my-commission",
    icon:  BadgeDollarSign,
    roles: ["STAFF_OPERASIONAL", "CASHIER"],
    group: "Keuangan Saya",
  },

  {
    label: "Kasbon Saya",
    href:  "/my-kasbon",
    icon:  Banknote,
    roles: ALL_ROLES,
    group: "Keuangan Saya",
  },

  // ── Lainnya ───────────────────────────────────────────────────────────────
  {
    label: "Laporan",
    href:  "/reports",
    icon:  BarChart3,
    roles: [...ADMIN_ROLES, "MANAGER", "INVENTORY", "OFFICE", "FINANCE"],
    group: "Lainnya",
  },

  {
    label: "Pengaturan",
    href:  "/settings",
    icon:  Settings,
    roles: ADMIN_ROLES,
    group: "Lainnya",
  },
];
