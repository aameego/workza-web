import type { BadgeStatus } from "../../design-system";
import type {
  PayrollRecord,
  PayrollRow,
  PayrollSummary,
  PayrollTab,
  PayrollTabCounts,
} from "../../services/payrollService";
import { MONTH_NAMES } from "../attendance/attendanceMonthOptions";

export const money = (n?: number | null) =>
  `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN")}`;

/** Payroll lists use the month name; calculate/export take 1–12. */
export const periodOf = (year: number, month: number) => ({ month: MONTH_NAMES[month - 1]!, year });

export const monthNumber = (name: string) => (MONTH_NAMES as readonly string[]).indexOf(name) + 1;

export const isException = (r: PayrollRow): r is Extract<PayrollRow, { rowType: "exception" }> =>
  r.rowType === "exception";

export { isPayrollAdmin } from "../../layouts/navConfig";

export type RowStatus = "Approved" | "Pending" | "Processed" | "Skipped" | "Failed";

export const rowStatus = (r: PayrollRow): RowStatus => {
  if (isException(r)) return r.status;
  if (r.status === "Processed") return "Processed";
  if (r.approvalStatus === "Approved") return "Approved";
  return "Pending";
};

/** Figma status badges: Approved green, Pending amber, Processed blue, Skipped/Failed grey. */
export const STATUS_BADGE: Record<RowStatus, BadgeStatus> = {
  Approved: "success",
  Pending: "warning",
  Processed: "info",
  Skipped: "neutral",
  Failed: "neutral",
};

export type RowAction = "view" | "download" | "release" | "approve" | "delete" | "email" | "reopen";

/** Figma row actions per status; Skipped/Failed rows have no payslip to act on. */
export const rowActions = (r: PayrollRow): RowAction[] => {
  switch (rowStatus(r)) {
    case "Approved":
      return ["view", "download", "release"];
    case "Pending":
      return ["view", "approve", "delete"];
    case "Processed":
      return ["view", "download", "email", "reopen"];
    default:
      return [];
  }
};

export const presentDays = (r: PayrollRecord) =>
  r.totalDaysInMonth ? `${r.presentDays ?? 0}/ ${r.totalDaysInMonth}` : "-";

export const grossOf = (r: PayrollRecord) => r.totalEarnings ?? r.grossSalary ?? 0;

export const payrollMetrics = (s?: PayrollSummary | null) => [
  { key: "total", label: "Total Records", value: String(s?.total ?? 0) },
  { key: "pending", label: "Pending Review", value: String(s?.pending ?? 0) },
  { key: "approved", label: "Approved", value: String(s?.approved ?? 0) },
  { key: "net", label: "Total Net Pay", value: money(s?.totalNet) },
];

export const PAYROLL_TAB_LABELS: Record<PayrollTab, string> = {
  all: "All",
  pending: "Pending",
  approved: "Approved",
  processed: "Processed",
  skipped: "Skipped",
  failed: "Failed",
};

export const tabItems = (counts?: PayrollTabCounts) =>
  (Object.keys(PAYROLL_TAB_LABELS) as PayrollTab[]).map((value) => ({
    value,
    label: PAYROLL_TAB_LABELS[value],
    count: counts?.[value] ?? 0,
  }));

/** dd/mm/yyyy for the payslip received date. */
export const shortDate = (iso?: string | null) => {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "-";
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
};

/** My Payslips: only released (Processed) payslips, newest month first, optional year + search. */
export const myPayslipRows = (rows: PayrollRecord[], year: string, search: string) => {
  const q = search.trim().toLowerCase();
  return rows
    .filter((r) => r.status === "Processed")
    .filter((r) => !year || String(r.year) === year)
    .filter((r) => !q || `${r.month} ${r.year}`.toLowerCase().includes(q))
    .sort((a, b) => b.year - a.year || monthNumber(b.month) - monthNumber(a.month));
};

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
  "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

const belowHundred = (n: number) => (n < 20 ? ONES[n]! : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`);

const belowThousand = (n: number) => {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (!h) return belowHundred(rest);
  return `${ONES[h]} Hundred${rest ? ` and ${belowHundred(rest)}` : ""}`;
};

const intWords = (n: number): string => {
  for (const [size, name] of [[1e7, "Crore"], [1e5, "Lakh"], [1e3, "Thousand"]] as const) {
    if (n >= size) {
      const rest = n % size;
      const head = size === 1e7 ? intWords(Math.floor(n / size)) : belowHundred(Math.floor(n / size));
      return `${head} ${name}${rest ? ` ${intWords(rest)}` : ""}`;
    }
  }
  return belowThousand(n);
};

/** Indian grouping: "Eighteen Thousand Six Hundred and Twenty Four Rupees only". */
export const rupeesInWords = (amount?: number | null) => {
  const n = Math.round(Math.abs(Number(amount) || 0));
  return `${n ? intWords(n) : "Zero"} Rupees only`;
};

export type AdjustmentForm = { code: string; name: string; category: "Earning" | "Deduction"; amount: string; note: string };

export const validateAdjustment = (f: AdjustmentForm) => {
  const e: Partial<Record<keyof AdjustmentForm, string>> = {};
  if (!/^[A-Za-z0-9_]{1,20}$/.test(f.code.trim())) e.code = "Use 1–20 letters, numbers or _.";
  if (!f.name.trim()) e.name = "Name is required.";
  else if (f.name.trim().length > 60) e.name = "Name must be at most 60 characters.";
  if (!/^\d+(\.\d{1,2})?$/.test(f.amount.trim())) e.amount = "Enter a valid amount (up to 2 decimals).";
  else if (Number(f.amount) <= 0) e.amount = "Amount must be greater than 0.";
  else if (Number(f.amount) > 10_000_000) e.amount = "Amount exceeds the maximum permissible limit.";
  if (f.note.length > 200) e.note = "Note must be at most 200 characters.";
  return e;
};

/** OT strip: "Overtime Hours: 57.25 hrs · payout ₹4,580". */
export const overtimeLine = (r: PayrollRecord) =>
  `Overtime Hours: ${Number(r.overtimeHours) || 0} hrs · payout ${money(r.overtimePay)}`;
