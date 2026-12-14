import { useState, type ReactNode } from "react";
import { Check, Eye, Plus, Send, ShieldCheck, Trash2, Undo2, Upload, X } from "lucide-react";
import { Badge, Button, DateFilter, FilterSelect, Pagination, cn } from "../../design-system";
import { useExpenseDashboard, useExpenses } from "../../hooks/useExpenses";
import { readSessionUser } from "../../layouts/sessionUser";
import {
  EXPENSE_CATEGORIES,
  openReceipt,
  type CategoryTotal,
  type Expense,
  type ExpenseFilters,
  type ExpenseSummary,
  type ExpenseView,
} from "../../services/expenseService";
import LeaveMetrics from "../leave/LeaveMetrics";
import {
  BulkUploadExpensesModal,
  ExpenseActionDialog,
  ExpenseDecisionDialog,
  SubmitExpenseModal,
  type ExpenseAction,
} from "./ExpenseModals";
import {
  STATUSES,
  STATUS_BADGE,
  categoryValue,
  claimantId,
  decidedBy,
  employeeOf,
  expenseAccess,
  expenseMetrics,
  money,
  receiptLabel,
  requestTabs,
  shortDate,
} from "./expenseViewModel";

const PAGE_SIZE = 10;

/**
 * Figma Expenses (Employee 466:117454, Manager 466:117473 / 466:117493,
 * Admin 466:117427): My Requests | Team Requests pills, four metric cards,
 * filter toolbar, category breakdown for this month, and the claims table.
 */
