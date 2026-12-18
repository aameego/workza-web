import { useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowRight, Bell, CalendarDays, Clock, FileText, IndianRupee, MessageSquare, UserRound, Wallet } from "lucide-react";
import { Button, FilterSelect, TabSwitcher, cn } from "../../design-system";
import { monthIndex, monthOptions } from "../../design-system/components/monthOptions";
import { useInbox, useMarkRead } from "../../hooks/useNotifications";
import { notificationActionLabel, type InboxItem, type NotificationCategory } from "../../services/notificationService";

const TABS: { value: "all" | NotificationCategory; label: string }[] = [
  { value: "all", label: "All" },
  { value: "employee", label: "Employee" },
  { value: "attendance", label: "Attendance" },
  { value: "leave", label: "Leave" },
  { value: "payroll", label: "Payroll" },
  { value: "expenses", label: "Expenses" },
  { value: "requests", label: "Requests" },
  { value: "documents", label: "Documents" },
  { value: "others", label: "Others" },
];

const LOOK: Record<NotificationCategory, { icon: ReactNode; tone: string; action: string }> = {
  leave: { icon: <CalendarDays size={20} />, tone: "bg-[#e6f4ea] text-[#12b76a]", action: "View Leave" },
  attendance: { icon: <Clock size={20} />, tone: "bg-[#e7eef8] text-wz-primary", action: "View Attendance" },
  payroll: { icon: <IndianRupee size={20} />, tone: "bg-[#fdf0e3] text-[#f79009]", action: "View Payroll" },
  expenses: { icon: <Wallet size={20} />, tone: "bg-[#fdeee6] text-[#ef6820]", action: "View Expenses" },
  employee: { icon: <UserRound size={20} />, tone: "bg-[#f0ebfb] text-[#7a5af8]", action: "View Details" },
  requests: { icon: <MessageSquare size={20} />, tone: "bg-[#e7eef8] text-wz-primary", action: "View Request" },
  documents: { icon: <FileText size={20} />, tone: "bg-[#eef2f6] text-[#475467]", action: "View Document" },
  others: { icon: <Bell size={20} />, tone: "bg-[#eef2f6] text-[#475467]", action: "View" },
};

/** "22/09/26 . Monday" (Figma date group heading). */
const dayHeading = (d: Date) =>
  `${d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "2-digit" })} . ${d.toLocaleDateString("en-GB", { weekday: "long" })}`;
const timeOf = (d: Date) => d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

