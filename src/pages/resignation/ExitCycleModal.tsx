import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Check, ChevronDown, Eye, Plus, X } from "lucide-react";
import { Button, ConfirmDialog, Field, Input, Modal, TextArea, cn, showSuccessToast } from "../../design-system";
import { useResignation, useReviewResignation, useSaveExitStage } from "../../hooks/useResignation";
import { fetchResignationFile, openResignationFile, type ExitStage, type Resignation } from "../../services/resignationService";
import { ApiErrorBanner, Note, PersonCard } from "./ResignationModals";
import {
  EXIT_STAGES,
  OWNER_OPTIONS,
  addDays,
  dayKey,
  errorText,
  fullDate,
  money,
  nextStage,
  person,
  requestedLwd,
  todayIst,
  submittedKey,
} from "./resignationViewModel";

type Step = ExitStage | "done";

const FORM_ID = "exit-stage-form";
const ACTIONS: Record<ExitStage, string> = {
  hrConfirmation: "Confirm Resignation",
  exitInitiation: "Initiate Exit",
  knowledgeTransfer: "Confirm Handover",
  assets: "Confirm Clearances",
  exitInterview: "Save Interview",
  settlement: "Confirm Settlement",
};

/**
 * Figma "Resignation Request" exit cycle (525:192362 … 525:193192): stage rail
 * on the left (step 1 is the manager review), the current stage's form on the
 * right, "Next: …" hint and Back / action in the footer.
 */
