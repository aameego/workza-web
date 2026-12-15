import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronDown, Download, Plus, Search, SquarePen, Upload } from "lucide-react";
import * as XLSX from "xlsx";
import {
  Button,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuItem,
  Pagination,
  FilterSelect,
  TabSwitcher,
  cn,
  showSuccessToast,
} from "../../design-system";
import { useDepartments } from "../../hooks/useDepartments";
import { useDesignations, useSetOrgStatus, useWorkLocations } from "../../hooks/useOrgStructure";
import { ApiError } from "../../lib/apiClient";
import { saveDownload } from "../../lib/saveDownload";
import { readSessionUser } from "../../layouts/sessionUser";
import type { Department } from "../../services/departmentService";
import type { Designation, OrgEntity, WorkLocation } from "../../services/orgStructureService";
import { canManageDepartments, canViewDepartments } from "./departmentAccess";
import { DepartmentModal, DesignationModal, OrgBulkUploadModal, WorkLocationModal } from "./OrganizationModals";
import {
  ORG_TAB_COPY,
  exportRows,
  filterDepartments,
  filterDesignations,
  filterWorkLocations,
  isActive,
  refName,
  type OrgTab,
  type StatusFilter,
} from "./organizationViewModel";

const PAGE_SIZE = 10;

const th = "border-b border-wz-border bg-wz-neutral-50 px-4 py-3 text-left text-xs leading-[normal] font-semibold text-wz-heading";
const td = "border-b border-wz-border px-4 py-3.5 align-middle text-xs leading-[normal] text-wz-heading";
/** Columns Figma drops on mobile (525:217426). */
const desktopOnly = "max-md:hidden";

const dash = (v?: string | number | null) => (v === undefined || v === null || v === "" ? "-" : v);

type Dialog =
  | { kind: "work-locations"; row: WorkLocation | null }
  | { kind: "departments"; row: Department | null }
  | { kind: "designations"; row: Designation | null }
  | { kind: "bulk" }
  | { kind: "status"; entity: OrgEntity; id: string; name: string; isActive: boolean };