/** Shared notifications list rendered both on /notifications and inside My Profile > Notification & Security. */
export function NotificationsPanel() {
  const now = new Date();
  const [tab, setTab] = useState<(typeof TABS)[number]["value"]>("all");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [monthFilter, setMonthFilter] = useState<string>("all");
  const ym =
    monthFilter === "all"
      ? { year: now.getFullYear(), month: now.getMonth() + 1 }
      : { year: Number(monthFilter.split("-")[0]), month: Number(monthFilter.split("-")[1]) };
  const inbox = useInbox(tab, monthFilter, unreadOnly);
  const markRead = useMarkRead();
  const navigate = useNavigate();
  const { vendorSlug } = useParams();

  const items = inbox.data?.pages.flatMap((p) => p.items) || [];
  const unread = inbox.data?.pages[0]?.unreadCount ?? 0;
  const groups = items.reduce<[string, InboxItem[]][]>((acc, item) => {
    const key = dayHeading(new Date(item.createdAt));
    const last = acc[acc.length - 1];
    if (last?.[0] === key) last[1].push(item);
    else acc.push([key, [item]]);
    return acc;
  }, []);

  const months = monthOptions(ym.year, ym.month, now, 0);

  const open = (n: InboxItem) => {
    if (!n.readAt) markRead.mutate(n._id);
    if (n.path) navigate(`/${vendorSlug}${n.path}`);
  };

  return (
    <section className="flex flex-col gap-6 rounded-wz-xl border border-wz-border bg-white p-6 max-md:gap-4 max-md:p-4">
      <div className="flex items-start justify-between gap-3 max-md:flex-col">
        <div className="flex flex-col gap-1">
          <h2 className="m-0 text-lg leading-[1.5] font-bold text-wz-heading">Notifications</h2>
          <p className="m-0 text-[13px] leading-[1.6] text-wz-text-muted">Stay updated on important workforce activities, approvals and reminders.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={unreadOnly ? "primary" : "secondary"}
            size="sm"
            onClick={() => {
              setUnreadOnly((v) => !v);
              if (!unreadOnly) setMonthFilter("all");
            }}
          >
            {unreadOnly ? `Unread (${unread})` : `Unread only${unread ? ` (${unread})` : ""}`}
          </Button>
          {unread ? (
            <Button variant="secondary" size="sm" disabled={markRead.isPending} onClick={() => markRead.mutate(undefined)}>
              Mark all as read ({unread})
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex items-end justify-between gap-4 max-md:flex-col max-md:items-stretch">
        <div className="min-w-0 flex-1 overflow-x-auto">
          <TabSwitcher aria-label="Notification categories" items={TABS} value={tab} onChange={setTab} className="!flex-nowrap whitespace-nowrap" />
        </div>
        <FilterSelect
          aria-label="Notification month"
          value={monthFilter === "all" ? "all" : String(monthIndex(ym.year, ym.month))}
          onChange={(e) => {
            const val = e.target.value;
            if (val === "all") {
              setMonthFilter("all");
              return;
            }
            const idx = Number(val);
            const yr = Math.floor(idx / 12);
            const mo = (idx % 12) + 1;
            setMonthFilter(`${yr}-${String(mo).padStart(2, "0")}`);
          }}
          icon={<CalendarDays size={12} aria-hidden className="shrink-0" />}
        >
          <option value="all">All months</option>
          {months.map((o) => (
            <option key={o.value} value={String(o.value)}>
              {o.label}
            </option>
          ))}
        </FilterSelect>
      </div>

      {inbox.isLoading ? (
        <p className="m-0 py-8 text-center text-sm text-wz-text-muted">Loading notifications…</p>
      ) : inbox.isError ? (
        <p className="m-0 py-8 text-center text-sm text-wz-error">Could not load your notifications.</p>
      ) : !items.length ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="m-0 text-sm text-wz-text-muted">
            {unreadOnly
              ? "No unread notifications."
              : monthFilter === "all"
                ? "No notifications yet."
                : "No notifications for this month."}
          </p>
          {monthFilter !== "all" && unread > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setMonthFilter("all");
                setUnreadOnly(true);
              }}
            >
              Show {unread} unread notification{unread === 1 ? "" : "s"}
            </Button>
          ) : null}
        </div>
      ) : (
        groups.map(([day, rows]) => (
          <div key={day} className="flex flex-col gap-4">
            <h3 className="m-0 text-sm leading-5 font-semibold text-wz-heading">{day}</h3>
            <ul className="m-0 list-none overflow-hidden rounded-wz-md border border-[#e5e7eb] p-0">
              {rows.map((n) => {
                const look = LOOK[n.category] || LOOK.others;
                const when = new Date(n.createdAt);
                const cta = notificationActionLabel(n);
                return (
                  <li key={n._id} className="flex items-center gap-5 border-b border-[#e5e7eb] bg-white p-5 last:border-b-0 max-md:items-start max-md:gap-3 max-md:p-4">
                    <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-full", look.tone)} aria-hidden>
                      {look.icon}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <div className="flex min-w-0 items-start gap-2">
                        <span className={cn("break-words text-sm text-wz-heading", n.readAt ? "font-medium" : "font-semibold")}>{n.title}</span>
                        {n.readAt ? null : <span className="mt-1.5 size-2 shrink-0 rounded-full bg-[#d92d20]" aria-label="Unread" />}
                      </div>
                      {n.body ? <p className="m-0 text-[13px] leading-4 text-wz-text-muted">{n.body}</p> : null}
                      <span className="hidden text-xs text-wz-text-muted max-md:block">{timeOf(when)}</span>
                    </div>
                    <div className="flex shrink-0 items-center justify-end gap-6 max-md:hidden">
                      <span className="text-[13px] whitespace-nowrap text-wz-text-muted">{timeOf(when)}</span>
                      <ActionLink label={cta} hidden={!n.path && Boolean(n.readAt)} onClick={() => open(n)} />
                    </div>
                    <div className="hidden max-md:block">
                      <ActionLink label={cta} hidden={!n.path && Boolean(n.readAt)} onClick={() => open(n)} compact />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}

      {inbox.hasNextPage ? (
        <Button variant="secondary" className="self-center" disabled={inbox.isFetchingNextPage} onClick={() => void inbox.fetchNextPage()}>
          {inbox.isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      ) : null}
    </section>
  );
}

/** Figma 359:54926 (web) / 359:58404 (mobile): the signed-in user's notification inbox page. */
export default function NotificationsPage() {
  return <NotificationsPanel />;
}

function ActionLink({ label, onClick, hidden, compact }: { label: string; onClick: () => void; hidden?: boolean; compact?: boolean }) {
  if (hidden) return <span className={compact ? "" : "w-[150px]"} />;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={compact ? label : undefined}
      className={cn(
        "flex cursor-pointer items-center justify-end gap-1 border-0 bg-transparent p-0 text-[13px] font-bold whitespace-nowrap text-wz-heading hover:text-wz-primary",
        !compact && "w-[150px]",
      )}
    >
      {compact ? null : label}
      <ArrowRight size={14} aria-hidden />
    </button>
  );
}