export default function ExitCycleModal({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useResignation(id);
  const r = query.data;
  const save = useSaveExitStage();
  const review = useReviewResignation();
  const [step, setStep] = useState<Step | null>(null);
  const [error, setError] = useState("");
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionReason, setCorrectionReason] = useState("");
  const [correctionError, setCorrectionError] = useState("");

  const open = r?.status === "Verified";
  const upcoming = r ? nextStage(r) : null;
  // Start on the first open stage; closed requests show the final screen.
  const current: Step | null = step ?? (r ? (upcoming ?? "done") : null);
  const index = EXIT_STAGES.findIndex((s) => s.key === current);
  const reachable = (k: ExitStage) =>
    open && (Boolean(r?.exitCycle?.[k]?.completedAt) || k === upcoming);

  const go = (s: Step) => {
    setError("");
    setStep(s);
  };

  const onSave = async (body: Record<string, unknown>, images?: File[]) => {
    if (!r || current === "done" || !current) return;
    setError("");
    try {
      const res = await save.mutateAsync({ id: r._id, stage: current, body, images });
      showSuccessToast(current === "settlement" ? "Settlement confirmed — exit scheduled" : "Saved");
      const saved = res.data;
      setStep(saved ? (nextStage(saved) ?? "done") : null);
    } catch (err) {
      setError(errorText(err, "Could not save this step."));
    }
  };

  const submitCorrections = async () => {
    if (!r) return;
    if (!correctionReason.trim()) {
      setCorrectionError("Please explain what needs to be corrected.");
      return;
    }
    try {
      await review.mutateAsync({ id: r._id, action: "request-corrections", reason: correctionReason.trim() });
      showSuccessToast("Corrections requested — returned to employee & manager");
      setCorrectionOpen(false);
      onClose();
    } catch (err) {
      setCorrectionError(errorText(err, "Could not submit correction request."));
    }
  };

  const meta = index >= 0 ? EXIT_STAGES[index]! : null;
  const footer =
    current && r ? (
      <div className="flex items-center justify-between gap-4 max-md:flex-col max-md:items-stretch">
        <span className="text-[11px] leading-[15px] font-semibold text-[#526176]">
          {meta ? `Next: ${meta.next}` : r.status === "Released" ? "Final status: Exited" : r.status === "Approved" ? "Final status: Exit scheduled" : ""}
        </span>
        <div className="flex flex-wrap gap-3 max-md:[&>*]:flex-1">
          {meta && open ? (
            <>
              {meta.key === "hrConfirmation" ? (
                <Button
                  variant="secondary"
                  className="h-[43px]"
                  disabled={save.isPending || review.isPending}
                  onClick={() => {
                    setCorrectionReason("");
                    setCorrectionError("");
                    setCorrectionOpen(true);
                  }}
                >
                  Request Corrections
                </Button>
              ) : null}
              {index > 0 ? (
                <Button variant="secondary" className="h-[43px] w-[185px] max-md:w-auto" onClick={() => go(EXIT_STAGES[index - 1]!.key)}>
                  Back
                </Button>
              ) : null}
              <Button type="submit" form={FORM_ID} className="h-[43px] w-[185px] max-md:w-auto" disabled={save.isPending}>
                {save.isPending ? "Saving…" : ACTIONS[meta.key]}
              </Button>
            </>
          ) : (
            <Button className="h-[43px] w-[185px] max-md:w-auto" onClick={onClose}>
              Back to HR Requests
            </Button>
          )}
        </div>
      </div>
    ) : undefined;

  return (
    <>
    <Modal open size="lg" title="Resignation Request" onClose={onClose} footer={footer}>
      {!r ? (
        <p className={cn("m-0 py-6 text-center text-sm", query.isError ? "text-wz-error" : "text-wz-text-muted")}>
          {query.isError ? errorText(query.error, "Could not load the request.") : "Loading…"}
        </p>
      ) : (
        <div className="-m-6 flex min-h-[613px] max-md:-mx-5 max-md:-my-4 max-md:min-h-0 max-md:flex-col">
          <StageRail r={r} current={current} reachable={reachable} onPick={go} />
          <div className="flex min-w-0 flex-1 flex-col gap-4 px-6 py-4 max-md:px-5">
            <div className="flex flex-col gap-1">
              <div className="flex items-start justify-between gap-3">
                <h3 className="m-0 text-base leading-[normal] font-semibold text-wz-heading">{meta ? meta.title : closedTitle(r)}</h3>
                <span className="shrink-0 text-[10px] leading-[14px] font-bold text-wz-primary">
                  {meta ? `STEP ${index + 2} OF 7` : r.status === "Released" ? "Closed Request" : ""}
                </span>
              </div>
              <p className="m-0 text-xs text-wz-text-muted">{meta ? meta.subtitle : closedSubtitle(r)}</p>
            </div>
            <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">
              <PersonCard label="Resigned Employee" who={person(r.employeeId)} />
              <PersonCard label="Reporting Manager" who={person(r.reportingManager)} />
            </div>
            <ApiErrorBanner message={error} />
            {meta && open ? (
              <StageForm key={meta.key} stage={meta.key} r={r} onSave={onSave} />
            ) : meta ? (
              <Note tone="blue">This request is no longer open; the exit cycle can't be edited.</Note>
            ) : (
              <ClosedSummary r={r} />
            )}
          </div>
        </div>
      )}
    </Modal>
    <ConfirmDialog
      open={correctionOpen}
      layout="form"
      tone="neutral"
      title="Request Corrections?"
      message="Return this resignation request for corrections. The employee and reporting manager will be notified with your note."
      confirmLabel={review.isPending ? "Sending…" : "Send Request"}
      loading={review.isPending}
      onConfirm={() => void submitCorrections()}
      onClose={() => setCorrectionOpen(false)}
    >
      <div>
        <Field label="Correction Details" required htmlFor="res-correction" error={correctionError || undefined}>
          <TextArea
            id="res-correction"
            rows={3}
            className="h-[70px] min-h-[70px]"
            maxLength={1000}
            value={correctionReason}
            placeholder="Describe what details or documents need correction"
            onChange={(e) => {
              setCorrectionReason(e.target.value);
              setCorrectionError("");
            }}
          />
        </Field>
      </div>
    </ConfirmDialog>
    </>
  );
}

const closedTitle = (r: Resignation) =>
  r.status === "Released" ? "Exited" : r.status === "Approved" ? "Exit scheduled" : r.status === "Pending" ? "Manager review" : r.status;

const closedSubtitle = (r: Resignation) => {
  if (r.status === "Released") return "This request is closed. The employee's final status is Exited.";
  if (r.status === "Approved")
    return `Settlement confirmed. Letters go out the day after the last working day (${fullDate(r.lastWorkingDay)}) and the request closes after the F&F date.`;
  if (r.status === "Pending") return "The reporting manager has not reviewed this request yet.";
  return `This request was ${r.status.toLowerCase()}.`;
};

