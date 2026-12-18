import type { BadgeStatus } from "../../design-system";
import type { SessionUser } from "../../layouts/sessionUser";
import { ApiError } from "../../lib/apiClient";
import type { ExitStage, Resignation, ResignationPerson } from "../../services/resignationService";
import { dateTime, shortDate } from "../advance-loan/advanceLoanViewModel";

export { dateTime, shortDate };

/** Figma exit cycle: step 1 is the manager review, steps 2–7 are HR's. */
export const EXIT_STAGES: { key: ExitStage; label: string; title: string; subtitle: string; next: string }[] = [
  {
    key: "hrConfirmation",
    label: "HR confirmation",
    title: "HR review & confirmation",
    subtitle: "Validate the resignation, notice period, applicable policy and final exit date.",
    next: "Notice period & exit initiation",
  },
  {
    key: "exitInitiation",
    label: "Exit initiation",
    title: "Notice period & exit initiation",
    subtitle: "Start the exit checklist and assign each clearance to the responsible team.",
    next: "Knowledge transfer (KT)",
  },
  {
    key: "knowledgeTransfer",
    label: "Knowledge transfer",
    title: "Knowledge transfer (KT)",
    subtitle: "The reporting manager verifies the handover and signs off on knowledge transfer.",
    next: "Asset & access clearance",
  },
  {
    key: "assets",
    label: "Asset & access",
    title: "Asset & access clearance",
    subtitle: "IT and Admin confirm return of company property and removal of access.",
    next: "HR exit interview & questionnaire",
  },
  {
    key: "exitInterview",
    label: "Exit interview",
    title: "HR exit interview & questionnaire",
    subtitle: "Record the employee's questionnaire responses and confidential HR interview notes.",
    next: "Full & Final settlement",
  },
  {
    key: "settlement",
    label: "Final settlement",
    title: "Full & Final settlement",
    subtitle: "Finance calculates dues, deductions and recoveries before confirming settlement.",
    next: "Exited",
  },
];

export const OWNER_OPTIONS = ["Reporting manager", "HR", "IT / Admin", "Finance"] as const;

/** Figma "Request Type": who raised the request. */
export const TYPE_FILTERS: [string, string][] = [
  ["self", "Self-submitted"],
  ["hr", "Raised by HR"],
];

export const STATUS_FILTERS: [string, string][] = [
  ["pending", "Pending"],
  ["approved", "Approved"],
  ["hr-verified", "HR Verified"],
  ["released", "Released"],
  ["rejected", "Rejected"],
  ["withdrawn", "Withdrawn"],
];

const IST = "Asia/Kolkata";

/** Today as YYYY-MM-DD in IST. */
export const todayIst = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: IST });

