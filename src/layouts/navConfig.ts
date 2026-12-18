import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Building2,
  UserRoundCheck,
  Clock3,
  CalendarHeart,
  ClipboardPen,
  CircleDollarSign,
  Wallet,
  CreditCard,
  DoorOpen,
  Package,
  BarChart3,
  Settings,
  ClipboardCheck,
} from "lucide-react";

export type NavItem = {
  label: string;
  path: string;
  icon: LucideIcon;
};

/**
 * Figma sidebar order + icon mapping (frame sidebar / Employees active).
 * Screens stay empty; routes only power the shell.
 */
export const APP_NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
  { label: "Organization", path: "/departments", icon: Building2 },
  { label: "Employees", path: "/employees", icon: UserRoundCheck },
  { label: "Profile Corrections", path: "/profile-corrections", icon: ClipboardCheck },
  { label: "Attendance", path: "/attendance", icon: Clock3 },
  { label: "Leave", path: "/leave", icon: CalendarHeart },
  { label: "Regularization", path: "/regularization", icon: ClipboardPen },
  { label: "Payroll", path: "/payroll", icon: CircleDollarSign },
  { label: "Expenses", path: "/expenses", icon: Wallet },
  { label: "Advance Loan", path: "/advance-loan", icon: CreditCard },
  { label: "Resignation", path: "/resignation", icon: DoorOpen },
  { label: "Assets", path: "/assets", icon: Package },
  { label: "Reports", path: "/reports", icon: BarChart3 },
  { label: "Settings", path: "/settings", icon: Settings },
];

/**
 * Admin-side menus and the permissions that unlock them for other roles (ATT-FN-08).
 * Everything not listed is self-service and shown to everyone.
 */
const NAV_PERMISSIONS: Record<string, string[]> = {
  "/departments": ["departments:view", "departments:manage"],
  "/employees": ["employees:view", "employees:manage", "consultancy:view", "consultancy:manage"],
  "/profile-corrections": ["employees:manage"],
  "/reports": ["reports:view", "payroll:reports"],
};

const ORG_SETTINGS_PERMISSIONS = ["settings:manage", "settings:org", "settings:roles", "settings:company"];

/** Everyone sees these; the page itself decides what (e.g. Assets: only your own assets). */
const ALWAYS_VISIBLE = new Set(["/assets"]);

/** Sidebar items this user may see: Admin/HR get everything, others by role permissions. */
export const navItemsFor = (
  user: { role?: string; permissions?: string[] } | null,
): NavItem[] => {
  if (user?.role === "Admin" || user?.role === "HR") return APP_NAV_ITEMS;
  const perms = Array.isArray(user?.permissions) ? user.permissions : [];
  return APP_NAV_ITEMS.filter((item) => {
    if (ALWAYS_VISIBLE.has(item.path)) return true;
    const needed = NAV_PERMISSIONS[item.path];
    if (needed) return needed.some((p) => perms.includes(p));
    // Figma PRF-FG-09: Employee sidebar hides org Settings unless granted admin settings access.
    if (item.path === "/settings" && user?.role === "Employee") {
      return perms.some((p) => ORG_SETTINGS_PERMISSIONS.includes(p));
    }
    // Self-service menus follow the role's module grants (e.g. Intern: attendance, leave,
    // documents, settings only — INT-FN-13). Until permissions load, show them all.
    if (!perms.length) return true;
    const moduleKey = item.path.slice(1);
    return perms.some((p) => p.startsWith(`${moduleKey}:`));
  });
};

const PAYROLL_ADMIN_PERMISSIONS = ["payroll:manage", "payroll:config", "payroll:components"];

/** Payroll admins see Payroll Records; everyone else sees their own payslips (UI hint; the API decides). */
export const isPayrollAdmin = (user: { role?: string; permissions?: string[] } | null) =>
  user?.role === "Admin" ||
  user?.role === "HR" ||
  Boolean(user?.permissions?.some((p) => PAYROLL_ADMIN_PERMISSIONS.includes(p)));

/** Sidebar label and page title: "/payroll" reads "My Payslips" for non-admins (Figma 525:214834). */
export const navLabel = (item: NavItem, user: { role?: string; permissions?: string[] } | null) =>
  item.path === "/payroll" && !isPayrollAdmin(user) ? "My Payslips" : item.label;

export const PAGE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/departments": "Organization",
  "/assets": "Assets",
  "/support": "Support",
  "/employees": "Employees",
  "/employees/new": "Add New Employee",
  "/employees/interns/new": "Add Intern",
  "/attendance": "Attendance",
  "/leave": "Leave",
  "/regularization": "Regularization",
  "/payroll": "Payroll",
  "/expenses": "Expenses",
  "/advance-loan": "Advance Loan",
  "/recruitment": "Recruitment",
  "/documents": "Documents",
  "/resignation": "Resignation",
  "/reports": "Reports",
  "/settings": "Settings",
  "/profile": "My Profile",
  "/notifications": "Notifications",
  "/profile-corrections": "Profile Corrections",
};