function StageRail({
  r,
  current,
  reachable,
  onPick,
}: {
  r: Resignation;
  current: Step | null;
  reachable: (k: ExitStage) => boolean;
  onPick: (s: Step) => void;
}) {
  const managerDone = r.status !== "Pending";
  const exited = r.status === "Released";
  const rows: { key: string; label: string; done: boolean; active: boolean; onClick?: () => void }[] = [
    { key: "manager", label: "Manager review", done: managerDone, active: false },
    ...EXIT_STAGES.map((s) => ({
      key: s.key,
      label: s.label,
      done: Boolean(r.exitCycle?.[s.key]?.completedAt),
      active: current === s.key,
      onClick: reachable(s.key) ? () => onPick(s.key) : undefined,
    })),
  ];
  return (
    <nav
      aria-label="Exit cycle"
      className="flex w-[220px] shrink-0 flex-col gap-3 bg-[#f8f9fa] px-6 py-4 max-md:w-auto max-md:flex-row max-md:items-center max-md:gap-2 max-md:overflow-x-auto max-md:px-5 max-md:py-3"
    >
      <span className="text-[10px] leading-[14px] font-bold text-[#526176] max-md:hidden">EXIT CYCLE</span>
      <ol className="m-0 flex list-none flex-col gap-3 p-0 max-md:flex-row max-md:gap-2">
        {rows.map((row, i) => (
          <li key={row.key}>
            <button
              type="button"
              disabled={!row.onClick}
              aria-current={row.active ? "step" : undefined}
              onClick={row.onClick}
              className={cn(
                "flex w-full items-center gap-2 rounded-[7px] border-0 p-[7px] text-left text-[11px] leading-[15px] whitespace-nowrap",
                row.active ? "bg-[#eaf2fc] font-bold text-wz-primary" : "bg-transparent font-semibold text-wz-heading",
                row.onClick && !row.active ? "cursor-pointer hover:bg-[#eef3fa]" : "cursor-default",
              )}
            >
              <span
                className={cn(
                  "inline-flex size-[22px] shrink-0 items-center justify-center rounded-[6px] text-[10px] leading-[14px] font-bold",
                  row.active ? "bg-wz-primary text-white" : row.done ? "bg-[#e4f5eb] text-[#086346]" : "bg-white text-[#526176]",
                )}
              >
                {row.done && !row.active ? <span aria-label="Done">✓</span> : i + 1}
              </span>
              {row.label}
            </button>
          </li>
        ))}
      </ol>
      <span
        className={cn(
          "self-start rounded-[6px] px-[7px] py-1 text-[11px] leading-[15px] font-semibold whitespace-nowrap",
          exited ? "bg-[#e4f5eb] text-[#086346]" : "bg-[#eaf2fc] text-wz-primary",
        )}
      >
        Final status · Exited
      </span>
    </nav>
  );
}

/* ---------- stage forms ---------- */

const Checkbox = ({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) => (
  <label className="flex cursor-pointer items-center gap-2 text-[13px] leading-[normal] text-wz-heading">
    <input type="checkbox" className="size-3.5 shrink-0 cursor-pointer accent-[var(--wz-primary)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    {children}
  </label>
);

const Grid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">{children}</div>;

type FormProps = { stage: ExitStage; r: Resignation; onSave: (body: Record<string, unknown>, images?: File[]) => void };

function StageForm(props: FormProps) {
  const forms: Record<ExitStage, (p: FormProps) => ReactNode> = {
    hrConfirmation: HrConfirmationForm,
    exitInitiation: ExitInitiationForm,
    knowledgeTransfer: KnowledgeTransferForm,
    assets: AssetsForm,
    exitInterview: ExitInterviewForm,
    settlement: SettlementForm,
  };
  const Form = forms[props.stage];
  return <Form {...props} />;
}

/** Shared form shell: client checks first, then the backend's (shown in the banner). */
function StageShell({ check, submit, children }: { check: () => string; submit: () => void; children: ReactNode }) {
  const [error, setError] = useState("");
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const msg = check();
    setError(msg);
    if (!msg) submit();
  };
  return (
    <form id={FORM_ID} noValidate onSubmit={onSubmit} onChange={() => setError("")} className="flex flex-col gap-4">
      {children}
      {error ? (
        <p role="alert" className="m-0 text-xs text-wz-error">
          {error}
        </p>
      ) : null}
    </form>
  );
}

const required = (pairs: [unknown, string][]) => pairs.find(([v]) => v === "" || v == null || v === false)?.[1] ?? "";

