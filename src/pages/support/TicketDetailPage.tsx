import { useEffect, useRef, useState } from "react";
import { Check, Clock3, CornerUpRight, RefreshCw, Send } from "lucide-react";
import { useParams } from "react-router-dom";
import { Button, cn } from "../../design-system";
import { useReply, useTicket } from "../../hooks/useSupport";
import type { TicketMessage } from "../../services/supportService";
import { OwnerModal, PriorityBadge, ReopenDialog, ResolveModal, StatusBadge } from "./SupportModals";
import { activityLabel, errorText, formatChatStamp, formatDayTime, newestActivity } from "./supportViewModel";

const card = "rounded-wz-xl border border-wz-border bg-white";

function Bubble({ m, mine }: { m: TicketMessage; mine: boolean }) {
  const who = m.senderSide === "support" ? `${m.senderName || "HR"} · ${m.senderRole === "Admin" ? "Admin" : "HR"}` : m.senderName || "Employee";
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "w-[min(356px,85%)] rounded-wz-md border px-2.5 py-2",
          mine ? "border-[#d5e3f6] bg-[#eef4ff]" : "border-wz-border bg-white",
        )}
      >
        <div className="flex items-baseline justify-between gap-3">
          <span className={cn("text-[10px] font-semibold", m.senderSide === "support" ? "text-wz-primary" : "text-wz-heading")}>{who}</span>
          <span className="shrink-0 text-[10px] text-wz-text-muted">{formatChatStamp(m.createdAt)}</span>
        </div>
        <p className="m-0 mt-1 text-xs leading-[18px] break-words whitespace-pre-wrap text-wz-heading">{m.message}</p>
      </div>
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="m-0 text-[10px] text-wz-text-muted">{label}</p>
      <div className="mt-1 text-xs font-semibold text-wz-heading">{children}</div>
    </div>
  );
}

type Dialog = "assign" | "redirect" | "resolve" | "reopen" | null;

