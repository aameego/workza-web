import { describe, expect, it } from "vitest";
import type { TicketRow } from "../../services/supportService";
import { activityLabel, filterTickets, ownerOptions, supportMetrics, tabMatches, validateRaise, emptyRaiseForm } from "./supportViewModel";

const row = (over: Partial<TicketRow>): TicketRow => ({
  _id: "1",
  ticketCode: "TKT0001",
  subject: "Salary slip missing",
  category: "Payroll",
  priority: "Medium",
  status: "Open",
  displayStatus: "Needs Reply",
  description: "",
  requester: { _id: "e1", name: "Asha Rao", code: "E001" },
  owner: { _id: "h1", name: "Pihu Sharma", code: "H001" },
  createdAt: "2026-12-09T05:00:00.000Z",
  lastActivityAt: "2026-12-09T05:00:00.000Z",
  messageCount: 1,
  hasUnread: false,
  canReply: true,
  canAssign: false,
  canRedirect: true,
  canResolve: true,
  canReopen: false,
  ...over,
});

const none = { search: "", category: "", owner: "", priority: "", date: "" };

describe("support view model", () => {
  const rows = [
    row({}),
    row({ _id: "2", ticketCode: "TKT0002", subject: "Laptop", category: "Other", priority: "High", owner: null, displayStatus: "Unassigned" }),
    row({ _id: "3", ticketCode: "TKT0003", status: "Closed", displayStatus: "Closed", createdAt: "2026-12-10T20:00:00.000Z" }),
  ];

  it("filters by search, owner, priority and IST day", () => {
    expect(filterTickets(rows, { ...none, search: "tkt0002" }).map((t) => t._id)).toEqual(["2"]);
    expect(filterTickets(rows, { ...none, owner: "none" }).map((t) => t._id)).toEqual(["2"]);
    expect(filterTickets(rows, { ...none, owner: "h1", priority: "Medium" }).map((t) => t._id)).toEqual(["1", "3"]);
    // 20:00 UTC on the 10th is the 11th in India.
    expect(filterTickets(rows, { ...none, date: "2026-12-11" }).map((t) => t._id)).toEqual(["3"]);
  });

  it("counts tabs and KPIs from display status", () => {
    expect(rows.filter((t) => tabMatches(t, "needs-reply"))).toHaveLength(1);
    expect(rows.filter((t) => tabMatches(t, "unassigned"))).toHaveLength(1);
    expect(supportMetrics(rows).map((m) => m.value)).toEqual([3, 1, 1, 1]);
    expect(ownerOptions(rows)).toEqual([{ value: "h1", label: "Pihu Sharma" }]);
  });

  it("labels activity and validates the raise form", () => {
    expect(activityLabel({ type: "assigned", at: "", toName: "Pihu Sharma" })).toBe("Assigned to Pihu");
    expect(activityLabel({ type: "created", at: "" })).toBe("Ticket Created");
    expect(Object.keys(validateRaise(emptyRaiseForm(), true)).sort()).toEqual(["employeeId", "hrUserId", "message", "subject"]);
    expect(validateRaise({ ...emptyRaiseForm(), hrUserId: "h", subject: "x", message: "y" }, false)).toEqual({});
  });
});
