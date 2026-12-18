import { api } from "../lib/apiClient";

export type LoanType = "ADVANCE" | "LOAN";
export type LoanStatus = "PENDING" | "APPROVED" | "REJECTED" | "PARTIALLY_PAID" | "FULLY_PAID" | "CANCELLED";
export type LoanPriority = "LOW" | "MEDIUM" | "HIGH" | "URGENT";
export type RepaymentOption = "ONE_TIME" | "MONTHLY_INSTALLMENTS" | "CUSTOM";
export type PaymentMethod = "SALARY_DEDUCTION" | "CASH" | "BANK_TRANSFER" | "OTHER";

type Person = { _id?: string; name?: string; employeeCode?: string } | null;

export type LoanPayment = {
  paymentDate?: string;
  amount?: number;
  paymentMethod?: PaymentMethod;
  referenceNumber?: string;
  remarks?: string;
  recordedBy?: Person;
  createdAt?: string;
};

export type LoanInstalment = {
  month: string;
  year: number;
  amount: number;
  interestAmount?: number;
  paidAmount?: number;
  status?: "UPCOMING" | "PAID" | "PARTIALLY_PAID" | "OVERDUE";
  paidDate?: string | null;
};

export type LoanRequest = {
  _id: string;
  employeeId?: Person | string;
  requestType: LoanType;
  amount: number;
  reason?: string;
  repaymentOption?: RepaymentOption;
  repaymentAmount?: number;
  totalInstallments?: number;
  tenure?: number;
  priority?: LoanPriority;
  isEmergency?: boolean;
  status: LoanStatus;
  interestRate?: number;
  interestAmount?: number;
  totalPayableAmount?: number;
  totalPaid?: number;
  remainingAmount?: number;
  approvedBy?: Person;
  approvedAt?: string | null;
  rejectedBy?: Person;
  rejectedAt?: string | null;
  rejectionReason?: string;
  approvalComment?: string;
  disbursedDate?: string | null;
  deductionMonth?: { month?: string | number | null; year?: number | null } | null;
  comments?: { comment?: string; commentedBy?: Person; commentedAt?: string }[];
  modificationLog?: { field?: string; note?: string; changedAt?: string }[];
  paymentHistory?: LoanPayment[];
  monthlyBreakdown?: LoanInstalment[];
  customRepaymentSchedule?: { date?: string; amount?: number; status?: string; paidDate?: string | null }[];
  createdAt?: string;
  updatedAt?: string;
};

export type LoanStatistics = Partial<
  Record<
    | "totalRequests"
    | "pendingRequests"
    | "approvedRequests"
    | "rejectedRequests"
    | "cancelledRequests"
    | "fullyPaidRequests"
    | "totalAmount"
    | "pendingApprovalAmount"
    | "givenTotal"
    | "recoveredTotal"
    | "outstandingTotal"
    | "rejectedAmount"
    | "cancelledAmount"
    | "fullyPaidPrincipal",
    number
  >
>;

export type LoanConfig = {
  maxAdvanceAmount?: number;
  maxLoanAmount?: number;
  maxTenureMonths?: number;
  maxLoanTenureMonths?: number;
  maxAdvancePercentOfCTC?: number;
  loanInterestRate?: number;
  isLoanInterestEnabled?: boolean;
  isAdvanceAllowed?: boolean;
  isLoanAllowed?: boolean;
};

/** mine: own requests; team: everything the caller may manage (manager → reportees, HR/Admin → org). */
export type LoanScope = "mine" | "team";

export type LoanFilters = {
  requestType?: string;
  status?: string;
  priority?: string;
  /** YYYY-MM-DD; filters the request's created day. */
  date?: string;
};

export type LoanPage = { requests: LoanRequest[]; total: number; pages: number };

export const getLoanRequests = async (
  scope: LoanScope,
  { date, ...filters }: LoanFilters,
  page: number,
  limit = 10,
): Promise<LoanPage> => {
  const res = await api.get<{ requests?: LoanRequest[]; pagination?: { total?: number; pages?: number } }>(
    scope === "mine" ? "/advance-loan/requests/my" : "/advance-loan/requests",
    { params: { ...filters, fromDate: date, toDate: date, page, limit } },
  );
  return {
    requests: res.requests || [],
    total: res.pagination?.total ?? 0,
    pages: Math.max(res.pagination?.pages ?? 1, 1),
  };
};

export const getLoanRequest = async (id: string): Promise<LoanRequest | null> => {
  const res = await api.get<{ request?: LoanRequest; data?: { request?: LoanRequest } }>(`/advance-loan/requests/${id}`);
  return res.request || res.data?.request || null;
};

export const getLoanStatistics = async (): Promise<LoanStatistics> =>
  (await api.get<{ statistics?: LoanStatistics }>("/advance-loan/statistics/dashboard")).statistics || {};

export const getLoanConfig = async (): Promise<LoanConfig | null> =>
  (await api.get<{ config?: LoanConfig }>("/loan-config/config")).config || null;

export type CreateLoanBody = {
  requestType: LoanType;
  amount: number;
  reason: string;
  repaymentOption: RepaymentOption;
  repaymentAmount: number;
  totalInstallments: number;
  tenure: number;
  priority: LoanPriority;
  isEmergency: boolean;
};

export const createLoanRequest = (body: CreateLoanBody) => api.post("/advance-loan/requests", { json: body });

export const cancelLoanRequest = (id: string) => api.put(`/advance-loan/requests/${id}/cancel`);

export const approveLoanRequest = (id: string, body: { comments?: string; disbursedDate: string }) =>
  api.put(`/advance-loan/requests/${id}/approve`, { json: body });

export const rejectLoanRequest = (id: string, rejectionReason: string) =>
  api.put(`/advance-loan/requests/${id}/reject`, { json: { rejectionReason } });

export const skipLoanMonth = (id: string, comments: string) =>
  api.put(`/advance-loan/requests/${id}/defer-deduction`, { json: { comments } });

export const recordLoanPayment = (
  id: string,
  body: { amount: number; paymentDate: string; paymentMethod: PaymentMethod; referenceNumber: string; remarks: string },
) => api.post(`/advance-loan/requests/${id}/payments`, { json: body });
