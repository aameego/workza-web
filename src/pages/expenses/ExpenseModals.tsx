import { useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import {
  Avatar,
  Button,
  ConfirmDialog,
  Field,
  Input,
  Modal,
  Select,
  TextArea,
  cn,
  showSuccessToast,
} from "../../design-system";
import {
  useApproveExpense,
  useCancelExpense,
  useCreateExpense,
  useDeleteExpense,
  useReimburseExpense,
  useRejectExpense,
  useSubmitExpense,
} from "../../hooks/useExpenses";
import { ApiError } from "../../lib/apiClient";
import { initialsFor } from "../../layouts/sessionUser";
import type { EmployeeSearchResult } from "../../services/employeeService";
import { EXPENSE_CATEGORIES, type Expense } from "../../services/expenseService";
import SearchableEmployeeSelect from "../attendance/SearchableEmployeeSelect";
import { RECEIPT_TYPES, employeeOf, money, validateExpenseForm, type ExpenseForm } from "./expenseViewModel";

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

/** Today as YYYY-MM-DD in IST, for the date default and max. */
const todayIst = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

const EMPTY: ExpenseForm = {
  employeeId: "",
  title: "",
  expenseDate: "",
  category: "Other",
  amount: "",
  description: "",
  receipt: null,
  submitNow: true,
};

/**
 * Figma "Submit My Expense" (466:120776) and, for Admin/HR filing on someone's
 * behalf, "Submit Expense" with Employee/ Consultant + Selected Employee (466:120842).
 */
export function SubmitExpenseModal({ forOthers, onClose }: { forOthers: boolean; onClose: () => void }) {
  const [form, setForm] = useState<ExpenseForm>({ ...EMPTY, expenseDate: todayIst() });
  const [employee, setEmployee] = useState<EmployeeSearchResult | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof ExpenseForm, string>>>({});
  const [apiError, setApiError] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const create = useCreateExpense();

  const set = <K extends keyof ExpenseForm>(k: K, v: ExpenseForm[K]) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = async () => {
    const e = validateExpenseForm(form, forOthers);
    setErrors(e);
    if (Object.keys(e).length || !form.receipt) return;
    try {
      await create.mutateAsync({
        employeeId: forOthers ? form.employeeId : undefined,
        title: form.title.trim(),
        category: form.category,
        amount: form.amount.trim(),
        expenseDate: form.expenseDate,
        description: form.description.trim(),
        receipt: form.receipt,
        submitNow: form.submitNow,
      });
      showSuccessToast(form.submitNow ? "Expense submitted for approval" : "Expense saved as draft");
      onClose();
    } catch (err) {
      setApiError(errorText(err, "Could not submit the expense."));
    }
  };

  return (
    <Modal
      open
      title={forOthers ? "Submit Expense" : "Submit My Expense"}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={create.isPending}>
            {create.isPending ? "Submitting…" : form.submitNow ? "Submit Expense" : "Save as Draft"}
          </Button>
        </>
      }
    >
      <div className="-mt-2 flex flex-col gap-6">
        {apiError ? (
          <p role="alert" className="m-0 rounded-wz-md bg-[#fef3f2] px-3 py-2 text-xs text-wz-error">
            {apiError}
          </p>
        ) : null}
        <div className="grid grid-cols-2 gap-6 max-md:grid-cols-1 max-md:gap-4">
          {forOthers ? (
            <>
              <Field label="Employee/ Consultant" required error={errors.employeeId}>
                <SearchableEmployeeSelect
                  value={form.employeeId}
                  placeholder="Select"
                  hasError={Boolean(errors.employeeId)}
                  onChange={(id, emp) => {
                    set("employeeId", id);
                    setEmployee(id ? emp || null : null);
                  }}
                />
              </Field>
              {employee ? (
                <div className="flex flex-col gap-1.5">
                  <p className="m-0 text-[13px] leading-[18px] font-semibold text-wz-heading">Selected Employee</p>
                  <div className="flex items-center gap-2.5">
                    <Avatar size="md" initials={initialsFor(employee.name || "")} />
                    <div className="min-w-0">
                      <p className="m-0 truncate text-base leading-5 font-semibold text-wz-heading">{employee.name}</p>
                      <p className="m-0 truncate text-[13px] leading-[18px] text-wz-text-muted">
                        {[employee.employeeCode, employee.designation].filter(Boolean).join("  •  ")}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="max-md:hidden" />
              )}
            </>
          ) : null}
          <Field label="Expense Title" required htmlFor="exp-title" error={errors.title}>
            <Input
              id="exp-title"
              maxLength={120}
              placeholder="Enter here"
              value={form.title}
              invalid={Boolean(errors.title)}
              onChange={(e) => set("title", e.target.value)}
            />
          </Field>
          <Field label="Expense Date" required htmlFor="exp-date" error={errors.expenseDate}>
            <Input
              id="exp-date"
              type="date"
              max={todayIst()}
              value={form.expenseDate}
              invalid={Boolean(errors.expenseDate)}
              onChange={(e) => set("expenseDate", e.target.value)}
            />
          </Field>
          <Field label="Category" required htmlFor="exp-category" error={errors.category}>
            <Select id="exp-category" value={form.category} onChange={(e) => set("category", e.target.value)}>
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Amount(₹)" required htmlFor="exp-amount" error={errors.amount}>
            <Input
              id="exp-amount"
              type="number"
              min={0.01}
              step="0.01"
              inputMode="decimal"
              placeholder="Enter here"
              value={form.amount}
              invalid={Boolean(errors.amount)}
              onChange={(e) => set("amount", e.target.value)}
            />
          </Field>
        </div>

        <Field label="Receipt" required error={errors.receipt}>
          {/* Figma dashed-uploader: 1.5px dashed, 12 radius, upload icon over the formats line. */}
          <label
            className={cn(
              "flex cursor-pointer flex-col items-center justify-center gap-4 rounded-xl border-[1.5px] border-dashed px-6 py-4 text-center",
              dragging ? "border-wz-primary bg-[#f5f8fd]" : errors.receipt ? "border-wz-error" : "border-wz-border",
            )}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const file = e.dataTransfer.files?.[0];
              if (file) set("receipt", file);
            }}
          >
            <input
              ref={fileRef}
              type="file"
              accept={RECEIPT_TYPES.join(",")}
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) set("receipt", file);
                e.target.value = "";
              }}
            />
            <Upload size={32} strokeWidth={1.5} className="text-wz-heading" aria-hidden />
            {form.receipt ? (
              <span className="inline-flex max-w-full items-center gap-2 text-[13px] text-wz-heading">
                <span className="truncate">{form.receipt.name}</span>
                <button
                  type="button"
                  aria-label="Remove receipt"
                  className="inline-flex cursor-pointer border-0 bg-transparent p-0 text-wz-text-muted"
                  onClick={(e) => {
                    e.preventDefault();
                    set("receipt", null);
                  }}
                >
                  <X size={14} />
                </button>
              </span>
            ) : null}
            <span className="p-[5px] text-xs leading-[18px] text-wz-text-muted">Supported formates: JPG, PNG or PDF · Max 10 MB</span>
          </label>
        </Field>

        <Field label="Description" htmlFor="exp-description">
          <TextArea
            id="exp-description"
            rows={2}
            maxLength={500}
            className="h-[70px] min-h-[70px]"
            placeholder="Enter here"
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
          />
        </Field>

        <label className="flex cursor-pointer items-center gap-2 text-[13px] text-wz-heading">
          <input
            type="checkbox"
            className="size-3.5 cursor-pointer accent-wz-primary"
            checked={form.submitNow}
            onChange={(e) => set("submitNow", e.target.checked)}
          />
          Submit for approval immediately
        </label>
      </div>
    </Modal>
  );
}

