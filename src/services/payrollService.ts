import { api, type ApiBlobResult } from "../lib/apiClient";

export type PayrollLine = { code: string; name?: string; amount: number; formula?: string };

export type OneOffAdjustment = {
  _id: string;
  code: string;
  name: string;
  category: "Earning" | "Deduction";
  amount: number;
  note?: string;
};

export type PayrollApproval = "Draft" | "PendingReview" | "Approved" | "Rejected";

/** A calculated payslip. */
export type PayrollRecord = {
  _id: string;
  rowType?: undefined;
  employeeId?: string | null;
  employeeCode: string;
  employeeName: string;
  designation?: string;
  department?: string;
  month: string;
  year: number;
  totalDaysInMonth?: number;
  presentDays?: number;
  paidLeaveDays?: number;
  lopDays?: number;
  overtimeHours?: number;
  overtimePay?: number;
  totalEarnings?: number;
  grossSalary?: number;
  totalDeduction?: number;
  netSalary?: number;
  status: "Pending" | "Processed" | "Failed";
  approvalStatus: PayrollApproval;
  approverComment?: string;
  earnings?: PayrollLine[];
  deductions?: PayrollLine[];
  employerContributions?: PayrollLine[];
  oneOffAdjustments?: OneOffAdjustment[];
  calculationBreakdown?: { incentiveDays?: number } | null;
  reviewedAt?: string | null;
  updatedAt?: string;
  /** GET /payroll/:id only: the employee for the Salary Breakdown header. */
  employee?: PayrollEmployee | null;
};

type ManagerRef = { name?: string; designation?: string } | null;

export type PayrollEmployee = {
  _id: string;
  name?: string;
  employeeCode?: string;
  designation?: string;
  isActive?: boolean;
  isExited?: boolean;
  isDeleted?: boolean;
  isConsultancy?: boolean;
  employmentStatus?: string;
  probationEndDate?: string | null;
  reportingManagerId?: ManagerRef;
  peopleManagerId?: ManagerRef;
};

/** An employee the last bulk run skipped or failed (no payslip exists). */
export type PayrollExceptionRow = {
  _id: string;
  rowType: "exception";
  employeeCode: string;
  employeeName: string;
  month: string;
  year: number;
  status: "Skipped" | "Failed";
  reason?: string;
};

export type PayrollRow = PayrollRecord | PayrollExceptionRow;

export const PAYROLL_TABS = ["all", "pending", "approved", "processed", "skipped", "failed"] as const;
export type PayrollTab = (typeof PAYROLL_TABS)[number];
export type PayrollTabCounts = Record<PayrollTab, number>;

export type PayrollSummary = {
  total?: number;
  pending?: number;
  approved?: number;
  totalNet?: number;
  tabs?: PayrollTabCounts;
};

export type PayrollFilters = { search?: string; departmentId?: string; location?: string };

export type PayrollListResponse = {
  data: PayrollRow[];
  total: number;
  pagination?: { pages?: number };
  summary?: PayrollSummary;
  locations?: string[];
};

export const PAGE_SIZE = 10;

/** month is the stored month name ("December"). */
export const getPayrolls = (
  period: { month: string; year: number },
  tab: PayrollTab,
  filters: PayrollFilters,
  page: number,
): Promise<PayrollListResponse> =>
  api.get<PayrollListResponse>("/payroll/all", {
    params: { ...period, tab, page, limit: PAGE_SIZE, ...filters },
  });

export const getMyPayslips = (): Promise<{ data: PayrollRecord[]; notLinked?: boolean; message?: string }> =>
  api.get("/payroll/my-payroll");

export const getPayroll = async (id: string): Promise<PayrollRecord> =>
  (await api.get<{ data: PayrollRecord }>(`/payroll/${id}`)).data;

/** month is 1–12 here (the calculate APIs take numbers). */
export const calculatePayroll = (vars: { employeeId: string; month: number; year: number }) =>
  api.post<{ message?: string }>("/payroll/calculate", { json: vars });

export type BulkCalcResult = {
  message?: string;
  data?: { total: number; success: unknown[]; failed: unknown[]; skipped: unknown[] };
};

export const calculateAllPayroll = (vars: { month: number; year: number }) =>
  api.post<BulkCalcResult>("/payroll/calculate-bulk", { json: vars });

export const approvePayroll = (id: string) => api.post(`/payroll/${id}/approve`, { json: { comment: "" } });
export const deletePayroll = (id: string) => api.delete(`/payroll/${id}`);
export const releasePayroll = (id: string) => api.post(`/payroll/${id}/release`);
export const reopenPayroll = (id: string) => api.post(`/payroll/${id}/reopen`);
export const emailPayslip = (id: string) => api.post<{ message?: string }>(`/payroll/${id}/send-payslip`);

export const downloadPayslip = (id: string): Promise<ApiBlobResult> => api.getBlob(`/payroll/${id}/payslip`);

export const exportWageSheet = (period: { month: number; year: number }): Promise<ApiBlobResult> =>
  api.getBlob("/payroll/reports/wagesheet/export", { params: period });

export type AdjustmentInput = { code: string; name: string; category: "Earning" | "Deduction"; amount: number; note?: string };

export const addAdjustment = ({ id, ...body }: AdjustmentInput & { id: string }) =>
  api.post(`/payroll/${id}/adjustments`, { json: body });

export const removeAdjustment = ({ id, adjId }: { id: string; adjId: string }) =>
  api.delete(`/payroll/${id}/adjustments/${adjId}`);

export type BulkAssignResult = { message?: string; inserted: number; skipped: number; errors: string[] };

export const bulkAssignStructures = (file: File) => {
  const body = new FormData();
  body.append("file", file);
  return api.post<BulkAssignResult>("/salary-components/structure/bulk-assign", { body });
};

export const chatWithAssistant = async (vars: {
  chatId: string;
  message: string;
  history: { role: "user" | "assistant"; text: string }[];
}): Promise<string> => (await api.post<{ data: { reply: string } }>("/payroll/agent/chat", { json: vars })).data.reply;
