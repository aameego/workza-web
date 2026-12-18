import { useState, type ReactNode } from "react";
import { FileText, Upload } from "lucide-react";
import { Avatar, Badge, Button, ConfirmDialog, Field, Input, Modal, TextArea, cn, showSuccessToast } from "../../design-system";
import { initialsFor } from "../../layouts/sessionUser";
import {
  useCreateResignation,
  useResignation,
  useResignationContext,
  useReviewResignation,
  useWithdrawResignation,
} from "../../hooks/useResignation";
import {
  openResignationFile,
  type Resignation,
  type ResignationFileType,
  type ResignationPerson,
} from "../../services/resignationService";
import SearchableEmployeeSelect from "../attendance/SearchableEmployeeSelect";
import {
  LETTER_ACCEPT,
  addDays,
  approvedLwd,
  errorText,
  fullDate,
  person,
  policyNoticeLwdOf,
  requestedLwd,
  shortDate,
  statusBadge,
  todayIst,
  validateRegister,
  type RegisterForm,
} from "./resignationViewModel";

export const ApiErrorBanner = ({ message }: { message: string }) =>
  message ? (
    <p role="alert" className="m-0 rounded-wz-md bg-[#fef3f2] px-3 py-2 text-xs text-wz-error">
      {message}
    </p>
  ) : null;

/** Figma "Reporting Manager" / "Resigned Employee" block: 36px avatar, name, code • designation. */
export function PersonCard({ label, who, className }: { label: string; who?: ResignationPerson | null; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="text-[13px] leading-[18px] font-semibold text-wz-heading">{label}</span>
      {who ? (
        <div className="flex min-w-0 items-center gap-2">
          {/* Figma Avatar-Frame: 35px, 11px initials */}
          <Avatar size="md" className="size-[35px] text-[11px]" initials={initialsFor(who.name || "")} />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-base leading-[normal] font-semibold text-wz-heading">{who.name || "-"}</span>
            <span className="flex min-w-0 items-center gap-2 text-xs leading-[normal] text-wz-text-muted">
              <span className="truncate">{who.employeeCode || "-"}</span>
              {who.designation ? (
                <>
                  <span className="text-[13px]" aria-hidden>
                    •
                  </span>
                  <span className="truncate">{who.designation}</span>
                </>
              ) : null}
            </span>
          </div>
        </div>
      ) : (
        <span className="text-xs text-wz-text-muted">Not assigned</span>
      )}
    </div>
  );
}

/** Figma notice strips (10px on 6px radius): amber (policy), red (employee's request), blue (info); green guidance (12px). */
export const Note = ({ tone, children }: { tone: "amber" | "red" | "blue" | "green" | "info"; children: ReactNode }) => {
  // Figma has two note sizes: 10px semibold chips, and 12px regular guidance boxes (green / info).
  const large = tone === "green" || tone === "info";
  return (
    <p
      className={cn(
        "m-0 w-full",
        large ? "rounded-wz-md p-2.5 text-xs leading-[17px]" : "rounded-[6px] px-3 py-2 text-[10px] leading-3",
        large || tone === "blue" ? "font-normal" : "font-semibold",
        tone === "amber" && "bg-[#fff7e8] text-[#8c641f]",
        tone === "red" && "bg-[rgba(234,88,12,0.09)] text-[#d92d20]",
        tone === "blue" && "bg-[#eaf2fc] text-wz-primary",
        tone === "green" && "bg-[#e4f5eb] text-[#086346]",
        tone === "info" && "bg-[#eaf2fc] text-wz-primary",
      )}
    >
      {children}
    </p>
  );
};

/**
 * Figma "Register Resignation Notice": employee (525:219154) and HR on someone's
 * behalf (525:219646, "Submit & Proceed" into the exit cycle).
 */
