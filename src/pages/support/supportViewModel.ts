import type { SessionUser } from "../../layouts/sessionUser";
import { ApiError } from "../../lib/apiClient";
import type { LeaveMetricCard } from "../leave/leaveViewModel";
import type { TicketActivity, TicketDisplayStatus, TicketPriority, TicketRow } from "../../services/supportService";

export type SupportTab = "all" | "needs-reply" | "closed" | "unassigned";

/** HR and Admin work the queue; everyone else sees their own tickets. */
export const isSupportDesk = (user: SessionUser | null) => user?.role === "Admin" || user?.role === "HR";

export const STATUS_BADGE: Record<TicketDisplayStatus, string> = {
  "Needs Reply": "bg-[#eef4ff] text-[#1f5da3]",
  Replied: "bg-[#ecfdf3] text-[#12b76a]",
  Unassigned: "bg-[#fef3f2] text-[#d92d20]",
  Closed: "bg-[#f2f4f7] text-[#667085]",
};

export const PRIORITY_BADGE: Record<TicketPriority, string> = {
  Low: "bg-[#ecfdf3] text-[#12b76a]",
  Medium: "bg-[#eef4ff] text-[#1f5da3]",
  High: "bg-[#fef3f2] text-[#d92d20]",
};

export const tabMatches = (t: TicketRow, tab: SupportTab) =>
  tab === "all" ||
  (tab === "needs-reply" && t.displayStatus === "Needs Reply") ||
  (tab === "closed" && t.displayStatus === "Closed") ||
  (tab === "unassigned" && t.displayStatus === "Unassigned");

const IST = "Asia/Kolkata";
const valid = (value?: string | null) => {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};
/** Calendar day in IST as YYYY-MM-DD, for the date filter. */
export const istDay = (value?: string | null) => {
  const d = valid(value);
  return d ? d.toLocaleDateString("en-CA", { timeZone: IST }) : "";
};
/** "09/12/2026" */
export const formatDay = (value?: string | null) => {
  const d = valid(value);
  return d ? d.toLocaleDateString("en-GB", { timeZone: IST }) : "-";
};
/** "12:30 PM" */
export const formatTime = (value?: string | null) => {
  const d = valid(value);
  return d ? d.toLocaleTimeString("en-US", { timeZone: IST, hour: "2-digit", minute: "2-digit" }) : "";
};
/** "09/12/2026, 06:28 PM" */
export const formatDayTime = (value?: string | null) => (valid(value) ? `${formatDay(value)}, ${formatTime(value)}` : "-");
/** Chat stamp: "9 Dec, 18:28" */
export const formatChatStamp = (value?: string | null) => {
  const d = valid(value);
  if (!d) return "";
  const day = d.toLocaleDateString("en-GB", { timeZone: IST, day: "numeric", month: "short" });
  const time = d.toLocaleTimeString("en-GB", { timeZone: IST, hour: "2-digit", minute: "2-digit", hour12: false });
  return `${day}, ${time}`;
};

export type TicketFilters = { search: string; category: string; owner: string; priority: string; date: string };

export const filterTickets = (rows: TicketRow[], f: TicketFilters) => {
  const q = f.search.trim().toLowerCase();
  return rows.filter(
    (t) =>
      (!q || t.subject.toLowerCase().includes(q) || t.ticketCode.toLowerCase().includes(q)) &&
      (!f.category || t.category === f.category) &&
      (!f.priority || t.priority === f.priority) &&
      (!f.owner || (f.owner === "none" ? !t.owner : t.owner?._id === f.owner)) &&
      (!f.date || istDay(t.createdAt) === f.date),
  );
};

/** Distinct current owners, for the "All Owners" filter. */
export const ownerOptions = (rows: TicketRow[]) => {
  const seen = new Map<string, string>();
  rows.forEach((t) => t.owner && seen.set(t.owner._id, t.owner.name));
  return [...seen].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
};

export const supportMetrics = (rows: TicketRow[]): LeaveMetricCard[] => {
  const count = (s: TicketDisplayStatus) => rows.filter((t) => t.displayStatus === s).length;
  return [
    { key: "total", label: "Total Tickets", value: rows.length, hint: "All tickets", hintTone: "green" },
    { key: "reply", label: "Needs Reply", value: count("Needs Reply"), hint: "Action needed", hintTone: "red" },
    { key: "unassigned", label: "Unassigned", value: count("Unassigned"), hint: "Awaiting owner", hintTone: "amber" },
    { key: "closed", label: "Closed", value: count("Closed"), hint: "Completed", hintTone: "blue" },
  ];
};

const firstName = (name?: string) => (name || "").trim().split(/\s+/)[0] || "";

export const activityLabel = (a: TicketActivity) => {
  switch (a.type) {
    case "created":
      return "Ticket Created";
    case "assigned":
      return `Assigned to ${firstName(a.toName) || "HR"}`;
    case "redirected":
      return `Redirected to ${firstName(a.toName) || "HR"}`;
    case "resolved":
      return "Ticket Resolved";
    case "reopened":
      return "Ticket Reopened";
  }
};

/** Newest first, as Figma lists activity. The log is append-only, so reversing keeps same-second entries in order. */
export const newestActivity = (list: TicketActivity[]) => [...list].reverse();

export type RaiseForm = { employeeId: string; hrUserId: string; subject: string; category: string; priority: string; message: string };
export type RaiseErrors = Partial<Record<keyof RaiseForm, string>>;

export const emptyRaiseForm = (): RaiseForm => ({ employeeId: "", hrUserId: "", subject: "", category: "General", priority: "Medium", message: "" });

export const validateRaise = (f: RaiseForm, onBehalf: boolean): RaiseErrors => {
  const e: RaiseErrors = {};
  if (onBehalf && !f.employeeId) e.employeeId = "Select the employee or consultant.";
  if (!f.hrUserId) e.hrUserId = "Choose the HR who should handle this.";
  if (!f.subject.trim()) e.subject = "Enter a ticket title.";
  else if (f.subject.trim().length > 200) e.subject = "Keep the title under 200 characters.";
  if (!f.message.trim()) e.message = "Describe your query.";
  else if (f.message.trim().length > 2000) e.message = "Keep the message under 2000 characters.";
  return e;
};

export const errorText = (err: unknown, fallback: string) =>
  err instanceof ApiError || err instanceof Error ? err.message || fallback : fallback;
