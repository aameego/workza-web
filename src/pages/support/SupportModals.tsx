import { useState, type ReactNode } from "react";
import { Info, TriangleAlert } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Avatar,
  Button,
  ConfirmDialog,
  Field,
  Input,
  Modal,
  SearchableSelect,
  Select,
  TextArea,
  cn,
  showSuccessToast,
} from "../../design-system";
import { useAssignTicket, useHrContacts, useRaiseTicket, useReopenTicket, useResolveTicket } from "../../hooks/useSupport";
import {
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
  type HrContact,
  type TicketDisplayStatus,
  type TicketPerson,
  type TicketPriority,
} from "../../services/supportService";
import type { EmployeeSearchResult } from "../../services/employeeService";
import SearchableEmployeeSelect from "../attendance/SearchableEmployeeSelect";
import { PRIORITY_BADGE, STATUS_BADGE, emptyRaiseForm, errorText, validateRaise, type RaiseErrors, type RaiseForm } from "./supportViewModel";

const initials = (name?: string) =>
  (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "-";

const pill = "inline-flex rounded-[6px] px-2 py-1 text-[10px] leading-[13px] font-semibold whitespace-nowrap";
export const StatusBadge = ({ status }: { status: TicketDisplayStatus }) => <span className={cn(pill, STATUS_BADGE[status])}>{status}</span>;
export const PriorityBadge = ({ priority }: { priority: TicketPriority }) => (
  <span className={cn(pill, PRIORITY_BADGE[priority] || PRIORITY_BADGE.Medium)}>{priority}</span>
);

const ApiAlert = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="m-0 rounded-wz-md border border-wz-error/35 bg-wz-error/8 px-3.5 py-2.5 text-xs text-wz-error">
      {children}
    </p>
  ) : null;

/** Figma "Selected HR": avatar, name, code • designation. */
function PersonCard({ title, name, code, designation }: { title: string; name?: string; code?: string; designation?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <span className="text-[13px] leading-[18px] font-semibold text-wz-heading">{title}</span>
      <div className="flex min-w-0 items-center gap-2">
        <Avatar initials={initials(name)} size="md" />
        <div className="min-w-0">
          <p className="m-0 truncate text-base leading-normal font-semibold text-wz-heading">{name || "-"}</p>
          <p className="m-0 truncate text-xs text-wz-text-muted">
            {code || "-"}
            {designation ? <> &nbsp;•&nbsp; {designation}</> : null}
          </p>
        </div>
      </div>
    </div>
  );
}

function HrPicker({
  id,
  value,
  onChange,
  error,
  contacts,
  label,
  placeholder,
  cardTitle,
  exclude,
}: {
  id: string;
  value: string;
  onChange: (id: string) => void;
  error?: string;
  contacts: HrContact[];
  label: string;
  placeholder: string;
  cardTitle: string;
  exclude?: string;
}) {
  const chosen = contacts.find((c) => c._id === value);
  return (
    <div className="grid grid-cols-2 items-end gap-6 max-md:grid-cols-1 max-md:gap-4">
      <Field label={label} htmlFor={id} required error={error}>
        <SearchableSelect
          id={id}
          value={value}
          invalid={Boolean(error)}
          placeholder={placeholder}
          searchPlaceholder="Search HR…"
          onChange={onChange}
          options={contacts
            .filter((c) => c._id !== exclude)
            .map((c) => ({ value: c._id, label: c.employeeCode ? `${c.name} (${c.employeeCode})` : c.name }))}
        />
      </Field>
      {chosen ? <PersonCard title={cardTitle} name={chosen.name} code={chosen.employeeCode} designation={chosen.designation} /> : null}
    </div>
  );
}

function Footer({ left, right }: { left: ReactNode; right: ReactNode }) {
  return <div className="flex w-full gap-4 max-md:gap-3 [&>*]:flex-1">{left}{right}</div>;
}

/* ---------------- Raise ticket ---------------- */

