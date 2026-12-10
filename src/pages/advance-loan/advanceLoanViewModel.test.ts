import { describe, expect, it } from "vitest";
import type { LoanRequest } from "../../services/advanceLoanService";
import {
  EMPTY_FORM,
  approverReason,
  buildLoanBody,
  myMetrics,
  nextDue,
  repaymentLabel,
  shortDate,
  validateLoanForm,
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

  it("builds the create body with derived instalments", () => {
    const f = { ...EMPTY_FORM, requestType: "LOAN" as const, amount: "10000", reason: " r ", repaymentAmount: "3000", priority: "HIGH" as const };
    expect(buildLoanBody(f, { loanInterestRate: 2 })).toMatchObject({ amount: 10000, reason: "r", totalInstallments: 4, tenure: 0, repaymentAmount: 3000 });
    const one = { ...EMPTY_FORM, amount: "500", reason: "x", repaymentOption: "ONE_TIME" as const, tenure: "3", repaymentAmount: "99", priority: "LOW" as const };
    expect(buildLoanBody(one)).toMatchObject({ repaymentAmount: 0, totalInstallments: 0, tenure: 3 });
  });

  it("formats table cells", () => {
    expect(repaymentLabel(req({ repaymentOption: "MONTHLY_INSTALLMENTS", totalInstallments: 5 }))).toBe("Monthly · 5 mo");
    expect(repaymentLabel(req({ repaymentOption: "ONE_TIME", tenure: 6 }))).toBe("One-time · 6 mo");
    expect(shortDate("2026-09-27T20:00:00Z")).toBe("28/09/26"); // IST rolls over
    expect(approverReason(req({ status: "REJECTED", rejectionReason: "no" }))).toBe("no");
    expect(approverReason(req({ status: "APPROVED", approvedAt: "x", comments: [{ comment: "ok" }] }))).toBe("ok");
    expect(approverReason(req({ comments: [{ comment: "employee note" }] }))).toBe("-");
  });

  it("sums own cards and finds the next instalment", () => {
    const cards = myMetrics([
      req({ amount: 1000, status: "APPROVED", remainingAmount: 600, totalPaid: 400 }),
      req({ amount: 500, status: "PENDING" }),
      req({ amount: 300, status: "FULLY_PAID", totalPaid: 300 }),
    ]);
    expect(cards.map((c) => c.value)).toEqual(["₹1,800", "₹1,000", "₹600", "₹700"]);
    expect(nextDue([{ month: "Jan", year: 2027, amount: 100, status: "PAID" }, { month: "Feb", year: 2027, amount: 100, interestAmount: 2.5, status: "OVERDUE" }])).toBe(102.5);
  });
});