export function RegisterResignationModal({
  onBehalf,
  onClose,
  onCreated,
}: {
  onBehalf: boolean;
  onClose: () => void;
  onCreated: (id?: string) => void;
}) {
  const [form, setForm] = useState<RegisterForm>({ employeeId: "", lastWorkingDay: "", reason: "", letter: null });
  const [errors, setErrors] = useState<Partial<Record<keyof RegisterForm, string>>>({});
  const [apiError, setApiError] = useState("");
  const create = useCreateResignation();
  const ctx = useResignationContext(onBehalf ? form.employeeId : undefined, !onBehalf || Boolean(form.employeeId));
  const context = ctx.data;
  const blocked = context?.activeRequest;
  const today = todayIst();

  const set = <K extends keyof RegisterForm>(k: K, v: RegisterForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
    setApiError("");
  };

  const submit = async () => {
    const e = validateRegister(form, onBehalf);
    setErrors(e);
    if (Object.keys(e).length || blocked) return;
    try {
      const res = await create.mutateAsync({
        lastWorkingDay: form.lastWorkingDay,
        reasonForLeaving: form.reason.trim(),
        employeeId: onBehalf ? form.employeeId : undefined,
        letter: form.letter,
      });
      showSuccessToast(onBehalf ? "Resignation registered" : "Resignation submitted");
      onCreated(res.data?._id);
    } catch (err) {
      setApiError(errorText(err, "Could not submit the resignation."));
    }
  };

  const manager = <PersonCard label="Reporting Manager" who={context?.manager} />;

  return (
    <Modal
      open
      title="Register Resignation Notice"
      className="max-h-[550px] [&>div:nth-child(3)]:py-4 [&>div:nth-child(4)]:py-3"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={create.isPending || Boolean(blocked)}>
            {create.isPending ? "Submitting…" : onBehalf ? "Submit & Proceed" : "Submit Notice"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 max-md:gap-3">
        <ApiErrorBanner message={apiError || (ctx.isError ? errorText(ctx.error, "Could not load your details.") : "")} />
        {blocked ? (
          <Note tone="red">
            {onBehalf ? "This employee already has an open resignation request." : "You already have an open resignation request."}
          </Note>
        ) : null}
        {onBehalf ? (
          <>
            <div className="flex flex-col gap-0.5">
              <h3 className="m-0 text-sm leading-[normal] font-semibold text-wz-heading">Notice Scope</h3>
              <p className="m-0 text-xs text-wz-text-muted">State parameters regarding your termination processing window.</p>
            </div>
            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1 max-md:gap-3">
              <Field label="Employee/ Consultant" required error={errors.employeeId}>
                <SearchableEmployeeSelect
                  value={form.employeeId}
                  onChange={(id) => set("employeeId", id)}
                  placeholder="Select"
                  hasError={Boolean(errors.employeeId)}
                />
              </Field>
              {form.employeeId ? manager : null}
            </div>
          </>
        ) : (
          <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1 max-md:gap-3">
            <div className="flex flex-col gap-0.5">
              <h3 className="m-0 text-sm leading-[normal] font-semibold text-wz-heading">Notice Scope</h3>
              <p className="m-0 text-xs text-wz-text-muted">State parameters regarding your termination processing window.</p>
            </div>
            {manager}
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <Field label="Requested Last Working Date" required htmlFor="res-lwd" error={errors.lastWorkingDay}>
            <Input
              id="res-lwd"
              type="date"
              min={today}
              max={addDays(today, 365)}
              value={form.lastWorkingDay}
              invalid={Boolean(errors.lastWorkingDay)}
              onChange={(e) => set("lastWorkingDay", e.target.value)}
            />
          </Field>
          {context?.noticeLastWorkingDay ? (
            <Note tone="amber">Last Working Date as per the Applicable Notice Period: {fullDate(context.noticeLastWorkingDay)}</Note>
          ) : null}
        </div>
        <Field label="Reason Statement" required htmlFor="res-reason" error={errors.reason}>
          <TextArea
            id="res-reason"
            rows={2}
            maxLength={2000}
            className="h-[52px] min-h-[52px]"
            placeholder="Enter your reason here"
            value={form.reason}
            invalid={Boolean(errors.reason)}
            onChange={(e) => set("reason", e.target.value)}
          />
        </Field>
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-col gap-0.5">
            <h3 className="m-0 text-sm leading-[normal] font-semibold text-wz-heading">Supporting Documentation</h3>
            <p className="m-0 text-xs text-wz-text-muted">Upload official signed notice file</p>
          </div>
          <Field label="Resignation Letter File" htmlFor="res-letter" error={errors.letter}>
            {/* Figma dashed-uploader: 1.5px dashed, 12 radius, compact upload zone (REVAMP-B-178) */}
            <label
              className={cn(
                "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-wz-xl border-[1.5px] border-dashed px-4 py-2.5 text-center hover:bg-wz-neutral-50",
                errors.letter ? "border-wz-error" : "border-wz-border",
              )}
            >
              <Upload size={22} strokeWidth={1.5} className="text-wz-heading" aria-hidden />
              <span className="text-xs leading-[16px] text-wz-text-muted">
                {form.letter ? (
                  <span className="font-semibold text-wz-heading">{form.letter.name}</span>
                ) : (
                  "Supported formats: PDF, DOCX or image · Max 10 MB"
                )}
              </span>
              <input
                id="res-letter"
                type="file"
                accept={LETTER_ACCEPT}
                className="sr-only"
                onChange={(e) => set("letter", e.target.files?.[0] ?? null)}
              />
            </label>
          </Field>
        </div>
      </div>
    </Modal>
  );
}

const SectionTitle = ({ children }: { children: ReactNode }) => (
  <h3 className="m-0 border-b border-[#e4eaf2] pb-2 text-[13px] leading-[1.45] font-semibold text-wz-heading">{children}</h3>
);

const Info = ({ label, value, sub }: { label: string; value: ReactNode; sub?: string }) => (
  <div className="flex min-w-0 items-start gap-3 text-xs leading-[normal]">
    <span className="w-[120px] shrink-0 font-semibold text-[#495057]">{label}</span>
    <span className="min-w-0 flex-1 break-words text-wz-heading">
      {value}
      {sub ? <span className="mt-1 block text-[10px]">{sub}</span> : null}
    </span>
  </div>
);

/** Underlined file link; fetches with the auth header. */
export function FileLink({ id, type, name, index }: { id: string; type: ResignationFileType; name: string; index?: number }) {
  const [error, setError] = useState("");
  return (
    <span>
      <button
        type="button"
        className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-xs text-wz-heading underline"
        onClick={() => openResignationFile(id, type, index).catch((err) => setError(errorText(err, "Could not open the file.")))}
      >
        <FileText size={12} aria-hidden />
        {name}
      </button>
      {error ? <span className="mt-1 block text-[10px] text-wz-error">{error}</span> : null}
    </span>
  );
}

const pendingBadge = (done: boolean | undefined, doneLabel = "Done") => (
  <Badge size="sm" status={done ? "success" : "warning"}>
    {done ? doneLabel : "Pending"}
  </Badge>
);

/** Figma "View Resignation Notice" (525:219732 employee, 525:219979 with the checklist). */
export function ResignationDetailsModal({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useResignation(id);
  const r = query.data;

  const body = (r: Resignation) => {
    const emp = person(r.employeeId);
    const [label, tone] = statusBadge(r);
    const cycle = r.exitCycle || {};
    const exitOpen = r.status === "Verified" || r.status === "Approved" || r.status === "Released";
    const lettersDue = r.lastWorkingDay ? `Scheduled (day after LWD @ 10:00 AM)` : "-";
    const fileName = (stem: string) => `${(emp?.name || "employee").split(" ")[0]!.toLowerCase()}_${stem}`;
    return (
      <div className="-mt-2 flex flex-col gap-6">
        {r.correctionNote && r.status === "Pending" ? (
          <Note tone="amber">Corrections requested by HR: {r.correctionNote}</Note>
        ) : null}
        <section className="flex flex-col gap-4">
          <SectionTitle>Employee &amp; Timing Details</SectionTitle>
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 max-md:grid-cols-1">
            <Info label="Employee Name" value={emp?.name || "-"} sub={emp?.employeeCode} />
            <Info label="Current Status" value={<Badge status={tone}>{label}</Badge>} />
            <Info label="Submitted Date" value={shortDate(r.submissionDate || r.createdAt, true)} />
            <Info label="Requested LWD" value={fullDate(requestedLwd(r))} />
            <Info
              label="Attached File"
              value={r.resignationLetterUrl ? <FileLink id={r._id} type="resignationLetterUrl" name={fileName("resign_file")} /> : "-"}
            />
            <Info label="LWD as per Notice" value={fullDate(policyNoticeLwdOf(r))} />
            <Info label="Approved LWD" value={fullDate(approvedLwd(r))} />
            <Info label="Reason Statement" value={r.reasonForLeaving || "-"} />
            {r.status === "Rejected" ? <Info label="Rejection Reason" value={r.rejectionReason || "-"} /> : null}
          </div>
        </section>
        {exitOpen ? (
          <section className="flex flex-col gap-4">
            <SectionTitle>Separation Checklist Log States</SectionTitle>
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 max-md:grid-cols-1">
              <Info label="Assets Recovery" value={pendingBadge(Boolean(cycle.assets?.completedAt), "Cleared")} />
              <Info label="Knowledge Transfer" value={pendingBadge(Boolean(cycle.knowledgeTransfer?.completedAt), "Signed off")} />
              <Info label="Overall Exit Checklist" value={pendingBadge(r.status !== "Verified", "Cleared")} />
              <Info
                label="F&F Status & Date"
                value={
                  <span className="inline-flex items-center gap-2">
                    {pendingBadge(Boolean(r.fnfSentAt), "Settled")}
                    {r.fnfSentAt ? fullDate(r.fnfSentAt) : "-"}
                  </span>
                }
              />
              <Info label="Letter Dispatch Date" value={r.lettersSentAt ? fullDate(r.lettersSentAt) : lettersDue} />
              <Info label="Final Settlement Date" value={fullDate(r.finalSettlementDate)} />
            </div>
          </section>
        ) : null}
        <section className="flex flex-col gap-4">
          <SectionTitle>Files &amp; Other Details</SectionTitle>
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 max-md:grid-cols-1 [&>*]:col-start-1">
            <Info label="Issued Experience letter" value={r.experienceLetter ? <FileLink id={r._id} type="experienceLetter" name={fileName("experience_letter")} /> : "-"} />
            <Info label="Issued Relieving letter" value={r.relievingLetter ? <FileLink id={r._id} type="relievingLetter" name={fileName("relieving_letter")} /> : "-"} />
            <Info label="F&F Statement" value={r.fnfDocumentUrl ? <FileLink id={r._id} type="fnfDocumentUrl" name={fileName("fnf_statement")} /> : "-"} />
          </div>
        </section>
      </div>
    );
  };

  return (
    <Modal open title="View Resignation Notice" onClose={onClose}>
      {r ? body(r) : <p className={cn("m-0 py-6 text-center text-sm", query.isError ? "text-wz-error" : "text-wz-text-muted")}>{query.isError ? errorText(query.error, "Could not load the request.") : "Loading…"}</p>}
    </Modal>
  );
}

/** Figma approve / reject confirmation dialogs (525:184505 / 525:184508): reason required. */
export function DecisionDialog({ row, decision, onClose }: { row: Resignation; decision: "approve" | "reject"; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const review = useReviewResignation();
  const reject = decision === "reject";

  const submit = async () => {
    if (!reason.trim()) return setError(`Reason for ${reject ? "rejection" : "approval"} is required.`);
    try {
      await review.mutateAsync({ id: row._id, action: decision, reason: reason.trim() });
      showSuccessToast(reject ? "Resignation rejected" : "Resignation approved");
      onClose();
    } catch (err) {
      setError(errorText(err, "Could not update the request."));
    }
  };

  return (
    <ConfirmDialog
      open
      layout="form"
      tone={reject ? "destructive" : "success"}
      title={reject ? "Reject Resignation Request?" : "Approve Resignation Request?"}
      message={
        reject
          ? "Please provide a reason for rejecting this resignation request. The employee will be notified with this reason."
          : "Please provide a reason for approving this resignation request. The employee & HR will be notified with this reason."
      }
      confirmLabel={reject ? "Reject Request" : "Approve Request"}
      loading={review.isPending}
      onConfirm={() => void submit()}
      onClose={onClose}
    >
      <div>
        <Field label={reject ? "Reason for Rejection" : "Reason for Approval"} required htmlFor="res-decision" error={error || undefined}>
          <TextArea
            id="res-decision"
            rows={3}
            className="h-[70px] min-h-[70px]"
            maxLength={1000}
            value={reason}
            placeholder={reject ? "Enter rejection reason here" : "Enter approval reason here"}
            onChange={(e) => {
              setReason(e.target.value);
              setError("");
            }}
          />
        </Field>
      </div>
    </ConfirmDialog>
  );
}

/** Not in Figma: the employee takes back a request the manager has not acted on. */
export function WithdrawDialog({ row, onClose }: { row: Resignation; onClose: () => void }) {
  const [error, setError] = useState("");
  const withdraw = useWithdrawResignation();
  return (
    <ConfirmDialog
      open
      tone="destructive"
      title="Withdraw Resignation?"
      message={`Your resignation with last working date ${fullDate(requestedLwd(row))} will be withdrawn. Your manager and HR will be notified.`}
      confirmLabel="Withdraw"
      loading={withdraw.isPending}
      onConfirm={() =>
        withdraw.mutateAsync(row._id).then(
          () => {
            showSuccessToast("Resignation withdrawn");
            onClose();
          },
          (err) => setError(errorText(err, "Could not withdraw the request.")),
        )
      }
      onClose={onClose}
    >
      {error ? (
        <p role="alert" className="m-0 mt-2 text-xs text-wz-error">
          {error}
        </p>
      ) : null}
    </ConfirmDialog>
  );
}
