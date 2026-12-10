import { useRef, useState, type ReactNode } from "react";
import { CalendarDays, Check, Eye, MoreVertical, Plus, X } from "lucide-react";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuItem,
  FilterSelect,
  Pagination,
  cn,
} from "../../design-system";
import { useLoanRequests, useLoanStatistics, useMyLoanRequestsAll } from "../../hooks/useAdvanceLoan";
import { readSessionUser } from "../../layouts/sessionUser";
import type { LoanFilters, LoanRequest, LoanScope } from "../../services/advanceLoanService";
import LeaveMetrics from "../leave/LeaveMetrics";
import {
  PRIORITY_LABEL,
  STATUS_BADGE,
  STATUS_LABEL,
  TYPE_LABEL,
  approverReason,
  decidedBy,
  employeeOf,
  money,
  loanAccess,
  myMetrics,
  repaymentLabel,
  shortDate,
  teamMetrics,
  type MetricCard,
} from "./advanceLoanViewModel";
import { LoanDecisionDialog, LoanDetailsModal, LoanRequestModal, RecordPaymentModal, SkipMonthDialog } from "./AdvanceLoanModals";

const PAGE_SIZE = 10;

/**
 * Figma Advance Loan (Employee 466:117348, Manager 466:117361 / 466:117375,
 * Admin/HR 466:117401): My Requests | Team Requests pills, KPI cards, filter
 * toolbar, requests table with View / Approve / Reject / more actions.
 */