export default function ExpensesPage() {
  const user = readSessionUser();
  const access = expenseAccess(user);
  const dashboard = useExpenseDashboard();
  const d = dashboard.data;
  const { hasOwn, hasTeam } = requestTabs(d, access.hasOwn);
  const [picked, setPicked] = useState<ExpenseView>("mine");
  const view: ExpenseView = !hasOwn ? "team" : !hasTeam ? "mine" : picked;
  const block = view === "mine" ? d?.self : d?.team;

  return (
    <div className="flex flex-col gap-6 max-md:gap-4">
      {hasOwn && hasTeam ? (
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
              aria-selected={view === v}
              onClick={() => setPicked(v)}
              className={cn(
                "cursor-pointer rounded-xl border border-[#e9ecef] px-4 py-2 text-sm leading-[normal] whitespace-nowrap",
                view === v ? "bg-wz-primary font-semibold text-white" : "bg-transparent text-wz-text-muted hover:bg-wz-neutral-50",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {/* Keyed so switching view starts with fresh filters and page. */}
      <ExpenseRequests
        key={view}
        view={view}
        prefix={view === "mine" ? "My" : hasOwn ? "Team" : "Total"}
        summary={block?.summary}
        categories={block?.categoryBreakdown}
        canSubmit={view === "mine" || access.canFileForOthers}
        canBulkUpload={access.canFileForOthers}
        canReimburse={access.canReimburse}
        myEmployeeId={user?.employeeId || ""}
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
  | { kind: "bulk" }
  | { kind: "approve" | "reject"; row: Expense }
  | { kind: "action"; action: ExpenseAction; row: Expense }
  | null;

/** The owner's own buttons: Draft → submit / delete, Pending → withdraw. */
const ownerActions = (r: Expense): ExpenseAction[] =>
  r.status === "Draft" ? ["submit", "delete"] : r.status === "Pending" ? ["withdraw"] : [];

const OWNER_ICON: Record<"submit" | "withdraw" | "delete", [typeof Send, string, string]> = {
  submit: [Send, "Submit for approval", "text-wz-primary"],
  withdraw: [Undo2, "Withdraw", "text-wz-heading"],
  delete: [Trash2, "Delete draft", "text-[#d92d20]"],
};

function ExpenseRequests({
  view,
  prefix,
  summary,
  categories,
  canSubmit,
  canBulkUpload,
  canReimburse,
  myEmployeeId,
}: {
  view: ExpenseView;
  prefix: "My" | "Team" | "Total";
  summary?: ExpenseSummary | null;
  categories?: CategoryTotal[] | null;
  canSubmit: boolean;
  /** Admin/HR only: rows carry no receipt, which only their import may skip. */
  canBulkUpload: boolean;
  canReimburse: boolean;
  myEmployeeId: string;
}) {
  const [filters, setFilters] = useState<ExpenseFilters>({});
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [receiptError, setReceiptError] = useState("");

  const team = view === "team";
  const query = useExpenses(view, filters, page);

  const setFilter = (k: keyof ExpenseFilters) => (v: string) => {
    setFilters((f) => ({ ...f, [k]: v || undefined }));
    setPage(1);
  };

  const data = query.data;
  const rows = data?.expenses || [];
  const total = data?.total ?? 0;
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const pageSummary = `Showing ${from}–${Math.min(page * PAGE_SIZE, total)} of ${total} entries`;
  const empty = query.isLoading ? "Loading expenses…" : query.isError ? "Could not load expenses." : "No expenses found.";

  // Nobody decides or reimburses their own claim (the API refuses it too).
  const isOwn = (r: Expense) => Boolean(myEmployeeId) && claimantId(r) === myEmployeeId;
  const decidable = (r: Expense) => team && r.status === "Pending" && !isOwn(r);
  const reimbursable = (r: Expense) => team && canReimburse && r.status === "Approved" && !isOwn(r);
  // Figma's My Requests table has no Actions column; it only appears when a row has owner actions.
  const showActions = team || rows.some((r) => ownerActions(r).length > 0);

  const headers: [string, string?][] = [
    ...(team ? ([["Employee"]] as [string][]) : []),
    ["Expense Title & Date"],
    ["Expense Amount"],
    ["Category"],
    ["Submission Reason"],
    ["Approver Reason"],
    ["Approved By\n(RM/HR/Admin)"],
    ["Receipt File"],
    ["Request Status", "w-[100px]"],
    ...(showActions ? ([["Actions", "w-[80px] text-center"]] as [string, string][]) : []),
  ];

  const viewReceipt = (r: Expense) => {
    setReceiptError("");
    openReceipt(r._id).catch(() => setReceiptError("Could not open the receipt."));
  };

  return (
    <div className="flex flex-col gap-6 max-md:gap-4">
      <LeaveMetrics metrics={expenseMetrics(summary, prefix).map((m) => ({ key: m.label, ...m }))} />

      {/* Data/Filter Toolbar */}
      <div className="flex items-center justify-between gap-4 max-md:flex-col max-md:items-stretch">
        <div className="flex min-w-0 flex-wrap items-center gap-4 max-md:gap-3">
          <FilterSelect aria-label="Category" value={filters.category || ""} onChange={(e) => setFilter("category")(e.target.value)}>
            <option value="">Category</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect aria-label="Request status" value={filters.status || ""} onChange={(e) => setFilter("status")(e.target.value)}>
            <option value="">Request Status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </FilterSelect>
          <DateFilter value={filters.date || ""} onChange={setFilter("date")} />
        </div>
        <div className="flex shrink-0 items-center gap-3 max-md:[&>*]:flex-1">
          {canBulkUpload ? (
            <Button variant="secondary" size="toolbar" className="shrink-0 gap-2" onClick={() => setDialog({ kind: "bulk" })}>
              <Upload size={16} aria-hidden />
              Bulk Upload
            </Button>
          ) : null}
          {canSubmit ? (
            <Button size="toolbar" className="shrink-0 gap-2" onClick={() => setDialog({ kind: "new" })}>
              <Plus size={16} aria-hidden />
              Submit Expense
            </Button>
          ) : null}
        </div>
      </div>

      {/* Category breakdown this month */}
      <section className="flex flex-col gap-4 rounded-wz-md border border-wz-border bg-white p-4">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-sm leading-[21px] font-bold text-wz-heading">Category Breakdown (This Month)</h2>
          <p className="m-0 text-xs leading-[18px] text-[#495057]">Spending distribution across expense categories.</p>
        </div>
        <div className="flex flex-col gap-6 p-6 text-xs leading-[normal]">
          {categories?.length ? (
            categories.map((c) => (
              <div key={c._id} className="flex items-center justify-between gap-4">
                <span className="font-semibold text-[#495057]">{c._id}</span>
                <span className="text-right text-wz-heading">{categoryValue(c)}</span>
              </div>
            ))
          ) : (
            <p className="m-0 text-center text-wz-heading">No expense data this month</p>
          )}
        </div>
      </section>

      {receiptError ? (
        <p role="alert" className="m-0 -mb-2 text-xs text-wz-error">
          {receiptError}
        </p>
      ) : null}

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
                  const receipt = receiptLabel(r);
                  return (
                    <tr key={r._id} className="border-b border-[#e9ecef] last:border-b-0 [&>td]:px-2 [&>td]:py-3.5 [&>td]:align-middle [&>td:first-child]:pl-4 [&>td:last-child]:pr-4">
                      {team ? (
                        <td className="break-words">
                          {emp.name}
                          {emp.code ? <Muted>{emp.code}</Muted> : null}
                        </td>
                      ) : null}
                      <td className="break-words">
                        {r.title}
                        <Muted>{shortDate(r.expenseDate)}</Muted>
                      </td>
                      <td>{money(r.amount)}</td>
                      <td className="break-words">{r.category}</td>
                      <td className="break-words">{r.description?.trim() || "-"}</td>
                      <td className="break-words">{r.approverComment?.trim() || "-"}</td>
                      <td>
                        {by.name}
                        <Muted>{by.at}</Muted>
                      </td>
                      <td>
                        {receipt ? (
                          <button
                            type="button"
                            className="inline-flex max-w-full cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-left text-xs text-wz-heading hover:underline"
                            aria-label={`View receipt ${receipt}`}
                            onClick={() => viewReceipt(r)}
                          >
                            <span className="min-w-0 break-all">{receipt}</span>
                            <Eye size={12} className="shrink-0 text-wz-text-muted" aria-hidden />
                          </button>
                        ) : (
                          "-"
                        )}
                      </td>
                      <td>
                        <Badge status={STATUS_BADGE[r.status]}>{r.status}</Badge>
                      </td>
                      {showActions ? (
                        <td>
                          <div className="flex items-center justify-center gap-1">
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
                            {reimbursable(r) ? (
                              <button
                                type="button"
                                className={cn(iconBtn, "text-wz-heading")}
                                aria-label="Mark as reimbursed"
                                title="Mark as reimbursed"
                                onClick={() => setDialog({ kind: "action", action: "reimburse", row: r })}
                              >
                                <ShieldCheck size={12} />
                              </button>
                            ) : null}
                            {!team
                              ? ownerActions(r).map((a) => {
                                  const [Icon, label, tone] = OWNER_ICON[a as keyof typeof OWNER_ICON];
                                  return (
                                    <button
                                      key={a}
                                      type="button"
                                      className={cn(iconBtn, tone)}
                                      aria-label={label}
                                      title={label}
                                      onClick={() => setDialog({ kind: "action", action: a, row: r })}
                                    >
                                      <Icon size={12} />
                                    </button>
                                  );
                                })
                              : null}
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {total > 0 ? (
          <Pagination variant="simple" page={page} pages={data?.pages ?? 1} onPageChange={setPage} summary={pageSummary} />
        ) : null}
      </div>

      {dialog?.kind === "new" ? <SubmitExpenseModal forOthers={team} onClose={() => setDialog(null)} onCreated={() => setPage(1)} /> : null}
      {dialog?.kind === "bulk" ? <BulkUploadExpensesModal onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "approve" || dialog?.kind === "reject" ? (
        <ExpenseDecisionDialog row={dialog.row} decision={dialog.kind} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === "action" ? <ExpenseActionDialog row={dialog.row} action={dialog.action} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}
