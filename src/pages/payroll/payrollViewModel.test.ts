import { describe, expect, it } from "vitest";
import type { PayrollExceptionRow, PayrollRecord } from "../../services/payrollService";
import {
  isPayrollAdmin,
  myPayslipRows,
  presentDays,
  rowActions,
  rowStatus,
  rupeesInWords,
  validateAdjustment,
} from "./payrollViewModel";

const rec = (over: Partial<PayrollRecord> = {}): PayrollRecord => ({
  _id: "p1",
  employeeCode: "EMP-1",
  employeeName: "Priya",
  month: "December",
  year: 2026,
  status: "Pending",
  approvalStatus: "PendingReview",
  ...over,
});

const exc = (status: "Skipped" | "Failed"): PayrollExceptionRow => ({
  _id: "x1",
  rowType: "exception",
  employeeCode: "EMP-2",
  employeeName: "Shreya",
  month: "December",
  year: 2026,
  status,
  reason: "No Attendance Record Found",
});

describe("rowStatus / rowActions", () => {
  it("maps each Figma status to its row actions", () => {
    expect(rowStatus(rec())).toBe("Pending");
    expect(rowActions(rec())).toEqual(["view", "approve", "delete"]);
    expect(rowActions(rec({ approvalStatus: "Approved" }))).toEqual(["view", "download", "release"]);
    expect(rowActions(rec({ status: "Processed", approvalStatus: "Approved" }))).toEqual(["view", "download", "email", "reopen"]);
    expect(rowStatus(rec({ approvalStatus: "Rejected" }))).toBe("Pending");
  });

  it("gives Skipped and Failed rows no actions", () => {
    expect(rowStatus(exc("Skipped"))).toBe("Skipped");
    expect(rowActions(exc("Failed"))).toEqual([]);
  });
});

describe("rupeesInWords", () => {
  it("uses Indian grouping", () => {
    expect(rupeesInWords(18624)).toBe("Eighteen Thousand Six Hundred and Twenty Four Rupees only");
    expect(rupeesInWords(0)).toBe("Zero Rupees only");
    expect(rupeesInWords(1234567)).toBe("Twelve Lakh Thirty Four Thousand Five Hundred and Sixty Seven Rupees only");
    expect(rupeesInWords(1500000000)).toBe("One Hundred and Fifty Crore Rupees only");
    expect(rupeesInWords(100.6)).toBe("One Hundred and One Rupees only");
  });
});

describe("myPayslipRows", () => {
  it("keeps released payslips only, filtered and newest first", () => {
    const rows = [
      rec({ _id: "a", status: "Processed", month: "March", year: 2026 }),
      rec({ _id: "b", status: "Processed", month: "November", year: 2026 }),
      rec({ _id: "c", status: "Pending", month: "December", year: 2026 }),
      rec({ _id: "d", status: "Processed", month: "December", year: 2025 }),
    ];
    expect(myPayslipRows(rows, "", "").map((r) => r._id)).toEqual(["b", "a", "d"]);
    expect(myPayslipRows(rows, "2025", "").map((r) => r._id)).toEqual(["d"]);
    expect(myPayslipRows(rows, "", "nov").map((r) => r._id)).toEqual(["b"]);
  });
});

describe("validateAdjustment", () => {
  it("checks code, name and amount", () => {
    expect(validateAdjustment({ code: "BONUS", name: "Bonus", category: "Earning", amount: "500", note: "" })).toEqual({});
    const e = validateAdjustment({ code: "bad code", name: " ", category: "Deduction", amount: "0", note: "" });
    expect(Object.keys(e).sort()).toEqual(["amount", "code", "name"]);
    expect(validateAdjustment({ code: "A", name: "A", category: "Earning", amount: "1.234", note: "" }).amount).toBeTruthy();
  });
});

describe("misc", () => {
  it("formats present days and recognises payroll admins", () => {
    expect(presentDays(rec({ presentDays: 26, totalDaysInMonth: 31 }))).toBe("26/ 31");
    expect(presentDays(rec())).toBe("-");
    expect(isPayrollAdmin({ role: "HR" } as never)).toBe(true);
    expect(isPayrollAdmin({ role: "Employee", permissions: ["payroll:manage"] } as never)).toBe(true);
    expect(isPayrollAdmin({ role: "Manager" } as never)).toBe(false);
  });
});
