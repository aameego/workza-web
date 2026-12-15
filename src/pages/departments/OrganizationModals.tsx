import { useState, type ReactNode } from "react";
import { MapPin } from "lucide-react";
import * as XLSX from "xlsx";
import { Button, Field, FileUploadZone, Input, Modal, Select, TextArea, showSuccessToast } from "../../design-system";
import type { UploadState } from "../../design-system/components/FileUploadZone";
import { useCreateDepartment, useOtPolicies, useShifts, useUpdateDepartment } from "../../hooks/useDepartments";
import { useSaveDesignation, useSaveWorkLocation } from "../../hooks/useOrgStructure";
import { ApiError } from "../../lib/apiClient";
import { saveDownload } from "../../lib/saveDownload";
import type { Department } from "../../services/departmentService";
import { createDepartment } from "../../services/departmentService";
import { searchEmployees } from "../../services/employeeService";
import { createDesignation, createWorkLocation, type Designation, type WorkLocation } from "../../services/orgStructureService";
import SearchableEmployeeSelect from "../attendance/SearchableEmployeeSelect";
import { PAYOUT_RULE_OPTIONS, STATE_OPTIONS } from "./departmentViewModel";
import {
  BULK_HEADERS,
  ORG_TAB_COPY,
  departmentForm,
  designationForm,
  isActive,
  parseBulkRows,
  validateDepartment,
  validateDesignation,
  validateWorkLocation,
  workLocationForm,
  type BulkItem,
  type BulkRow,
  type DepartmentForm,
  type OrgTab,
  type WorkLocationForm,
} from "./organizationViewModel";

const errorText = (err: unknown, fallback: string) =>
  err instanceof ApiError || err instanceof Error ? err.message || fallback : fallback;

function Footer({ onCancel, label, saving, formId }: { onCancel: () => void; label: string; saving: boolean; formId: string }) {
  return (
    <div className="flex w-full gap-4">
      <Button type="button" variant="secondary" className="flex-1" onClick={onCancel} disabled={saving}>
        Cancel
      </Button>
      <Button type="submit" form={formId} className="flex-1" disabled={saving}>
        {saving ? "Saving…" : label}
      </Button>
    </div>
  );
}

const ApiAlert = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="m-0 rounded-wz-md border border-wz-error/35 bg-wz-error/8 px-3.5 py-2.5 text-xs text-wz-error">
      {children}
    </p>
  ) : null;

/* ---------------- Work location ---------------- */

