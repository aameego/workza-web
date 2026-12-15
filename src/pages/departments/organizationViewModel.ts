import type { Department } from "../../services/departmentService";
import type { Designation, DesignationPayload, WorkLocation, WorkLocationPayload } from "../../services/orgStructureService";

export type OrgTab = "work-locations" | "departments" | "designations";
export type StatusFilter = "" | "active" | "inactive";

export const ORG_TAB_COPY: Record<OrgTab, { label: string; noun: string; plural: string; add: string; search: string }> = {
  "work-locations": {
    label: "Work Location",
    noun: "work location",
    plural: "work locations",
    add: "Add Work Location",
    search: "Search by work location name...",
  },
  departments: {
    label: "Department",
    noun: "department",
    plural: "departments",
    add: "Add Department",
    search: "Search by department name...",
  },
  designations: {
    label: "Designation",
    noun: "designation",
    plural: "designations",
    add: "Add Designation",
    search: "Search by designation name...",
  },
};

export const refId = (ref: unknown): string =>
  typeof ref === "string" ? ref : ref && typeof ref === "object" && "_id" in ref ? String((ref as { _id: string })._id) : "";

export const refName = (ref: unknown, key = "name"): string =>
  ref && typeof ref === "object" && key in ref ? String((ref as Record<string, unknown>)[key] ?? "") : "";

export const isActive = (row: { isActive?: boolean }) => row.isActive !== false;

const matches = (name: string, q: string) => name.toLowerCase().includes(q.trim().toLowerCase());
const statusOk = (row: { isActive?: boolean }, status: StatusFilter) =>
  !status || (status === "active") === isActive(row);

export const filterWorkLocations = (rows: WorkLocation[], q: string, status: StatusFilter) =>
  rows.filter((r) => matches(r.name, q) && statusOk(r, status));

export const filterDepartments = (rows: Department[], q: string, status: StatusFilter, locationId: string) =>
  rows.filter(
    (r) => matches(r.name, q) && statusOk(r, status) && (!locationId || refId(r.workLocation) === locationId),
  );

export const filterDesignations = (
  rows: Designation[],
  q: string,
  status: StatusFilter,
  departmentId: string,
  locationId: string,
) =>
  rows.filter(
    (r) =>
      matches(r.name, q) &&
      statusOk(r, status) &&
      (!departmentId || r.department?._id === departmentId) &&
      (!locationId || r.department?.workLocation?._id === locationId),
  );

/* ---------------- Forms ---------------- */

export type WorkLocationForm = {
  name: string;
  description: string;
  landmark: string;
  latitude: string;
  longitude: string;
  geofenceRadiusMeters: string;
  allowOutsideGeofence: boolean;
};

export const workLocationForm = (row?: WorkLocation | null): WorkLocationForm => ({
  name: row?.name ?? "",
  description: row?.description ?? "",
  landmark: row?.landmark ?? "",
  latitude: row ? String(row.latitude) : "",
  longitude: row ? String(row.longitude) : "",
  geofenceRadiusMeters: row ? String(row.geofenceRadiusMeters) : "",
  allowOutsideGeofence: row?.allowOutsideGeofence ?? false,
});

type Errors<T> = Partial<Record<keyof T, string>>;

const nameRule = (value: string, label: string) => {
  const name = value.trim();
  if (!name) return `${label} is required.`;
  if (name.length > 100) return `${label} must be at most 100 characters.`;
  if (!/[A-Za-z]/.test(name)) return `${label} must contain letters.`;
  return undefined;
};

const numberIn = (value: string, min: number, max: number, label: string) => {
  if (!value.trim()) return `${label} is required.`;
  const n = Number(value);
  if (!Number.isFinite(n)) return `${label} must be a number.`;
  if (n < min || n > max) return `${label} must be between ${min} and ${max}.`;
  return undefined;
};