function StatusButton({ active, label, disabled, onPick }: { active: boolean; label: string; disabled: boolean; onPick: (next: boolean) => void }) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const open = Boolean(anchor);
  const badge = active ? "bg-[#ecfdf3] text-[#12b76a]" : "bg-[#fef3f2] text-[#d92d20]";
  if (disabled) {
    return <span className={cn("inline-flex rounded-[6px] px-2 py-1.5 text-[10px] font-semibold", badge)}>{active ? "Active" : "Inactive"}</span>;
  }
  return (
    <>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Status of ${label}: ${active ? "Active" : "Inactive"}`}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        className={cn("inline-flex cursor-pointer items-center gap-0.5 rounded-[6px] border-0 px-2 py-1.5 text-[10px] font-semibold", badge)}
      >
        {active ? "Active" : "Inactive"}
        <ChevronDown size={10} aria-hidden />
      </button>
      <DropdownMenu open={open} anchorEl={anchor} onClose={() => setAnchor(null)} align="left">
        {[true, false].map((value) => (
          <DropdownMenuItem
            key={String(value)}
            onClick={() => {
              setAnchor(null);
              if (value !== active) onPick(value);
            }}
          >
            {value ? "Active" : "Inactive"}
          </DropdownMenuItem>
        ))}
      </DropdownMenu>
    </>
  );
}

function Table({ head, children, empty }: { head: [string, boolean?][]; children: ReactNode; empty: string | null }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[900px] border-collapse max-md:min-w-[560px]">
        <thead>
          <tr>
            {head.map(([label, mobile = true]) => (
              <th key={label} className={cn(th, !mobile && desktopOnly, label === "Actions" && "text-center")}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {empty ? (
            <tr>
              <td colSpan={head.length} className="px-6 py-12 text-center text-sm text-wz-text-secondary">
                {empty}
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function OrganizationPage() {
  const user = readSessionUser();
  const vendorId = user?.vendorId || "";
  const canView = canViewDepartments(user);
  const canManage = canManageDepartments(user);

  const [tab, setTab] = useState<OrgTab>("work-locations");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("");
  const [locationFilter, setLocationFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [toolbarError, setToolbarError] = useState("");

  const locationsQ = useWorkLocations(canView);
  const departmentsQ = useDepartments(vendorId, canView);
  const designationsQ = useDesignations(canView);
  const statusMutation = useSetOrgStatus();
  const workLocations = useMemo(() => locationsQ.data ?? [], [locationsQ.data]);
  const departments = useMemo(() => departmentsQ.data ?? [], [departmentsQ.data]);
  const designations = useMemo(() => designationsQ.data ?? [], [designationsQ.data]);

  const designationCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of designations) if (d.department?._id) counts.set(d.department._id, (counts.get(d.department._id) ?? 0) + 1);
    return counts;
  }, [designations]);

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(searchInput), 250);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const switchTab = (next: OrgTab) => {
    setTab(next);
    setSearchInput("");
    setSearch("");
    setStatus("");
    setLocationFilter("");
    setDepartmentFilter("");
    setPage(1);
    setToolbarError("");
  };

  const rows = useMemo(() => {
    if (tab === "work-locations") return filterWorkLocations(workLocations, search, status);
    if (tab === "departments") return filterDepartments(departments, search, status, locationFilter);
    return filterDesignations(designations, search, status, departmentFilter, locationFilter);
  }, [tab, workLocations, departments, designations, search, status, locationFilter, departmentFilter]);

  const query = tab === "work-locations" ? locationsQ : tab === "departments" ? departmentsQ : designationsQ;
  const copy = ORG_TAB_COPY[tab];
  const total = rows.length;
  const pages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const pageSafe = Math.min(page, pages);
  const pageRows = rows.slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE);
  const summary = `Showing ${total ? (pageSafe - 1) * PAGE_SIZE + 1 : 0}–${Math.min(pageSafe * PAGE_SIZE, total)} of ${total} ${copy.plural}`;
  const loadError = query.error instanceof ApiError || query.error instanceof Error ? query.error.message : "Could not load data.";
  const empty = query.isLoading
    ? "Loading…"
    : query.isError
      ? loadError
      : total === 0
        ? search || status || locationFilter || departmentFilter
          ? `No ${copy.plural} match these filters.`
          : `No ${copy.plural} yet.`
        : null;

  const filterChange = (fn: () => void) => {
    fn();
    setPage(1);
  };

  const handleExport = async () => {
    setToolbarError("");
    try {
      const data = {
        workLocations: tab === "work-locations" ? (rows as WorkLocation[]) : [],
        departments: tab === "departments" ? (rows as Department[]) : [],
        designations: tab === "designations" ? (rows as Designation[]) : designations,
      };
      const ws = XLSX.utils.aoa_to_sheet(exportRows(tab, data));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, copy.label);
      const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
      await saveDownload(new Blob([out]), `${copy.label.replace(/ /g, "_")}s_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err) {
      setToolbarError(err instanceof Error ? err.message : "Could not export.");
    }
  };

  const confirmStatus = async () => {
    if (dialog?.kind !== "status") return;
    try {
      await statusMutation.mutateAsync({ entity: dialog.entity, id: dialog.id, isActive: dialog.isActive });
      showSuccessToast(`${dialog.name} is now ${dialog.isActive ? "active" : "inactive"}.`);
      setDialog(null);
    } catch (err) {
      setToolbarError(err instanceof Error ? err.message : "Could not change the status.");
      setDialog(null);
    }
  };

  const statusCell = (entity: OrgEntity, row: { _id: string; name: string; isActive?: boolean }) => (
    <StatusButton
      active={isActive(row)}
      label={row.name}
      disabled={!canManage}
      onPick={(next) => setDialog({ kind: "status", entity, id: row._id, name: row.name, isActive: next })}
    />
  );

  const editCell = (onEdit: () => void, name: string) => (
    <td className={cn(td, "text-center")}>
      {canManage ? (
        <button
          type="button"
          aria-label={`Edit ${name}`}
          onClick={onEdit}
          className="inline-flex cursor-pointer items-center justify-center rounded-wz-md border-0 bg-transparent p-1.5 text-wz-heading hover:bg-wz-neutral-50"
        >
          <SquarePen size={14} aria-hidden />
        </button>
      ) : null}
    </td>
  );

  if (!canView) {
    return (
      <div className="rounded-wz-xl border border-wz-border bg-white px-6 py-12 text-center text-sm text-wz-text-secondary">
        You do not have permission to view the organization.
      </div>
    );
  }

  const activeLocations = workLocations;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <div className="min-w-0 overflow-x-auto">
        <TabSwitcher
          aria-label="Organization"
          value={tab}
          onChange={switchTab}
          className="w-max flex-nowrap [&>*]:shrink-0"
          items={[
            { value: "work-locations", label: "Work Location", count: workLocations.length },
            { value: "departments", label: "Department", count: departments.length },
            { value: "designations", label: "Designation", count: designations.length },
          ]}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 max-md:w-full">
          <label className="relative w-[240px] max-w-full max-md:flex-1">
            <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-wz-text-muted" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
              }}
              placeholder={copy.search}
              aria-label={`Search ${copy.plural}`}
              className="box-border h-10 w-full rounded-wz-md border border-wz-border bg-white py-0 pr-3 pl-9 text-[13px] text-wz-heading outline-none placeholder:text-wz-text-muted focus:border-wz-primary"
            />
          </label>
          {tab === "designations" ? (
            <FilterSelect aria-label="Department" value={departmentFilter} onChange={(e) => filterChange(() => setDepartmentFilter(e.target.value))}>
              <option value="">Departments</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </FilterSelect>
          ) : null}
          {tab === "departments" ? (
            <FilterSelect aria-label="Work location" value={locationFilter} onChange={(e) => filterChange(() => setLocationFilter(e.target.value))}>
              <option value="">Work Location</option>
              {activeLocations.map((l) => (
                <option key={l._id} value={l._id}>
                  {l.name}
                </option>
              ))}
            </FilterSelect>
          ) : null}
          <FilterSelect aria-label="Status" value={status} onChange={(e) => filterChange(() => setStatus(e.target.value as StatusFilter))}>
            <option value="">Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </FilterSelect>
          {tab === "designations" ? (
            <FilterSelect aria-label="Work location" value={locationFilter} onChange={(e) => filterChange(() => setLocationFilter(e.target.value))}>
              <option value="">Work Location</option>
              {activeLocations.map((l) => (
                <option key={l._id} value={l._id}>
                  {l.name}
                </option>
              ))}
            </FilterSelect>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          {canManage ? (
            <Button variant="secondary" size="toolbar" type="button" onClick={() => setDialog({ kind: "bulk" })}>
              <Upload className="size-4" aria-hidden />
              Bulk Upload
            </Button>
          ) : null}
          <Button variant="secondary" size="toolbar" type="button" onClick={() => void handleExport()} disabled={!total}>
            <Download className="size-4" aria-hidden />
            Export Data
          </Button>
          {canManage ? (
            <Button size="toolbar" type="button" onClick={() => setDialog({ kind: tab, row: null } as Dialog)}>
              <Plus className="size-4" aria-hidden />
              {copy.add}
            </Button>
          ) : null}
        </div>
      </div>

      {toolbarError ? (
        <div role="alert" className="rounded-wz-md border border-wz-error/35 bg-wz-error/8 px-3.5 py-2.5 text-xs text-wz-error">
          {toolbarError}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-wz-xl border border-wz-border bg-white">
        {tab === "work-locations" ? (
          <Table
            empty={empty}
            head={[["Work Location"], ["Departments Linked"], ["Description", false], ["Geofence Radius (meters)"], ["Geofence Landmark"], ["Mark Attendance Outside", false], ["Status"], ["Actions"]]}
          >
            {(pageRows as WorkLocation[]).map((r) => (
              <tr key={r._id}>
                <td className={td}>{r.name}</td>
                <td className={td}>{r.departmentCount ?? 0}</td>
                <td className={cn(td, desktopOnly, "max-w-[160px] truncate")} title={r.description}>{dash(r.description)}</td>
                <td className={td}>{r.geofenceRadiusMeters}</td>
                <td className={cn(td, "max-w-[160px] truncate")} title={r.landmark}>{dash(r.landmark)}</td>
                <td className={cn(td, desktopOnly)}>{r.allowOutsideGeofence ? "Yes" : "No"}</td>
                <td className={td}>{statusCell("work-locations", r)}</td>
                {editCell(() => setDialog({ kind: "work-locations", row: r }), r.name)}
              </tr>
            ))}
          </Table>
        ) : tab === "departments" ? (
          <Table
            empty={empty}
            head={[["Department"], ["Designations Linked"], ["Description", false], ["Default Shift", false], ["Work Location"], ["Department Head / Manager", false], ["Status"], ["Actions"]]}
          >
            {(pageRows as Department[]).map((r) => (
              <tr key={r._id}>
                <td className={td}>{r.name}</td>
                <td className={td}>{designationCounts.get(r._id) ?? 0}</td>
                <td className={cn(td, desktopOnly, "max-w-[160px] truncate")} title={r.description}>{dash(r.description)}</td>
                <td className={cn(td, desktopOnly)}>{dash(refName(r.shift, "shiftName"))}</td>
                <td className={td}>{dash(refName(r.workLocation))}</td>
                <td className={cn(td, desktopOnly)}>
                  {refName(r.departmentHead) ? (
                    <>
                      <span className="block">{refName(r.departmentHead)}</span>
                      <span className="block text-[10px] text-wz-text-muted">{refName(r.departmentHead, "employeeCode")}</span>
                    </>
                  ) : (
                    "-"
                  )}
                </td>
                <td className={td}>{statusCell("departments", r)}</td>
                {editCell(() => setDialog({ kind: "departments", row: r }), r.name)}
              </tr>
            ))}
          </Table>
        ) : (
          <Table
            empty={empty}
            head={[["Designations"], ["Department"], ["Description", false], ["No. of Assigned Employees"], ["Default Shift", false], ["Work Location", false], ["Status"], ["Actions"]]}
          >
            {(pageRows as Designation[]).map((r) => (
              <tr key={r._id}>
                <td className={td}>{r.name}</td>
                <td className={td}>{dash(r.department?.name)}</td>
                <td className={cn(td, desktopOnly, "max-w-[160px] truncate")} title={r.description}>{dash(r.description)}</td>
                <td className={td}>{r.employeeCount ?? 0}</td>
                <td className={cn(td, desktopOnly)}>{dash(r.department?.shift?.shiftName)}</td>
                <td className={cn(td, desktopOnly)}>{dash(r.department?.workLocation?.name)}</td>
                <td className={td}>{statusCell("designations", r)}</td>
                {editCell(() => setDialog({ kind: "designations", row: r }), r.name)}
              </tr>
            ))}
          </Table>
        )}
        {total > 0 && !query.isLoading ? (
          <>
            <div className="max-md:hidden">
              <Pagination page={pageSafe} pages={pages} onPageChange={setPage} summary={summary} />
            </div>
            <div className="md:hidden">
              <Pagination page={pageSafe} pages={pages} onPageChange={setPage} summary={summary} variant="compact" />
            </div>
          </>
        ) : null}
      </div>

      {dialog?.kind === "work-locations" ? <WorkLocationModal key={dialog.row?._id ?? "new"} row={dialog.row} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "departments" ? (
        <DepartmentModal key={dialog.row?._id ?? "new"} row={dialog.row} vendorId={vendorId} workLocations={workLocations} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === "designations" ? (
        <DesignationModal key={dialog.row?._id ?? "new"} row={dialog.row} departments={departments} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === "bulk" ? (
        <OrgBulkUploadModal
          tab={tab}
          vendorId={vendorId}
          workLocations={workLocations}
          departments={departments}
          onClose={() => setDialog(null)}
          onDone={() => {
            void locationsQ.refetch();
            void departmentsQ.refetch();
            void designationsQ.refetch();
          }}
        />
      ) : null}
      <ConfirmDialog
        open={dialog?.kind === "status"}
        title={dialog?.kind === "status" && !dialog.isActive ? "Mark as Inactive?" : "Mark as Active?"}
        message={
          dialog?.kind === "status"
            ? dialog.isActive
              ? `${dialog.name} will be available to select again.`
              : `${dialog.name} will no longer be offered when adding or editing records. Existing links stay as they are.`
            : ""
        }
        tone={dialog?.kind === "status" && !dialog.isActive ? "destructive" : "success"}
        confirmLabel="Confirm"
        loading={statusMutation.isPending}
        onConfirm={() => void confirmStatus()}
        onClose={() => !statusMutation.isPending && setDialog(null)}
      />
    </div>
  );
}