export default function TicketDetailPage() {
  const { ticketId = "" } = useParams();
  const query = useTicket(ticketId);
  const reply = useReply();
  const [text, setText] = useState("");
  const [sendError, setSendError] = useState("");
  const [dialog, setDialog] = useState<Dialog>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const me = query.data?.messages ?? [];
  const ticket = query.data?.ticket;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [me.length]);

  if (query.isLoading) return <p className="m-0 text-sm text-wz-text-secondary">Loading…</p>;
  if (query.isError || !ticket) {
    return (
      <div className={cn(card, "p-wz-6")}>
        <p role="alert" className="m-0 text-sm text-wz-text-secondary">
          {errorText(query.error, "Ticket not found or you do not have access to it.")}
        </p>
      </div>
    );
  }

  // The viewer's own side of the conversation sits on the right.
  const mySide = ticket.viewerSide;
  const replyTo = mySide === "support" ? ticket.requester?.name?.split(" ")[0] || "employee" : "HR";

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const message = text.trim();
    if (!message) return;
    setSendError("");
    try {
      await reply.mutateAsync({ id: ticket._id, message });
      setText("");
    } catch (err) {
      setSendError(errorText(err, "Could not send the reply."));
    }
  };

  const actions = [
    ticket.canAssign && { key: "assign", label: "Assign", icon: <Send size={14} aria-hidden /> },
    ticket.canRedirect && { key: "redirect", label: "Redirect", icon: <CornerUpRight size={14} aria-hidden /> },
    ticket.canResolve && { key: "resolve", label: "Resolve", icon: <Check size={14} aria-hidden /> },
    ticket.canReopen && { key: "reopen", label: "Reopen", icon: <RefreshCw size={14} aria-hidden /> },
  ].filter(Boolean) as { key: Exclude<Dialog, null>; label: string; icon: React.ReactNode }[];

  const details = (
    <section className={cn(card, "flex flex-col gap-4 p-4")} aria-label="Ticket details">
      <h2 className="m-0 text-sm font-semibold text-wz-heading">Ticket details</h2>
      <div className="grid grid-cols-2 gap-x-4 gap-y-4">
        <Detail label="Assigned To">
          {ticket.owner?.name || "Unassigned"}
          {ticket.owner?.code ? <span className="block text-[10px] font-normal text-wz-text-muted">{ticket.owner.code}</span> : null}
        </Detail>
        <Detail label="Priority">
          <PriorityBadge priority={ticket.priority} />
        </Detail>
        <Detail label="Requested By">
          {ticket.requester?.name || "-"}
          {ticket.requester?.code ? <span className="block text-[10px] font-normal text-wz-text-muted">{ticket.requester.code}</span> : null}
        </Detail>
        <Detail label="Category">
          <span className="font-normal">{ticket.category}</span>
        </Detail>
      </div>
      {actions.length ? (
        <div className="flex gap-2 border-t border-wz-border pt-4 [&>*]:flex-1">
          {actions.map((a) => (
            <Button key={a.key} type="button" variant="secondary" size="sm" onClick={() => setDialog(a.key)}>
              {a.icon}
              {a.label}
            </Button>
          ))}
        </div>
      ) : null}
      <div className="border-t border-wz-border pt-4">
        <h3 className="m-0 flex items-center gap-1.5 text-sm font-semibold text-wz-heading">
          <Clock3 size={14} aria-hidden /> Activity
        </h3>
        <ul className="m-0 mt-3 flex list-none flex-col gap-2.5 p-0">
          {newestActivity(ticket.activity).map((a, i) => (
            <li key={`${a.type}-${a.at}-${i}`} className="text-[11px] text-wz-text-secondary">
              <div className="flex justify-between gap-3">
                <span>{activityLabel(a)}</span>
                <span className="shrink-0">{formatDayTime(a.at)}</span>
              </div>
              {a.note ? <p className="m-0 mt-0.5 text-[10px] break-words text-wz-text-muted">“{a.note}”</p> : null}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <section className={cn(card, "flex items-start justify-between gap-4 px-4 py-3 max-md:flex-col max-md:gap-1")}>
        <div className="min-w-0">
          <p className="m-0 text-[10px] font-semibold text-wz-primary">{ticket.ticketCode}</p>
          <h2 className="m-0 mt-0.5 text-xl font-bold break-words text-wz-heading max-md:text-lg">{ticket.subject}</h2>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5 max-md:w-full max-md:flex-row-reverse max-md:items-center max-md:justify-between">
          <span className="flex items-center gap-1.5 text-[10px] text-wz-text-muted">
            Status: <StatusBadge status={ticket.displayStatus} />
          </span>
          <span className="text-[10px] text-wz-text-muted">Last Activity: {formatDayTime(ticket.lastActivityAt)}</span>
        </div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)_332px] items-start gap-3 max-lg:grid-cols-1">
        <section className={cn(card, "flex min-h-[560px] flex-col bg-wz-neutral-50 max-lg:min-h-[420px]")} aria-label="Conversation">
          <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-3">
            {me.map((m) => (
              <Bubble key={m._id} m={m} mine={m.senderSide === mySide} />
            ))}
            {ticket.status === "Closed" ? (
              <p className="m-0 self-center rounded-full bg-[#f2f4f7] px-3 py-1 text-[11px] text-wz-text-secondary">
                Ticket closed{ticket.closeNote ? ` — ${ticket.closeNote}` : ""}
              </p>
            ) : null}
            <div ref={endRef} />
          </div>
          {ticket.canReply ? (
            <form onSubmit={send} className="flex flex-col gap-1 border-t border-wz-border bg-white p-3">
              <div className="flex gap-2">
                <input
                  value={text}
                  maxLength={2000}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={`Reply to ${replyTo}...`}
                  aria-label="Reply"
                  className="box-border h-10 min-w-0 flex-1 rounded-wz-md border border-wz-border bg-white px-3 text-[13px] text-wz-heading outline-none placeholder:text-wz-text-muted focus:border-wz-primary"
                />
                <Button type="submit" disabled={reply.isPending || !text.trim()} className="max-md:w-10 max-md:px-0" aria-label="Send reply">
                  <Send size={14} aria-hidden />
                  <span className="max-md:hidden">{reply.isPending ? "Sending…" : "Send reply"}</span>
                </Button>
              </div>
              {sendError ? (
                <p role="alert" className="m-0 text-xs text-wz-error">
                  {sendError}
                </p>
              ) : null}
            </form>
          ) : ticket.status === "Closed" ? (
            <p className="m-0 border-t border-wz-border bg-white p-3 text-center text-xs text-wz-text-secondary">
              This conversation is read-only.{ticket.canReopen ? " Reopen the ticket to continue." : ""}
            </p>
          ) : null}
        </section>
        {/* Figma mobile puts the details card above the chat. */}
        <div className="max-lg:order-first">{details}</div>
      </div>

      {dialog === "assign" || dialog === "redirect" ? <OwnerModal ticket={ticket} mode={dialog} onClose={() => setDialog(null)} /> : null}
      {dialog === "resolve" ? <ResolveModal ticket={ticket} onClose={() => setDialog(null)} /> : null}
      {dialog === "reopen" ? <ReopenDialog ticket={ticket} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}
