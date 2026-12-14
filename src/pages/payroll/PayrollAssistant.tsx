import { type ReactNode, useEffect, useRef, useState } from "react";
import { Bot, Plus, SendHorizontal, X } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { cn } from "../../design-system";
import { ApiError } from "../../lib/apiClient";
import { chatWithAssistant } from "../../services/payrollService";

type Msg = { role: "user" | "assistant"; text: string };
export type Chat = { id: string; title: string; updatedAt: string; messages: Msg[] };

const GREETING =
  "Hi! I'm the payroll assistant. Tell me employee codes (e.g. GRV-0001, GRV-0002) plus a month and year, and I'll preview payroll and — after your confirmation — save it for approval. You can also assign a salary structure: type the employee code, structure name, and annual CTC — e.g. “GRV-0001 India Standard 600000”.";

const MAX_CHATS = 20;

const bold = (line: string) =>
  line.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

const cells = (row: string) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

/** The agent replies in light markdown: pipe tables and **bold**. Rendered as React nodes, never as HTML. */
export function ReplyText({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim().startsWith("|")) {
      blocks.push(<span key={i} className="block min-h-5">{bold(lines[i])}</span>);
      continue;
    }
    const rows: string[][] = [];
    for (; i < lines.length && lines[i].trim().startsWith("|"); i++) {
      if (!/^\s*\|[\s|:-]+\|?\s*$/.test(lines[i])) rows.push(cells(lines[i]));
    }
    i--;
    const [head, ...body] = rows;
    blocks.push(
      <table key={i} className="my-1 w-full border-collapse text-xs">
        <thead>
          <tr>{head.map((c, j) => <th key={j} className={cn("border-b border-wz-border px-2 py-1 font-semibold", j > 0 ? "text-right" : "text-left")}>{bold(c)}</th>)}</tr>
        </thead>
        <tbody>
          {body.map((r, k) => (
            <tr key={k}>{r.map((c, j) => <td key={j} className={cn("px-2 py-1", j > 0 && "text-right")}>{bold(c)}</td>)}</tr>
          ))}
        </tbody>
      </table>,
    );
  }
  return <>{blocks}</>;
}

// ponytail: chats live in this browser only (the server keeps 30 minutes of context per chat).
const storageKey = (userId: string) => `wz-payroll-chats:${userId}`;

const loadChats = (userId: string): Chat[] => {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(userId)) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
};

const newChat = (): Chat => ({ id: crypto.randomUUID(), title: "New Chat", updatedAt: new Date().toISOString(), messages: [] });

