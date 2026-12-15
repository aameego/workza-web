import { useEffect, useState, type ReactNode } from "react";
import { Check, ChevronRight, Download, Eye, Mail, Plus, RotateCcw, Search, Send, Upload, X } from "lucide-react";
import { Badge, Button, FilterSelect, MonthSelect, Pagination, TabSwitcher, cn } from "../../design-system";
import { useDepartments } from "../../hooks/useDepartments";
import { useMyPayslips, usePayrolls } from "../../hooks/usePayroll";
import { readSessionUser } from "../../layouts/sessionUser";
import { ApiError } from "../../lib/apiClient";
import { fileNameFromContentDisposition, saveDownload } from "../../lib/saveDownload";
import {
  PAGE_SIZE,
  downloadPayslip,
  exportWageSheet,
  type PayrollFilters,
  type PayrollRecord,
  type PayrollRow,
  type PayrollTab,
} from "../../services/payrollService";
import LeaveMetrics from "../leave/LeaveMetrics";
import PayrollAssistant from "./PayrollAssistant";
import {
  BulkAssignStructureModal,
  CalculatePayrollModal,
  MarkMonthAttendanceModal,
  PayrollActionDialog,
  type PayrollAction,
  type YearMonth,
} from "./PayrollModals";
import {
  STATUS_BADGE,
  grossOf,
  isException,
  isPayrollAdmin,
  money,
  myPayslipRows,
  payrollMetrics,
  periodOf,
  presentDays,
  rowActions,
  rowStatus,
  shortDate,
  tabItems,
  type RowAction,
} from "./payrollViewModel";
import SalaryBreakdownDrawer from "./SalaryBreakdownDrawer";

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

const thisMonth = (): YearMonth => {
  const d = new Date();
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
};

const shift = ({ year, month }: YearMonth, delta: number): YearMonth => {
  const i = year * 12 + (month - 1) + delta;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
};

async function savePayslip(r: PayrollRecord) {
  const { blob, headers } = await downloadPayslip(r._id);
  await saveDownload(blob, fileNameFromContentDisposition(headers.get("content-disposition"), `Payslip_${r.employeeCode}_${r.month}_${r.year}.pdf`));
}

const Muted = ({ children }: { children: ReactNode }) => <span className="mt-0.5 block text-[10px] text-wz-text-muted">{children}</span>;

const iconBtn = "inline-flex cursor-pointer items-center justify-center rounded-wz-md border-0 bg-transparent p-1.5 hover:bg-wz-neutral-50 disabled:cursor-wait disabled:opacity-50";

const ACTION_ICON: Record<RowAction, [typeof Eye, string, string]> = {
  view: [Eye, "View salary breakdown", "text-wz-heading"],
  download: [Download, "Download payslip", "text-wz-heading"],
  release: [Send, "Release payslip", "text-wz-heading"],
  approve: [Check, "Approve", "text-[#12b76a]"],
  delete: [X, "Delete payroll record", "text-[#d92d20]"],
  email: [Mail, "Email payslip", "text-wz-heading"],
  reopen: [RotateCcw, "Reopen payroll", "text-wz-heading"],
};

const th = "border-b border-[#e9ecef] bg-[#f8f9fa] px-2 py-3 align-middle font-semibold first:pl-4 last:pr-4";
const tr = "border-b border-[#e9ecef] last:border-b-0 [&>td]:px-2 [&>td]:py-3.5 [&>td]:align-middle [&>td:first-child]:pl-4 [&>td:last-child]:pr-4";
/** Figma mobile (525:217076) keeps Employee, Reason, Month, Net, Status, Actions. */
const wide = "max-md:hidden";

type Dialog =
  | { kind: "calc" | "mark" | "assign" }
  | { kind: "view"; id: string }
  | { kind: "action"; action: PayrollAction; row: PayrollRecord }
  | null;

/**
 * Figma Admin - Payroll (web 525:214809, mobile 525:217076): month picker, filter
 * toolbar, KPI cards, status tabs, records table and row actions.
 */
