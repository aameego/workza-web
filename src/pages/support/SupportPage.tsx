import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Check, Eye, Plus, RefreshCw, Search, Send } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { Button, DateFilter, FilterSelect, Pagination, TabSwitcher, cn } from "../../design-system";
import { useTickets } from "../../hooks/useSupport";
import { readSessionUser } from "../../layouts/sessionUser";
import { TICKET_CATEGORIES, TICKET_PRIORITIES, type TicketRow } from "../../services/supportService";
import LeaveMetrics from "../leave/LeaveMetrics";
import { OwnerModal, PriorityBadge, RaiseTicketModal, ReopenDialog, ResolveModal, StatusBadge } from "./SupportModals";
import {
  errorText,
  filterTickets,
  formatDay,
  formatTime,
  isSupportDesk,
  ownerOptions,
  supportMetrics,
  tabMatches,
  type SupportTab,
} from "./supportViewModel";

const PAGE_SIZE = 10;
const th = "border-b border-wz-border bg-wz-neutral-50 px-3 py-3 text-left text-xs leading-[normal] font-semibold text-wz-heading";
const td = "border-b border-wz-border px-3 py-3.5 align-middle text-xs leading-[normal] text-wz-heading";
/** Columns Figma drops on mobile (525:217474). */
const desktopOnly = "max-md:hidden";

function Stack({ top, bottom }: { top: ReactNode; bottom?: ReactNode }) {
  return (
    <>
      <span className="block">{top || "-"}</span>
      {bottom ? <span className="mt-0.5 block text-[10px] text-wz-text-muted">{bottom}</span> : null}
    </>
  );
}

function ActionButton({ label, onClick, children, tone }: { label: string; onClick: () => void; children: ReactNode; tone?: "green" }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "inline-flex size-7 cursor-pointer items-center justify-center rounded-wz-sm border-0 bg-transparent hover:bg-wz-neutral-50",
        tone === "green" ? "text-[#12b76a]" : "text-wz-heading",
      )}
    >
      {children}
    </button>
  );
}

function useDebounced(value: string) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), 250);
    return () => window.clearTimeout(t);
  }, [value]);
  return debounced;
}

type Dialog = { kind: "raise" } | { kind: "assign" | "redirect" | "resolve" | "reopen"; ticket: TicketRow };