const stamp = (iso: string) => {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  const h = d.getHours() % 12 || 12;
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}, ${p(h)}:${p(d.getMinutes())} ${d.getHours() < 12 ? "AM" : "PM"}`;
};

/** Figma Ai Assistant - All Chats (525:197249). */
function AllChatsDrawer({
  chats,
  activeId,
  onPick,
  onNew,
  onClose,
}: {
  chats: Chat[];
  activeId: string;
  onPick: (id: string) => void;
  onNew: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const recent = chats.filter((c) => c.messages.length);
  return (
    <div
      className="fixed inset-0 z-80 flex justify-end bg-[rgba(15,23,42,0.45)]"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <aside role="dialog" aria-modal="true" aria-labelledby="ai-chats-title" className="flex h-full w-full max-w-[450px] flex-col overflow-hidden rounded-l-2xl bg-white shadow-[0px_16px_40px_0px_rgba(0,0,0,0.1)] max-md:max-w-[350px]">
        <div className="flex items-center justify-between gap-3 border-b border-wz-border px-6 py-4">
          <h2 id="ai-chats-title" className="m-0 text-xl leading-[25px] font-bold text-wz-heading">
            Ai Assistant - All Chats
          </h2>
          <button type="button" aria-label="Close" onClick={onClose} className="inline-flex size-6 cursor-pointer items-center justify-center rounded-wz-sm border border-wz-border bg-wz-neutral-50 p-0 text-wz-heading">
            <X size={12} strokeWidth={2.5} />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-4">
          <div className="flex items-center justify-between border-b border-wz-border pb-2">
            <span className="text-[13px] text-wz-text-muted">Recents</span>
            <button
              type="button"
              onClick={onNew}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[4px] border border-wz-border bg-white px-2 py-1 text-[11px] font-semibold text-wz-primary hover:bg-wz-neutral-50"
            >
              <Plus size={12} aria-hidden />
              New Chat
            </button>
          </div>
          {recent.length === 0 ? <p className="m-0 text-center text-sm text-wz-text-muted">No chats yet.</p> : null}
          <ol className="m-0 flex list-none flex-col gap-4 p-0">
            {recent.map((c) => (
              <li key={c.id} className="flex items-center gap-3">
                <span className="size-2 shrink-0 rounded-full bg-wz-primary" aria-hidden />
                <button
                  type="button"
                  onClick={() => onPick(c.id)}
                  aria-current={c.id === activeId}
                  className={cn(
                    "flex min-w-0 flex-1 cursor-pointer items-center justify-between gap-3 rounded-[6px] border px-2 py-1.5 text-left",
                    c.id === activeId ? "border-wz-primary bg-wz-primary text-white" : "border-wz-border bg-white text-wz-heading hover:bg-wz-neutral-50",
                  )}
                >
                  <span className="truncate text-[13px]">{c.title}</span>
                  <span className={cn("shrink-0 text-[10px]", c.id === activeId ? "text-white" : "text-wz-text-muted")}>{stamp(c.updatedAt)}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </aside>
    </div>
  );
}

/** Figma Admin - Payroll — AI Assistant (525:215480). `showChats` comes from the page header's "Check All Chats". */
export default function PayrollAssistant({ userId, showChats, onCloseChats }: { userId: string; showChats: boolean; onCloseChats: () => void }) {
  const [chats, setChats] = useState<Chat[]>(() => loadChats(userId));
  const [activeId, setActiveId] = useState(() => chats[0]?.id || "");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const send = useMutation({ mutationFn: chatWithAssistant });
  const active = chats.find((c) => c.id === activeId);
  const messages = active?.messages || [];

  useEffect(() => {
    localStorage.setItem(storageKey(userId), JSON.stringify(chats.filter((c) => c.messages.length).slice(0, MAX_CHATS)));
  }, [chats, userId]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages.length, send.isPending]);

  const update = (id: string, fn: (c: Chat) => Chat) =>
    setChats((all) => {
      const next = all.map((c) => (c.id === id ? fn(c) : c));
      // Most recently used first.
      return [...next.filter((c) => c.id === id), ...next.filter((c) => c.id !== id)];
    });

  const submit = async () => {
    const text = draft.trim();
    if (!text || send.isPending) return;
    let chat = active;
    if (!chat) {
      chat = newChat();
      const created = chat;
      setChats((all) => [created, ...all]);
      setActiveId(created.id);
    }
    const id = chat.id;
    const history = chat.messages.slice(-20);
    setDraft("");
    setError("");
    update(id, (c) => ({
      ...c,
      title: c.messages.length ? c.title : text.slice(0, 60),
      updatedAt: new Date().toISOString(),
      messages: [...c.messages, { role: "user", text }],
    }));
    try {
      const reply = await send.mutateAsync({ chatId: id, message: text, history });
      update(id, (c) => ({ ...c, updatedAt: new Date().toISOString(), messages: [...c.messages, { role: "assistant", text: reply }] }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The assistant could not reply. Please try again.");
    }
  };

  const startNew = () => {
    setActiveId("");
    setError("");
    onCloseChats();
  };

  return (
    <div className="flex min-h-[560px] flex-1 flex-col gap-4 max-md:min-h-[480px]">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[6px] bg-[#e8eef8] text-wz-primary">
          <Bot size={14} aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="m-0 text-lg leading-6 font-semibold text-wz-heading">Payroll Assistant</h2>
          <p className="m-0 text-xs leading-4 text-wz-text-muted">Preview payroll, assign salary structures, confirm, and save · Admin/HR only</p>
        </div>
      </div>
      <section aria-label="Payroll assistant chat" className="flex flex-1 flex-col overflow-hidden rounded-xl border border-wz-border bg-white">
        <div ref={scroller} className="flex flex-1 flex-col gap-3 overflow-y-auto p-4" aria-live="polite">
          <p className="m-0 max-w-[80%] rounded-[8px] bg-[#e8eef8] px-3 py-2.5 text-[13px] leading-5 text-wz-heading max-md:max-w-[90%]">{GREETING}</p>
          {messages.map((m, i) => (
            <div
              key={i}
              className={cn(
                "m-0 max-w-[80%] rounded-[8px] px-3 py-2.5 text-[13px] leading-5 break-words max-md:max-w-[90%]",
                m.role === "user" ? "self-end whitespace-pre-wrap bg-wz-primary text-white" : "bg-[#e8eef8] text-wz-heading",
              )}
            >
              {m.role === "assistant" ? <ReplyText text={m.text} /> : m.text}
            </div>
          ))}
          {send.isPending ? <p className="m-0 text-xs text-wz-text-muted">Assistant is typing…</p> : null}
          {error ? (
            <p role="alert" className="m-0 text-xs text-wz-error">
              {error}
            </p>
          ) : null}
        </div>
        <form
          className="flex items-center gap-2 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <input
            aria-label="Message the payroll assistant"
            value={draft}
            maxLength={2000}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="e.g. Create payroll for GRV-0001 for August 2026"
            className="h-9 min-w-0 flex-1 rounded-[6px] border border-wz-border px-3 text-[13px] text-wz-heading outline-none focus:border-wz-primary"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={!draft.trim() || send.isPending}
            className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-[6px] border-0 bg-wz-primary text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <SendHorizontal size={16} aria-hidden />
          </button>
        </form>
      </section>
      {showChats ? (
        <AllChatsDrawer
          chats={chats}
          activeId={activeId}
          onPick={(id) => {
            setActiveId(id);
            setError("");
            onCloseChats();
          }}
          onNew={startNew}
          onClose={onCloseChats}
        />
      ) : null}
    </div>
  );
}