export function validateWorkLocation(f: WorkLocationForm): { errors: Errors<WorkLocationForm>; payload?: WorkLocationPayload } {
  const errors: Errors<WorkLocationForm> = {};
  errors.name = nameRule(f.name, "Work location name");
  if (f.description.trim().length > 500) errors.description = "Description must be at most 500 characters.";
  if (!f.landmark.trim()) errors.landmark = "Site map location is required.";
  else if (f.landmark.trim().length > 200) errors.landmark = "Landmark must be at most 200 characters.";
  errors.latitude = numberIn(f.latitude, -90, 90, "Latitude");
  errors.longitude = numberIn(f.longitude, -180, 180, "Longitude");
  errors.geofenceRadiusMeters = numberIn(f.geofenceRadiusMeters, 1, 100000, "Geofence radius");
  for (const k of Object.keys(errors) as (keyof WorkLocationForm)[]) if (!errors[k]) delete errors[k];
  if (Object.keys(errors).length) return { errors };
  return {
    errors,
    payload: {
      name: f.name.trim(),
      description: f.description.trim(),
      landmark: f.landmark.trim(),
      latitude: Number(f.latitude),
      longitude: Number(f.longitude),
      geofenceRadiusMeters: Math.round(Number(f.geofenceRadiusMeters)),
      allowOutsideGeofence: f.allowOutsideGeofence,
    },
  };
}

export type DepartmentForm = {
  name: string;
  workLocation: string;
  departmentHead: string;
  description: string;
  shift: string;
  otPolicy: string;
  sitePayoutRule: string;
  stateName: string;
};

export const departmentForm = (row?: Department | null): DepartmentForm => ({
  name: row?.name ?? "",
  workLocation: refId(row?.workLocation),
  departmentHead: refId(row?.departmentHead),
  description: row?.description ?? "",
  shift: refId(row?.shift),
  otPolicy: refId(row?.otPolicy),
  sitePayoutRule: row?.sitePayoutRule ?? "",
  stateName: row?.stateName ?? "",
});

export function validateDepartment(f: DepartmentForm): Errors<DepartmentForm> {
  const errors: Errors<DepartmentForm> = {};
  const name = nameRule(f.name, "Department name");
  if (name) errors.name = name;
  if (!f.workLocation) errors.workLocation = "Work location is required.";
  if (f.description.trim().length > 500) errors.description = "Description must be at most 500 characters.";
  return errors;
}

export type DesignationForm = { name: string; department: string; description: string };

export const designationForm = (row?: Designation | null): DesignationForm => ({
  name: row?.name ?? "",
  department: row?.department?._id ?? "",
  description: row?.description ?? "",
});

export function validateDesignation(f: DesignationForm): { errors: Errors<DesignationForm>; payload?: DesignationPayload } {
  const errors: Errors<DesignationForm> = {};
  const name = nameRule(f.name, "Designation name");
  if (name) errors.name = name;
  if (!f.department) errors.department = "Department is required.";
  if (f.description.trim().length > 500) errors.description = "Description must be at most 500 characters.";
  if (Object.keys(errors).length) return { errors };
  return { errors, payload: { name: f.name.trim(), department: f.department, description: f.description.trim() } };
}

/* ---------------- Bulk upload ---------------- */

export const BULK_HEADERS: Record<OrgTab, string[]> = {
  "work-locations": [
    "Work Location Name",
    "Description",
    "Landmark",
    "Latitude",
    "Longitude",
    "Geofence Radius (meters)",
    "Allow Outside Geofence (Yes/No)",
  ],
  departments: ["Department Name", "Work Location", "Department Head Employee Code", "Description", "Default Shift"],
  designations: ["Designation Name", "Department", "Description"],
};

export type BulkRow = Record<string, unknown>;
export type Lookup = { workLocations: WorkLocation[]; departments: Department[]; employees: { _id: string; employeeCode?: string }[]; shifts: { _id: string; shiftName?: string; name?: string }[] };

export type BulkItem =
  | { tab: "work-locations"; row: number; payload: WorkLocationPayload }
  | { tab: "departments"; row: number; payload: { name: string; workLocation: string; departmentHead: string | null; description: string; shift: string | null } }
  | { tab: "designations"; row: number; payload: DesignationPayload };

const cell = (row: BulkRow, header: string) => String(row[header] ?? "").trim();
const byName = <T extends { name?: string }>(list: T[], name: string) =>
  list.find((x) => (x.name ?? "").trim().toLowerCase() === name.toLowerCase());