function PayrollRecords({ ym, onMonth, selfEmployeeId, vendorId }: { ym: YearMonth; onMonth: (ym: YearMonth) => void; selfEmployeeId?: string; vendorId?: string }) {
  const [searchText, setSearchText] = useState("");
  const [filters, setFilters] = useState<PayrollFilters>({});
  const [tab, setTab] = useState<PayrollTab>("all");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");
  const [exporting, setExporting] = useState(false);
  const departments = useDepartments(vendorId);
  const query = usePayrolls(periodOf(ym.year, ym.month), tab, filters, page);

  // Search after typing pauses.
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.search === (searchText.trim() || undefined) ? f : { ...f, search: searchText.trim() || undefined }));
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchText]);

  const setFilter = (k: "departmentId" | "location") => (v: string) => {
    setFilters((f) => ({ ...f, [k]: v || undefined }));
    setPage(1);
  };

  const data = query.data;
  const rows = data?.data || [];
  const total = data?.total ?? 0;
  const pages = data?.pagination?.pages || Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const empty = query.isLoading ? "Loading payroll…" : query.isError ? errorText(query.error, "Could not load payroll.") : "No payroll records for this month.";

  const download = async (r: PayrollRecord) => {
    setNotice("");
    setBusyId(r._id);
    try {
      await savePayslip(r);
    } catch (err) {
      setNotice(errorText(err, "Could not download the payslip."));
    } finally {
      setBusyId("");
    }
  };

  const exportData = async () => {
    setNotice("");
    setExporting(true);
    try {
      const { blob, headers } = await exportWageSheet({ month: ym.month, year: ym.year, ...(filters.departmentId ? { departmentId: filters.departmentId } : {}) });
      await saveDownload(blob, fileNameFromContentDisposition(headers.get("content-disposition"), `Wage_Sheet_${periodOf(ym.year, ym.month).month}_${ym.year}.xlsx`));
    } catch (err) {
      setNotice(errorText(err, "Could not export payroll data."));
    } finally {
      setExporting(false);
    }
  };

  const act = (r: PayrollRecord, a: RowAction) => {
    if (a === "view") return setDialog({ kind: "view", id: r._id });
    if (a === "download") return void download(r);
    setDialog({ kind: "action", action: a, row: r });
  };

  const headers: [string, string?][] = [
    ["Employee"],
    ["Fail/ Skip Reason"],
    ["Payroll Month"],
    ["Present Days", wide],
    ["Gross", wide],
    ["Deductions", wide],
    ["Net Amount"],
    ["Status", "w-[96px]"],
    ["Actions", "w-[112px] text-center"],
  ];

  const cell = (r: PayrollRow, v: (rec: PayrollRecord) => ReactNode) => (isException(r) ? "-" : v(r));

  return (
    <div className="flex flex-col gap-6 max-md:gap-4">
      {/* Data/Filter Toolbar */}
      <div className="flex items-center justify-between gap-4 max-lg:flex-col max-lg:items-stretch max-md:gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-4 max-md:gap-3">
          <label className="relative block h-10 w-[230px] max-w-full shrink-0 max-md:flex-1">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6c757d]" aria-hidden />
            <input
              type="search"
              className="box-border h-10 w-full rounded-lg border border-[#dee2e6] bg-white py-0 pr-3 pl-9 text-[13px] text-[#0a1f4a] outline-none placeholder:text-[#6c757d] focus:border-[#1f5da3]"
              placeholder="Search by name or code..."
              value={searchText}
              maxLength={100}
              onChange={(e) => setSearchText(e.target.value)}
              aria-label="Search payroll records"
            />
          </label>
          <FilterSelect aria-label="Department" value={filters.departmentId || ""} onChange={(e) => setFilter("departmentId")(e.target.value)}>
            <option value="">Departments</option>
            {(departments.data || []).map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect aria-label="Work location" value={filters.location || ""} onChange={(e) => setFilter("location")(e.target.value)}>
            <option value="">Work Location</option>
            {(data?.locations || []).map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </FilterSelect>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-4 max-md:justify-start max-md:gap-3">
          <Button variant="secondary" size="toolbar" className="shrink-0 gap-2" onClick={() => setDialog({ kind: "assign" })}>
            <Upload size={16} aria-hidden />
            Bulk Assign Salary Structure
          </Button>
          <Button variant="secondary" size="toolbar" className="shrink-0 gap-2" disabled={exporting} onClick={() => void exportData()}>
            <Download size={16} aria-hidden />
            {exporting ? "Exporting…" : "Export Data"}
          </Button>
          <Button size="toolbar" className="shrink-0 gap-2" onClick={() => setDialog({ kind: "calc" })}>
            <Plus size={16} aria-hidden />
            Calculate Payroll
          </Button>
        </div>
      </div>

      <LeaveMetrics metrics={payrollMetrics(data?.summary)} />

      <div className="flex items-end justify-between gap-4 max-md:flex-col max-md:items-stretch">
        <div className="min-w-0 overflow-x-auto">
          <TabSwitcher
            aria-label="Payroll status"
            className="w-max flex-nowrap [&>*]:shrink-0"
            items={tabItems(data?.summary?.tabs)}
            value={tab}
            onChange={(t) => {
              setTab(t);
              setPage(1);
            }}
          />
        </div>
        <Button size="toolbar" className="shrink-0 gap-2 max-md:self-start" onClick={() => setDialog({ kind: "mark" })}>
          <Plus size={16} aria-hidden />
          Mark Month Attendance
        </Button>
      </div>

      {notice ? (
        <p role="alert" className="m-0 -mb-2 text-xs text-wz-error">
          {notice}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-wz-xl border border-wz-border bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] table-fixed border-collapse text-left text-xs leading-[normal] text-wz-heading max-md:min-w-[640px]">
            <thead>
              <tr>
                {headers.map(([h, cls]) => (
                  <th key={h} className={cn(th, cls)}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={headers.length} className={cn("px-4 py-10 text-center", query.isError ? "text-wz-error" : "text-wz-text-muted")}>
                    {empty}
                  </td>
                </tr>
              ) : (
                rows.map((r) => {
                  const status = rowStatus(r);
                  return (
                    <tr key={r._id} className={tr}>
                      <td className="break-words">
                        {r.employeeName}
                        <Muted>{r.employeeCode}</Muted>
                      </td>
                      <td className="break-words">{isException(r) ? r.reason || "-" : "-"}</td>
                      <td>
                        {r.month} {r.year}
                      </td>
                      <td className={wide}>{cell(r, presentDays)}</td>
                      <td className={wide}>{cell(r, (x) => money(grossOf(x)))}</td>
                      <td className={wide}>{cell(r, (x) => money(x.totalDeduction))}</td>
                      <td>{cell(r, (x) => money(x.netSalary))}</td>
                      <td>
                        <Badge status={STATUS_BADGE[status]}>{status}</Badge>
                      </td>
                      <td>
                        <div className="flex items-center justify-center gap-1">
                          {isException(r)
                            ? null
                            : rowActions(r).map((a) => {
                                const [Icon, label, tone] = ACTION_ICON[a];
                                return (
                                  <button
                                    key={a}
                                    type="button"
                                    className={cn(iconBtn, tone)}
                                    aria-label={`${label}: ${r.employeeName}`}
                                    title={label}
                                    disabled={a === "download" && busyId === r._id}
                                    onClick={() => act(r, a)}
                                  >
                                    <Icon size={12} />
                                  </button>
                                );
                              })}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {total > 0 ? (
          <Pagination
            variant="simple"
            page={page}
            pages={pages}
            onPageChange={setPage}
            summary={`Showing ${from}–${Math.min(page * PAGE_SIZE, total)} of ${total} entries`}
          />
        ) : null}
      </div>

      {dialog?.kind === "calc" ? (
        <CalculatePayrollModal
          period={ym}
          selfEmployeeId={selfEmployeeId}
          onClose={() => setDialog(null)}
          onDone={(done) => {
            onMonth(done);
            setPage(1);
          }}
        />
      ) : null}
      {dialog?.kind === "mark" ? <MarkMonthAttendanceModal period={ym} selfEmployeeId={selfEmployeeId} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "assign" ? <BulkAssignStructureModal onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "view" ? <SalaryBreakdownDrawer id={dialog.id} admin onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "action" ? <PayrollActionDialog key={`${dialog.action}:${dialog.row._id}`} row={dialog.row} action={dialog.action} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}

/** Figma Employee - My Payslips (web 525:214834, mobile 525:217032): released payslips only. */
function MyPayslips() {
  const query = useMyPayslips();
  const [search, setSearch] = useState("");
  const [year, setYear] = useState("");
  const [page, setPage] = useState(1);
  const [viewId, setViewId] = useState("");
  const [busyId, setBusyId] = useState("");
  const [notice, setNotice] = useState("");

  const all = query.data?.data || [];
  const rows = myPayslipRows(all, year, search);
  const years = [...new Set(myPayslipRows(all, "", "").map((r) => String(r.year)))];
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const empty = query.isLoading
    ? "Loading payslips…"
    : query.isError
      ? errorText(query.error, "Could not load payslips.")
      : query.data?.notLinked
        ? query.data.message || "Your login isn't linked to an employee profile yet."
        : "No payslips released yet.";

  const download = async (r: PayrollRecord) => {
    setNotice("");
    setBusyId(r._id);
    try {
      await savePayslip(r);
    } catch (err) {
      setNotice(errorText(err, "Could not download the payslip."));
    } finally {
      setBusyId("");
    }
  };

  return (
    <div className="flex flex-col gap-6 max-md:gap-4">
      <div className="flex flex-wrap items-center gap-4 max-md:gap-3">
        <label className="relative block h-10 w-[180px] max-w-full shrink-0 max-md:flex-1">
          <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6c757d]" aria-hidden />
          <input
            type="search"
            className="box-border h-10 w-full rounded-lg border border-[#dee2e6] bg-white py-0 pr-3 pl-9 text-[13px] text-[#0a1f4a] outline-none placeholder:text-[#6c757d] focus:border-[#1f5da3]"
            placeholder="Search by payslips..."
            value={search}
            maxLength={50}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            aria-label="Search payslips"
          />
        </label>
        <FilterSelect
          aria-label="Select year"
          value={year}
          onChange={(e) => {
            setYear(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Select Year</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </FilterSelect>
      </div>

      {notice ? (
        <p role="alert" className="m-0 -mb-2 text-xs text-wz-error">
          {notice}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-wz-xl border border-wz-border bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] table-fixed border-collapse text-left text-xs leading-[normal] text-wz-heading max-md:min-w-[520px]">
            <thead>
              <tr>
                {(
                  [
                    ["Payslip Received Date"],
                    ["Payroll Month"],
                    ["Present Days", wide],
                    ["Gross", wide],
                    ["Deductions", wide],
                    ["Net Amount"],
                    ["Actions", "w-[80px] text-center"],
                  ] as [string, string?][]
                ).map(([h, cls]) => (
                  <th key={h} className={cn(th, cls)}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.length === 0 ? (
                <tr>
                  <td colSpan={7} className={cn("px-4 py-10 text-center", query.isError ? "text-wz-error" : "text-wz-text-muted")}>
                    {all.length && !rows.length ? "No payslips match your filters." : empty}
                  </td>
                </tr>
              ) : (
                shown.map((r) => (
                  <tr key={r._id} className={tr}>
                    <td>{shortDate(r.reviewedAt || r.updatedAt)}</td>
                    <td>
                      {r.month} {r.year}
                    </td>
                    <td className={wide}>{presentDays(r)}</td>
                    <td className={wide}>{money(grossOf(r))}</td>
                    <td className={wide}>{money(r.totalDeduction)}</td>
                    <td>{money(r.netSalary)}</td>
                    <td>
                      <div className="flex items-center justify-center gap-1">
                        <button type="button" className={cn(iconBtn, "text-wz-heading")} aria-label={`View payslip ${r.month} ${r.year}`} title="View" onClick={() => setViewId(r._id)}>
                          <Eye size={12} />
                        </button>
                        <button
                          type="button"
                          className={cn(iconBtn, "text-wz-heading")}
                          aria-label={`Download payslip ${r.month} ${r.year}`}
                          title="Download"
                          disabled={busyId === r._id}
                          onClick={() => void download(r)}
                        >
                          <Download size={12} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {total > 0 ? (
          <Pagination variant="simple" page={page} pages={pages} onPageChange={setPage} summary={`Showing ${from}–${Math.min(page * PAGE_SIZE, total)} of ${total} entries`} />
        ) : null}
      </div>
      {viewId ? <SalaryBreakdownDrawer id={viewId} admin={false} onClose={() => setViewId("")} /> : null}
    </div>
  );
}

export default function PayrollPage() {
  const user = readSessionUser();
  const [view, setView] = useState<"records" | "ai">("records");
  const [ym, setYm] = useState<YearMonth>(thisMonth);
  const [showChats, setShowChats] = useState(false);

  if (!isPayrollAdmin(user)) return <MyPayslips />;

  return (
    <div className="flex flex-col gap-6 max-md:gap-4">
      <div className="flex items-end justify-between gap-4 max-md:flex-col max-md:items-start">
        <TabSwitcher
          aria-label="Payroll views"
          items={[
            { value: "records", label: "Payroll Records" },
            { value: "ai", label: "Ai Assistant" },
          ]}
          value={view}
          onChange={setView}
        />
        <div className="flex items-center gap-2">
          {view === "records" ? <MonthSelect year={ym.year} month={ym.month} onShift={(d) => setYm((cur) => shift(cur, d))} /> : null}
          {view === "ai" ? (
            <Button variant="secondary" size="toolbar" className="gap-1 border-wz-border text-wz-text-muted" onClick={() => setShowChats(true)}>
              Check All Chats
              <ChevronRight size={14} aria-hidden />
            </Button>
          ) : null}
        </div>
      </div>
      {view === "records" ? (
        <PayrollRecords key={`${ym.year}-${ym.month}`} ym={ym} onMonth={setYm} selfEmployeeId={user?.employeeId} vendorId={user?.vendorId} />
      ) : (
        <PayrollAssistant userId={user?._id || user?.email || "me"} showChats={showChats} onCloseChats={() => setShowChats(false)} />
      )}
    </div>
  );
}
