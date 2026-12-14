import type { BadgeStatus } from "../../design-system";
import type { SessionUser } from "../../layouts/sessionUser";
import type {
  CreateLoanBody,
  LoanConfig,
  LoanInstalment,
  LoanPriority,
  LoanRequest,
  LoanStatistics,
  LoanStatus,
  LoanType,
  PaymentMethod,
} from "../../services/advanceLoanService";

export const STATUS_LABEL: Record<LoanStatus, string> = {
  PENDING: "Pending",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  PARTIALLY_PAID: "Partially Paid",
  FULLY_PAID: "Fully Paid",
  CANCELLED: "Cancelled",
};

export const STATUS_BADGE: Record<LoanStatus, BadgeStatus> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "error",
  PARTIALLY_PAID: "blue",
  FULLY_PAID: "success",
  CANCELLED: "neutral",
};

export const INSTALMENT_BADGE: Record<string, [BadgeStatus, string]> = {
  UPCOMING: ["neutral", "Upcoming"],
  PAID: ["success", "Paid"],
  OVERDUE: ["error", "Overdue"],
};

export const TYPE_LABEL: Record<LoanType, string> = { ADVANCE: "Advance", LOAN: "Loan" };

export const PRIORITY_LABEL: Record<LoanPriority, string> = {
  HIGH: "High",
  MEDIUM: "Medium",
  LOW: "Low",
  URGENT: "Urgent",
};

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  SALARY_DEDUCTION: "Salary Deductions",
  CASH: "Cash",
  BANK_TRANSFER: "Bank Transfer",
  OTHER: "Other",
};

