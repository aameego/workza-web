import { describe, expect, it } from "vitest";
import type { Department } from "../../services/departmentService";
import type { Designation, WorkLocation } from "../../services/orgStructureService";
import {
  exportRows,
  filterDepartments,
  filterDesignations,
  parseBulkRows,
  validateDepartment,
  validateWorkLocation,
  workLocationForm,
} from "./organizationViewModel";

const wl = (over: Partial<WorkLocation> = {}): WorkLocation => ({
  _id: "wl1",
  name: "Gurgaon HQ",
  landmark: "M3M IFC",
  latitude: 28.4,
  longitude: 77.1,
  geofenceRadiusMeters: 50,
  allowOutsideGeofence: false,
  isActive: true,
  ...over,
});
const dep = (over: Partial<Department> = {}): Department => ({ _id: "d1", name: "IT", workLocation: { _id: "wl1", name: "Gurgaon HQ" }, ...over });
const lookup = { workLocations: [wl()], departments: [dep()], employees: [{ _id: "e1", employeeCode: "EMP-0016" }], shifts: [{ _id: "s1", shiftName: "General" }] };

describe("organization view model", () => {
  it("validates a work location and builds its payload", () => {
    const empty = validateWorkLocation(workLocationForm());
    expect(Object.keys(empty.errors).sort()).toEqual(["geofenceRadiusMeters", "landmark", "latitude", "longitude", "name"]);
    const ok = validateWorkLocation({ ...workLocationForm(wl()), geofenceRadiusMeters: "75.6" });
    expect(ok.payload).toMatchObject({ name: "Gurgaon HQ", geofenceRadiusMeters: 76, latitude: 28.4 });
    expect(validateWorkLocation({ ...workLocationForm(wl()), latitude: "95" }).errors.latitude).toMatch(/between -90 and 90/);
    expect(validateWorkLocation({ ...workLocationForm(wl()), name: "123" }).errors.name).toMatch(/letters/);
  });

  it("requires a work location on a department", () => {
    expect(validateDepartment({ name: "IT", workLocation: "", departmentHead: "", description: "", shift: "", otPolicy: "", sitePayoutRule: "", stateName: "" })).toEqual({
      workLocation: "Work location is required.",
    });
  });

  it("filters by search, status, location and department", () => {
    const deps = [dep(), dep({ _id: "d2", name: "HR", isActive: false, workLocation: { _id: "wl2", name: "Delhi" } })];
    expect(filterDepartments(deps, "h", "", "").map((d) => d.name)).toEqual(["HR"]);
    expect(filterDepartments(deps, "", "active", "").map((d) => d.name)).toEqual(["IT"]);
    expect(filterDepartments(deps, "", "", "wl2").map((d) => d.name)).toEqual(["HR"]);
    const des: Designation[] = [
      { _id: "x", name: "Dev", isActive: true, department: { _id: "d1", workLocation: { _id: "wl1" } } },
      { _id: "y", name: "Recruiter", isActive: true, department: { _id: "d2", workLocation: { _id: "wl2" } } },
    ];
    expect(filterDesignations(des, "", "", "d2", "").map((d) => d.name)).toEqual(["Recruiter"]);
    expect(filterDesignations(des, "", "", "", "wl1").map((d) => d.name)).toEqual(["Dev"]);
  });

  it("parses bulk rows into payloads and row-numbered errors", () => {
    const locations = parseBulkRows(
      "work-locations",
      [
        { "Work Location Name": "Delhi", Landmark: "Aiims", Latitude: "28.5", Longitude: "77.2", "Geofence Radius (meters)": "50", "Allow Outside Geofence (Yes/No)": "Yes" },
        { "Work Location Name": "Pune", Landmark: "", Latitude: "18.5", Longitude: "73.8", "Geofence Radius (meters)": "50" },
        { "Work Location Name": "Goa", Landmark: "Beach", Latitude: "15", Longitude: "74", "Geofence Radius (meters)": "50", "Allow Outside Geofence (Yes/No)": "maybe" },
      ],
      lookup,
    );
    expect(locations.items).toHaveLength(1);
    expect(locations.items[0]).toMatchObject({ row: 2, payload: { allowOutsideGeofence: true } });
    expect(locations.errors).toEqual(["Row 3: Site map location is required.", "Row 4: Allow Outside Geofence must be Yes or No."]);

    const deps = parseBulkRows(
      "departments",
      [
        { "Department Name": "Sales", "Work Location": "gurgaon hq", "Department Head Employee Code": "emp-0016", "Default Shift": "general" },
        { "Department Name": "Ops", "Work Location": "Mars" },
        { "Department Name": "QA", "Work Location": "Gurgaon HQ", "Department Head Employee Code": "NOPE" },
      ],
      lookup,
    );
    expect(deps.items[0].payload).toMatchObject({ name: "Sales", workLocation: "wl1", departmentHead: "e1", shift: "s1" });
    expect(deps.errors).toEqual(['Row 3: Work location "Mars" was not found.', 'Row 4: No employee with code "NOPE".']);

    const des = parseBulkRows("designations", [{ "Designation Name": "Dev", Department: "IT" }, { "Designation Name": "X", Department: "" }], lookup);
    expect(des.items[0].payload).toEqual({ name: "Dev", department: "d1", description: "" });
    expect(des.errors).toEqual(["Row 3: Department is required."]);
    expect(parseBulkRows("designations", [], lookup).errors).toEqual(["The file has no data rows."]);
  });

  it("exports the visible rows with a header", () => {
    const rows = exportRows("work-locations", { workLocations: [wl({ departmentCount: 3 })], departments: [], designations: [] });
    expect(rows[0][0]).toBe("Work Location");
    expect(rows[1]).toEqual(["Gurgaon HQ", 3, "", "M3M IFC", 28.4, 77.1, 50, "No", "Active"]);
  });
});
