import { describe, expect, it } from "vitest";
import type { Resignation } from "../../services/resignationService";
import {
  actedBy,
  approvedLwd,
  clearanceStage,
  fullDate,
  monthChoices,
  nextStage,
  resignationAccess,
  statusBadge,
  validateRegister,
} from "./resignationViewModel";

const base: Resignation = { _id: "1", status: "Pending", lastWorkingDay: "2027-01-15T00:00:00.000Z" };
const done = { completedAt: "2026-12-14T10:00:00.000Z" };

describe("resignation view model", () => {
  it("maps backend status to the Figma badges and clearance stage", () => {
    expect(statusBadge(base)).toEqual(["Pending", "warning"]);
    expect(clearanceStage(base)).toBe("-");
    const rmApproved = { ...base, status: "Verified" as const };
    expect(statusBadge(rmApproved)).toEqual(["Approved", "success"]);
    expect(clearanceStage(rmApproved)).toBe("HR confirmation");
    const hr = { ...rmApproved, exitCycle: { hrConfirmation: done, exitInitiation: done } };
    expect(statusBadge(hr)).toEqual(["HR Verified", "blue"]);
    expect(nextStage(hr)).toBe("knowledgeTransfer");
    expect(clearanceStage({ ...base, status: "Released" })).toBe("Exited");
    expect(statusBadge({ ...base, status: "Withdrawn" })[0]).toBe("Withdrawn");
  });

  it("shows the approved LWD only once HR has confirmed it", () => {
    expect(approvedLwd({ ...base, status: "Verified" })).toBeUndefined();
    expect(fullDate(approvedLwd({ ...base, status: "Verified", exitCycle: { hrConfirmation: done } }))).toBe("15/01/2027");
    expect(fullDate(undefined)).toBe("-");
  });

  it("shows the reporting manager until someone acts", () => {
    const r = { ...base, reportingManager: { _id: "m", name: "Shivam" }, lastAction: { by: "Asha", at: "2026-12-14T07:04:00.000Z" } };
    expect(actedBy(r).name).toBe("Shivam");
    expect(actedBy({ ...r, status: "Verified" }).name).toBe("Asha");
  });

  it("validates the register form", () => {
    const now = new Date("2026-12-14T06:00:00.000Z");
    const ok = { employeeId: "", lastWorkingDay: "2027-01-10", reason: "Moving on", letter: null };
    expect(validateRegister(ok, false, now)).toEqual({});
    expect(validateRegister({ ...ok, lastWorkingDay: "2026-12-13" }, false, now).lastWorkingDay).toMatch(/past/);
    expect(validateRegister({ ...ok, lastWorkingDay: "2028-01-01" }, false, now).lastWorkingDay).toMatch(/year/);
    expect(validateRegister({ ...ok, reason: "  " }, false, now).reason).toBeTruthy();
    expect(validateRegister(ok, true, now).employeeId).toBeTruthy();
    const exe = new File(["x"], "virus.exe");
    expect(validateRegister({ ...ok, letter: exe }, false, now).letter).toMatch(/PDF/);
  });

  it("gives tabs by role", () => {
    expect(resignationAccess({ role: "Employee", employeeId: "e" })).toEqual({ isHr: false, hasOwn: true, hasTeam: false });
    expect(resignationAccess({ role: "Manager", employeeId: "e", permissions: ["resignation:manage"] }).isHr).toBe(false);
    expect(resignationAccess({ role: "Manager", employeeId: "e" }).hasTeam).toBe(true);
    expect(resignationAccess({ role: "Admin" })).toEqual({ isHr: true, hasOwn: false, hasTeam: false });
    expect(resignationAccess({ role: "People Ops", employeeId: "e", permissions: ["resignation:manage"] }).isHr).toBe(true);
  });

  it("lists the past 24 months newest first", () => {
    const m = monthChoices(new Date("2026-12-14T06:00:00.000Z"));
    expect(m).toHaveLength(24);
    expect(m[0]).toEqual(["2026-12", "Dec 2026"]);
    expect(m[23]![0]).toBe("2025-01");
  });
});
