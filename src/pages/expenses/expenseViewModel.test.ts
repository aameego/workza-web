import { describe, expect, it } from "vitest";
import type { Expense } from "../../services/expenseService";
import {
  categoryValue,
  claimantId,
  decidedBy,
  expenseMetrics,
  money,
  receiptLabel,
  requestTabs,
  validateExpenseForm,
  type ExpenseForm,
} from "./expenseViewModel";

const form = (over: Partial<ExpenseForm> = {}): ExpenseForm => ({
  employeeId: "",
  title: "Travel",
  expenseDate: "2026-12-01",
  category: "Travel",
  amount: "1200.50",
  description: "",
  receipt: new File(["x"], "bill.pdf", { type: "application/pdf" }),
  submitNow: true,
  ...over,
});

describe("validateExpenseForm", () => {
  it("accepts a complete form", () => {
    expect(validateExpenseForm(form(), false)).toEqual({});
  });

  it("flags amount, receipt type and missing employee", () => {
    const e = validateExpenseForm(
      form({ amount: "12.345", receipt: new File(["x"], "a.txt", { type: "text/plain" }) }),
      true,
    );
    expect(Object.keys(e).sort()).toEqual(["amount", "employeeId", "receipt"]);
    expect(validateExpenseForm(form({ amount: "0" }), false).amount).toBeTruthy();
    expect(validateExpenseForm(form({ receipt: null }), false).receipt).toBeTruthy();
  });

  it("refuses a future expense date (REVAMP-B-168)", () => {
    expect(validateExpenseForm(form({ expenseDate: "2026-12-15" }), false, "2026-12-14").expenseDate).toMatch(/future/);
    expect(validateExpenseForm(form({ expenseDate: "2026-12-14" }), false, "2026-12-14")).toEqual({});
  });
});

describe("money (REVAMP-B-155)", () => {
  it("keeps paise instead of rounding the claim", () => {
    expect(money(12.5)).toBe("₹12.50");
    expect(money(1360.5)).toBe("₹1,360.50");
    expect(money(19224)).toBe("₹19,224");
    expect(money(null)).toBe("₹0");
    expect(categoryValue({ _id: "Travel", total: 250.5, count: 2 })).toBe("₹ 250.50 (2)");
  });
});

describe("claimantId", () => {
  it("reads populated and raw employee ids", () => {
    expect(claimantId({ employeeId: { _id: "e1" } } as Expense)).toBe("e1");
    expect(claimantId({ employeeId: "e2" } as Expense)).toBe("e2");
    expect(claimantId({ employeeId: null } as unknown as Expense)).toBe("");
  });
});

describe("formatting", () => {
  it("formats metrics, categories, receipts and decisions", () => {
    expect(expenseMetrics({ totalClaimed: 16565 }, "Total")[0]).toEqual({ label: "Total Claimed", value: "₹16,565" });
    expect(categoryValue({ _id: "Food", total: 1234, count: 1 })).toBe("₹ 1,234 (1)");
    expect(receiptLabel({ receiptFileName: "travel_file.pdf" } as Expense)).toBe("travel_file");
    expect(decidedBy({ status: "Pending" } as Expense)).toEqual({ name: "-", at: "-" });
    expect(decidedBy({ decidedAt: "2026-09-23T07:04:00Z", approverId: { name: "Raghav Kaur" } } as Expense)).toEqual({
      name: "Raghav Kaur",
      at: "23/09/26, 12:34 PM",
    });
  });
});

describe("requestTabs (REVAMP-B-164)", () => {
  it("follows the dashboard's self/team blocks", () => {
    expect(requestTabs({ self: null, team: { summary: {} } }, true)).toEqual({ hasOwn: false, hasTeam: true });
    expect(requestTabs({ self: { summary: {} }, team: null }, false)).toEqual({ hasOwn: true, hasTeam: false });
  });

  it("falls back to the login while loading or when the API has no per-tab blocks", () => {
    expect(requestTabs(undefined, true)).toEqual({ hasOwn: true, hasTeam: false });
    expect(requestTabs({ scope: "self" }, true)).toEqual({ hasOwn: true, hasTeam: false });
  });
});