export function RaiseTicketModal({ onClose, onBehalf = false }: { onClose: () => void; onBehalf?: boolean }) {
  const navigate = useNavigate();
  const { vendorSlug } = useParams();
  const [form, setForm] = useState<RaiseForm>(emptyRaiseForm);
  const [employee, setEmployee] = useState<EmployeeSearchResult | null>(null);
  const [errors, setErrors] = useState<RaiseErrors>({});
  const [apiError, setApiError] = useState("");
  const hr = useHrContacts();
  const raise = useRaiseTicket();
  const set = (k: keyof RaiseForm, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError("");
    const found = validateRaise(form, onBehalf);
    setErrors(found);
    if (Object.keys(found).length) return;
    try {
      const res = await raise.mutateAsync({
        hrUserId: form.hrUserId,
        subject: form.subject.trim(),
        category: form.category,
        priority: form.priority,
        message: form.message.trim(),
        ...(onBehalf ? { employeeId: form.employeeId } : {}),
      });
      showSuccessToast(res?.ticketCode ? `Ticket ${res.ticketCode} raised.` : "Ticket raised.");
      onClose();
    } catch (err) {
      setApiError(errorText(err, "Could not raise the ticket."));
    }
  };

  const contacts = hr.data ?? [];
  return (
    <Modal
      open
      size="lg"
      title="HR Help Desk - Raise Ticket"
      onClose={() => !raise.isPending && onClose()}
      footer={
        <Footer
          left={
            <Button
              type="button"
              variant="secondary"
              disabled={raise.isPending}
              onClick={() => {
                onClose();
                navigate(`/${vendorSlug}/support`);
              }}
            >
              View All Tickets &gt;
            </Button>
          }
          right={
            <Button type="submit" form="raise-ticket" disabled={raise.isPending}>
              {raise.isPending ? "Raising…" : "Raise Ticket"}
            </Button>
          }
        />
      }
    >
      <form id="raise-ticket" noValidate onSubmit={submit} className="flex flex-col gap-5">
        {onBehalf ? (
          <div className="grid grid-cols-2 items-end gap-6 max-md:grid-cols-1 max-md:gap-4">
            <Field label="Employee/ Consultant" htmlFor="raise-employee" required error={errors.employeeId}>
              <SearchableEmployeeSelect
                value={form.employeeId}
                hasError={Boolean(errors.employeeId)}
                placeholder="Select"
                onChange={(id, emp) => {
                  setEmployee(id ? emp || null : null);
                  set("employeeId", id);
                }}
              />
            </Field>
            {employee ? (
              <PersonCard title="Selected Employee" name={employee.name} code={employee.employeeCode} designation={employee.designation} />
            ) : null}
          </div>
        ) : null}
        <HrPicker
          id="raise-hr"
          label="Select HR"
          placeholder={hr.isLoading ? "Loading…" : contacts.length ? "Choose HR" : "No HR available"}
          cardTitle="Selected HR"
          value={form.hrUserId}
          contacts={contacts}
          error={errors.hrUserId}
          onChange={(v) => set("hrUserId", v)}
        />
        <Field label="Ticket Title" htmlFor="raise-title" required error={errors.subject}>
          <Input
            id="raise-title"
            value={form.subject}
            maxLength={200}
            invalid={Boolean(errors.subject)}
            placeholder="Brief summary of your query"
            onChange={(e) => set("subject", e.target.value)}
          />
        </Field>
        <div className="grid grid-cols-2 gap-6 max-md:gap-3">
          <Field label="Category" htmlFor="raise-category">
            <Select id="raise-category" value={form.category} onChange={(e) => set("category", e.target.value)}>
              {TICKET_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Field>
          <Field label="Priority" htmlFor="raise-priority">
            <Select id="raise-priority" value={form.priority} onChange={(e) => set("priority", e.target.value)}>
              {TICKET_PRIORITIES.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Message" htmlFor="raise-message" required error={errors.message}>
          <TextArea
            id="raise-message"
            rows={3}
            maxLength={2000}
            value={form.message}
            invalid={Boolean(errors.message)}
            placeholder="Describe your query in detail..."
            onChange={(e) => set("message", e.target.value)}
          />
        </Field>
        <ApiAlert>{apiError}</ApiAlert>
      </form>
    </Modal>
  );
}

/* ---------------- Assign / redirect / resolve ---------------- */

export type TicketSummary = { _id: string; ticketCode: string; subject: string; category: string; requester: TicketPerson | null; owner: TicketPerson | null };

function TicketContext({ ticket }: { ticket: TicketSummary }) {
  return (
    <div className="rounded-wz-md bg-[#f1f4f8] px-3 py-2.5">
      <p className="m-0 truncate text-sm font-semibold text-wz-heading">
        {ticket.ticketCode} · {ticket.subject}
      </p>
      <p className="m-0 mt-0.5 truncate text-xs text-wz-text-muted">
        {ticket.requester?.name || "-"} · {ticket.category} · Current owner: {ticket.owner?.name?.split(" ")[0] || "-"}
      </p>
    </div>
  );
}

function Note({ tone, children }: { tone: "info" | "warn"; children: ReactNode }) {
  const Icon = tone === "info" ? Info : TriangleAlert;
  return (
    <p
      className={cn(
        "m-0 flex items-center gap-2 rounded-wz-md px-3 py-2.5 text-xs",
        tone === "info" ? "bg-[#eef4ff] text-wz-heading" : "bg-[#fffaeb] text-[#b54708]",
      )}
    >
      <Icon size={14} aria-hidden className="shrink-0" />
      {children}
    </p>
  );
}

export function OwnerModal({ ticket, mode, onClose }: { ticket: TicketSummary; mode: "assign" | "redirect"; onClose: () => void }) {
  const [hrUserId, setHrUserId] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [apiError, setApiError] = useState("");
  const hr = useHrContacts();
  const assign = useAssignTicket();
  const verb = mode === "redirect" ? "Redirect" : "Assign";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError("");
    if (!hrUserId) return setError("Choose an HR owner.");
    try {
      await assign.mutateAsync({ id: ticket._id, hrUserId, mode, note: note.trim() });
      const name = hr.data?.find((c) => c._id === hrUserId)?.name || "the new owner";
      showSuccessToast(`${ticket.ticketCode} ${mode === "redirect" ? "redirected" : "assigned"} to ${name}.`);
      onClose();
    } catch (err) {
      setApiError(errorText(err, `Could not ${verb.toLowerCase()} the ticket.`));
    }
  };

  return (
    <Modal
      open
      size="lg"
      title={`${verb} Ticket`}
      onClose={() => !assign.isPending && onClose()}
      footer={
        <Footer
          left={
            <Button type="button" variant="secondary" disabled={assign.isPending} onClick={onClose}>
              Cancel
            </Button>
          }
          right={
            <Button type="submit" form="owner-form" disabled={assign.isPending}>
              {assign.isPending ? "Saving…" : `${verb} Ticket`}
            </Button>
          }
        />
      }
    >
      <form id="owner-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <TicketContext ticket={ticket} />
        <HrPicker
          id="owner-hr"
          label="Assign To"
          placeholder="Choose an HR Owner"
          cardTitle="Selected HR Owner"
          value={hrUserId}
          contacts={hr.data ?? []}
          exclude={ticket.owner?._id}
          error={error}
          onChange={(v) => {
            setHrUserId(v);
            setError("");
          }}
        />
        {mode === "redirect" ? (
          <Field label="Handoff note" htmlFor="owner-note">
            <TextArea id="owner-note" rows={3} maxLength={500} value={note} placeholder="Add context for the new owner" onChange={(e) => setNote(e.target.value)} />
          </Field>
        ) : (
          <Note tone="info">This ticket will be assigned to the selected user. Its conversation and history stay with it.</Note>
        )}
        <ApiAlert>{apiError}</ApiAlert>
      </form>
    </Modal>
  );
}

export function ResolveModal({ ticket, onClose }: { ticket: TicketSummary; onClose: () => void }) {
  const [note, setNote] = useState("");
  const [apiError, setApiError] = useState("");
  const resolve = useResolveTicket();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError("");
    try {
      await resolve.mutateAsync({ id: ticket._id, note: note.trim() });
      showSuccessToast(`${ticket.ticketCode} closed.`);
      onClose();
    } catch (err) {
      setApiError(errorText(err, "Could not close the ticket."));
    }
  };

  return (
    <Modal
      open
      size="lg"
      title="Resolve Ticket"
      onClose={() => !resolve.isPending && onClose()}
      footer={
        <Footer
          left={
            <Button type="button" variant="secondary" disabled={resolve.isPending} onClick={onClose}>
              Cancel
            </Button>
          }
          right={
            <Button type="submit" form="resolve-form" disabled={resolve.isPending}>
              {resolve.isPending ? "Closing…" : "Confirm Close"}
            </Button>
          }
        />
      }
    >
      <form id="resolve-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <TicketContext ticket={ticket} />
        <Field label="Closing note" htmlFor="resolve-note">
          <TextArea id="resolve-note" rows={3} maxLength={500} value={note} placeholder="Summarize how the issue was resolved" onChange={(e) => setNote(e.target.value)} />
        </Field>
        <Note tone="warn">This closes the ticket for both sides and makes the conversation read-only.</Note>
        <ApiAlert>{apiError}</ApiAlert>
      </form>
    </Modal>
  );
}

export function ReopenDialog({ ticket, onClose }: { ticket: TicketSummary; onClose: () => void }) {
  const [apiError, setApiError] = useState("");
  const reopen = useReopenTicket();
  return (
    <ConfirmDialog
      open
      layout="form"
      title="Reopen this Ticket?"
      message="This ticket will be reopened, allowing further communication while retaining its existing conversation and history."
      confirmLabel="Reopen"
      loading={reopen.isPending}
      onClose={() => !reopen.isPending && onClose()}
      onConfirm={async () => {
        setApiError("");
        try {
          await reopen.mutateAsync(ticket._id);
          showSuccessToast(`${ticket.ticketCode} reopened.`);
          onClose();
        } catch (err) {
          setApiError(errorText(err, "Could not reopen the ticket."));
        }
      }}
    >
      <ApiAlert>{apiError}</ApiAlert>
    </ConfirmDialog>
  );
}