export default function SupportPage() {
  const desk = isSupportDesk(readSessionUser());
  const navigate = useNavigate();
  const { vendorSlug } = useParams();
  const [searchInput, setSearchInput] = useState("");
  const [category, setCategory] = useState("");
  const [owner, setOwner] = useState("");
  const [priority, setPriority] = useState("");
  const [date, setDate] = useState("");
  const [tab, setTab] = useState<SupportTab>("all");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const search = useDebounced(searchInput);
  const query = useTickets();
  const tickets = useMemo(() => query.data ?? [], [query.data]);
  const live = (t: TicketRow) => tickets.find((x) => x._id === t._id) || t;

  const filtered = useMemo(
    () => filterTickets(tickets, { search, category, owner, priority, date }),
    [tickets, search, category, owner, priority, date],
  );
  const tabs: SupportTab[] = desk ? ["all", "needs-reply", "closed", "unassigned"] : ["all", "needs-reply", "closed"];
  const rows = filtered.filter((t) => tabMatches(t, tab));
  const pages = Math.max(Math.ceil(rows.length / PAGE_SIZE), 1);
  const pageSafe = Math.min(page, pages);
  const reset =
    <T,>(fn: (v: T) => void) =>
    (v: T) => {
      fn(v);
      setPage(1);
    };
  const open = (t: TicketRow) => navigate(`/${vendorSlug}/support/${t._id}`);

  const empty = query.isLoading
    ? "Loading…"
    : query.isError
      ? errorText(query.error, "Could not load tickets.")
      : rows.length === 0
        ? search || category || owner || priority || date || tab !== "all"
          ? "No tickets match these filters."
          : desk
            ? "No tickets yet."
            : "You haven't raised any tickets. Use Raise Ticket when you need help from HR."
        : null;

  const head: [string, boolean?][] = desk
    ? [
        ["Tickets ID & Title"],
        ["Requested By"],
        ["Requested Date", false],
        ["Category"],
        ["Description", false],
        ["Last Activity", false],
        ["Assigned To"],
        ["Priority", false],
        ["Status"],
        ["Actions"],
      ]
    : [["Tickets ID & Title"], ["Requested Date"], ["Category"], ["Description", false], ["Last Activity", false], ["Priority"], ["Status"], ["Actions"]];

  return (
    <div className="flex min-w-0 flex-col gap-6 max-md:gap-4">
      {desk ? <LeaveMetrics metrics={supportMetrics(tickets)} /> : null}

      <div className="flex flex-wrap items-center gap-4 max-md:gap-2">
        <label className="relative w-[220px] max-w-full max-md:w-auto max-md:min-w-[55%] max-md:flex-1">
          <Search size={16} aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-wz-text-muted" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => reset(setSearchInput)(e.target.value)}
            placeholder="Search ticket title..."
            aria-label="Search tickets"
            className="box-border h-10 w-full rounded-wz-md border border-wz-border bg-white py-0 pr-3 pl-9 text-[13px] text-wz-heading outline-none placeholder:text-wz-text-muted focus:border-wz-primary"
          />
        </label>
        <FilterSelect aria-label="Category" value={category} onChange={(e) => reset(setCategory)(e.target.value)}>
          <option value="">All Categories</option>
          {TICKET_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </FilterSelect>
        {desk ? (
          <FilterSelect aria-label="Owner" value={owner} onChange={(e) => reset(setOwner)(e.target.value)}>
            <option value="">All Owners</option>
            <option value="none">Unassigned</option>
            {ownerOptions(tickets).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </FilterSelect>
        ) : null}
        <FilterSelect aria-label="Priority" value={priority} onChange={(e) => reset(setPriority)(e.target.value)}>
          <option value="">Priority</option>
          {TICKET_PRIORITIES.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </FilterSelect>
        <DateFilter value={date} onChange={reset(setDate)} />
        <Button size="toolbar" type="button" className="ml-auto max-md:ml-0 max-md:gap-1 max-md:px-3" onClick={() => setDialog({ kind: "raise" })}>
          <Plus className="size-4" aria-hidden />
          Raise Ticket
        </Button>
      </div>

      <div className="min-w-0 overflow-x-auto">
        <TabSwitcher
          aria-label="Ticket status"
          value={tab}
          onChange={reset(setTab)}
          className="w-max flex-nowrap [&>*]:shrink-0"
          items={tabs.map((t) => ({
            value: t,
            label: { all: "All", "needs-reply": "Needs Reply", closed: "Closed", unassigned: "Unassigned" }[t],
            count: filtered.filter((x) => tabMatches(x, t)).length,
          }))}
        />
      </div>

      <div className="overflow-hidden rounded-wz-xl border border-wz-border bg-white">
        <div className="overflow-x-auto">
          <table className={cn("w-full border-collapse", desk ? "min-w-[1000px] max-md:min-w-[560px]" : "min-w-[820px] max-md:min-w-[520px]")}>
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
                rows.slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE).map((t) => (
                  <tr key={t._id} className={cn(t.hasUnread && t.status === "Open" && "bg-[#f8faff]")}>
                    <td className={cn(td, "max-w-[180px]")}>
                      <Stack top={<span className={cn(t.hasUnread && t.status === "Open" && "font-semibold")}>{t.subject}</span>} bottom={t.ticketCode} />
                    </td>
                    {desk ? (
                      <td className={td}>
                        <Stack top={t.requester?.name} bottom={t.requester?.code} />
                      </td>
                    ) : null}
                    <td className={cn(td, desk && desktopOnly)}>
                      <Stack top={formatDay(t.createdAt)} bottom={formatTime(t.createdAt)} />
                    </td>
                    <td className={td}>{t.category}</td>
                    <td className={cn(td, desktopOnly, "max-w-[200px]")}>
                      <span className="line-clamp-2 break-words">{t.description || "-"}</span>
                    </td>
                    <td className={cn(td, desktopOnly)}>
                      <Stack top={formatDay(t.lastActivityAt)} bottom={formatTime(t.lastActivityAt)} />
                    </td>
                    {desk ? (
                      <td className={td}>
                        <Stack top={t.owner?.name} bottom={t.owner?.code} />
                      </td>
                    ) : null}
                    <td className={cn(td, desk && desktopOnly)}>
                      <PriorityBadge priority={t.priority} />
                    </td>
                    <td className={td}>
                      <StatusBadge status={t.displayStatus} />
                    </td>
                    <td className={td}>
                      <div className="flex items-center justify-center gap-0.5">
                        <ActionButton label={`View ${t.ticketCode}`} onClick={() => open(t)}>
                          <Eye size={14} aria-hidden />
                        </ActionButton>
                        {t.canResolve ? (
                          <ActionButton tone="green" label={`Resolve ${t.ticketCode}`} onClick={() => setDialog({ kind: "resolve", ticket: t })}>
                            <Check size={14} aria-hidden />
                          </ActionButton>
                        ) : null}
                        {t.canReopen ? (
                          <ActionButton label={`Reopen ${t.ticketCode}`} onClick={() => setDialog({ kind: "reopen", ticket: t })}>
                            <RefreshCw size={14} aria-hidden />
                          </ActionButton>
                        ) : null}
                        {t.canAssign ? (
                          <ActionButton label={`Assign ${t.ticketCode}`} onClick={() => setDialog({ kind: "assign", ticket: t })}>
                            <Send size={14} aria-hidden />
                          </ActionButton>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {rows.length ? (
          <>
            <div className="max-md:hidden">
              <Pagination
                page={pageSafe}
                pages={pages}
                onPageChange={setPage}
                summary={`Showing ${(pageSafe - 1) * PAGE_SIZE + 1}–${Math.min(pageSafe * PAGE_SIZE, rows.length)} of ${rows.length} tickets`}
              />
            </div>
            <div className="md:hidden">
              <Pagination
                page={pageSafe}
                pages={pages}
                onPageChange={setPage}
                variant="compact"
                summary={`Showing ${(pageSafe - 1) * PAGE_SIZE + 1}–${Math.min(pageSafe * PAGE_SIZE, rows.length)} of ${rows.length} tickets`}
              />
            </div>
          </>
        ) : null}
      </div>

      {dialog?.kind === "raise" ? <RaiseTicketModal onBehalf={desk} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "assign" || dialog?.kind === "redirect" ? (
        <OwnerModal ticket={live(dialog.ticket)} mode={dialog.kind} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === "resolve" ? <ResolveModal ticket={live(dialog.ticket)} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "reopen" ? <ReopenDialog ticket={live(dialog.ticket)} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}