/** OpenStreetMap embed: no key and no dependency. A pin shows once both coordinates are valid. */
function MapPreview({ latitude, longitude }: { latitude: string; longitude: string }) {
  const lat = Number(latitude);
  const lon = Number(longitude);
  const valid = latitude.trim() && longitude.trim() && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  if (!valid) {
    return (
      <div className="flex h-[220px] w-full items-center justify-center rounded-wz-md border border-dashed border-wz-border bg-wz-neutral-50 px-4 text-center text-xs text-wz-text-muted max-md:h-[160px]">
        Use Current Location or enter latitude and longitude to see the site on the map.
      </div>
    );
  }
  const d = 0.005;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lon - d},${lat - d},${lon + d},${lat + d}&layer=mapnik&marker=${lat},${lon}`;
  return (
    <iframe
      title="Site location map"
      src={src}
      loading="lazy"
      className="h-[220px] w-full rounded-wz-md border border-wz-border max-md:h-[160px]"
    />
  );
}

export function WorkLocationModal({ row, onClose }: { row: WorkLocation | null; onClose: () => void }) {
  const [form, setForm] = useState<WorkLocationForm>(() => workLocationForm(row));
  const [errors, setErrors] = useState<Partial<Record<keyof WorkLocationForm, string>>>({});
  const [apiError, setApiError] = useState("");
  const [locating, setLocating] = useState(false);
  const save = useSaveWorkLocation();
  const set = <K extends keyof WorkLocationForm>(key: K, value: WorkLocationForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const useCurrentLocation = () => {
    if (!navigator.geolocation) return setApiError("This browser cannot share its location.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        set("latitude", pos.coords.latitude.toFixed(6));
        set("longitude", pos.coords.longitude.toFixed(6));
      },
      () => {
        setLocating(false);
        setApiError("Could not read your location. Allow location access or enter the coordinates.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError("");
    const { errors: next, payload } = validateWorkLocation(form);
    setErrors(next);
    if (!payload) return;
    try {
      await save.mutateAsync({ id: row?._id, payload });
      showSuccessToast(row ? "Work location updated." : "Work location added.");
      onClose();
    } catch (err) {
      setApiError(errorText(err, "Could not save the work location."));
    }
  };

  return (
    <Modal
      open
      title={row ? "Edit Work Location" : "Add Work Location"}
      onClose={() => !save.isPending && onClose()}
      footer={<Footer formId="wl-form" onCancel={onClose} saving={save.isPending} label={row ? "Save Changes" : "Add Work Location"} />}
    >
      <form id="wl-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <Field label="Work Location Name" htmlFor="wl-name" required error={errors.name}>
          <Input id="wl-name" value={form.name} maxLength={100} placeholder="Enter here" invalid={Boolean(errors.name)} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Description" htmlFor="wl-desc" error={errors.description}>
          <TextArea id="wl-desc" value={form.description} maxLength={500} placeholder="Enter here" rows={3} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <Field label="Site Map Location (Landmark)" htmlFor="wl-landmark" required error={errors.landmark}>
          <div className="relative">
            <Input id="wl-landmark" value={form.landmark} maxLength={200} placeholder="e.g. M3M IFC, Sector 66" className="pr-9" invalid={Boolean(errors.landmark)} onChange={(e) => set("landmark", e.target.value)} />
            <MapPin size={14} aria-hidden className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-wz-text-muted" />
          </div>
        </Field>
        <div className="relative">
          <MapPreview latitude={form.latitude} longitude={form.longitude} />
          <button
            type="button"
            onClick={useCurrentLocation}
            disabled={locating}
            className="absolute bottom-6 left-2 max-md:bottom-12 inline-flex cursor-pointer items-center gap-1 rounded-[4px] border-0 bg-white px-3 py-2 text-[13px] text-wz-primary shadow-sm disabled:cursor-wait disabled:opacity-60"
          >
            <MapPin size={12} aria-hidden />
            {locating ? "Locating…" : "Current Location"}
          </button>
        </div>
        <div className="grid grid-cols-2 gap-6 max-md:grid-cols-1 max-md:gap-5">
          <Field label="Geofence Radius (meters)" htmlFor="wl-radius" required error={errors.geofenceRadiusMeters}>
            <Input id="wl-radius" type="number" min={1} max={100000} inputMode="numeric" value={form.geofenceRadiusMeters} placeholder="Enter here" invalid={Boolean(errors.geofenceRadiusMeters)} onChange={(e) => set("geofenceRadiusMeters", e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Latitude" htmlFor="wl-lat" required error={errors.latitude}>
              <Input id="wl-lat" type="number" step="any" value={form.latitude} placeholder="Enter here" invalid={Boolean(errors.latitude)} onChange={(e) => set("latitude", e.target.value)} />
            </Field>
            <Field label="Longitude" htmlFor="wl-lng" required error={errors.longitude}>
              <Input id="wl-lng" type="number" step="any" value={form.longitude} placeholder="Enter here" invalid={Boolean(errors.longitude)} onChange={(e) => set("longitude", e.target.value)} />
            </Field>
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-wz-heading">
          <input type="checkbox" className="size-3.5 cursor-pointer accent-wz-primary" checked={form.allowOutsideGeofence} onChange={(e) => set("allowOutsideGeofence", e.target.checked)} />
          Can mark attendance outside the geofence
        </label>
        <ApiAlert>{apiError}</ApiAlert>
      </form>
    </Modal>
  );
}

/* ---------------- Department ---------------- */

export function DepartmentModal({
  row,
  vendorId,
  workLocations,
  onClose,
}: {
  row: Department | null;
  vendorId: string;
  workLocations: WorkLocation[];
  onClose: () => void;
}) {
  const [form, setForm] = useState<DepartmentForm>(() => departmentForm(row));
  const [errors, setErrors] = useState<Partial<Record<keyof DepartmentForm, string>>>({});
  const [apiError, setApiError] = useState("");
  const { data: shifts = [] } = useShifts(vendorId);
  const { data: otPolicies = [] } = useOtPolicies(vendorId);
  const create = useCreateDepartment();
  const update = useUpdateDepartment();
  const saving = create.isPending || update.isPending;
  const set = <K extends keyof DepartmentForm>(key: K, value: DepartmentForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  // Inactive locations can't be picked, but a department already linked to one keeps showing it.
  const locationOptions = workLocations.filter((l) => isActive(l) || l._id === form.workLocation);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError("");
    const next = validateDepartment(form);
    setErrors(next);
    if (Object.keys(next).length) return;
    const payload = {
      vendorId,
      name: form.name.trim(),
      description: form.description.trim(),
      workLocation: form.workLocation,
      departmentHead: form.departmentHead || null,
      shift: form.shift || null,
      otPolicy: form.otPolicy || null,
      sitePayoutRule: form.sitePayoutRule || null,
      stateName: form.stateName || null,
    };
    try {
      if (row) await update.mutateAsync({ id: row._id, payload });
      else await create.mutateAsync(payload);
      showSuccessToast(row ? "Department updated." : "Department added.");
      onClose();
    } catch (err) {
      setApiError(errorText(err, "Could not save the department."));
    }
  };

  return (
    <Modal
      open
      title={row ? "Edit Department" : "Add Department"}
      onClose={() => !saving && onClose()}
      footer={<Footer formId="dep-form" onCancel={onClose} saving={saving} label={row ? "Save Changes" : "Add Department"} />}
    >
      <form id="dep-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <Field label="Department Name" htmlFor="dep-name" required error={errors.name}>
          <Input id="dep-name" value={form.name} maxLength={100} placeholder="Enter here" invalid={Boolean(errors.name)} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-6 max-md:grid-cols-1 max-md:gap-5">
          <Field label="Work Location" htmlFor="dep-location" required error={errors.workLocation}>
            <Select id="dep-location" value={form.workLocation} invalid={Boolean(errors.workLocation)} onChange={(e) => set("workLocation", e.target.value)}>
              <option value="">Select here</option>
              {locationOptions.map((l) => (
                <option key={l._id} value={l._id}>
                  {l.name}
                  {isActive(l) ? "" : " (Inactive)"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Department Head / Manager" htmlFor="dep-head">
            <SearchableEmployeeSelect value={form.departmentHead} onChange={(id) => set("departmentHead", id)} placeholder="Select here" allowClear />
          </Field>
        </div>
        <Field label="Description" htmlFor="dep-desc" error={errors.description}>
          <TextArea id="dep-desc" value={form.description} maxLength={500} placeholder="Enter here" rows={3} onChange={(e) => set("description", e.target.value)} />
        </Field>
        {/* Not in the Figma form, but attendance and payroll read these; kept so they stay editable. */}
        <fieldset className="m-0 flex flex-col gap-4 rounded-wz-md border border-wz-border p-4">
          <legend className="px-1 text-xs font-semibold text-wz-text-muted">Payroll &amp; attendance settings</legend>
          <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
            <Field label="Default Shift" htmlFor="dep-shift">
              <Select id="dep-shift" value={form.shift} onChange={(e) => set("shift", e.target.value)}>
                <option value="">Select here</option>
                {shifts.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.shiftName || s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Overtime Policy" htmlFor="dep-ot">
              <Select id="dep-ot" value={form.otPolicy} onChange={(e) => set("otPolicy", e.target.value)}>
                <option value="">Select here</option>
                {otPolicies.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.policyName || p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Payout Rule" htmlFor="dep-payout">
              <Select id="dep-payout" value={form.sitePayoutRule} onChange={(e) => set("sitePayoutRule", e.target.value)}>
                <option value="">Select here</option>
                {PAYOUT_RULE_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="State" htmlFor="dep-state">
              <Select id="dep-state" value={form.stateName} onChange={(e) => set("stateName", e.target.value)}>
                <option value="">Select here</option>
                {STATE_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </fieldset>
        <ApiAlert>{apiError}</ApiAlert>
      </form>
    </Modal>
  );
}

/* ---------------- Designation ---------------- */

export function DesignationModal({
  row,
  departments,
  onClose,
}: {
  row: Designation | null;
  departments: Department[];
  onClose: () => void;
}) {
  const [form, setForm] = useState(() => designationForm(row));
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [apiError, setApiError] = useState("");
  const save = useSaveDesignation();
  const set = (key: keyof typeof form, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const options = departments.filter((d) => isActive(d) || d._id === form.department);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError("");
    const { errors: next, payload } = validateDesignation(form);
    setErrors(next);
    if (!payload) return;
    try {
      await save.mutateAsync({ id: row?._id, payload });
      showSuccessToast(row ? "Designation updated." : "Designation added.");
      onClose();
    } catch (err) {
      setApiError(errorText(err, "Could not save the designation."));
    }
  };

  return (
    <Modal
      open
      title={row ? "Edit Designation" : "Add Designation"}
      onClose={() => !save.isPending && onClose()}
      footer={<Footer formId="des-form" onCancel={onClose} saving={save.isPending} label={row ? "Save Changes" : "Add Designation"} />}
    >
      <form id="des-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        {/* Figma labels this "Department Name"; it is the designation's name. */}
        <Field label="Designation Name" htmlFor="des-name" required error={errors.name}>
          <Input id="des-name" value={form.name} maxLength={100} placeholder="Enter here" invalid={Boolean(errors.name)} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field label="Department" htmlFor="des-dept" required error={errors.department}>
          <Select id="des-dept" value={form.department} invalid={Boolean(errors.department)} onChange={(e) => set("department", e.target.value)}>
            <option value="">Select here</option>
            {options.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
                {isActive(d) ? "" : " (Inactive)"}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Description" htmlFor="des-desc" error={errors.description}>
          <TextArea id="des-desc" value={form.description} maxLength={500} placeholder="Enter here" rows={3} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <ApiAlert>{apiError}</ApiAlert>
      </form>
    </Modal>
  );
}

/* ---------------- Bulk upload ---------------- */

const createFor = (item: BulkItem, vendorId: string) =>
  item.tab === "work-locations"
    ? createWorkLocation(item.payload)
    : item.tab === "departments"
      ? createDepartment({ vendorId, ...item.payload })
      : createDesignation(item.payload);

export function OrgBulkUploadModal({
  tab,
  vendorId,
  workLocations,
  departments,
  onClose,
  onDone,
}: {
  tab: OrgTab;
  vendorId: string;
  workLocations: WorkLocation[];
  departments: Department[];
  onClose: () => void;
  onDone: () => void;
}) {
  const copy = ORG_TAB_COPY[tab];
  const { data: shifts = [] } = useShifts(vendorId, tab === "departments");
  const [upload, setUpload] = useState<UploadState | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const downloadTemplate = () => {
    const ws = XLSX.utils.aoa_to_sheet([BULK_HEADERS[tab]]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    void saveDownload(new Blob([out]), `${copy.label.replace(/ /g, "_")}_Bulk_Template.xlsx`);
  };

  const onFile = async (file: File) => {
    setErrors([]);
    if (file.size > 5 * 1024 * 1024) {
      setUpload({ name: file.name, status: "error", message: "The file is larger than 5 MB." });
      return;
    }
    setBusy(true);
    setUpload({ name: file.name, status: "uploading" });
    try {
      const wb = XLSX.read(await file.arrayBuffer());
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = sheet ? XLSX.utils.sheet_to_json<BulkRow>(sheet, { defval: "", raw: false }) : [];
      const missing = BULK_HEADERS[tab].filter((h) => rows.length && !(h in rows[0]) && !/Description|Allow|Head|Shift/.test(h));
      if (missing.length) throw new Error(`Missing column(s): ${missing.join(", ")}. Use the template.`);
      const codes = tab === "departments" ? [...new Set(rows.map((r) => String(r[BULK_HEADERS.departments[2]] ?? "").trim()).filter(Boolean))] : [];
      const employees = (await Promise.all(codes.map((code) => searchEmployees({ search: code, limit: 5 })))).flat();
      const { items, errors: parseErrors } = parseBulkRows(tab, rows, { workLocations, departments, employees, shifts });
      const saveErrors: string[] = [];
      let added = 0;
      for (const item of items) {
        try {
          await createFor(item, vendorId);
          added += 1;
        } catch (err) {
          saveErrors.push(`Row ${item.row}: ${errorText(err, "Could not save.")}`);
        }
      }
      const allErrors = [...parseErrors, ...saveErrors].sort((a, b) => Number(a.match(/\d+/)?.[0]) - Number(b.match(/\d+/)?.[0]));
      setErrors(allErrors);
      setUpload({
        name: file.name,
        status: allErrors.length && !added ? "error" : "done",
        message: `${added} ${added === 1 ? copy.noun : copy.plural} added${allErrors.length ? `, ${allErrors.length} row(s) skipped` : ""}.`,
      });
      if (added) onDone();
    } catch (err) {
      setUpload({ name: file.name, status: "error", message: errorText(err, "Could not read the file.") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open title={`Bulk Upload ${copy.label}s`} onClose={() => !busy && onClose()}>
      <FileUploadZone
        title="Upload File"
        accept=".xlsx,.xls,.csv"
        hint={`Columns: ${BULK_HEADERS[tab].join(", ")} · XLSX, XLS or CSV · Max 5 MB`}
        onFile={(f) => void onFile(f)}
        onClear={() => {
          setUpload(null);
          setErrors([]);
        }}
        upload={upload}
        onDownloadTemplate={downloadTemplate}
        disabled={busy}
      >
        {errors.length ? (
          <ul className="m-0 mt-2 max-h-40 list-none overflow-y-auto p-0 text-xs text-wz-error">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : null}
      </FileUploadZone>
    </Modal>
  );
}