export default function AdvanceLoanPage() {
  const user = readSessionUser();
  const access = loanAccess(user);
  const [view, setView] = useState<LoanScope>(access.hasOwn ? "mine" : "team");
  const scope: LoanScope = !access.hasTeam ? "mine" : !access.hasOwn ? "team" : view;

  return (
    <div className="flex flex-col gap-6 max-md:gap-4">
      {access.hasTeam && access.hasOwn ? (
        <div role="tablist" aria-label="Requests" className="flex gap-2">
          {(
            [
              ["mine", "My Requests"],
              ["team", "Team Requests"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={scope === v}
              onClick={() => setView(v)}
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
      <LoanRequests key={scope} scope={scope} access={access} />
    </div>
  );
}

const Muted = ({ children }: { children: ReactNode }) => (
  <span className="mt-0.5 block text-[10px] text-wz-text-muted">{children}</span>
);

const iconBtn = "inline-flex cursor-pointer items-center justify-center rounded-wz-md border-0 bg-transparent p-1.5 hover:bg-wz-neutral-50";

type Dialog =
  | { kind: "view"; id: string }
  | { kind: "approve" | "reject" | "pay" | "skip"; row: LoanRequest }
  | { kind: "new" }
  | null;

function LoanRequests({ scope, access }: { scope: LoanScope; access: ReturnType<typeof loanAccess> }) {
  const [filters, setFilters] = useState<LoanFilters>({});
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [menu, setMenu] = useState<{ row: LoanRequest; anchor: HTMLElement } | null>(null);
  const dateRef = useRef<HTMLInputElement>(null);

  const team = scope === "team";
  const query = useLoanRequests(scope, filters, page);
  const stats = useLoanStatistics(team);
  const mine = useMyLoanRequestsAll(!team);

  const setFilter = (k: keyof LoanFilters) => (v: string) => {
    setFilters((f) => ({ ...f, [k]: v || undefined }));
    setPage(1);
  };

  const data = query.data;
  const rows = data?.requests || [];
  const total = data?.total ?? 0;
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const summary = `Showing ${from}–${Math.min(page * PAGE_SIZE, total)} of ${total} entries`;
  const empty = query.isLoading ? "Loading requests…" : query.isError ? "Could not load requests." : "No requests found.";

  const metricRows: MetricCard[][] = team ? teamMetrics(stats.data || {}) : [myMetrics(mine.data || [])];

  const decidable = (r: LoanRequest) => team && access.canApprove && r.status === "PENDING";
  const payable = (r: LoanRequest) =>
    team && access.canRepay && (r.status === "APPROVED" || r.status === "PARTIALLY_PAID") && (r.remainingAmount ?? 0) > 0;

  const headers: [string, string?][] = [
    ...(team ? ([["Employee"]] as [string][]) : []),
    ["Loan Type & Date"],
    ["Requested Amount"],
    ["Repayment"],
    ["Submission Reason"],
    ["Approver Reason"],
    ["Approved By\n(RM/HR/Admin)"],
    ["Priority"],
    ["Request Status", "w-[116px]"],
    ["Actions", "w-[96px] text-center"],
  ];

  return (
    <div className="flex flex-col gap-6 max-md:gap-4">
      {metricRows.map((cards, i) => (
        <LeaveMetrics
          key={i}
          className={cn(cards.length === 6 && "md:grid-cols-3 xl:grid-cols-6")}
          metrics={cards.map((c) => ({ key: c.label, label: c.label, value: c.value }))}
        />
      ))}

      {/* Data/Filter Toolbar */}
      <div className="flex items-center justify-between gap-4 max-md:flex-col max-md:items-stretch">
        <div className="flex min-w-0 flex-wrap items-center gap-4 max-md:gap-3">
          <FilterSelect aria-label="Loan type" value={filters.requestType || ""} onChange={(e) => setFilter("requestType")(e.target.value)}>
            <option value="">Loan Type</option>
            {Object.entries(TYPE_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect aria-label="Request status" value={filters.status || ""} onChange={(e) => setFilter("status")(e.target.value)}>
            <option value="">Request Status</option>
            {Object.entries(STATUS_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect aria-label="Priority" value={filters.priority || ""} onChange={(e) => setFilter("priority")(e.target.value)}>
            <option value="">Priority</option>
            {Object.entries(PRIORITY_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </FilterSelect>
          {/* Same face as FilterSelect; the native date picker sits invisibly on top. */}
          <label className="relative inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-wz-md border border-wz-border bg-white px-3 text-[13px] text-wz-text-muted hover:border-wz-neutral-400 has-[input:focus-visible]:border-wz-primary">
            <span className="leading-[normal] whitespace-nowrap">{filters.date ? shortDate(`${filters.date}T00:00:00+05:30`, true) : "Select Date"}</span>
            {filters.date ? (
              <button
                type="button"
                aria-label="Clear date"
                className="relative z-10 inline-flex cursor-pointer border-0 bg-transparent p-0 text-wz-text-muted"
                onClick={(e) => {
                  e.preventDefault();
                  setFilter("date")("");
                }}
              >
                <X size={12} />
              </button>
            ) : (
              <CalendarDays size={12} aria-hidden />
            )}
            <input
              ref={dateRef}
              type="date"
              aria-label="Select date"
              value={filters.date || ""}
              onChange={(e) => setFilter("date")(e.target.value)}
              onClick={() => dateRef.current?.showPicker?.()}
              className="absolute inset-0 size-full cursor-pointer opacity-0"
            />
          </label>
        </div>
        {!team ? (
          <Button size="toolbar" className="shrink-0 gap-2" onClick={() => setDialog({ kind: "new" })}>
            <Plus size={16} aria-hidden />
            New Request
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
                    className={cn("border-b border-[#e9ecef] bg-[#f8f9fa] px-2 py-3 align-middle font-semibold whitespace-pre-line first:pl-4 last:pr-4", cls)}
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
                  const emp = employeeOf(r);
                  const by = decidedBy(r);
                  return (
                    <tr key={r._id} className="border-b border-[#e9ecef] last:border-b-0 [&>td]:px-2 [&>td]:py-3.5 [&>td]:align-middle [&>td:first-child]:pl-4 [&>td:last-child]:pr-4">
                      {team ? (
                        <td className="break-words">
                          {emp.name}
                          {emp.code ? <Muted>{emp.code}</Muted> : null}
                        </td>
                      ) : null}
                      <td>
                        {TYPE_LABEL[r.requestType]}
                        <Muted>{shortDate(r.createdAt)}</Muted>
                      </td>
                      <td>{money(r.amount)}</td>
                      <td>{repaymentLabel(r)}</td>
                      <td className="break-words">{r.reason || "-"}</td>
                      <td className="break-words">{approverReason(r)}</td>
                      <td>
                        {by.name}
                        <Muted>{by.at}</Muted>
                      </td>
                      <td>{r.priority ? PRIORITY_LABEL[r.priority] : "-"}</td>
                      <td>
                        <Badge status={STATUS_BADGE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
                      </td>
                      <td>
                        <div className="flex items-center justify-center gap-1">
                          <button type="button" className={cn(iconBtn, "text-wz-heading")} aria-label="View details" onClick={() => setDialog({ kind: "view", id: r._id })}>
                            <Eye size={12} />
                          </button>
                          {decidable(r) ? (
                            <>
                              <button type="button" className={cn(iconBtn, "text-[#12b76a]")} aria-label="Approve" onClick={() => setDialog({ kind: "approve", row: r })}>
                                <Check size={12} />
                              </button>
                              <button type="button" className={cn(iconBtn, "text-[#d92d20]")} aria-label="Reject" onClick={() => setDialog({ kind: "reject", row: r })}>
                                <X size={12} />
                              </button>
                            </>
                          ) : null}
                          {payable(r) ? (
                            <button
                              type="button"
                              className={cn(iconBtn, "text-wz-heading")}
                              aria-label="More actions"
                              aria-haspopup="menu"
                              onClick={(e) => setMenu({ row: r, anchor: e.currentTarget })}
                            >
                              <MoreVertical size={12} />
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
          <Pagination variant="simple" page={page} pages={data?.pages ?? 1} onPageChange={setPage} summary={summary} />
        ) : null}
      </div>

      {/* Figma row menu (466:117521): Record Payment, Skip This Month (monthly only) */}
      <DropdownMenu open={Boolean(menu)} anchorEl={menu?.anchor ?? null} onClose={() => setMenu(null)} className="!min-w-[150px] rounded-xl py-1">
        {menu ? (
          <>
            <DropdownMenuItem
              className="px-4 text-[13px] font-semibold text-[#6c757d]"
              onClick={() => {
                setDialog({ kind: "pay", row: menu.row });
                setMenu(null);
              }}
            >
              Record Payment
            </DropdownMenuItem>
            {menu.row.repaymentOption === "MONTHLY_INSTALLMENTS" ? (
              <DropdownMenuItem
                className="px-4 text-[13px] font-semibold text-[#6c757d]"
                onClick={() => {
                  setDialog({ kind: "skip", row: menu.row });
                  setMenu(null);
                }}
              >
                Skip This Month
              </DropdownMenuItem>
            ) : null}
          </>
        ) : null}
      </DropdownMenu>

      {dialog?.kind === "new" ? <LoanRequestModal onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "view" ? <LoanDetailsModal id={dialog.id} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "approve" || dialog?.kind === "reject" ? (
        <LoanDecisionDialog row={dialog.row} decision={dialog.kind} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === "pay" ? <RecordPaymentModal row={dialog.row} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "skip" ? <SkipMonthDialog row={dialog.row} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}