function HrConfirmationForm({ r, onSave }: FormProps) {
  const saved = r.exitCycle?.hrConfirmation;
  const [notice, setNotice] = useState(String(saved?.noticePeriodDays ?? r.noticePeriodDays ?? 30));
  const [lwd, setLwd] = useState(dayKey(saved?.approvedLastWorkingDay) || dayKey(requestedLwd(r)));
  const [notes, setNotes] = useState(saved?.policyNotes || "");
  const [validated, setValidated] = useState(Boolean(saved?.validated));
  const submitted = submittedKey(r);
  const days = Number(notice);
  const noticeLwd = Number.isInteger(days) && days >= 0 && days <= 365 ? addDays(submitted, days) : "";

  return (
    <StageShell
      check={() =>
        required([
          [notice.trim(), "Notice period is required."],
          [lwd, "Approved last working date is required."],
          [validated, "Confirm that the resignation details and notice period are validated."],
        ]) ||
        (!Number.isInteger(days) || days < 0 || days > 365 ? "Notice period must be a whole number of days between 0 and 365." : "") ||
        (lwd < submitted ? "Approved last working date cannot be before the submission date." : "")
      }
      submit={() => onSave({ noticePeriodDays: days, approvedLastWorkingDay: lwd, policyNotes: notes, validated })}
    >
      <Grid>
        <Field label="Notice Period" required htmlFor="ex-notice">
          <Input id="ex-notice" type="number" min={0} max={365} step={1} inputMode="numeric" value={notice} onChange={(e) => setNotice(e.target.value)} />
        </Field>
        <Field label="Approved Last Working Date" required htmlFor="ex-lwd">
          <Input id="ex-lwd" type="date" min={submitted} max={addDays(todayIst(), 365)} value={lwd} onChange={(e) => setLwd(e.target.value)} />
        </Field>
      </Grid>
      {noticeLwd ? <Note tone="amber">LWD as per the Applicable Notice Period: {fullDate(noticeLwd)}</Note> : null}
      <Note tone="red">Requested LWD by Employee: {fullDate(requestedLwd(r))}</Note>
      <Field label="Applicable Exit Policy or notes" htmlFor="ex-policy">
        <Input id="ex-policy" placeholder="Enter here" maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <Checkbox checked={validated} onChange={setValidated}>
        Confirm if resignation details and notice period validated
      </Checkbox>
      <Note tone="blue">Record any policy exception before confirming the exit date.</Note>
    </StageShell>
  );
}

type OwnerKey = "knowledgeTransfer" | "assets" | "exitInterview" | "settlement";

const OWNER_ROWS: [OwnerKey, string, string][] = [
  ["knowledgeTransfer", "Knowledge transfer", "Reporting manager"],
  ["assets", "Assets and access", "IT / Admin"],
  ["exitInterview", "Exit Interview", "HR"],
  ["settlement", "Full and final settlement", "Finance"],
];