const IST = "Asia/Kolkata";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "₹1,200" for whole rupees, "₹12.50" when there are paise — never rounds a claim away. */
export const money = (n?: number | null) => {
  const v = Math.round((Number(n) || 0) * 100) / 100;
  return `₹${v.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
};

const validDate = (v?: string | null) => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** "28/09/26" (table) or "23/09/2026" (details) in IST. */
export const shortDate = (v?: string | null, fullYear = false) =>
  validDate(v)?.toLocaleDateString("en-GB", {
    timeZone: IST,
    day: "2-digit",
    month: "2-digit",
    year: fullYear ? "numeric" : "2-digit",
  }) ?? "-";

/** "23/09/26, 12:34 PM" */
export const dateTime = (v?: string | null) => {
  const d = validDate(v);
  if (!d) return "-";
  const time = d.toLocaleTimeString("en-US", { timeZone: IST, hour: "2-digit", minute: "2-digit" });
  return `${shortDate(v)}, ${time}`;
};

export const months = (r: LoanRequest) => Number(r.repaymentOption === "ONE_TIME" ? r.tenure || r.totalInstallments : r.totalInstallments) || 0;

/** Table: "Monthly · 5 mo" / "One-time · 6 mo". */
export const repaymentLabel = (r: LoanRequest) => {
  if (r.repaymentOption === "ONE_TIME") return `One-time · ${months(r)} mo`;
  if (r.repaymentOption === "MONTHLY_INSTALLMENTS") return `Monthly · ${months(r)} mo`;
  return r.repaymentOption === "CUSTOM" ? "Custom" : "-";
};

export const deductionMonthLabel = (dm: LoanRequest["deductionMonth"]) => {
  if (!dm || dm.month == null || dm.year == null) return "-";
  const n = Number(dm.month);
  return `${n >= 1 && n <= 12 ? MONTHS[n - 1] : dm.month} ${dm.year}`;
};

export const employeeOf = (r: LoanRequest) => {
  const e = r.employeeId && typeof r.employeeId === "object" ? r.employeeId : null;
  return { name: e?.name || "-", code: e?.employeeCode || "" };
};

/** Who decided and when (approved or rejected); "-" while pending. */
export const decidedBy = (r: LoanRequest) => {
  if (r.status === "REJECTED") return { name: r.rejectedBy?.name || "-", at: r.rejectedAt ? dateTime(r.rejectedAt) : "-" };
  if (r.approvedAt) return { name: r.approvedBy?.name || "-", at: dateTime(r.approvedAt) };
  return { name: "-", at: "-" };
};

/** Rejection reason, else the approver's comment (stored as the latest comment). */
export const approverReason = (r: LoanRequest) => {
  if (r.status === "REJECTED") return r.rejectionReason?.trim() || "-";
  if (!r.approvedAt) return "-";
  return r.comments?.at(-1)?.comment?.trim() || "-";
};

export type MetricCard = { label: string; value: string | number };

const ACTIVE: LoanStatus[] = ["APPROVED", "PARTIALLY_PAID"];

/** Employee cards (Figma "My …"): totals over every own request. */
export const myMetrics = (rows: LoanRequest[]): MetricCard[] => {
  const sum = (list: LoanRequest[], pick: (r: LoanRequest) => number | undefined) =>
    list.reduce((s, r) => s + (Number(pick(r)) || 0), 0);
  const active = rows.filter((r) => ACTIVE.includes(r.status));
  return [
    { label: "My Total Requested", value: money(sum(rows, (r) => r.amount)) },
    { label: "My Approved", value: money(sum(active, (r) => r.amount)) },
    { label: "My Remaining", value: money(sum(active, (r) => r.remainingAmount)) },
    { label: "My Paid", value: money(sum(rows, (r) => r.totalPaid)) },
  ];
};

/** Team / org cards: two amount rows of four, then a count row of six. */
export const teamMetrics = (s: LoanStatistics): MetricCard[][] => [
  [
    { label: "Total Requested", value: money(s.totalAmount) },
    { label: "Pending Approvals", value: money(s.pendingApprovalAmount) },
    { label: "Approved / Given", value: money(s.givenTotal) },
    { label: "Recovered", value: money(s.recoveredTotal) },
  ],
  [
    { label: "Outstanding", value: money(s.outstandingTotal) },
    { label: "Rejected", value: money(s.rejectedAmount) },
    { label: "Cancelled", value: money(s.cancelledAmount) },
    { label: "Cleared / Fully Paid", value: money(s.fullyPaidPrincipal) },
  ],
  [
    { label: "Total Requests", value: s.totalRequests ?? 0 },
    { label: "Pending Approvals", value: s.pendingRequests ?? 0 },
    { label: "Active", value: s.approvedRequests ?? 0 },
    { label: "Cleared", value: s.fullyPaidRequests ?? 0 },
    { label: "Rejected", value: s.rejectedRequests ?? 0 },
    { label: "Cancelled", value: s.cancelledRequests ?? 0 },
  ],
];

/** First unpaid instalment's total due — prefills Record Payment for monthly loans. */
export const nextDue = (rows: LoanInstalment[] = []) => {
  const emi = rows.find((b) => b.status === "UPCOMING" || b.status === "OVERDUE");
  return emi ? Math.round(((emi.amount || 0) + (emi.interestAmount || 0)) * 100) / 100 : null;
};

export type LoanForm = {
  requestType: LoanType;
  amount: string;
  reason: string;
  repaymentOption: "ONE_TIME" | "MONTHLY_INSTALLMENTS";
  repaymentAmount: string;
  tenure: string;
  priority: LoanPriority | "";
  isEmergency: boolean;
};

export const EMPTY_FORM: LoanForm = {
  requestType: "ADVANCE",
  amount: "",
  reason: "",
  repaymentOption: "MONTHLY_INSTALLMENTS",
  repaymentAmount: "",
  tenure: "",
  priority: "",
  isEmergency: false,
};

/** Flat % interest on loans only, as the backend computes it. */
export const totalPayable = (f: LoanForm, cfg: LoanConfig | null | undefined) => {
  const amount = Number(f.amount) || 0;
  const rate = f.requestType === "LOAN" && cfg?.isLoanInterestEnabled !== false ? Number(cfg?.loanInterestRate) || 0 : 0;
  return amount + Math.round(amount * rate) / 100;
};

/** Same rules as the old request form and the backend. */
export const validateLoanForm = (f: LoanForm, cfg?: LoanConfig | null) => {
  const e: Partial<Record<keyof LoanForm, string>> = {};
  const amount = Number(f.amount);
  const max = f.requestType === "LOAN" ? cfg?.maxLoanAmount : cfg?.maxAdvanceAmount;
  if (!(amount > 0)) e.amount = "Amount must be greater than 0";
  else if (max && amount > max) e.amount = `${TYPE_LABEL[f.requestType]} cannot exceed ${money(max)}`;
  if (!f.reason.trim()) e.reason = "Reason is required";
  if (f.repaymentOption === "ONE_TIME") {
    if (!(Number(f.tenure) >= 1) || !Number.isInteger(Number(f.tenure))) e.tenure = "Enter tenure in whole months (1 or more)";
  } else {
    const monthly = Number(f.repaymentAmount);
    const payable = totalPayable(f, cfg);
    if (!(monthly > 0)) e.repaymentAmount = "Monthly amount must be greater than 0";
    else if (amount > 0 && monthly > payable) e.repaymentAmount = `Cannot exceed total payable of ${money(payable)}`;
  }
  if (!f.priority) e.priority = "Select a priority";
  return e;
};

export const buildLoanBody = (f: LoanForm, cfg?: LoanConfig | null): CreateLoanBody => {
  const monthly = f.repaymentOption === "MONTHLY_INSTALLMENTS";
  const repaymentAmount = monthly ? Number(f.repaymentAmount) : 0;
  return {
    requestType: f.requestType,
    amount: Number(f.amount),
    reason: f.reason.trim(),
    repaymentOption: f.repaymentOption,
    repaymentAmount,
    // Instalment count follows from the monthly amount (backend recomputes too).
    totalInstallments: monthly ? Math.max(1, Math.ceil(totalPayable(f, cfg) / repaymentAmount)) : 0,
    tenure: monthly ? 0 : Number(f.tenure),
    priority: f.priority || "MEDIUM",
    isEmergency: f.isEmergency,
  };
};

const has = (u: SessionUser | null, perm: string) => Boolean(u?.permissions?.includes(perm));
const isAdminOrHr = (u: SessionUser | null) => u?.role === "Admin" || u?.role === "HR";

/** Approve / reject and repayment routes are Admin/HR or the matching permission. */
export const loanAccess = (u: SessionUser | null) => ({
  canApprove: isAdminOrHr(u) || has(u, "advance-loan:approve"),
  canRepay: isAdminOrHr(u) || has(u, "advance-loan:repayment"),
  hasTeam:
    isAdminOrHr(u) ||
    u?.role === "Manager" ||
    ["advance-loan:view-all", "advance-loan:approve", "advance-loan:statistics"].some((p) => has(u, p)),
  // Super-admin style logins have no employee record, so nothing of their own to list.
  hasOwn: Boolean(u?.employeeId),
});
