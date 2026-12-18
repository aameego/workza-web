import { useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { CalendarDays, Check, Eye, Plus, Search, ShieldX, Undo2, X } from "lucide-react";
import { Badge, Button, FilterSelect, Pagination, cn } from "../../design-system";
import { useResignationContext, useResignations } from "../../hooks/useResignation";
import { readSessionUser } from "../../layouts/sessionUser";
import type { Resignation, ResignationFilters, ResignationScope } from "../../services/resignationService";
import {
  STATUS_FILTERS,
  TYPE_FILTERS,
  actedBy,
  approvedLwd,
  approverReason,
  clearanceStage,
  errorText,
  fullDate,
  monthChoices,
  person,
  requestedLwd,
  resignationAccess,
  shortDate,
  statusBadge,
  visibleResignationScopes,
} from "./resignationViewModel";
import { DecisionDialog, RegisterResignationModal, ResignationDetailsModal, WithdrawDialog } from "./ResignationModals";
import ExitCycleModal from "./ExitCycleModal";

const PAGE_SIZE = 10;

const TABS: [ResignationScope, string][] = [
  ["mine", "My Requests"],
  ["team", "Team Requests"],
  ["hr", "HR Sign-off"],
];

/**
 * Figma Resignation — Employee (525:215514), Manager (525:215699 / 525:215707)
 * and Admin/HR (525:214801): My Requests | Team Requests | HR Sign-off pills,
 * filter toolbar and the requests table.
 */
export default function ResignationPage() {
  const access = resignationAccess(readSessionUser());
  const allowed = visibleResignationScopes(access);
  const tabs = TABS.filter(([s]) => allowed.includes(s));
  const [searchParams, setSearchParams] = useSearchParams();
  const paramScope = searchParams.get("scope") as ResignationScope | null;
  const paramId = searchParams.get("id");
  const defaultScope: ResignationScope =
    paramScope && allowed.includes(paramScope)
      ? paramScope
      : !access.hasOwn && access.isHr
        ? "hr"
        : (tabs[0]?.[0] ?? "mine");
  const [view, setView] = useState<ResignationScope>(defaultScope);
  const scope: ResignationScope =
    paramScope && allowed.includes(paramScope)
      ? paramScope
      : allowed.includes(view)
        ? view
        : defaultScope;

  if (!tabs.length) {
    return <p className="m-0 py-10 text-center text-sm text-wz-text-muted">No employee record is linked to this account.</p>;
  }

  return (
    <div className="flex flex-col gap-6 max-md:gap-4">
      {tabs.length > 1 ? (
        <div role="tablist" aria-label="Requests" className="flex gap-2 overflow-x-auto">
          {tabs.map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={scope === v}
              onClick={() => {
                setView(v);
                if (paramScope || paramId) setSearchParams({}, { replace: true });
              }}
              className={cn(
                "cursor-pointer rounded-xl border border-[#e9ecef] px-4 py-2 text-sm leading-[normal] whitespace-nowrap",
                scope === v ? "bg-wz-primary font-semibold text-white" : "bg-transparent text-wz-text-muted hover:bg-wz-neutral-50",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {/* Keyed so switching view starts with fresh filters and page. */}
      <ResignationRequests
        key={scope}
        scope={scope}
        hasOwn={access.hasOwn}
        isHr={access.isHr}
        initialRecordId={paramId}
        onClearDeepLink={() => {
          if (paramId) {
            const next = new URLSearchParams(searchParams);
            next.delete("id");
            setSearchParams(next, { replace: true });
          }
        }}
      />
    </div>
  );
}

const Muted = ({ children }: { children: ReactNode }) => (
  <span className="mt-0.5 block text-[10px] text-wz-text-muted">{children}</span>
);

const iconBtn = "inline-flex cursor-pointer items-center justify-center rounded-wz-md border-0 bg-transparent p-1.5 hover:bg-wz-neutral-50";

type Dialog =
  | { kind: "new" }
  | { kind: "view"; id: string }
  | { kind: "exit"; id: string }
  | { kind: "approve" | "reject" | "withdraw"; row: Resignation }
  | null;

function ResignationRequests({
  scope,
  hasOwn,
  isHr,
  initialRecordId,
  onClearDeepLink,
}: {
  scope: ResignationScope;
  hasOwn: boolean;
  isHr: boolean;
  initialRecordId: string | null;
  onClearDeepLink: () => void;
}) {
  const [filters, setFilters] = useState<ResignationFilters>({});
  const [page, setPage] = useState(1);
  const [dialogState, setDialogState] = useState<Dialog>(null);

  const dialog: Dialog =
    dialogState ?? (initialRecordId ? { kind: scope === "hr" && isHr ? "exit" : "view", id: initialRecordId } : null);
  const setDialog = (next: Dialog) => {
    setDialogState(next);
    if (!next && initialRecordId) onClearDeepLink();
  };

  const query = useResignations(scope, filters, page);
  const mine = scope === "mine";
  const hr = scope === "hr";
  // The Apply button is off while the employee already has an open request or has no linked employee record.
  const context = useResignationContext(undefined, mine && hasOwn);
  const openRequest = context.data?.activeRequest;

  const setFilter = (k: keyof ResignationFilters) => (v: string) => {
    setFilters((f) => ({ ...f, [k]: v || undefined }));
    setPage(1);
  };

  const data = query.data;
  const rows = data?.rows || [];
  const total = data?.total ?? 0;
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const summary = `Showing ${from}–${Math.min(page * PAGE_SIZE, total)} of ${total} entries`;
  const filtered = Boolean(filters.type || filters.status || filters.month || filters.search);
  const empty = query.isLoading
    ? "Loading requests…"
    : query.isError
      ? errorText(query.error, "Could not load requests.")
      : filtered
        ? "No requests match these filters."
        : mine
          ? hasOwn
            ? "You have not submitted a resignation."
            : "No employee record is linked to this account."
          : hr
            ? "No requests are waiting for HR sign-off."
            : "No resignation requests from your team.";

  // Figma 525:214801 / 525:215514: equal columns, then Request Status (100) and Actions (80 + row padding).
  const headers: [string, string?][] = [
    ...(mine ? [] : ([["Employee"]] as [string][])),
    ["Submission Date"],
    ["Requested LWD"],
    ["Approved LWD"],
    ["Submission Reason"],
    [hr ? "Approver/RM Reason" : "Approver/ RM Reason"],
    ["Approved By\n(RM/HR/Admin)"],
    ["Clearance Stage"],
    ["Request Status", "w-[100px]"],
    ["Actions", "w-[96px] text-center"],
  ];

  return (
    <div className="flex flex-col gap-6 max-md:gap-4">
      {/* Data/Filter Toolbar */}
      <div className="flex items-center justify-between gap-4 max-md:flex-col max-md:items-stretch">
        <div className="flex min-w-0 flex-wrap items-center gap-4 max-md:gap-3">
          {!mine ? (
            <label className="relative block h-10 w-[290px] max-w-full shrink-0 max-md:w-full">
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6c757d]" aria-hidden />
              <input
                type="search"
                className="box-border h-10 w-full rounded-lg border border-[#dee2e6] bg-white py-0 pr-3 pl-9 text-[13px] text-[#0a1f4a] outline-none placeholder:text-[#6c757d] focus:border-[#1f5da3]"
                placeholder="Search by employees name or code..."
                value={filters.search || ""}
                maxLength={100}
                onChange={(e) => setFilter("search")(e.target.value)}
                aria-label="Search requests"
              />
            </label>
          ) : null}
          <FilterSelect aria-label="Request type" value={filters.type || ""} onChange={(e) => setFilter("type")(e.target.value)}>
            <option value="">Request Type</option>
            {TYPE_FILTERS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect aria-label="Request status" value={filters.status || ""} onChange={(e) => setFilter("status")(e.target.value)}>
            <option value="">Request Status</option>
            {STATUS_FILTERS.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect
            aria-label="Submission month"
            value={filters.month || ""}
            onChange={(e) => setFilter("month")(e.target.value)}
            icon={<CalendarDays size={12} aria-hidden className="shrink-0" />}
          >
            <option value="">Select Year/ Month</option>
            {monthChoices().map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </FilterSelect>
        </div>
        {mine || hr ? (
          <Button
            size="toolbar"
            className="shrink-0 gap-2"
            disabled={mine && (!hasOwn || context.isLoading || Boolean(openRequest))}
            title={
              mine && !hasOwn
                ? "Available only for accounts linked to an employee record."
                : mine && openRequest
                  ? "You already have an open resignation request."
                  : undefined
            }
            onClick={() => setDialog({ kind: "new" })}
          >
            <Plus size={16} aria-hidden />
            {hr ? "Add resignation request" : "Apply for resignation"}
          </Button>
        ) : null}
      </div>

      <div className="overflow-hidden rounded-wz-xl border border-wz-border bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] table-fixed border-collapse text-left text-xs leading-[normal] text-wz-heading">
            <thead>
              <tr>
                {headers.map(([h, cls]) => (
                  <th
                    key={h}
                    className={cn("border-b border-[#e9ecef] bg-[#f8f9fa] py-3 pr-3 pl-0 align-middle font-semibold whitespace-pre-line first:pl-4 last:pr-4", cls)}
                  >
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
                  const emp = person(r.employeeId);
                  const by = actedBy(r);
                  const [label, tone] = statusBadge(r);
                  const pending = r.status === "Pending";
                  return (
                    <tr key={r._id} className="border-b border-[#e9ecef] last:border-b-0 [&>td]:py-3.5 [&>td]:pr-3 [&>td]:pl-0 [&>td]:align-middle [&>td:first-child]:pl-4 [&>td:last-child]:pr-4">
                      {!mine ? (
                        <td className="break-words">
                          {emp?.name || "-"}
                          {emp?.employeeCode ? <Muted>{emp.employeeCode}</Muted> : null}
                        </td>
                      ) : null}
                      <td>{(hr ? fullDate : shortDate)(r.submissionDate || r.createdAt)}</td>
                      <td>{fullDate(requestedLwd(r))}</td>
                      <td>{fullDate(approvedLwd(r))}</td>
                      <td className="break-words">
                        <span className="line-clamp-3">{r.reasonForLeaving || "-"}</span>
                      </td>
                      <td className="break-words">
                        <span className="line-clamp-3">{approverReason(r)}</span>
                      </td>
                      <td className="break-words">
                        {by.name}
                        <Muted>{by.at}</Muted>
                      </td>
                      <td>{clearanceStage(r)}</td>
                      <td>
                        <Badge status={tone}>{label}</Badge>
                        {r.correctionNote && r.status === "Pending" ? <Muted>Corrections requested</Muted> : null}
                      </td>
                      <td>
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            className={cn(iconBtn, "text-wz-heading")}
                            aria-label={hr ? "Open exit cycle" : "View details"}
                            onClick={() => setDialog(hr ? { kind: "exit", id: r._id } : { kind: "view", id: r._id })}
                          >
                            <Eye size={12} />
                          </button>
                          {mine && pending ? (
                            <button type="button" className={cn(iconBtn, "text-[#d92d20]")} aria-label="Withdraw" title="Withdraw" onClick={() => setDialog({ kind: "withdraw", row: r })}>
                              <Undo2 size={12} />
                            </button>
                          ) : null}
                          {scope === "team" && pending ? (
                            <>
                              <button type="button" className={cn(iconBtn, "text-[#12b76a]")} aria-label="Approve" onClick={() => setDialog({ kind: "approve", row: r })}>
                                <Check size={12} />
                              </button>
                              <button type="button" className={cn(iconBtn, "text-[#d92d20]")} aria-label="Reject" onClick={() => setDialog({ kind: "reject", row: r })}>
                                <X size={12} />
                              </button>
                            </>
                          ) : null}
                          {hr && r.status === "Verified" ? (
                            <button type="button" className={cn(iconBtn, "text-[#d92d20]")} aria-label="Reject" title="Reject" onClick={() => setDialog({ kind: "reject", row: r })}>
                              <ShieldX size={12} />
                            </button>
                          ) : null}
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
          <>
            <div className="max-md:hidden">
              <Pagination variant="simple" page={page} pages={data?.pages ?? 1} onPageChange={setPage} summary={summary} />
            </div>
            <div className="md:hidden">
              <Pagination variant="compact" page={page} pages={data?.pages ?? 1} onPageChange={setPage} summary={summary} />
            </div>
          </>
        ) : null}
      </div>

      {dialog?.kind === "new" ? (
        <RegisterResignationModal
          onBehalf={hr}
          onClose={() => setDialog(null)}
          onCreated={(id) => setDialog(hr && id ? { kind: "exit", id } : null)}
        />
      ) : null}
      {dialog?.kind === "view" ? <ResignationDetailsModal id={dialog.id} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "exit" ? <ExitCycleModal id={dialog.id} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "approve" || dialog?.kind === "reject" ? (
        <DecisionDialog row={dialog.row} decision={dialog.kind} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === "withdraw" ? <WithdrawDialog row={dialog.row} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}
