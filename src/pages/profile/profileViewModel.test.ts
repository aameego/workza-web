import { describe, expect, it } from "vitest";
import { documentError, emptyEducation, fileSummary, orText, salaryMethod, sectionGroup, validateEducationRows, validatePasswordChange } from "./profileViewModel";

describe("profile view model", () => {
  it("falls back for empty values", () => {
    expect(orText("  ")).toBe("Not provided");
    expect(orText(null, "Not assigned")).toBe("Not assigned");
    expect(orText("Delhi")).toBe("Delhi");
  });

  it("validates education rows like the backend", () => {
    const row = { level: "Graduate", degree: "B.Tech", institute: "IIT", location: "Delhi", yearOfPassing: "2020", score: "8.1" };
    expect(validateEducationRows([row, emptyEducation()])).toBe("");
    expect(validateEducationRows([{ ...row, score: "" }])).toMatch(/Education 1/);
    expect(validateEducationRows([{ ...row, yearOfPassing: "20" }])).toMatch(/year of passing/);
  });

  it("checks supporting documents", () => {
    expect(documentError(null)).toMatch(/Upload/);
    expect(documentError(new File(["x"], "a.docx"))).toMatch(/PDF, JPG or PNG/);
    const pdf = new File([new Uint8Array(180 * 1024)], "PAN-card.pdf");
    expect(documentError(pdf)).toBe("");
    expect(fileSummary(pdf)).toBe("PAN-card.pdf · PDF · 180 KB");
  });

  it("names the salary setup method", () => {
    expect(salaryMethod(null)).toBe("Not configured");
    expect(salaryMethod({ wageType: "MONTHLY", ctcAnnual: 1, monthlyGross: 1, dailyWage: 0, templateName: "Std", components: [] })).toBe("Structure template");
  });

  it("groups sections like the Figma detail views", () => {
    expect(sectionGroup("personal")).toBeNull();
    expect(sectionGroup("members")).toEqual(["family", "members", "address"]);
    expect(sectionGroup("access")).toEqual(["employment", "access"]);
    expect(sectionGroup("notifications")).toEqual(["notifications", "security"]);
  });

  it("validates a password change like the backend", () => {
    const ok = { currentPassword: "OldPass1", newPassword: "NewPass12", confirmPassword: "NewPass12" };
    expect(validatePasswordChange(ok)).toBe("");
    expect(validatePasswordChange({ ...ok, newPassword: "abc12", confirmPassword: "abc12" })).toMatch(/8 characters/);
    expect(validatePasswordChange({ ...ok, confirmPassword: "x" })).toMatch(/do not match/);
    expect(validatePasswordChange({ ...ok, newPassword: "OldPass1", confirmPassword: "OldPass1" })).toMatch(/different/);
  });
});
