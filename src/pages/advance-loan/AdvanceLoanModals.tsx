import { useState, type ReactNode } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  Field,
  Input,
  Modal,
  Pagination,
  SegmentedToggle,
  Select,
  TextArea,
  cn,
  showSuccessToast,
} from "../../design-system";
import { ApiError } from "../../lib/apiClient";
import { readSessionUser } from "../../layouts/sessionUser";
import {
  useApproveLoanRequest,
  useCancelLoanRequest,
  useCreateLoanRequest,
  useLoanConfig,
  useLoanRequest,
  useRecordLoanPayment,
  useRejectLoanRequest,
  useSkipLoanMonth,
} from "../../hooks/useAdvanceLoan";
import type { LoanRequest, PaymentMethod } from "../../services/advanceLoanService";
import LeaveMetrics from "../leave/LeaveMetrics";
import {
  EMPTY_FORM,
  INSTALMENT_BADGE,
  METHOD_LABEL,
  PRIORITY_LABEL,
  STATUS_BADGE,
  STATUS_LABEL,
  TYPE_LABEL,
  buildLoanBody,
  dateTime,
  decidedBy,
  deductionMonthLabel,
  employeeOf,
  money,
  months,
  nextDue,
  shortDate,
  todayIst,
  validateLoanForm,
  validatePaymentForm,
  type LoanForm,
} from "./advanceLoanViewModel";

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

const ApiErrorBanner = ({ message }: { message: string }) =>
  message ? (
    <p role="alert" className="m-0 rounded-wz-md bg-[#fef3f2] px-3 py-2 text-xs text-wz-error">
      {message}
    </p>
  ) : null;