/** Approve (optional comment) or reject (reason required) a pending claim. */
export function ExpenseDecisionDialog({
  row,
  decision,
  onClose,
}: {
  row: Expense;
  decision: "approve" | "reject";
  onClose: () => void;
}) {
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const approve = useApproveExpense();
  const reject = useRejectExpense();
  const isReject = decision === "reject";

  const submit = async () => {
    if (isReject && !comment.trim()) return setError("Rejection reason is required.");
    try {
      await (isReject ? reject : approve).mutateAsync({ id: row._id, comment: comment.trim() });
      showSuccessToast(isReject ? "Expense rejected" : "Expense approved");
      onClose();
    } catch (err) {
      setError(errorText(err, "Could not update the expense."));
    }
  };

  return (
    <ConfirmDialog
      open
      tone={isReject ? "destructive" : "success"}
      title={isReject ? "Reject expense?" : "Approve expense?"}
      message={`${row.title} · ${money(row.amount)} for ${employeeOf(row).name}.`}
      confirmLabel={isReject ? "Reject" : "Approve"}
      loading={approve.isPending || reject.isPending}
      onConfirm={() => void submit()}
      onClose={onClose}
    >
      <div className="mt-3">
        <Field label={isReject ? "Reason" : "Comment (optional)"} required={isReject} htmlFor="exp-decision" error={error || undefined}>
          <TextArea
            id="exp-decision"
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

export type ExpenseAction = "reimburse" | "submit" | "withdraw" | "delete";

const ACTION_COPY: Record<ExpenseAction, { title: string; label: string; done: string; tone: "neutral" | "destructive" | "success" }> = {
  reimburse: { title: "Mark as reimbursed?", label: "Reimburse", done: "Expense marked as reimbursed", tone: "success" },
  submit: { title: "Submit for approval?", label: "Submit", done: "Expense submitted for approval", tone: "neutral" },
  withdraw: { title: "Withdraw this expense?", label: "Withdraw", done: "Expense moved back to draft", tone: "neutral" },
  delete: { title: "Delete draft expense?", label: "Delete", done: "Draft deleted", tone: "destructive" },
};

/** One confirm for the single-click row actions (reimburse, and the owner's submit/withdraw/delete). */
export function ExpenseActionDialog({ row, action, onClose }: { row: Expense; action: ExpenseAction; onClose: () => void }) {
  const [error, setError] = useState("");
  const mutations = {
    reimburse: useReimburseExpense(),
    submit: useSubmitExpense(),
    withdraw: useCancelExpense(),
    delete: useDeleteExpense(),
  };
  const m = mutations[action];
  const copy = ACTION_COPY[action];

  const run = async () => {
    try {
      await m.mutateAsync(row._id);
      showSuccessToast(copy.done);
      onClose();
    } catch (err) {
      setError(errorText(err, "Could not update the expense."));
    }
  };

  return (
    <ConfirmDialog
      open
      tone={copy.tone}
      title={copy.title}
      message={
        action === "reimburse"
          ? `${row.title} · ${money(row.amount)} for ${employeeOf(row).name}.`
          : `${row.title} · ${money(row.amount)}.`
      }
      confirmLabel={copy.label}
      loading={m.isPending}
      onConfirm={() => void run()}
      onClose={onClose}
    >
      {error ? (
        <p role="alert" className="m-0 mt-3 text-xs text-wz-error">
          {error}
        </p>
      ) : null}
    </ConfirmDialog>
  );
}