/** Strip vendor slug: `/acme/employees` → `/employees` */
export const normalizeAppPath = (pathname: string): string => {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length > 1) {
    return `/${segments.slice(1).join("/")}`;
  }
  if (segments.length === 1 && PAGE_TITLES[`/${segments[0]}`]) {
    return `/${segments[0]}`;
  }
  return pathname || "/dashboard";
};

/** `?type=consultancy` marks consultant screens (add, view, edit) on the shared employee routes. */
const isConsultancySearch = (search = "") =>
  new URLSearchParams(search).get("type") === "consultancy";

const isInternSearch = (search = "") =>
  new URLSearchParams(search).get("type") === "intern";

const isInternAppPath = (path: string): boolean =>
  path === "/employees/interns/new" ||
  /^\/employees\/interns\/[^/]+(\/edit)?$/.test(path);

export const titleForPath = (pathname: string, search = ""): string => {
  const path = normalizeAppPath(pathname);
  if (isInternSearch(search) && path === "/employees") return "Interns";
  if (path === "/employees/interns/new") return PAGE_TITLES["/employees/interns/new"] || "Add Intern";
  if (/^\/employees\/interns\/[^/]+\/edit$/.test(path)) return "Edit Intern";
  if (/^\/employees\/interns\/[^/]+$/.test(path) && path !== "/employees/interns/new") {
    return "Intern Details";
  }
  if (
    isConsultancySearch(search) &&
    (path === "/employees" || (/^\/employees\/[^/]+$/.test(path) && path !== "/employees/new"))
  ) {
    return "Consultancy";
  }
  if (PAGE_TITLES[path]) return PAGE_TITLES[path];
  if (/^\/employees\/[^/]+\/edit$/.test(path) && !isInternAppPath(path)) {
    return "Edit Employee Details";
  }
  if (
    /^\/employees\/[^/]+$/.test(path) &&
    path !== "/employees/new" &&
    !isInternAppPath(path)
  ) {
    return "Employees";
  }
  // Nested pages (e.g. /leave/policy) take their module's title.
  const top = `/${path.split("/").filter(Boolean)[0] || ""}`;
  if (PAGE_TITLES[top]) return PAGE_TITLES[top];
  return "Dashboard";
};

export type PageCrumb = {
  label: string;
  /** App path without vendor slug, e.g. `/employees`. Omit for the current page. */
  path?: string;
};

/**
 * Figma topbar breadcrumb trail for nested screens.
 * Empty for top-level pages (title only).
 */
export const crumbsForPath = (pathname: string, search = ""): PageCrumb[] => {
  const path = normalizeAppPath(pathname);
  const consult = isConsultancySearch(search);
  const internsTab = isInternSearch(search);
  if (path === "/employees/interns/new") {
    return [
      { label: "Interns", path: "/employees?type=intern" },
      { label: "Add Intern" },
    ];
  }
  if (/^\/employees\/interns\/[^/]+\/edit$/.test(path)) {
    return [
      { label: "Interns", path: "/employees?type=intern" },
      { label: "Edit Intern" },
    ];
  }
  if (/^\/employees\/interns\/[^/]+$/.test(path) && path !== "/employees/interns/new") {
    return [
      { label: "Interns", path: "/employees?type=intern" },
      { label: "Intern Details" },
    ];
  }
  if (path === "/employees/new") {
    return [
      { label: "Employees", path: "/employees" },
      { label: "Add New Employee" },
    ];
  }
  if (/^\/employees\/[^/]+\/edit$/.test(path) && !isInternAppPath(path)) {
    return [
      { label: "Employees", path: "/employees" },
      { label: "Edit Employee Details" },
    ];
  }
  if (
    /^\/employees\/[^/]+$/.test(path) &&
    path !== "/employees/new" &&
    !isInternAppPath(path)
  ) {
    return [
      { label: "Employees", path: "/employees" },
      { label: consult ? "Consultancy Details" : "Employee Details" },
    ];
  }
  if (path === "/employees" && internsTab) {
    return [{ label: "Interns" }];
  }
  if (path === "/regularization/edit") {
    return [{ label: "Records", path: "/regularization" }, { label: "Edit Records" }];
  }
  if (path === "/regularization/settings") {
    return [{ label: "Records", path: "/regularization" }, { label: "Settings" }];
  }
  if (/^\/support\/[^/]+$/.test(path)) {
    return [{ label: "Tickets", path: "/support" }, { label: "Tickets Details" }];
  }
  return [];
};

/** Whether a sidebar item should appear active for the current app path */
export const isNavPathActive = (currentPath: string, itemPath: string): boolean =>
  currentPath === itemPath || currentPath.startsWith(`${itemPath}/`);
