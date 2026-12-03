import { useState, type ReactNode } from "react";
import { Check, Eye, Search, X } from "lucide-react";
import {
  Badge,
  Button,
  ConfirmDialog,
  Field,
  FilterSelect,
  Modal,
  MonthSelect,
  Pagination,
  TabSwitcher,
  TextArea,
  cn,
  showSuccessToast,
  type BadgeStatus,
} from "../../design-system";
import { ApiError } from "../../lib/apiClient";
import { useDecideRegularization, useRegularizationRequests } from "../../hooks/useRegularization";
import type {
  RegularizationRequest,
  RegularizationScope,
  RegularizationStatus,
} from "../../services/regularizationService";
import {
  filterRegRequests,
  isInMonth,
  recordedLines,
  regDate,
  regEmployee,
  regEmployeeLabel,
  regKindLabel,
  requestedLines,
  reviewer,
} from "./regularizationViewModel";

const PAGE_SIZE = 10;

const STATUS_BADGE: Record<RegularizationStatus, BadgeStatus> = {
  Pending: "warning",
  Approved: "success",
  Rejected: "error",
  Cancelled: "neutral",
};

const STATUS_TABS = [
  { value: "", label: "All Requests" },
  { value: "Pending", label: "Pending" },
  { value: "Approved", label: "Approved" },
  { value: "Rejected", label: "Rejected" },
] as const;

const KIND_TABS = [
  { value: "", label: "All" },
  { value: "leave", label: "Leave" },
  { value: "attendance", label: "Attendance" },
] as const;

/** Mobile: one scrolling row of folder tabs (same as the leave module). */
const SCROLL_TABS =
  "self-start max-md:max-w-full max-md:flex-nowrap max-md:self-stretch max-md:overflow-x-auto max-md:[&>*]:shrink-0 max-md:[&>*]:whitespace-nowrap";

const Lines = ({ lines }: { lines: string[] }) => (
  <>
    {lines.map((l) => (
      <span key={l} className="block">
        {l}
      </span>
    ))}
  </>
);

const Muted = ({ children }: { children: ReactNode }) => (
  <span className="mt-0.5 block text-[10px] text-wz-text-muted">{children}</span>
);

type Decision = { row: RegularizationRequest; decision: "approve" | "reject" };

/**
 * Figma Regularization lists (Admin 359:59065, Employee 359:59119, Manager team
 * 359:59163; mobile 359:60818): status tabs + month, filters, kind tabs, table.
 * `mine` hides the Employee column, search and approve / reject.
 */