/** Turns sheet rows (keyed by header) into create payloads; row numbers are 1-based sheet rows (header = 1). */
export function parseBulkRows(tab: OrgTab, rows: BulkRow[], lookup: Lookup): { items: BulkItem[]; errors: string[] } {
  const items: BulkItem[] = [];
  const errors: string[] = [];
  const h = BULK_HEADERS[tab];
  if (rows.length === 0) return { items, errors: ["The file has no data rows."] };
  if (rows.length > 500) return { items, errors: ["Upload at most 500 rows at a time."] };
  rows.forEach((raw, i) => {
    const row = i + 2;
    const fail = (msg: string) => errors.push(`Row ${row}: ${msg}`);
    if (tab === "work-locations") {
      const allow = cell(raw, h[6]).toLowerCase();
      if (allow && !["yes", "no", "true", "false"].includes(allow)) return fail("Allow Outside Geofence must be Yes or No.");
      const { errors: e, payload } = validateWorkLocation({
        name: cell(raw, h[0]),
        description: cell(raw, h[1]),
        landmark: cell(raw, h[2]),
        latitude: cell(raw, h[3]),
        longitude: cell(raw, h[4]),
        geofenceRadiusMeters: cell(raw, h[5]),
        allowOutsideGeofence: allow === "yes" || allow === "true",
      });
      if (!payload) return fail(Object.values(e)[0] as string);
      items.push({ tab, row, payload });
    } else if (tab === "departments") {
      const name = cell(raw, h[0]);
      const nameErr = nameRule(name, "Department name");
      if (nameErr) return fail(nameErr);
      const location = byName(lookup.workLocations, cell(raw, h[1]));
      if (!cell(raw, h[1])) return fail("Work location is required.");
      if (!location) return fail(`Work location "${cell(raw, h[1])}" was not found.`);
      const code = cell(raw, h[2]);
      const head = code ? lookup.employees.find((e) => (e.employeeCode ?? "").toLowerCase() === code.toLowerCase()) : null;
      if (code && !head) return fail(`No employee with code "${code}".`);
      const shiftName = cell(raw, h[4]);
      const shift = shiftName
        ? lookup.shifts.find((s) => (s.shiftName ?? s.name ?? "").toLowerCase() === shiftName.toLowerCase())
        : null;
      if (shiftName && !shift) return fail(`Shift "${shiftName}" was not found.`);
      items.push({
        tab,
        row,
        payload: { name, workLocation: location._id, departmentHead: head?._id ?? null, description: cell(raw, h[3]), shift: shift?._id ?? null },
      });
    } else {
      const department = byName(lookup.departments, cell(raw, h[1]));
      if (!cell(raw, h[1])) return fail("Department is required.");
      if (!department) return fail(`Department "${cell(raw, h[1])}" was not found.`);
      const { errors: e, payload } = validateDesignation({ name: cell(raw, h[0]), department: department._id, description: cell(raw, h[2]) });
      if (!payload) return fail(Object.values(e)[0] as string);
      items.push({ tab, row, payload });
    }
  });
  return { items, errors };
}

/* ---------------- Export ---------------- */

const yesNo = (v: boolean) => (v ? "Yes" : "No");
const statusText = (row: { isActive?: boolean }) => (isActive(row) ? "Active" : "Inactive");

export function exportRows(
  tab: OrgTab,
  data: { workLocations: WorkLocation[]; departments: Department[]; designations: Designation[] },
): (string | number)[][] {
  if (tab === "work-locations") {
    return [
      ["Work Location", "Departments Linked", "Description", "Landmark", "Latitude", "Longitude", "Geofence Radius (meters)", "Mark Attendance Outside", "Status"],
      ...data.workLocations.map((r) => [r.name, r.departmentCount ?? 0, r.description ?? "", r.landmark, r.latitude, r.longitude, r.geofenceRadiusMeters, yesNo(r.allowOutsideGeofence), statusText(r)]),
    ];
  }
  if (tab === "departments") {
    return [
      ["Department", "Designations Linked", "Description", "Default Shift", "Work Location", "Department Head", "Head Employee Code", "Status"],
      ...data.departments.map((r) => [
        r.name,
        data.designations.filter((d) => d.department?._id === r._id).length,
        r.description ?? "",
        refName(r.shift, "shiftName"),
        refName(r.workLocation),
        refName(r.departmentHead),
        refName(r.departmentHead, "employeeCode"),
        statusText(r),
      ]),
    ];
  }
  return [
    ["Designation", "Department", "Description", "No. of Assigned Employees", "Default Shift", "Work Location", "Status"],
    ...data.designations.map((r) => [
      r.name,
      r.department?.name ?? "",
      r.description ?? "",
      r.employeeCount ?? 0,
      r.department?.shift?.shiftName ?? "",
      r.department?.workLocation?.name ?? "",
      statusText(r),
    ]),
  ];
}