function ExitInitiationForm({ r, onSave }: FormProps) {
  const saved = r.exitCycle?.exitInitiation;
  const [due, setDue] = useState(dayKey(saved?.dueDate));
  const [owners, setOwners] = useState<Record<string, string>>(
    Object.fromEntries(OWNER_ROWS.map(([k, , d]) => [k, saved?.owners?.[k] || d])),
  );
  const [notify, setNotify] = useState(Boolean(saved?.notifyOwners));
  const submitted = submittedKey(r);
  return (
    <StageShell
      check={() => required([[due, "Checklist due date is required."]]) || (due < submitted ? "Checklist due date cannot be before the submission date." : "")}
      submit={() => onSave({ dueDate: due, owners, notifyOwners: notify })}
    >
      <Field label="Checklist Due Date" required htmlFor="ex-due">
        <Input id="ex-due" type="date" min={submitted} max={addDays(todayIst(), 365)} value={due} onChange={(e) => setDue(e.target.value)} />
      </Field>
      <div className="flex flex-col gap-3">
        <span className="text-[13px] leading-[18px] font-semibold text-wz-heading">Checklist owners</span>
        {OWNER_ROWS.map(([k, label]) => (
          <div key={k} className="flex items-center justify-between gap-2.5 rounded-[6px] border border-wz-border bg-white p-[7px]">
            <span className="text-xs leading-[17px] text-wz-heading">{label}</span>
            {/* Figma: 11px semibold primary value + 10px chevron; native select underneath */}
            <span className="relative inline-flex shrink-0 items-center gap-0.5 text-[11px] leading-[15px] font-semibold text-wz-primary">
              {owners[k]}
              <ChevronDown size={10} aria-hidden />
              <select
                aria-label={`${label} owner`}
                className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
                value={owners[k]}
                onChange={(e) => setOwners((o) => ({ ...o, [k]: e.target.value }))}
              >
                {OWNER_OPTIONS.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </span>
          </div>
        ))}
      </div>
      <Checkbox checked={notify} onChange={setNotify}>
        Notify Checklist Owners
      </Checkbox>
    </StageShell>
  );
}

function KnowledgeTransferForm({ r, onSave }: FormProps) {
  const saved = r.exitCycle?.knowledgeTransfer;
  const [recipient, setRecipient] = useState(saved?.recipient || "");
  const [date, setDate] = useState(dayKey(saved?.completionDate));
  const [notes, setNotes] = useState(saved?.notes || "");
  const [verified, setVerified] = useState(Boolean(saved?.managerVerified));
  const submitted = submittedKey(r);
  return (
    <StageShell
      check={() =>
        required([
          [recipient.trim(), "Handover recipient is required."],
          [date, "Completion date is required."],
          [verified, "The reporting manager must verify the handover."],
        ]) || (date < submitted ? "Completion date cannot be before the submission date." : "")
      }
      submit={() => onSave({ recipient: recipient.trim(), completionDate: date, notes, managerVerified: verified })}
    >
      <Grid>
        <Field label="Handover recipient" required htmlFor="ex-kt-to">
          <Input id="ex-kt-to" placeholder="Enter name here" maxLength={120} value={recipient} onChange={(e) => setRecipient(e.target.value)} />
        </Field>
        <Field label="Completion Date" required htmlFor="ex-kt-date">
          <Input id="ex-kt-date" type="date" min={submitted} max={addDays(todayIst(), 365)} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </Grid>
      <Field label="Handover Notes" htmlFor="ex-kt-notes">
        <TextArea id="ex-kt-notes" rows={2} maxLength={2000} className="h-[70px] min-h-[70px]" placeholder="Summarize work, documents and open items" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <Checkbox checked={verified} onChange={setVerified}>
        Reporting manager verified the handover
      </Checkbox>
    </StageShell>
  );
}

const MAX_IMAGES = 6;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** Saved asset photo, fetched with the auth header. */
function SavedImage({ id, index, onRemove }: { id: string; index: number; onRemove: () => void }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    let alive = true;
    let made = "";
    fetchResignationFile(id, "assetImage", index)
      .then((blob) => {
        made = URL.createObjectURL(blob);
        if (alive) setUrl(made);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id, index]);
  return <Thumb src={url} onRemove={onRemove} />;
}

const Thumb = ({ src, onRemove }: { src: string; onRemove: () => void }) => (
  <div className="relative size-20 overflow-hidden rounded-xl border-[1.5px] border-dashed border-[#dee2e6] bg-wz-neutral-50">
    {src ? <img src={src} alt="Asset collection" className="size-full object-cover" /> : null}
    <button
      type="button"
      aria-label="Remove image"
      onClick={onRemove}
      className="absolute top-1 right-1 inline-flex size-5 cursor-pointer items-center justify-center rounded-full border-0 bg-white/90 p-0 text-wz-heading"
    >
      <X size={10} />
    </button>
  </div>
);

function AssetsForm({ r, onSave }: FormProps) {
  const saved = r.exitCycle?.assets;
  const [verifiedBy, setVerifiedBy] = useState(saved?.verifiedBy || "");
  const [date, setDate] = useState(dayKey(saved?.completionDate));
  const [notes, setNotes] = useState(saved?.notes || "");
  const [checks, setChecks] = useState({
    devicesReturned: Boolean(saved?.devicesReturned),
    propertyReturned: Boolean(saved?.propertyReturned),
    accessRevoked: Boolean(saved?.accessRevoked),
  });
  const savedImages = saved?.images || [];
  const [keep, setKeep] = useState<number[]>(savedImages.map((_, i) => i));
  const [files, setFiles] = useState<{ file: File; url: string }[]>([]);
  const [fileError, setFileError] = useState("");
  const submitted = submittedKey(r);

  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.url)), [files]);

  const addFiles = (list: FileList | null) => {
    const picked = Array.from(list || []);
    const bad = picked.find((f) => !/^image\/(png|jpe?g)$/.test(f.type) || f.size > MAX_IMAGE_BYTES);
    if (bad) return setFileError("Images must be PNG or JPG, up to 10 MB each.");
    if (keep.length + files.length + picked.length > MAX_IMAGES) return setFileError(`Up to ${MAX_IMAGES} images.`);
    setFileError("");
    setFiles((cur) => [...cur, ...picked.map((file) => ({ file, url: URL.createObjectURL(file) }))]);
  };

  const allChecked = Object.values(checks).every(Boolean);
  return (
    <StageShell
      check={() =>
        required([
          [verifiedBy.trim(), "Verified by is required."],
          [date, "Completion date is required."],
        ]) ||
        (date < submitted ? "Completion date cannot be before the submission date." : "") ||
        (!allChecked && !notes.trim() ? "Tick every clearance check, or record the missing items in the notes." : "")
      }
      submit={() =>
        onSave(
          { verifiedBy: verifiedBy.trim(), completionDate: date, notes, ...checks, keepImages: keep.map((i) => savedImages[i]) },
          files.map((f) => f.file),
        )
      }
    >
      <Grid>
        <Field label="Verified By" required htmlFor="ex-as-by">
          <Input id="ex-as-by" placeholder="Enter name here" maxLength={120} value={verifiedBy} onChange={(e) => setVerifiedBy(e.target.value)} />
        </Field>
        <Field label="Completion Date" required htmlFor="ex-as-date">
          <Input id="ex-as-date" type="date" min={submitted} max={addDays(todayIst(), 365)} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </Grid>
      <Field label="Exceptions or recovery notes" htmlFor="ex-as-notes">
        <TextArea id="ex-as-notes" rows={2} maxLength={2000} className="h-[70px] min-h-[70px]" placeholder="List missing items or pending recoveries" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <div className="flex flex-col gap-3">
        <span className="text-[13px] leading-[18px] font-semibold text-wz-heading">Clearance checks</span>
        <Checkbox checked={checks.devicesReturned} onChange={(v) => setChecks((c) => ({ ...c, devicesReturned: v }))}>
          Assigned devices and accessories returned
        </Checkbox>
        <Checkbox checked={checks.propertyReturned} onChange={(v) => setChecks((c) => ({ ...c, propertyReturned: v }))}>
          ID badge and company property returned
        </Checkbox>
        <Checkbox checked={checks.accessRevoked} onChange={(v) => setChecks((c) => ({ ...c, accessRevoked: v }))}>
          System and physical access revoked
        </Checkbox>
      </div>
      <div className="flex flex-col gap-3">
        <span className="text-[13px] leading-[18px] font-semibold text-wz-heading">Assets Collection Images</span>
        <div className="flex flex-wrap gap-6">
          {keep.map((i) => (
            <SavedImage key={savedImages[i]} id={r._id} index={i} onRemove={() => setKeep((k) => k.filter((x) => x !== i))} />
          ))}
          {files.map((f) => (
            <Thumb key={f.url} src={f.url} onRemove={() => setFiles((cur) => cur.filter((x) => x !== f))} />
          ))}
          {keep.length + files.length < MAX_IMAGES ? (
            <label className="inline-flex size-20 cursor-pointer items-center justify-center rounded-xl border-[1.5px] border-dashed border-[#dee2e6] text-wz-heading hover:bg-wz-neutral-50">
              <Plus size={24} strokeWidth={1.5} aria-hidden />
              <input
                type="file"
                accept="image/png,image/jpeg"
                multiple
                className="sr-only"
                aria-label="Add asset images"
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
          ) : null}
        </div>
        {fileError ? (
          <p role="alert" className="m-0 text-xs text-wz-error">
            {fileError}
          </p>
        ) : null}
      </div>
    </StageShell>
  );
}

