import type { BadgeStatus } from "../../design-system";
import type { SessionUser } from "../../layouts/sessionUser";
import type {
  CategoryTotal,
  Expense,
  ExpenseDashboard,
  ExpenseStatus,
  ExpenseSummary,
} from "../../services/expenseService";
import { dateTime, money } from "../advance-loan/advanceLoanViewModel";

export { money, shortDate } from "../advance-loan/advanceLoanViewModel";

export const STATUS_BADGE: Record<ExpenseStatus, BadgeStatus> = {
  Draft: "info",
  Pending: "warning",
  Approved: "success",
  Rejected: "error",
  Reimbursed: "neutral",
};

export const STATUSES = Object.keys(STATUS_BADGE) as ExpenseStatus[];

/** The claimant's employee id, whether or not the API populated it. */
export const claimantId = (e: Expense) =>
  e.employeeId && typeof e.employeeId === "object" ? e.employeeId._id || "" : e.employeeId || "";

export const employeeOf = (e: Expense) => {
  const emp = e.employeeId && typeof e.employeeId === "object" ? e.employeeId : null;
  return { name: emp?.name || "-", code: emp?.employeeCode || "" };
};

/** Approver + decision time; "-" until approved/rejected. */
export const decidedBy = (e: Expense) =>
  e.decidedAt ? { name: e.approverId?.name || "-", at: dateTime(e.decidedAt) } : { name: "-", at: "-" };

/** Figma "Receipt File": the name without its extension ("travel_file"). */
export const receiptLabel = (e: Expense) => (e.receiptFileName || "").replace(/\.[^.]+$/, "") || (e.receiptPath ? "Receipt" : "");

/** "₹ 1,234 (1)" — Figma category breakdown row value. */
export const categoryValue = (c: CategoryTotal) => `${money(c.total).replace("₹", "₹ ")} (${c.count || 0})`;

/**
 * Which tabs exist. An API without the per-tab `self`/`team` blocks (older
 * backend) says nothing about "My Requests", so trust the login rather than
 * dropping an employee onto an empty org-wide "Total" view (REVAMP-B-164).
 */
export const requestTabs = (d: ExpenseDashboard | undefined, loginHasOwn: boolean) => ({
  hasOwn: d && "self" in d ? Boolean(d.self) : loginHasOwn,
  hasTeam: Boolean(d?.team),
});

export type Metric = { label: string; value: string };

/** Figma metric cards: "My …" on My Requests, "Team …" on Team Requests, "Total …" for org-only logins. */
export const expenseMetrics = (s: ExpenseSummary | null | undefined, prefix: "My" | "Team" | "Total"): Metric[] => [
  { label: `${prefix} Claimed`, value: money(s?.totalClaimed) },
  { label: `${prefix} Approved`, value: money(s?.totalApproved) },
  { label: `${prefix} Pending`, value: money(s?.totalPending) },
  { label: `${prefix} Reimbursed`, value: money(s?.totalReimbursed) },
];

export type ExpenseForm = {
  employeeId: string;
  title: string;
  expenseDate: string;
  category: string;
  amount: string;
  description: string;
  receipt: File | null;
  submitNow: boolean;
};

export const RECEIPT_TYPES = ["image/jpeg", "image/png", "application/pdf"];
export const RECEIPT_MAX_BYTES = 10 * 1024 * 1024;

/** Today as YYYY-MM-DD in IST, for the date default and max. */
export const todayIst = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** Same rule as the backend: numbers only, up to 2 decimals, > 0, ≤ ₹1 crore; no future dates. */
export const validateExpenseForm = (f: ExpenseForm, needsEmployee: boolean, today = todayIst()) => {
  const e: Partial<Record<keyof ExpenseForm, string>> = {};
  if (needsEmployee && !f.employeeId) e.employeeId = "Select an employee.";
  if (!f.title.trim()) e.title = "Expense title is required.";
  if (!f.expenseDate) e.expenseDate = "Expense date is required.";
  else if (f.expenseDate > today) e.expenseDate = "Expense date cannot be in the future.";
  if (!f.category) e.category = "Category is required.";
  const amount = f.amount.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(amount)) e.amount = "Enter a valid amount (up to 2 decimals).";
  else if (Number(amount) <= 0) e.amount = "Amount must be greater than 0.";
  else if (Number(amount) > 10_000_000) e.amount = "Amount exceeds the maximum permissible limit.";
  if (!f.receipt) e.receipt = "Receipt is required.";
  else if (!RECEIPT_TYPES.includes(f.receipt.type)) e.receipt = "Upload a JPG, PNG or PDF file.";
  else if (f.receipt.size > RECEIPT_MAX_BYTES) e.receipt = "File must be 10 MB or smaller.";
  return e;
};

const has = (u: SessionUser | null, perm: string) => Boolean(u?.permissions?.includes(perm));
const isAdminOrHr = (u: SessionUser | null) => u?.role === "Admin" || u?.role === "HR";

/** UI hints only — the backend decides who may approve, reimburse or file on behalf. */
export const expenseAccess = (u: SessionUser | null) => ({
  canReimburse: isAdminOrHr(u) || has(u, "expenses:reimburse"),
  /** Admin/HR file claims for others (Figma "Submit Expense" with Employee/ Consultant). */
  canFileForOthers: isAdminOrHr(u),
  hasOwn: Boolean(u?.employeeId),
});

