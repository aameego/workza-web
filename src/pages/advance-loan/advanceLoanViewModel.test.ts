import { describe, expect, it } from "vitest";
import type { LoanRequest } from "../../services/advanceLoanService";
import {
  EMPTY_FORM,
  approverReason,
  buildLoanBody,
  deductionMonthLabel,
  myMetrics,
  nextDue,
  repaymentLabel,
  shortDate,
  validateLoanForm,
  validatePaymentForm,
} from "./advanceLoanViewModel";

const req = (over: Partial<LoanRequest>): LoanRequest => ({ _id: "1", requestType: "ADVANCE", amount: 0, status: "PENDING", ...over });

describe("advance loan view model", () => {
  it("validates the request form like the backend", () => {
    const cfg = { maxAdvanceAmount: 5000, loanInterestRate: 10, isLoanInterestEnabled: true };
    expect(Object.keys(validateLoanForm(EMPTY_FORM, cfg)).sort()).toEqual(["amount", "priority", "reason", "repaymentAmount"]);
    const ok = { ...EMPTY_FORM, amount: "4000", reason: "rent", repaymentAmount: "1000", priority: "LOW" as const };
    expect(validateLoanForm(ok, cfg)).toEqual({});
    expect(validateLoanForm({ ...ok, amount: "6000" }, cfg).amount).toMatch(/cannot exceed/);
    // Loan payable includes 10% interest, so 4400 is the cap for one instalment.
    const loan = { ...ok, requestType: "LOAN" as const, repaymentAmount: "4400" };
    expect(validateLoanForm(loan, cfg)).toEqual({});
    expect(validateLoanForm({ ...loan, repaymentAmount: "4401" }, cfg).repaymentAmount).toBeTruthy();
    expect(validateLoanForm({ ...ok, repaymentOption: "ONE_TIME", tenure: "1.5" }, cfg).tenure).toBeTruthy();
  });

  it("enforces max loan tenure and blocks 3-decimal amounts (LA-02, LA-03)", () => {
    const cfg = { maxLoanAmount: 50000, maxLoanTenureMonths: 12, loanInterestRate: 0, isLoanInterestEnabled: false };
    const overTenure = { ...EMPTY_FORM, requestType: "LOAN" as const, amount: "12000", reason: "need", repaymentAmount: "500", priority: "MEDIUM" as const };
    expect(validateLoanForm(overTenure, cfg).repaymentAmount).toMatch(/cannot exceed 12 months/);
    expect(validateLoanForm({ ...overTenure, repaymentAmount: "1000" }, cfg)).toEqual({});
    expect(validateLoanForm({ ...overTenure, amount: "1000.555", repaymentAmount: "500" }, cfg).amount).toMatch(/2 decimal/);
    expect(validateLoanForm({ ...overTenure, repaymentAmount: "1000.555" }, cfg).repaymentAmount).toMatch(/2 decimal/);
  });

  it("validates payment form decimals and future dates (LA-02, LA-09)", () => {
    expect(validatePaymentForm({ amount: "100.555", paymentDate: "2026-12-10", remaining: 500, today: "2026-12-18" })).toMatch(/2 decimal/);
    expect(validatePaymentForm({ amount: "100", paymentDate: "2030-01-01", remaining: 500, today: "2026-12-18" })).toMatch(/future/);
    expect(validatePaymentForm({ amount: "100.50", paymentDate: "2026-12-10", remaining: 500, today: "2026-12-18" })).toBe("");
  });

  it("builds the create body with derived instalments", () => {
    const f = { ...EMPTY_FORM, requestType: "LOAN" as const, amount: "10000", reason: " r ", repaymentAmount: "3000", priority: "HIGH" as const };
    expect(buildLoanBody(f, { loanInterestRate: 2 })).toMatchObject({ amount: 10000, reason: "r", totalInstallments: 4, tenure: 0, repaymentAmount: 3000 });
    const one = { ...EMPTY_FORM, amount: "500", reason: "x", repaymentOption: "ONE_TIME" as const, tenure: "3", repaymentAmount: "99", priority: "LOW" as const };
    expect(buildLoanBody(one)).toMatchObject({ repaymentAmount: 0, totalInstallments: 0, tenure: 3 });
  });

  it("formats table cells and keeps skip comments out of approverReason (LA-11, LA-12)", () => {
    expect(repaymentLabel(req({ repaymentOption: "MONTHLY_INSTALLMENTS", totalInstallments: 5 }))).toBe("Monthly · 5 mo");
    expect(repaymentLabel(req({ repaymentOption: "ONE_TIME", tenure: 6 }))).toBe("One-time · 6 mo");
    expect(shortDate("2026-09-27T20:00:00Z")).toBe("28/09/26"); // IST rolls over
    expect(approverReason(req({ status: "REJECTED", rejectionReason: "no" }))).toBe("no");
    expect(approverReason(req({ status: "APPROVED", approvedAt: "x", comments: [{ comment: "ok" }] }))).toBe("ok");
    expect(approverReason(req({ status: "APPROVED", approvedAt: "2026-12-10T10:00:00Z", approvalComment: "Approved", comments: [{ comment: "Approved" }, { comment: "QA skip again" }] }))).toBe("Approved");
    expect(approverReason(req({ status: "APPROVED", approvedAt: "2026-12-10T10:00:00Z", comments: [{ comment: "QA skip again", commentedAt: "2026-12-10T10:05:00Z" }], modificationLog: [{ field: "deductionMonth", note: "QA skip again" }] }))).toBe("-");
    expect(approverReason(req({ comments: [{ comment: "employee note" }] }))).toBe("-");
    expect(deductionMonthLabel({ month: "03", year: 2027 }, "FULLY_PAID")).toBe("-");
    expect(deductionMonthLabel({ month: "03", year: 2027 }, "APPROVED")).toBe("March 2027");
  });

  it("sums own cards and computes remaining due for partly paid instalments (LA-10)", () => {
    const cards = myMetrics([
      req({ amount: 1000, status: "APPROVED", remainingAmount: 600, totalPaid: 400 }),
      req({ amount: 500, status: "PENDING" }),
      req({ amount: 300, status: "FULLY_PAID", totalPaid: 300 }),
    ]);
    expect(cards.map((c) => c.value)).toEqual(["₹1,800", "₹1,000", "₹600", "₹700"]);
    expect(nextDue([{ month: "Jan", year: 2027, amount: 100, status: "PAID" }, { month: "Feb", year: 2027, amount: 100, interestAmount: 2.5, status: "OVERDUE" }])).toBe(102.5);
    expect(nextDue([{ month: "Jan", year: 2027, amount: 2550, paidAmount: 10, status: "PARTIALLY_PAID" }])).toBe(2540);
  });
});