/** Figma "Request Advance/Loan" (466:120590 / 466:120658 / 466:120929). */
export function LoanRequestModal({ onClose, onCreated }: { onClose: () => void; onCreated?: () => void }) {
  const [form, setForm] = useState<LoanForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof LoanForm, string>>>({});
  const [apiError, setApiError] = useState("");
  const config = useLoanConfig(true).data;
  const create = useCreateLoanRequest();

  const isLoan = form.requestType === "LOAN";
  const oneTime = form.repaymentOption === "ONE_TIME";
  const rate = isLoan && config?.isLoanInterestEnabled !== false ? Number(config?.loanInterestRate) || 0 : 0;

  const set = <K extends keyof LoanForm>(k: K, v: LoanForm[K]) => {
    // Loans are repaid in monthly instalments only.
    setForm((f) => ({ ...f, [k]: v, ...(k === "requestType" && v === "LOAN" ? { repaymentOption: "MONTHLY_INSTALLMENTS" as const } : {}) }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async () => {
    const e = validateLoanForm(form, config);
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      await create.mutateAsync(buildLoanBody(form, config));
      showSuccessToast(`${TYPE_LABEL[form.requestType]} request submitted`);
      onCreated?.();
      onClose();
    } catch (err) {
      setApiError(errorText(err, "Could not submit the request."));
    }
  };

  return (
    <Modal
      open
      title="Request Advance/Loan"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={create.isPending}>
            {create.isPending ? "Submitting…" : "Submit Request"}
          </Button>
        </>
      }
    >
      <div className="-mt-2 flex flex-col gap-6">
        <ApiErrorBanner message={apiError} />
        <div className="grid grid-cols-2 gap-6 max-md:grid-cols-1 max-md:gap-4">
          <Field label="Request Type" required htmlFor="loan-type">
            <Select id="loan-type" value={form.requestType} onChange={(e) => set("requestType", e.target.value as LoanForm["requestType"])}>
              {Object.entries(TYPE_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label={isLoan ? `Amount (₹) - ${rate > 0 ? `${rate}% interest` : "No interest applicable"}` : "Amount (₹)"}
            required
            htmlFor="loan-amount"
            error={errors.amount}
          >
            <Input
              id="loan-amount"
              type="number"
              min={0.01}
              step="0.01"
              inputMode="decimal"
              placeholder="Enter amount here"
              value={form.amount}
              invalid={Boolean(errors.amount)}
              onChange={(e) => set("amount", e.target.value)}
            />
          </Field>
        </div>
        <Field label="Reason" required htmlFor="loan-reason" error={errors.reason}>
          <TextArea
            id="loan-reason"
            rows={2}
            maxLength={500}
            className="h-[70px] min-h-[70px]"
            placeholder="Enter your reason here"
            value={form.reason}
            invalid={Boolean(errors.reason)}
            onChange={(e) => set("reason", e.target.value)}
          />
        </Field>
        <SegmentedToggle
          label="Repayment Option"
          required
          tight
          value={form.repaymentOption}
          onChange={(v) => set("repaymentOption", v)}
          options={
            isLoan
              ? ([["MONTHLY_INSTALLMENTS", "Monthly Instalments"]] as const)
              : ([
                  ["ONE_TIME", "One Time Payment"],
                  ["MONTHLY_INSTALLMENTS", "Monthly Instalments"],
                ] as const)
          }
        />
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-6 max-md:grid-cols-1 max-md:gap-4">
            {oneTime ? (
              <Field label="Tenure (Months)" required htmlFor="loan-tenure" error={errors.tenure}>
                <Input
                  id="loan-tenure"
                  type="number"
                  min={1}
                  step={1}
                  placeholder="Enter here"
                  value={form.tenure}
                  invalid={Boolean(errors.tenure)}
                  onChange={(e) => set("tenure", e.target.value)}
                />
              </Field>
            ) : (
              <Field label="Monthly Instalment Amount (₹)" required htmlFor="loan-monthly" error={errors.repaymentAmount}>
                <Input
                  id="loan-monthly"
                  type="number"
                  min={0.01}
                  step="0.01"
                  inputMode="decimal"
                  placeholder="How much you can pay each month"
                  value={form.repaymentAmount}
                  invalid={Boolean(errors.repaymentAmount)}
                  onChange={(e) => set("repaymentAmount", e.target.value)}
                />
              </Field>
            )}
            <Field label="Priority" required htmlFor="loan-priority" error={errors.priority}>
              <Select
                id="loan-priority"
                value={form.priority}
                invalid={Boolean(errors.priority)}
                className={cn(!form.priority && "text-wz-text-muted")}
                onChange={(e) => set("priority", e.target.value as LoanForm["priority"])}
              >
                <option value="" disabled>
                  Select High/ Medium/ Low/ Urgent
                </option>
                {Object.entries(PRIORITY_LABEL).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <p className="m-0 rounded-[6px] bg-[#fff7e8] px-3 py-2 text-[10px] leading-3 font-semibold text-[#8c641f]">
            {oneTime
              ? "Due after this many months. Manual repayment - not deducted from salary."
              : "This amount is deducted from your salary each month."}
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-wz-heading">
          <input
            type="checkbox"
            className="size-3.5 cursor-pointer accent-wz-primary"
            checked={form.isEmergency}
            onChange={(e) => set("isEmergency", e.target.checked)}
          />
          Mark as Emergency Request
        </label>
      </div>
    </Modal>
  );
}

const SectionTitle = ({ children }: { children: ReactNode }) => (
  <h3 className="m-0 border-b border-[#e4eaf2] pb-1 text-[13px] leading-[1.45] font-semibold text-wz-heading">{children}</h3>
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

const PAGE = 10;

/** Figma table inside overlays (466:121316 / 466:121325): 12px rows, simple paging. */
function MiniTable<T>({
  headers,
  rows,
  render,
  empty,
}: {
  headers: [string, string?][];
  rows: T[];
  render: (row: T) => ReactNode[];
  empty: string;
}) {
  const [page, setPage] = useState(1);
  const pages = Math.max(Math.ceil(rows.length / PAGE), 1);
  const slice = rows.slice((page - 1) * PAGE, page * PAGE);
  if (!rows.length) return <p className="m-0 text-xs text-wz-text-muted">{empty}</p>;
  return (
    <div className="overflow-hidden rounded-wz-xl border border-wz-border bg-white">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] table-fixed border-collapse text-left text-xs leading-[normal] text-wz-heading">
          <thead>
            <tr>
              {headers.map(([h, cls]) => (
                <th key={h} className={cn("border-b border-[#e9ecef] bg-[#f8f9fa] px-2 py-3 font-semibold first:pl-4 last:pr-4", cls)}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {slice.map((row, i) => (
              <tr key={i} className="border-b border-[#e9ecef] last:border-b-0">
                {render(row).map((cell, j) => (
                  <td key={j} className="px-2 py-3.5 align-middle break-words first:pl-4 last:pr-4">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination
        variant="simple"
        page={page}
        pages={pages}
        onPageChange={setPage}
        summary={`Showing ${(page - 1) * PAGE + 1}–${Math.min(page * PAGE, rows.length)} of ${rows.length} entries`}
      />
    </div>
  );
}

const Sub = ({ main, sub }: { main: ReactNode; sub: string }) => (
  <>
    {main}
    <span className="mt-0.5 block text-[10px] text-wz-text-muted">{sub}</span>
  </>
);

/** Figma "View Request Details" (466:121206). Own pending requests can be cancelled here. */
export function LoanDetailsModal({ id, onClose }: { id: string; onClose: () => void }) {
  const query = useLoanRequest(id);
  const cancel = useCancelLoanRequest();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [error, setError] = useState("");
  const r = query.data;
  const user = readSessionUser();

  const emp = r ? employeeOf(r) : null;
  const ownId = r?.employeeId && typeof r.employeeId === "object" ? r.employeeId._id : r?.employeeId;
  const cancellable = Boolean(r && r.status === "PENDING" && user?.employeeId && String(ownId) === String(user.employeeId));

  const doCancel = async () => {
    try {
      await cancel.mutateAsync(id);
      showSuccessToast("Request cancelled");
      onClose();
    } catch (err) {
      setError(errorText(err, "Could not cancel the request."));
      setConfirmCancel(false);
    }
  };

  const body = (r: LoanRequest) => {
    const by = decidedBy(r);
    const rejected = r.status === "REJECTED";
    return (
      <div className="-mt-2 flex flex-col gap-6">
        <ApiErrorBanner message={error} />
        <LeaveMetrics
          className="grid-cols-2 gap-4 md:grid-cols-4"
          metrics={[
            { key: "a", label: "Total Amount", value: money(r.amount) },
            { key: "i", label: "Interest", value: money(r.interestAmount) },
            { key: "p", label: "Total Payable", value: money(r.totalPayableAmount ?? r.amount) },
            { key: "d", label: "Total Paid", value: money(r.totalPaid) },
          ]}
        />
        <section className="flex flex-col gap-6">
          <SectionTitle>Request Information</SectionTitle>
          <div className="grid grid-cols-2 gap-x-6 gap-y-4 max-md:grid-cols-1">
            <Info label="Employee Name" value={emp?.name} sub={emp?.code} />
            <Info label="Current Status" value={<Badge status={STATUS_BADGE[r.status]}>{STATUS_LABEL[r.status]}</Badge>} />
            <Info label="Type" value={TYPE_LABEL[r.requestType]} />
            <Info label="Repayment Option" value={`${months(r)} months`} />
            <Info label="Interest Rate" value={r.requestType === "LOAN" && r.interestRate ? `${r.interestRate}%` : "-"} />
            <Info label="Next Deduction Month" value={deductionMonthLabel(r.deductionMonth, r.status)} />
            <Info label="Priority" value={r.priority ? PRIORITY_LABEL[r.priority] : "-"} />
            <Info label="Requested Date" value={shortDate(r.createdAt, true)} />
            <Info
              label={rejected ? "Rejected By & At" : "Approved By & At"}
              value={by.name}
              sub={(rejected ? r.rejectedAt : r.approvedAt) ? shortDate(rejected ? r.rejectedAt : r.approvedAt, true) : undefined}
            />
            <Info label="Disbursed Date" value={shortDate(r.disbursedDate, true)} />
            <div className="col-span-full flex flex-col gap-4">
              <Info label="Reason Statement" value={r.reason || "-"} />
              {rejected ? <Info label="Rejection Reason" value={r.rejectionReason || "-"} /> : null}
            </div>
          </div>
        </section>
        <section className="flex flex-col gap-6">
          <SectionTitle>Payment History</SectionTitle>
          <MiniTable
            headers={[["Date"], ["Amount"], ["Method", "w-[100px]"], ["Reference"], ["Remarks", "w-[100px]"], ["Approved By/ At", "w-[110px]"]]}
            rows={
              r.paymentHistory?.length
                ? r.paymentHistory
                : (r.totalPaid ?? 0) > 0
                  ? [
                      {
                        paymentDate: r.updatedAt || r.approvedAt || r.createdAt,
                        amount: r.totalPaid,
                        remarks: "Recorded prior to detailed payment log",
                      },
                    ]
                  : []
            }
            empty="No payments recorded yet."
            render={(p) => [
              shortDate(p.paymentDate),
              money(p.amount),
              p.paymentMethod ? METHOD_LABEL[p.paymentMethod] : "-",
              p.referenceNumber || "-",
              p.remarks || "-",
              <Sub key="by" main={p.recordedBy?.name || "-"} sub={dateTime(p.createdAt || p.paymentDate)} />,
            ]}
          />
        </section>
        {r.monthlyBreakdown?.length ? (
          <section className="flex flex-col gap-6">
            <SectionTitle>Repayment Schedule</SectionTitle>
            <MiniTable
              headers={[["Month & Paid Date"], ["Amount"], ["Interest"], ["Status"]]}
              rows={r.monthlyBreakdown}
              empty=""
              render={(b) => {
                const totalRow = Math.round(((b.amount || 0) + (b.interestAmount || 0)) * 100) / 100;
                const partial = b.status === "PARTIALLY_PAID" || ((b.paidAmount || 0) > 0 && b.status !== "PAID");
                const [tone, label] = partial
                  ? INSTALMENT_BADGE.PARTIALLY_PAID!
                  : INSTALMENT_BADGE[b.status || "UPCOMING"] || INSTALMENT_BADGE.UPCOMING!;
                const monthLabel = [b.month, b.year].filter(Boolean).join(" ") || "-";
                return [
                  <Sub key="m" main={monthLabel} sub={b.paidDate ? shortDate(b.paidDate, true) : "-"} />,
                  money(b.amount),
                  money(b.interestAmount),
                  <div key="s" className="flex flex-col items-start gap-0.5">
                    <Badge status={tone}>{label}</Badge>
                    {partial && (b.paidAmount || 0) > 0 ? (
                      <span className="text-[10px] text-wz-text-muted">
                        {money(b.paidAmount)} of {money(totalRow)}
                      </span>
                    ) : null}
                  </div>,
                ];
              }}
            />
          </section>
        ) : r.customRepaymentSchedule?.length ? (
          <section className="flex flex-col gap-6">
            <SectionTitle>Repayment Schedule</SectionTitle>
            <MiniTable
              headers={[["Due Date & Paid Date"], ["Amount"], ["Status"]]}
              rows={r.customRepaymentSchedule}
              empty=""
              render={(c) => {
                const [tone, label] = INSTALMENT_BADGE[c.status || "UPCOMING"] || INSTALMENT_BADGE.UPCOMING!;
                return [
                  <Sub key="d" main={shortDate(c.date, true)} sub={c.paidDate ? shortDate(c.paidDate, true) : "-"} />,
                  money(c.amount),
                  <Badge key="s" status={tone}>
                    {label}
                  </Badge>,
                ];
              }}
            />
          </section>
        ) : null}
      </div>
    );
  };

  return (
    <>
      <Modal
        open
        title="View Request Details"
        onClose={onClose}
        footer={
          cancellable ? (
            <>
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
              <Button variant="destructive" onClick={() => setConfirmCancel(true)}>
                Cancel Request
              </Button>
            </>
          ) : undefined
        }
      >
        {r ? (
          body(r)
        ) : (
          <p className={cn("m-0 py-8 text-center text-sm", query.isError ? "text-wz-error" : "text-wz-text-muted")}>
            {query.isError ? "Could not load the request." : "Loading…"}
          </p>
        )}
      </Modal>
      <ConfirmDialog
        open={confirmCancel}
        tone="destructive"
        title="Cancel this request?"
        message="The request will be withdrawn and cannot be approved afterwards."
        confirmLabel="Cancel Request"
        cancelLabel="Keep"
        loading={cancel.isPending}
        onConfirm={() => void doCancel()}
        onClose={() => setConfirmCancel(false)}
      />
    </>
  );
}

/** Figma "Record Payment" (466:120726) with the payment-method list (466:88709). */
export function RecordPaymentModal({ row, onClose }: { row: LoanRequest; onClose: () => void }) {
  const remaining = row.remainingAmount ?? 0;
  const prefill = row.repaymentOption === "MONTHLY_INSTALLMENTS" ? nextDue(row.monthlyBreakdown) : remaining;
  const [form, setForm] = useState({
    amount: prefill ? String(Math.min(prefill, remaining)) : "",
    paymentDate: todayIst(),
    paymentMethod: "SALARY_DEDUCTION" as PaymentMethod,
    referenceNumber: "",
    remarks: "",
  });
  const [error, setError] = useState("");
  const record = useRecordLoanPayment();
  const set = (k: keyof typeof form) => (v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setError("");
  };

  const submit = async () => {
    const validationError = validatePaymentForm({
      amount: form.amount,
      paymentDate: form.paymentDate,
      remaining,
    });
    if (validationError) return setError(validationError);
    const amount = Math.round(Number(form.amount) * 100) / 100;
    try {
      await record.mutateAsync({ id: row._id, ...form, amount, referenceNumber: form.referenceNumber.trim(), remarks: form.remarks.trim() });
      showSuccessToast("Payment recorded");
      onClose();
    } catch (err) {
      setError(errorText(err, "Could not record the payment."));
    }
  };

  return (
    <Modal
      open
      title="Record Payment"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={record.isPending}>
            {record.isPending ? "Recording…" : "Record Payment"}
          </Button>
        </>
      }
    >
      <div className="-mt-2 flex flex-col gap-6">
        <ApiErrorBanner message={error} />
        <div className="grid grid-cols-2 gap-6 max-md:grid-cols-1 max-md:gap-4">
          <Field label="Payment Amount (₹)" required htmlFor="pay-amount" hint={`Remaining: ${money(remaining)}`}>
            <Input
              id="pay-amount"
              type="number"
              min={0.01}
              step="0.01"
              inputMode="decimal"
              placeholder="Enter amount here"
              value={form.amount}
              invalid={Boolean(error)}
              onChange={(e) => set("amount")(e.target.value)}
            />
          </Field>
          <Field label="Payment Date" required htmlFor="pay-date">
            <Input id="pay-date" type="date" max={todayIst()} value={form.paymentDate} onChange={(e) => set("paymentDate")(e.target.value)} />
          </Field>
          <Field label="Payment Method" required htmlFor="pay-method">
            <Select id="pay-method" value={form.paymentMethod} onChange={(e) => set("paymentMethod")(e.target.value)}>
              {Object.entries(METHOD_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Reference Number" htmlFor="pay-ref">
            <Input id="pay-ref" maxLength={100} placeholder="Enter here" value={form.referenceNumber} onChange={(e) => set("referenceNumber")(e.target.value)} />
          </Field>
        </div>
        <Field label="Remarks" htmlFor="pay-remarks">
          <TextArea
            id="pay-remarks"
            rows={2}
            maxLength={500}
            className="h-[70px] min-h-[70px]"
            placeholder="Enter here"
            value={form.remarks}
            onChange={(e) => set("remarks")(e.target.value)}
          />
        </Field>
      </div>
    </Modal>
  );
}

/** Approve (disbursed date + optional comment) or reject (reason required). */
export function LoanDecisionDialog({
  row,
  decision,
  onClose,
}: {
  row: LoanRequest;
  decision: "approve" | "reject";
  onClose: () => void;
}) {
  const [comment, setComment] = useState("");
  const [disbursedDate, setDisbursedDate] = useState(todayIst());
  const [error, setError] = useState("");
  const approve = useApproveLoanRequest();
  const reject = useRejectLoanRequest();
  const isReject = decision === "reject";
  const pending = approve.isPending || reject.isPending;

  const submit = async () => {
    if (isReject && !comment.trim()) return setError("Rejection reason is required.");
    if (!isReject && !disbursedDate) return setError("Select the disbursed date.");
    try {
      if (isReject) await reject.mutateAsync({ id: row._id, reason: comment.trim() });
      else await approve.mutateAsync({ id: row._id, disbursedDate, comments: comment.trim() || undefined });
      showSuccessToast(isReject ? "Request rejected" : "Request approved");
      onClose();
    } catch (err) {
      setError(errorText(err, "Could not update the request."));
    }
  };

  return (
    <ConfirmDialog
      open
      tone={isReject ? "destructive" : "success"}
      title={isReject ? "Reject request?" : "Approve request?"}
      message={`${TYPE_LABEL[row.requestType]} of ${money(row.amount)} for ${employeeOf(row).name}.`}
      confirmLabel={isReject ? "Reject" : "Approve"}
      loading={pending}
      onConfirm={() => void submit()}
      onClose={onClose}
    >
      <div className="mt-3 flex flex-col gap-3">
        {!isReject ? (
          <Field label="Disbursed Date" required htmlFor="loan-disbursed">
            <Input id="loan-disbursed" type="date" max={todayIst()} value={disbursedDate} onChange={(e) => setDisbursedDate(e.target.value)} />
          </Field>
        ) : null}
        <Field label={isReject ? "Reason" : "Comment (optional)"} required={isReject} htmlFor="loan-decision" error={error || undefined}>
          <TextArea
            id="loan-decision"
            rows={3}
            maxLength={500}
            value={comment}
            placeholder="Enter reason here"
            onChange={(e) => {
              setComment(e.target.value);
              setError("");
            }}
          />
        </Field>
      </div>
    </ConfirmDialog>
  );
}

/** Figma "Skip This Month's Deduction" (466:88358). */
export function SkipMonthDialog({ row, onClose }: { row: LoanRequest; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const skip = useSkipLoanMonth();

  const submit = async () => {
    if (!reason.trim()) return setError("Reason is required.");
    try {
      await skip.mutateAsync({ id: row._id, reason: reason.trim() });
      showSuccessToast("Deduction moved to next month");
      onClose();
    } catch (err) {
      setError(errorText(err, "Could not skip this month."));
    }
  };

  return (
    <ConfirmDialog
      open
      title="Skip This Month's Deduction"
      message="Are you sure you want to skip this month's deduction for this employee? All upcoming unpaid months will be pushed forward by one month (e.g. Jul, Aug → Aug, Sep)."
      confirmLabel="Skip Month"
      loading={skip.isPending}
      onConfirm={() => void submit()}
      onClose={onClose}
    >
      <Field label="Reason" required htmlFor="loan-skip-reason" error={error || undefined} className="mt-3">
        <TextArea
          id="loan-skip-reason"
          rows={3}
          maxLength={500}
          placeholder="Enter reason here"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setError("");
          }}
        />
      </Field>
    </ConfirmDialog>
  );
}
