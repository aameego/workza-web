import { useState } from "react";
import { Button, ConfirmDialog, TabSwitcher, TextArea, cn, showSuccessToast } from "../../design-system";
import { useCorrectionsForReview, useDecideCorrection } from "../../hooks/useProfile";
import type { CorrectionRequest, CorrectionStatus } from "../../services/profileService";
import { RequestDetails } from "../profile/ProfileCorrections";
import { CORRECTION_STATUS as STATUS, apiMessage, fmtDate } from "../profile/profileViewModel";

const TABS: { value: CorrectionStatus; label: string }[] = [
  { value: "Pending", label: "Pending" },
  { value: "Approved", label: "Approved" },
  { value: "Rejected", label: "Rejected" },
];

/** HR / Admin queue for employees' identity and bank correction requests. */
export default function CorrectionReviewPage() {
  const [tab, setTab] = useState<CorrectionStatus>("Pending");
  const [open, setOpen] = useState<CorrectionRequest | null>(null);
  const query = useCorrectionsForReview(tab);
  const rows = query.data || [];

  return (
    <section className="flex flex-col gap-6 rounded-wz-xl border border-wz-border bg-white p-6 max-md:gap-4 max-md:p-4">
      <div className="flex flex-col gap-1">
        <h2 className="m-0 text-lg leading-[1.5] font-bold text-wz-heading">Profile corrections</h2>
        <p className="m-0 text-[13px] leading-[1.6] text-wz-text-muted">
          Identity and bank corrections raised by employees. Approving writes the new value to the employee record.
        </p>
      </div>
      <div className="overflow-x-auto">
        <TabSwitcher aria-label="Request status" items={TABS} value={tab} onChange={setTab} className="!flex-nowrap whitespace-nowrap" />
      </div>

      {query.isLoading || query.isError || !rows.length ? (
        <p className={cn("m-0 py-8 text-center text-sm", query.isError ? "text-wz-error" : "text-wz-text-muted")}>
          {query.isLoading
            ? "Loading requests…"
            : query.isError
              ? apiMessage(query.error, "Could not load correction requests.")
              : `No ${tab.toLowerCase()} requests.`}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {rows.map((r) => (
            <li
              key={r._id}
              className="flex items-center gap-4 rounded-wz-md border border-wz-border p-4 max-md:flex-col max-md:items-stretch"
            >
              <div className="grid min-w-0 flex-1 grid-cols-4 gap-4 text-xs leading-[18px] max-md:grid-cols-1 max-md:gap-2">
                <div className="min-w-0">
                  <p className="m-0 font-semibold text-wz-heading">{r.employee?.name || "—"}</p>
                  <p className="m-0 text-wz-text-muted">{r.employee?.employeeCode} · {r.code}</p>
                </div>
                <div className="min-w-0 text-wz-text-muted">
                  <p className="m-0">{r.sectionLabel}</p>
                  <p className="m-0 font-semibold text-wz-heading">{r.fieldLabel}</p>
                </div>
                <div className="min-w-0 [overflow-wrap:anywhere] text-wz-text-muted">
                  <p className="m-0 line-through">{r.currentValue || "Not provided"}</p>
                  <p className="m-0 font-semibold text-wz-heading">{r.requestedValue}</p>
                </div>
                <div className="min-w-0 text-wz-text-muted">
                  <p className="m-0">Submitted {fmtDate(r.createdAt)}</p>
                  <p className={cn("m-0 font-semibold", STATUS[r.status].tone)}>{STATUS[r.status].text}</p>
                </div>
              </div>
              <Button variant={r.status === "Pending" ? "primary" : "secondary"} className="h-10 min-h-10 w-[140px] max-md:w-full" onClick={() => setOpen(r)}>
                {r.status === "Pending" ? "Review" : "View"}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {open ? <ReviewDialog r={open} onClose={() => setOpen(null)} /> : null}
    </section>
  );
}

function ReviewDialog({ r, onClose }: { r: CorrectionRequest; onClose: () => void }) {
  const decide = useDecideCorrection();
  const [rejecting, setRejecting] = useState(false);
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const submit = (decision: "approve" | "reject") => {
    if (decision === "reject" && note.trim().length < 3) {
      setError("Please add a rejection note (at least 3 characters)");
      return;
    }
    setError("");
    decide.mutate(
      { id: r._id, decision, note: note.trim() || undefined },
      {
        onSuccess: () => {
          setConfirmApprove(false);
          showSuccessToast(
            decision === "approve"
              ? "Correction request approved."
              : "Correction request rejected.",
          );
          onClose();
        },
        onError: (e) => {
          setConfirmApprove(false);
          setError(apiMessage(e, "Could not save the decision."));
        },
      },
    );
  };

  if (r.status !== "Pending") return <RequestDetails r={r} onClose={onClose} />;

  return (
    <>
      <RequestDetails
        r={r}
        onClose={onClose}
        footer={
          <div className="flex w-full flex-col gap-3">
            {rejecting ? (
              <TextArea
                autoFocus
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Tell the employee why (shown on their profile)"
                aria-label="Rejection note"
                invalid={Boolean(error)}
              />
            ) : null}
            {error ? <p className="m-0 text-xs text-wz-error" role="alert">{error}</p> : null}
            <div className="flex gap-3">
              {rejecting ? (
                <>
                  <Button variant="secondary" className="flex-1" disabled={decide.isPending} onClick={() => setRejecting(false)}>
                    Back
                  </Button>
                  <Button variant="destructive" className="flex-1" disabled={decide.isPending} onClick={() => submit("reject")}>
                    Reject request
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="secondary" className="flex-1" disabled={decide.isPending} onClick={() => setRejecting(true)}>
                    Reject
                  </Button>
                  <Button className="flex-1" disabled={decide.isPending} onClick={() => setConfirmApprove(true)}>
                    {decide.isPending ? "Saving…" : "Approve & update profile"}
                  </Button>
                </>
              )}
            </div>
          </div>
        }
      />
      <ConfirmDialog
        open={confirmApprove}
        title="Approve correction request?"
        message={`This will update ${r.employee?.name || "this employee"}'s ${r.fieldLabel} to "${r.requestedValue}".`}
        tone="success"
        confirmLabel={decide.isPending ? "Saving…" : "Approve & update"}
        loading={decide.isPending}
        onConfirm={() => submit("approve")}
        onClose={() => setConfirmApprove(false)}
      />
    </>
  );
}
