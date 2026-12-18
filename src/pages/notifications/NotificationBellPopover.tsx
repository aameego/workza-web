import { useEffect, useRef, useState } from "react";
import { Bell, ArrowRight } from "lucide-react";
import { Button, IconButton, cn } from "../../design-system";
import { useInbox, useMarkRead } from "../../hooks/useNotifications";
import { notificationActionLabel, type InboxItem } from "../../services/notificationService";

export type NotificationBellPopoverProps = {
  unread: number;
  onViewAll: () => void;
  onNavigate: (path: string) => void;
};

const timeAgo = (iso: string): string => {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  const mins = Math.floor((Date.now() - dt.getTime()) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
};

/** Figma NTF-FG-07: 480px bell dropdown panel showing unread summary, 5 latest items, Mark all as read, and View All Notifications. */
export default function NotificationBellPopover({
  unread,
  onViewAll,
  onNavigate,
}: NotificationBellPopoverProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inbox = useInbox("all", "all", false, 5);
  const markRead = useMarkRead();

  const items: InboxItem[] = (inbox.data?.pages[0]?.items || []).slice(0, 5);
  const bellLabel = unread > 0 ? `Notifications (${unread} unread)` : "Notifications";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleItemClick = (item: InboxItem) => {
    if (!item.readAt) markRead.mutate(item._id);
    setOpen(false);
    if (item.path) onNavigate(item.path);
  };

  return (
    <div ref={rootRef} className="relative">
      <IconButton
        aria-label={bellLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        showDot={unread > 0}
        onClick={() => {
          setOpen((v) => !v);
          if (!open) void inbox.refetch();
        }}
      >
        <Bell size={16} strokeWidth={1.75} />
      </IconButton>

      {open ? (
        <div
          role="dialog"
          aria-label="Notifications panel"
          className="fixed right-4 top-16 z-50 w-[480px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-wz-xl border border-wz-border bg-white shadow-xl md:absolute md:right-0 md:top-11"
        >
          <div className="flex items-center justify-between border-b border-wz-border px-4 py-3">
            <div className="flex flex-col">
              <span className="text-sm font-bold text-wz-heading">Notifications</span>
              <span className="text-xs text-wz-text-muted">
                {unread} unread {unread === 1 ? "update" : "updates"}
              </span>
            </div>
            <button
              type="button"
              disabled={!unread || markRead.isPending}
              onClick={() => markRead.mutate(undefined)}
              className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-wz-primary hover:underline disabled:cursor-default disabled:text-wz-text-muted disabled:no-underline"
            >
              Mark all as read
            </button>
          </div>

          <div className="max-h-[380px] overflow-y-auto divide-y divide-wz-border">
            {inbox.isLoading ? (
              <p className="m-0 py-8 text-center text-xs text-wz-text-muted">Loading notifications…</p>
            ) : items.length === 0 ? (
              <p className="m-0 py-8 text-center text-xs text-wz-text-muted">You are all caught up.</p>
            ) : (
              items.map((item) => (
                <button
                  key={item._id}
                  type="button"
                  onClick={() => handleItemClick(item)}
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-3 border-0 px-4 py-3 text-left transition-colors hover:bg-wz-neutral-50",
                    item.readAt ? "bg-white" : "bg-[#f6f9fe]",
                  )}
                >
                  <span
                    className={cn(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      item.readAt ? "bg-transparent" : "bg-[#d92d20]",
                    )}
                    aria-hidden
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={cn(
                          "break-words text-[13px] leading-snug text-wz-heading",
                          item.readAt ? "font-medium" : "font-semibold",
                        )}
                      >
                        {item.title}
                      </span>
                      <span className="shrink-0 text-[11px] text-wz-text-muted">
                        {timeAgo(item.createdAt)}
                      </span>
                    </div>
                    {item.body ? (
                      <p className="m-0 line-clamp-2 text-xs leading-relaxed text-wz-text-muted">
                        {item.body}
                      </p>
                    ) : null}
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-wz-primary">
                      {notificationActionLabel(item)}
                      <ArrowRight size={11} aria-hidden />
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="border-t border-wz-border bg-wz-neutral-50 px-4 py-2.5">
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              onClick={() => {
                setOpen(false);
                onViewAll();
              }}
            >
              View All Notifications
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
