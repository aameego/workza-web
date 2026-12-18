import { describe, expect, it } from "vitest";
import {
  crumbsForPath,
  isNavPathActive,
  navItemsFor,
  normalizeAppPath,
  titleForPath,
} from "./navConfig";

describe("titleForPath", () => {
  it("titles add-employee under vendor slug", () => {
    expect(titleForPath("/acme/employees/new")).toBe("Add New Employee");
  });

  it("titles employee list", () => {
    expect(titleForPath("/acme/employees")).toBe("Employees");
  });

  it("titles edit employee like Figma", () => {
    expect(titleForPath("/acme/employees/abc123/edit")).toBe(
      "Edit Employee Details",
    );
  });
});

describe("crumbsForPath", () => {
  it("builds Employees → Edit Employee Details", () => {
    expect(crumbsForPath("/acme/employees/abc123/edit")).toEqual([
      { label: "Employees", path: "/employees" },
      { label: "Edit Employee Details" },
    ]);
  });

  it("builds Employees → Add New Employee", () => {
    expect(crumbsForPath("/acme/employees/new")).toEqual([
      { label: "Employees", path: "/employees" },
      { label: "Add New Employee" },
    ]);
  });

  it("returns no crumbs on top-level pages", () => {
    expect(crumbsForPath("/acme/employees")).toEqual([]);
    expect(crumbsForPath("/acme/dashboard")).toEqual([]);
  });
});

describe("isNavPathActive", () => {
  it("keeps Employees active on add screen", () => {
    expect(isNavPathActive("/employees/new", "/employees")).toBe(true);
    expect(isNavPathActive("/employees", "/employees")).toBe(true);
    expect(isNavPathActive("/employees", "/dashboard")).toBe(false);
  });
});

describe("normalizeAppPath", () => {
  it("strips vendor slug including nested routes", () => {
    expect(normalizeAppPath("/acme/employees/new")).toBe("/employees/new");
  });
});

it("nested pages take their module title", () => {
  expect(titleForPath("/acme/leave/policy")).toBe(titleForPath("/acme/leave"));
});

it("consultancy screens are titled Consultancy", () => {
  expect(titleForPath("/acme/employees", "?type=consultancy")).toBe("Consultancy");
  expect(titleForPath("/acme/employees/abc123", "?type=consultancy")).toBe("Consultancy");
  expect(crumbsForPath("/acme/employees/abc123", "?type=consultancy")[1]?.label).toBe("Consultancy Details");
  expect(titleForPath("/acme/employees")).not.toBe("Consultancy");
});

it("intern screens use Interns titles and crumbs", () => {
  expect(titleForPath("/acme/employees", "?type=intern")).toBe("Interns");
  expect(titleForPath("/acme/employees/interns/new")).toBe("Add Intern");
  expect(titleForPath("/acme/employees/interns/abc123")).toBe("Intern Details");
  expect(titleForPath("/acme/employees/interns/abc123/edit")).toBe("Edit Intern");
  expect(crumbsForPath("/acme/employees/interns/new")).toEqual([
    { label: "Interns", path: "/employees?type=intern" },
    { label: "Add Intern" },
  ]);
  expect(crumbsForPath("/acme/employees/interns/abc123")).toEqual([
    { label: "Interns", path: "/employees?type=intern" },
    { label: "Intern Details" },
  ]);
});

it("hides admin menus from self-service roles (ATT-FN-08)", () => {
  const labels = (u: Parameters<typeof navItemsFor>[0]) => navItemsFor(u).map((i) => i.label);
  expect(labels({ role: "Employee", permissions: ["attendance:view"] })).not.toContain("Employees");
  expect(labels({ role: "Employee", permissions: ["attendance:view", "settings:profile"] })).not.toContain("Settings");
  expect(labels({ role: "Employee", permissions: [] })).not.toContain("Settings");
  expect(labels({ role: "Employee", permissions: [] })).not.toContain("Reports");
  expect(labels({ role: "Employee", permissions: [] })).toContain("Attendance");
  expect(labels({ role: "Manager", permissions: ["employees:view"] })).toContain("Employees");
  expect(labels({ role: "HR" })).toContain("Profile Corrections");
  expect(labels({ role: "HR" })).toContain("Reports");
  expect(labels({ role: "HR" })).not.toContain("Recruitment");
  expect(labels({ role: "HR" })).not.toContain("Documents");
});

describe("intern sidebar (INT-FN-13)", () => {
  it("shows only the modules the Intern role grants", () => {
    const items = navItemsFor({
      role: "Intern",
      permissions: ["dashboard:view", "attendance:view", "leave:view", "leave:apply", "documents:view", "settings:profile"],
    }).map((i) => i.label);
    expect(items).toEqual(["Dashboard", "Attendance", "Leave", "Assets", "Settings"]);
  });
});