export function RegularizationRequests({
  scope,
  canApprove,
  action,
}: {
  scope: RegularizationScope;
  canApprove: boolean;
  action?: { label: string; onClick: () => void };
}) {
  const now = new Date();
  const [ym, setYm] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 });
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const [viewing, setViewing] = useState<RegularizationRequest | null>(null);
  const query = useRegularizationRequests(scope);

  const showEmployee = scope !== "mine";
  const decidable = (row: RegularizationRequest) => showEmployee && canApprove && row.status === "Pending";
  const showActions = showEmployee && canApprove;

  // Tab counts follow the other filters, so each tab shows what clicking it would list.
  const inMonth = filterRegRequests(query.data || [], { search }).filter((r) => isInMonth(r, ym.year, ym.month));
  const byKind = filterRegRequests(inMonth, { kind });
  const rows = filterRegRequests(byKind, { status });
  const kindBase = filterRegRequests(inMonth, { status });

  const pages = Math.max(Math.ceil(rows.length / PAGE_SIZE), 1);
  const pageSafe = Math.min(page, pages);
  const pageRows = rows.slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE);
  const from = rows.length ? (pageSafe - 1) * PAGE_SIZE + 1 : 0;
  const summary = `Showing ${from}–${Math.min(pageSafe * PAGE_SIZE, rows.length)} of ${rows.length} requests`;

  const pick = (set: (v: string) => void) => (v: string) => {
    set(v);
    setPage(1);
  };
  const shiftMonth = (delta: number) => {
    const d = new Date(ym.year, ym.month - 1 + delta, 1);
    setYm({ year: d.getFullYear(), month: d.getMonth() + 1 });
    setPage(1);
  };

  const iconBtn = "inline-flex cursor-pointer items-center justify-center rounded-wz-md border-0 bg-transparent px-1 py-1.5";
  const decideButtons = (row: RegularizationRequest) =>
    decidable(row) ? (
      <>
        <button type="button" className={cn(iconBtn, "text-[#12b76a]")} aria-label="Approve" onClick={() => setDeciding({ row, decision: "approve" })}>
          <Check size={12} />
        </button>
        <button type="button" className={cn(iconBtn, "text-[#d92d20]")} aria-label="Reject" onClick={() => setDeciding({ row, decision: "reject" })}>
          <X size={12} />
        </button>
      </>
    ) : null;

  const empty = query.isLoading ? "Loading requests…" : query.isError ? "Could not load requests." : "No requests found.";

  const headers = [
    ...(showEmployee ? ["Employee"] : []),
    "Type/ Date",
    "Recorded",
    "Requested Correction",
    "Reason",
    "Approved By\n(RM/HR/Admin)",
    "Approver Note",
    "Request Status",
    ...(showActions ? ["Actions"] : []),
  ];

  return (
    <div className="flex flex-col gap-5 max-md:gap-4">
      {/* Status tabs left, month right */}
      <div className="flex items-end justify-between gap-4 max-md:flex-col-reverse max-md:items-stretch">
        <TabSwitcher
          aria-label="Request status"
          value={status}
          onChange={pick(setStatus)}
          className={SCROLL_TABS}
          items={STATUS_TABS.map((t) => ({
            value: t.value,
            label: t.label,
            count: filterRegRequests(byKind, { status: t.value }).length,
          }))}
        />
        <MonthSelect aria-label="Select month" year={ym.year} month={ym.month} onShift={shiftMonth} className="max-md:self-end" />
      </div>

      {/* Filter toolbar: search (org/team), type, status; action button right */}
      <div className="flex items-center justify-between gap-4 max-md:flex-col max-md:items-start max-md:gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-4 max-md:w-full max-md:gap-3">
          {showEmployee ? (
            <label className="relative block h-10 w-[300px] max-w-full shrink-0 max-md:w-full">
              <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#6c757d]" aria-hidden />
              <input
                type="search"
                className="box-border h-10 w-full rounded-lg border border-[#dee2e6] bg-white py-0 pr-3 pl-9 text-[13px] text-[#0a1f4a] outline-none placeholder:text-[#6c757d] focus:border-[#1f5da3]"
                placeholder="Search by employees name or code..."
                value={search}
                onChange={(e) => pick(setSearch)(e.target.value)}
                aria-label="Search requests"
              />
            </label>
          ) : null}
          <FilterSelect aria-label="Request type" value={kind} onChange={(e) => pick(setKind)(e.target.value)}>
            <option value="">Request Type</option>
            <option value="attendance">Attendance</option>
            <option value="leave">Leave</option>
          </FilterSelect>
          <FilterSelect aria-label="Request status" value={status} onChange={(e) => pick(setStatus)(e.target.value)}>
            <option value="">Request Status</option>
            {(Object.keys(STATUS_BADGE) as RegularizationStatus[]).map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </FilterSelect>
        </div>
        {action ? (
          <Button size="toolbar" className="shrink-0" onClick={action.onClick}>
            {action.label}
          </Button>
        ) : null}
      </div>

      <TabSwitcher
        aria-label="Request type"
        value={kind}
        onChange={pick(setKind)}
        className={SCROLL_TABS}
        items={KIND_TABS.map((t) => ({
          value: t.value,
          label: t.label,
          count: filterRegRequests(kindBase, { kind: t.value }).length,
        }))}
      />

      {/* Web table: 54px header, 12px navy, simple Previous / Next footer */}
      <div className="overflow-hidden rounded-wz-xl border border-wz-border bg-white max-md:hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left text-xs leading-[normal] text-wz-heading">
            <thead>
              <tr>
                {headers.map((h) => (
                  <th key={h} className="h-[54px] border-b border-[#e9ecef] bg-[#f8f9fa] px-3 py-3 align-middle font-semibold whitespace-pre-line">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={headers.length} className={cn("px-4 py-10 text-center", query.isError ? "text-wz-error" : "text-wz-text-muted")}>
                    {empty}
                  </td>
                </tr>
              ) : (
                pageRows.map((row) => {
                  const emp = regEmployee(row);
                  const by = reviewer(row);
                  return (
                    <tr key={row._id} className="border-b border-[#e9ecef] last:border-b-0">
                      {showEmployee ? (
                        <td className="px-3 py-3 align-middle break-words">
                          {emp.name}
                          {emp.code ? <Muted>{emp.code}</Muted> : null}
                        </td>
                      ) : null}
                      <td className="px-3 py-3 align-middle">
                        {regKindLabel(row)}
                        <Muted>{regDate(row)}</Muted>
                      </td>
                      <td className="px-3 py-3 align-middle break-words">
                        <Lines lines={recordedLines(row)} />
                      </td>
                      <td className="px-3 py-3 align-middle break-words">
                        <Lines lines={requestedLines(row)} />
                      </td>
                      <td className="max-w-[180px] px-3 py-3 align-middle break-words">{row.reason || "-"}</td>
                      <td className="px-3 py-3 align-middle">
                        {by.name}
                        {by.at ? <Muted>{by.at}</Muted> : null}
                      </td>
                      <td className="max-w-[160px] px-3 py-3 align-middle break-words">{row.approverComment || "-"}</td>
                      <td className="px-3 py-3 align-middle">
                        <Badge status={STATUS_BADGE[row.status]}>{row.status}</Badge>
                      </td>
                      {showActions ? (
                        <td className="px-3 py-3 align-middle">
                          <div className="flex items-center gap-1">{decideButtons(row)}</div>
                        </td>
                      ) : null}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {rows.length > 0 ? (
          <Pagination variant="simple" page={pageSafe} pages={pages} onPageChange={setPage} summary={summary} />
        ) : null}
      </div>

      {/* Mobile table (Figma 359:60818): short columns, eye opens View Details */}
      <div className="overflow-hidden rounded-wz-xl border border-wz-border bg-white md:hidden">
        <div className="flex items-center gap-2 border-b border-[#e9ecef] bg-wz-neutral-50 px-4 py-3 text-[10px] leading-[normal] font-semibold text-wz-heading">
          {[...(showEmployee ? ["Employee"] : []), "Type/ Date", "Recorded", "Request\nStatus"].map((h) => (
            <span key={h} className="min-w-0 flex-1 whitespace-pre-line">
              {h}
            </span>
          ))}
          <span className="w-[72px] shrink-0 text-center">Actions</span>
        </div>
        {pageRows.length === 0 ? (
          <p className={cn("m-0 px-4 py-8 text-center text-xs", query.isError ? "text-wz-error" : "text-wz-text-muted")}>{empty}</p>
        ) : (
          pageRows.map((row) => {
            const emp = regEmployee(row);
            return (
              <div key={row._id} className="flex items-center gap-2 border-b border-[#e9ecef] px-4 py-3.5 text-[10px] leading-[normal] text-wz-heading last:border-b-0">
                {showEmployee ? (
                  <div className="min-w-0 flex-1 break-words">
                    {emp.name}
                    {emp.code ? <Muted>{emp.code}</Muted> : null}
                  </div>
                ) : null}
                <div className="min-w-0 flex-1">
                  {regKindLabel(row)}
                  <Muted>{regDate(row)}</Muted>
                </div>
                <div className="min-w-0 flex-1 break-words">{recordedLines(row)[0]?.split(" · ")[0]}</div>
                <div className="min-w-0 flex-1">
                  <Badge status={STATUS_BADGE[row.status]}>{row.status}</Badge>
                </div>
                <div className="flex w-[72px] shrink-0 items-center justify-center">
                  <button type="button" className={cn(iconBtn, "text-wz-heading")} aria-label="View details" onClick={() => setViewing(row)}>
                    <Eye size={12} />
                  </button>
                  {decideButtons(row)}
                </div>
              </div>
            );
          })
        )}
        {rows.length > 0 ? (
          <Pagination variant="compact" page={pageSafe} pages={pages} onPageChange={setPage} summary={summary} />
        ) : null}
      </div>

      {deciding ? <DecisionDialog key={deciding.row._id + deciding.decision} {...deciding} onClose={() => setDeciding(null)} /> : null}
      <RequestDetailsSheet
        row={viewing}
        showEmployee={showEmployee}
        actions={viewing ? decideButtons(viewing) : null}
        onClose={() => setViewing(null)}
      />
    </div>
  );
}

/** Approve (optional note) or reject (note required, 3+ chars — backend rule). */
function DecisionDialog({ row, decision, onClose }: Decision & { onClose: () => void }) {
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const mutation = useDecideRegularization();
  const reject = decision === "reject";

  const submit = async () => {
    if (reject && comment.trim().length < 3) {
      setError("Please provide a rejection comment (at least 3 characters).");
      return;
    }
    try {
      await mutation.mutateAsync({ id: row._id, decision, comment: comment.trim() });
      showSuccessToast(reject ? "Request rejected" : "Request approved");
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update the request.");
    }
  };

  return (
    <ConfirmDialog
      open
      tone={reject ? "destructive" : "success"}
      title={reject ? "Reject request?" : "Approve request?"}
      message={`${regKindLabel(row)} correction for ${regEmployeeLabel(row)} on ${regDate(row)}.`}
      confirmLabel={reject ? "Reject" : "Approve"}
      loading={mutation.isPending}
      onConfirm={() => void submit()}
      onClose={onClose}
    >
      <Field label={reject ? "Rejection comment" : "Comment (optional)"} required={reject} error={error || undefined} htmlFor="reg-decision-comment">
        <TextArea
          id="reg-decision-comment"
          rows={3}
          maxLength={500}
          value={comment}
          placeholder={reject ? "Tell the employee why" : "Add a note for the employee"}
          onChange={(e) => {
            setComment(e.target.value);
            setError("");
          }}
        />
      </Field>
    </ConfirmDialog>
  );
}

/** Figma "View Details" sheet (359:51710): label / value rows, then the row actions. */
function RequestDetailsSheet({
  row,
  showEmployee,
  actions,
  onClose,
}: {
  row: RegularizationRequest | null;
  showEmployee: boolean;
  actions: ReactNode;
  onClose: () => void;
}) {
  if (!row) return null;
  const by = reviewer(row);
  const items: [string, ReactNode][] = [
    ...(showEmployee ? ([["Employee", regEmployeeLabel(row)]] as [string, ReactNode][]) : []),
    ["Type/ Date", `${regKindLabel(row)} · ${regDate(row)}`],
    ["Recorded", recordedLines(row).join(" · ")],
    ["Requested Correction", requestedLines(row).join(" · ")],
    ["Reason", row.reason || "-"],
    ["Approved By (RM/HR/Admin)", by.at ? `${by.name} · ${by.at}` : by.name],
    ["Approver Note", row.approverComment || "-"],
    ["Status", <Badge key="s" status={STATUS_BADGE[row.status]}>{row.status}</Badge>],
  ];
  return (
    <Modal open title="View Details" onClose={onClose}>
      <div className="flex flex-col gap-3 pt-0.5">
        {[...items, ...(actions ? ([["Actions", <div key="a" className="flex items-center gap-2">{actions}</div>]] as [string, ReactNode][]) : [])].map(
          ([label, value]) => (
            <div key={label} className="flex items-start gap-3">
              <span className="w-[110px] shrink-0 text-[11px] leading-[15px] font-semibold text-[#495057]">{label}</span>
              <span className="min-w-0 flex-1 text-xs leading-[15px] break-words text-wz-heading">{value}</span>
            </div>
          ),
        )}
      </div>
    </Modal>
  );
}