export const addDays = (key: string, days: number) => {
  const d = new Date(`${key}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Stored day fields are UTC midnight: "2027-01-15T00:00:00.000Z" → "2027-01-15". */
export const dayKey = (v?: string | null) => (v ? String(v).slice(0, 10) : "");

/** "15/01/2027" from a day key or stored date. */
export const fullDate = (v?: string | null) => {
  const k = dayKey(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(k) ? `${k.slice(8, 10)}/${k.slice(5, 7)}/${k.slice(0, 4)}` : "-";
};

export const person = (p: Resignation["employeeId"]): ResignationPerson | null => (p && typeof p === "object" ? p : null);

export const idOf = (p: Resignation["employeeId"]) => (p && typeof p === "object" ? p._id : p || "");

export const hrConfirmed = (r: Resignation) => Boolean(r.exitCycle?.hrConfirmation?.completedAt);

/** First HR stage not completed, while the cycle is open. */
export const nextStage = (r: Resignation): ExitStage | null =>
  r.status === "Verified" ? (EXIT_STAGES.find((s) => !r.exitCycle?.[s.key]?.completedAt)?.key ?? null) : null;

/** Figma badge per request: manager-approved shows "Approved", HR-confirmed "HR Verified". */
export const statusBadge = (r: Resignation): [string, BadgeStatus] => {
  switch (r.status) {
    case "Pending":
      return ["Pending", "warning"];
    case "Verified":
      return hrConfirmed(r) ? ["HR Verified", "blue"] : ["Approved", "success"];
    case "Approved":
      return ["HR Verified", "blue"];
    case "Released":
      return ["Released", "neutral"];
    case "Rejected":
      return ["Rejected", "error"];
    default:
      return ["Withdrawn", "neutral"];
  }
};

export const clearanceStage = (r: Resignation) => {
  if (r.status === "Released") return "Exited";
  if (r.status === "Approved") return "Exit scheduled";
  const next = nextStage(r);
  return next ? EXIT_STAGES.find((s) => s.key === next)!.label : "-";
};

export const requestedLwd = (r: Resignation) => r.requestedLastWorkingDay || r.lastWorkingDay;

/** Submission day (IST) as YYYY-MM-DD. */
export const submittedKey = (r: Resignation) =>
  new Date(r.submissionDate || r.createdAt || Date.now()).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

/** Figma "LWD as per Notice": submission day + notice period (HR's figure once confirmed, else the policy's, else 30). */
export const noticeLwdOf = (r: Resignation) =>
  addDays(submittedKey(r), r.exitCycle?.hrConfirmation?.noticePeriodDays ?? r.noticePeriodDays ?? 30);

/** Policy-based notice LWD shown on Employee & Manager detail views alongside Approved LWD (REVAMP-B-176). */
export const policyNoticeLwdOf = (r: Resignation) =>
  addDays(submittedKey(r), r.policyNoticePeriodDays ?? r.noticePeriodDays ?? 30);

/** HR's approved LWD once confirmed. */
export const approvedLwd = (r: Resignation) =>
  hrConfirmed(r) || r.status === "Approved" || r.status === "Released" ? r.lastWorkingDay : undefined;

export const approverReason = (r: Resignation) =>
  (r.status === "Rejected" ? r.rejectionReason : r.managerRemark)?.trim() || "-";

/** "Approved By (RM/HR/Admin)": the reporting manager while pending, then whoever acted last. */
export const actedBy = (r: Resignation) => {
  if (r.status === "Pending" || !r.lastAction?.by) return { name: person(r.reportingManager)?.name || "-", at: "-" };
  return { name: r.lastAction.by, at: r.lastAction.at ? dateTime(r.lastAction.at) : "-" };
};

/** Past 24 months as "YYYY-MM" → "Dec 2026" for the Year/Month filter. */
export const monthChoices = (now = new Date()): [string, string][] => {
  const [y, m] = todayIst(now).split("-").map(Number);
  return Array.from({ length: 24 }, (_, i) => {
    const d = new Date(Date.UTC(y!, m! - 1 - i, 1));
    const key = d.toISOString().slice(0, 7);
    return [key, d.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })];
  });
};

const has = (u: SessionUser | null, perm: string) => Boolean(u?.permissions?.includes(perm));
const SYSTEM_ROLES = ["Admin", "HR", "Manager", "Employee", "Intern"];

/** Mirrors the backend's isHrSignoff and list scopes. */
export const resignationAccess = (u: SessionUser | null) => {
  const role = u?.role || "";
  const isHr = role === "Admin" || role === "HR" || (!SYSTEM_ROLES.includes(role) && has(u, "resignation:manage"));
  return {
    isHr,
    hasOwn: Boolean(u?.employeeId),
    // Anyone with an employee record may be someone's reporting manager; the tab
    // is shown to the roles that manage people.
    hasTeam: Boolean(u?.employeeId) && (isHr || role === "Manager" || has(u, "resignation:manage")),
  };
};

/** Figma REVAMP-B-180: Admin/HR roles always keep the 3-tab strip visible (defaulting to HR Sign-off when unlinked). */
export const visibleResignationScopes = (access: ReturnType<typeof resignationAccess>): ("mine" | "team" | "hr")[] => {
  if (access.isHr) return ["mine", "team", "hr"];
  const list: ("mine" | "team" | "hr")[] = [];
  if (access.hasOwn) list.push("mine");
  if (access.hasTeam) list.push("team");
  return list;
};

export type RegisterForm = { employeeId: string; lastWorkingDay: string; reason: string; letter: File | null };

const MAX_LETTER_BYTES = 10 * 1024 * 1024;
export const LETTER_ACCEPT = ".pdf,.doc,.docx,.png,.jpg,.jpeg";

export const validateRegister = (f: RegisterForm, onBehalf: boolean, now = new Date()) => {
  const e: Partial<Record<keyof RegisterForm, string>> = {};
  const today = todayIst(now);
  if (onBehalf && !f.employeeId) e.employeeId = "Select the employee";
  if (!f.lastWorkingDay) e.lastWorkingDay = "Requested last working date is required";
  else if (f.lastWorkingDay < today) e.lastWorkingDay = "Last working date cannot be in the past";
  else if (f.lastWorkingDay > addDays(today, 365)) e.lastWorkingDay = "Last working date must be within a year";
  if (!f.reason.trim()) e.reason = "Reason statement is required";
  if (f.letter) {
    const ext = f.letter.name.toLowerCase().split(".").pop() || "";
    if (!LETTER_ACCEPT.split(",").includes(`.${ext}`)) e.letter = "Upload a PDF, Word or image file";
    else if (f.letter.size > MAX_LETTER_BYTES) e.letter = "File must be 10 MB or smaller";
  }
  return e;
};

export const money = (n?: number | null) => `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN")}`;


export const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);
