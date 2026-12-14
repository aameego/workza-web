import { api, type ApiBlobResult } from "../lib/apiClient";

export const EXPENSE_CATEGORIES = [
  "Travel",
  "Food",
  "Accommodation",
  "Office Supplies",
  "Communication",
  "Training",
  "Medical",
  "Fuel",
  "Client Entertainment",
  "Other",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type ExpenseStatus = "Draft" | "Pending" | "Approved" | "Rejected" | "Reimbursed";

export type ExpenseEmployee = {
  _id?: string;
  name?: string;
  employeeCode?: string;
  designation?: string;
} | null;

export type Expense = {
  _id: string;
  employeeId?: ExpenseEmployee | string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  description?: string;
  receiptPath?: string;
  receiptFileName?: string;
  status: ExpenseStatus;
  approverId?: { _id?: string; name?: string } | null;
  approverComment?: string;
  decidedAt?: string | null;
  createdAt?: string;
};

export type ExpenseSummary = {
  totalClaimed?: number;
  totalApproved?: number;
  totalPending?: number;
  totalReimbursed?: number;
};

export type CategoryTotal = { _id: string; total: number; count: number };

type DashboardBlock = { summary?: ExpenseSummary | null; categoryBreakdown?: CategoryTotal[] | null } | null;

export type ExpenseDashboard = {
  scope?: "self" | "team" | "org";
  /** My Requests totals + this month's categories (null without an employee record). */
  self?: DashboardBlock;
  /** Team Requests totals + categories — same people as `view=team` (null without a team). */
  team?: DashboardBlock;
};

/** "mine" = own claims; "team" = everyone visible except self (org-wide for Admin/HR). */
export type ExpenseView = "mine" | "team";

export type ExpenseFilters = { category?: string; status?: string; date?: string };

export type ExpensePage = { expenses: Expense[]; total: number; pages: number };

export const getExpenses = async (
  view: ExpenseView,
  { date, ...filters }: ExpenseFilters,
  page: number,
  limit = 10,
): Promise<ExpensePage> => {
  const res = await api.get<{ expenses?: Expense[]; pagination?: { total?: number; pages?: number } }>("/expenses", {
    params: { view, ...filters, fromDate: date, toDate: date, page, limit },
  });
  return {
    expenses: res.expenses || [],
    total: res.pagination?.total ?? 0,
    pages: Math.max(res.pagination?.pages ?? 1, 1),
  };
};

export const getExpenseDashboard = (): Promise<ExpenseDashboard> => api.get<ExpenseDashboard>("/expenses/dashboard");

export type CreateExpenseInput = {
  employeeId?: string;
  title: string;
  category: string;
  amount: string;
  expenseDate: string;
  description?: string;
  receipt: File;
  submitNow: boolean;
};

export const createExpense = (input: CreateExpenseInput) => {
  const fd = new FormData();
  if (input.employeeId) fd.append("employeeId", input.employeeId);
  fd.append("title", input.title);
  fd.append("category", input.category);
  fd.append("amount", input.amount);
  fd.append("expenseDate", input.expenseDate);
  fd.append("description", input.description || "");
  fd.append("status", input.submitNow ? "Pending" : "Draft");
  fd.append("receipt", input.receipt);
  return api.post("/expenses", { body: fd });
};

export const approveExpense = (id: string, comment: string) => api.patch(`/expenses/${id}/approve`, { json: { comment } });
export const rejectExpense = (id: string, comment: string) => api.patch(`/expenses/${id}/reject`, { json: { comment } });
export const reimburseExpense = (id: string) => api.patch(`/expenses/${id}/reimburse`);
export const submitExpense = (id: string) => api.patch(`/expenses/${id}/submit`);
/** Owner withdraws a pending claim back to Draft. */
export const cancelExpense = (id: string) => api.patch(`/expenses/${id}/cancel`);
export const deleteExpense = (id: string) => api.delete(`/expenses/${id}`);

export type ExpenseBulkResult = {
  message: string;
  created: number;
  failed: number;
  /** Sheet row number (header = row 1) and why it was skipped. */
  errors: { row: number; message: string }[];
};

/** Admin/HR: filled template → one Pending claim per row. */
export const bulkUploadExpenses = (file: File) => {
  const fd = new FormData();
  fd.append("file", file);
  return api.post<ExpenseBulkResult>("/expenses/bulk-upload", { body: fd });
};

export const downloadExpenseTemplate = (): Promise<ApiBlobResult> => api.getBlob("/expenses/bulk-upload/template");

/** Receipts need the auth header, so fetch the file and open it as a blob URL. */
export const openReceipt = async (id: string) => {
  // Open the tab synchronously so the popup blocker treats it as a click.
  const tab = window.open("", "_blank");
  try {
    const { blob } = await api.getBlob(`/expenses/${id}/receipt`);
    const url = URL.createObjectURL(blob);
    if (tab) tab.location.href = url;
    else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    tab?.close();
    throw err;
  }
};