function LetterRow({ label, on, onToggle, children }: { label: string; on: boolean; onToggle: () => void; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 rounded-[7px] bg-[#eaf2fc] p-[9px]">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs leading-[17px] font-semibold text-wz-primary">{label}</span>
        <button
          type="button"
          aria-pressed={on}
          onClick={onToggle}
          className={cn(
            "inline-flex h-6 cursor-pointer items-center gap-1 rounded-wz-sm border px-3 text-[10px] font-semibold",
            on ? "border-wz-primary bg-wz-primary text-white" : "border-wz-primary bg-white text-wz-primary",
          )}
        >
          {on ? <Check size={10} aria-hidden /> : null}
          {on ? "Will be issued" : "Generate"}
        </button>
      </div>
      {children}
    </div>
  );
}

function ExitInterviewForm({ r, onSave }: FormProps) {
  const saved = r.exitCycle?.exitInterview;
  const [date, setDate] = useState(dayKey(saved?.date));
  const [interviewer, setInterviewer] = useState(saved?.interviewer || "");
  const [responses, setResponses] = useState(saved?.responses || "");
  const [notes, setNotes] = useState(saved?.notes || "");
  const [received, setReceived] = useState(Boolean(saved?.questionnaireReceived));
  const [experience, setExperience] = useState(Boolean(saved?.issueExperienceLetter));
  const [relieving, setRelieving] = useState(Boolean(saved?.issueRelievingLetter));
  const [roles, setRoles] = useState(saved?.rolesAndResponsibilities || "");
  const [conduct, setConduct] = useState(saved?.conductEvaluation || "");
  const submitted = submittedKey(r);
  return (
    <StageShell
      check={() =>
        required([
          [date, "Interview date is required."],
          [interviewer.trim(), "Interviewer is required."],
        ]) ||
        (date < submitted ? "Interview date cannot be before the submission date." : "") ||
        (experience && (!roles.trim() || !conduct.trim()) ? "Add the roles & responsibilities and conduct for the experience letter." : "")
      }
      submit={() =>
        onSave({
          date,
          interviewer: interviewer.trim(),
          responses,
          notes,
          questionnaireReceived: received,
          issueExperienceLetter: experience,
          issueRelievingLetter: relieving,
          rolesAndResponsibilities: roles,
          conductEvaluation: conduct,
        })
      }
    >
      <Grid>
        <Field label="Interview Date" required htmlFor="ex-iv-date">
          <Input id="ex-iv-date" type="date" min={submitted} max={addDays(todayIst(), 365)} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Interviewer" required htmlFor="ex-iv-by">
          <Input id="ex-iv-by" placeholder="Enter name here" maxLength={120} value={interviewer} onChange={(e) => setInterviewer(e.target.value)} />
        </Field>
      </Grid>
      <Field label="Questionnaire responses" htmlFor="ex-iv-resp">
        <TextArea id="ex-iv-resp" rows={2} maxLength={2000} className="h-[70px] min-h-[70px]" placeholder="What influenced the decision? What could improve?" value={responses} onChange={(e) => setResponses(e.target.value)} />
      </Field>
      <Field label="Confidential interview notes" htmlFor="ex-iv-notes">
        <TextArea id="ex-iv-notes" rows={2} maxLength={2000} className="h-[70px] min-h-[70px]" placeholder="Summarize feedback and follow-up actions" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <Checkbox checked={received} onChange={setReceived}>
        Employee questionnaire received
      </Checkbox>
      <LetterRow label="Experience letter" on={experience} onToggle={() => setExperience((v) => !v)}>
        {experience ? (
          <>
            <Field label="Roles and responsibilities" required htmlFor="ex-iv-roles">
              <TextArea id="ex-iv-roles" rows={2} maxLength={2000} className="h-[60px] min-h-[60px]" value={roles} onChange={(e) => setRoles(e.target.value)} />
            </Field>
            <Field label="Conduct during employment" required htmlFor="ex-iv-conduct">
              <Input id="ex-iv-conduct" placeholder="e.g. satisfactory and professional" maxLength={200} value={conduct} onChange={(e) => setConduct(e.target.value)} />
            </Field>
          </>
        ) : null}
      </LetterRow>
      <LetterRow label="Relieving letter" on={relieving} onToggle={() => setRelieving((v) => !v)} />
    </StageShell>
  );
}

function SettlementForm({ r, onSave }: FormProps) {
  const saved = r.exitCycle?.settlement;
  const str = (n?: number) => (n == null ? "" : String(n));
  const [dues, setDues] = useState(str(saved?.totalDues));
  const [deductions, setDeductions] = useState(str(saved?.deductions));
  const [recoveries, setRecoveries] = useState(str(saved?.recoveries));
  const [date, setDate] = useState(dayKey(saved?.settlementDate));
  const [verified, setVerified] = useState(Boolean(saved?.financeVerified));
  const [notes, setNotes] = useState(saved?.notes || "");
  const lwd = dayKey(r.lastWorkingDay);
  const amounts: [string, string][] = [
    [dues, "Total dues"],
    [deductions, "Deductions"],
    [recoveries, "Recoveries"],
  ];
  const n = (v: string) => Number(v) || 0;
  const total = n(dues) - n(deductions) - n(recoveries);

  return (
    <StageShell
      check={() =>
        amounts.map(([v, l]) => (v !== "" && !(Number(v) >= 0) ? `${l} must be a positive amount.` : "")).find(Boolean) ||
        required([
          [date, "Settlement date is required."],
          [verified, "Finance must verify the settlement."],
        ]) ||
        (lwd && date < lwd ? "Settlement date cannot be before the last working date." : "")
      }
      submit={() => onSave({ totalDues: dues, deductions, recoveries, settlementDate: date, financeVerified: verified, notes })}
    >
      <Grid>
        <Field label="Total Dues" htmlFor="ex-st-dues">
          <Input id="ex-st-dues" type="number" min={0} inputMode="decimal" placeholder="Enter amount" value={dues} onChange={(e) => setDues(e.target.value)} />
        </Field>
        <Field label="Deductions" htmlFor="ex-st-ded">
          <Input id="ex-st-ded" type="number" min={0} inputMode="decimal" placeholder="Enter amount" value={deductions} onChange={(e) => setDeductions(e.target.value)} />
        </Field>
        <Field label="Recoveries" htmlFor="ex-st-rec">
          <Input id="ex-st-rec" type="number" min={0} inputMode="decimal" placeholder="Enter amount" value={recoveries} onChange={(e) => setRecoveries(e.target.value)} />
        </Field>
        <Field label="Settlement Date" required htmlFor="ex-st-date">
          <Input id="ex-st-date" type="date" min={lwd || undefined} max={addDays(todayIst(), 365)} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </Grid>
      <Note tone="info">Final payable amount, Calculated from dues − deductions − recoveries = {money(total)}</Note>
      <Checkbox checked={verified} onChange={setVerified}>
        Finance has verified the settlement
      </Checkbox>
      <Field label="F&F notes" htmlFor="ex-st-notes">
        <TextArea id="ex-st-notes" rows={2} maxLength={2000} className="h-[70px] min-h-[70px]" placeholder="Enter here" value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </StageShell>
  );
}

/** Figma "Exited" (525:193192): exit record ticks and the issued letters. */
function ClosedSummary({ r }: { r: Resignation }) {
  const c = r.exitCycle || {};
  const exited = r.status === "Released";
  const record: [boolean, string][] = [
    [Boolean(c.knowledgeTransfer?.completedAt), "Knowledge transfer signed off"],
    [Boolean(c.assets?.completedAt), "Assets and access cleared"],
    [Boolean(c.settlement?.financeVerified), "Settlement verified by Finance"],
    [Boolean(c.exitInterview?.completedAt), "Exit interview recorded"],
    [Boolean(r.experienceLetter || r.relievingLetter), "Exit documents generated"],
  ];
  if (r.status !== "Released" && r.status !== "Approved") {
    return <Note tone="blue">{closedSubtitle(r)}</Note>;
  }
  return (
    <div className="flex flex-col gap-[9px]">
      <Note tone="green">{exited ? "✓  All clearances verified · Request closed" : `✓  Settlement confirmed · Final settlement ${fullDate(r.finalSettlementDate)}`}</Note>
      <h4 className="m-0 text-[15px] leading-[21px] font-bold text-wz-heading">Exit record</h4>
      <ul className="m-0 flex list-none flex-col gap-[9px] p-0">
        {record.map(([done, label]) => (
          <li key={label} className={cn("flex items-center gap-[9px] text-xs leading-[17px]", done ? "text-[#086346]" : "text-wz-text-muted")}>
            <span className={cn("rounded-[4px] font-bold", done ? "bg-[#e4f5eb]" : "w-3 text-center")} aria-hidden>
              {done ? "✓" : "–"}
            </span>
            {label}
          </li>
        ))}
      </ul>
      {(
        [
          ["experienceLetter", "Experience letter", r.isExperienceLetterIssued],
          ["relievingLetter", "Relieving letter", r.isRelievingLetterIssued],
        ] as const
      ).map(([type, label, wanted]) =>
        wanted || r[type] ? (
          <div key={type} className="flex items-center justify-between gap-2 rounded-[7px] bg-[#eaf2fc] p-[9px]">
            <span className="text-xs leading-[17px] font-semibold text-wz-primary">{label}</span>
            {r[type] ? (
              <ViewLetter id={r._id} type={type} label={label} />
            ) : (
              <span className="text-[11px] text-wz-text-muted">Issued the day after LWD</span>
            )}
          </div>
        ) : null,
      )}
    </div>
  );
}

function ViewLetter({ id, type, label }: { id: string; type: "experienceLetter" | "relievingLetter"; label: string }) {
  const [error, setError] = useState("");
  return (
    <span className="flex items-center gap-2">
      {error ? <span className="text-[10px] text-wz-error">{error}</span> : null}
      <button
        type="button"
        aria-label={`View ${label}`}
        className="inline-flex cursor-pointer items-center justify-center rounded-wz-md border-0 bg-transparent p-1.5 text-wz-heading hover:bg-white/60"
        onClick={() => openResignationFile(id, type).catch((err) => setError(errorText(err, "Could not open the letter.")))}
      >
        <Eye size={12} />
      </button>
    </span>
  );
}
