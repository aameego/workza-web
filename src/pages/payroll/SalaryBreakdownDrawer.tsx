import { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Button, Field, Input, Select, cn, showSuccessToast } from "../../design-system";
import { useAddAdjustment, useCalculatePayroll, usePayroll, useRemoveAdjustment } from "../../hooks/usePayroll";
import { ApiError } from "../../lib/apiClient";
import type { EmployeeListItem } from "../../services/employeeTypes";
import type { PayrollLine, PayrollRecord } from "../../services/payrollService";
import { EmployeeModalCard } from "../employees/EmployeeActionModals";
import { managerDisplayName } from "../employees/employeeViewFormat";
import {
  money,
  monthNumber,
  overtimeLine,
  rupeesInWords,
  validateAdjustment,
  type AdjustmentForm,
} from "./payrollViewModel";

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

const sectionHead = "flex flex-col gap-0.5 border px-[9px] py-[7px] rounded-t-[6px]";
const sectionTitle = "m-0 text-[11px] leading-[15px] font-semibold tracking-[0.56px] uppercase";

function Lines({ lines, tone }: { lines: PayrollLine[]; tone?: string }) {
  if (!lines.length) return <p className="m-0 px-2 py-1.5 text-[9px] leading-3 text-[#596674]">None this month.</p>;
  return (
    <>
      {lines.map((l, i) => {
        const ot = l.code === "OT";
        return (
          <div key={`${l.code}-${i}`} className="flex items-start gap-1.5 px-2 py-1.5">
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="m-0 text-[11px] leading-[15px] font-semibold text-wz-heading">{l.name || l.code}</p>
              <p className="m-0 text-[9px] leading-3 break-all text-[#596674]">{ot && l.formula ? `OT · ${l.formula}` : l.code}</p>
            </div>
            <p className={cn("m-0 text-[11px] leading-[15px] font-bold whitespace-nowrap", ot ? "text-[#08704d]" : tone || "text-wz-heading")}>
              {money(l.amount)}
            </p>
          </div>
        );
      })}
    </>
  );
}

function Section({
  title,
  head,
  lines,
  total,
  totalTone,
}: {
  title: string;
  head: string;
  lines: PayrollLine[];
  total: number;
  totalTone: string;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className={cn(sectionHead, head)}>
        <p className={sectionTitle}>{title}</p>
      </div>
      <div className="flex flex-1 flex-col rounded-b-[8px] border border-t-0 border-wz-border">
        <div className="flex-1">
          <Lines lines={lines} />
        </div>
        <div className={cn("flex items-center gap-1.5 rounded-b-[8px] border-t border-wz-border bg-[#f8f9fa] px-2 py-[7px] text-[11px] leading-[15px] font-bold", totalTone)}>
          <span className="flex-1">Total</span>
          <span className="whitespace-nowrap">{money(total)}</span>
        </div>
      </div>
    </div>
  );
}

const EMPTY_ADJ: AdjustmentForm = { code: "", name: "", category: "Earning", amount: "", note: "" };

/** Figma One-off adjustments (525:220217): list, "+ Add", inline add form. */
function Adjustments({ record, editable }: { record: PayrollRecord; editable: boolean }) {
  const [form, setForm] = useState<AdjustmentForm | null>(null);
  const [errors, setErrors] = useState<Partial<Record<keyof AdjustmentForm, string>>>({});
  const [apiError, setApiError] = useState("");
  const add = useAddAdjustment();
  const remove = useRemoveAdjustment();
  const items = record.oneOffAdjustments || [];
  const busy = add.isPending || remove.isPending;

  const set = <K extends keyof AdjustmentForm>(k: K, v: AdjustmentForm[K]) => {
    setForm((f) => (f ? { ...f, [k]: v } : f));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const save = async () => {
    if (!form) return;
    const e = validateAdjustment(form);
    setErrors(e);
    if (Object.keys(e).length) return;
    setApiError("");
    try {
      await add.mutateAsync({
        id: record._id,
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        category: form.category,
        amount: Number(form.amount),
        note: form.note.trim(),
      });
      showSuccessToast("Adjustment added and payroll recalculated.");
      setForm(null);
    } catch (err) {
      setApiError(errorText(err, "Could not add the adjustment."));
    }
  };

  const drop = async (adjId: string) => {
    setApiError("");
    try {
      await remove.mutateAsync({ id: record._id, adjId });
      showSuccessToast("Adjustment removed and payroll recalculated.");
    } catch (err) {
      setApiError(errorText(err, "Could not remove the adjustment."));
    }
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-[8px] border border-wz-border bg-white">
      <div className="flex items-center gap-2 border-b border-wz-border bg-[#f8f9fa] px-2 py-1.5">
        <p className="m-0 flex-1 text-[11px] leading-[14px] font-semibold text-[#596674]">ONE-OFF ADJUSTMENTS</p>
        {editable && !form ? (
          <button
            type="button"
            className="inline-flex cursor-pointer items-center gap-[5px] rounded-[4px] border border-wz-border bg-white px-1.5 py-[3px] text-[10px] leading-[14px] font-semibold text-[#1950a3] hover:bg-wz-neutral-50"
            onClick={() => {
              setForm(EMPTY_ADJ);
              setErrors({});
              setApiError("");
            }}
          >
            <Plus size={12} aria-hidden />
            Add
          </button>
        ) : null}
      </div>
      {items.length === 0 && !form ? (
        <p className="m-0 p-2 text-[9px] leading-3 text-[#596674]">No one-off adjustments for this month.</p>
      ) : null}
      {items.map((a) => (
        <div key={a._id} className="flex items-start gap-1.5 border-b border-wz-border px-2 py-1.5 last:border-b-0">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="m-0 text-[11px] leading-[15px] font-semibold text-wz-heading">{a.name}</p>
            <p className="m-0 text-[9px] leading-3 break-all text-[#596674]">
              {a.code} · {a.category}
              {a.note ? ` · ${a.note}` : ""}
            </p>
          </div>
          <p className={cn("m-0 text-[11px] leading-[15px] font-bold whitespace-nowrap", a.category === "Deduction" ? "text-[#ac2d25]" : "text-[#1950a3]")}>
            {a.category === "Deduction" ? "-" : ""}
            {money(a.amount)}
          </p>
          {editable ? (
            <button
              type="button"
              className="inline-flex cursor-pointer border-0 bg-transparent p-0 text-[#d92d20] disabled:opacity-50"
              aria-label={`Remove ${a.name}`}
              disabled={busy}
              onClick={() => void drop(a._id)}
            >
              <Trash2 size={12} />
            </button>
          ) : null}
        </div>
      ))}
      {form ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 p-2">
          <Field label="Code" required error={errors.code}>
            <Input className="min-h-8! h-8 py-1! text-xs!" value={form.code} maxLength={20} placeholder="BONUS" onChange={(e) => set("code", e.target.value)} disabled={busy} />
          </Field>
          <Field label="Name" required error={errors.name}>
            <Input className="min-h-8! h-8 py-1! text-xs!" value={form.name} maxLength={60} placeholder="Performance Bonus" onChange={(e) => set("name", e.target.value)} disabled={busy} />
          </Field>
          <Field label="Type" required>
            <Select className="min-h-8! h-8 py-1! text-xs!" value={form.category} onChange={(e) => set("category", e.target.value as AdjustmentForm["category"])} disabled={busy}>
              <option value="Earning">Earning</option>
              <option value="Deduction">Deduction</option>
            </Select>
          </Field>
          <Field label="Amount (₹)" required error={errors.amount}>
            <Input className="min-h-8! h-8 py-1! text-xs!" type="number" min={0} step="0.01" value={form.amount} placeholder="0" onChange={(e) => set("amount", e.target.value)} disabled={busy} />
          </Field>
          <Field label="Note" className="col-span-2" error={errors.note}>
            <Input className="min-h-8! h-8 py-1! text-xs!" value={form.note} maxLength={200} placeholder="e.g. Q4 incentive" onChange={(e) => set("note", e.target.value)} disabled={busy} />
          </Field>
          <Button type="button" variant="secondary" onClick={() => setForm(null)} disabled={busy}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void save()} disabled={busy}>
            {add.isPending ? "Saving…" : "Confirm & Save"}
          </Button>
        </div>
      ) : null}
      {apiError ? (
        <p role="alert" className="m-0 px-2 pb-2 text-xs text-wz-error">
          {apiError}
        </p>
      ) : null}
    </div>
  );
}

function Header({ record }: { record: PayrollRecord }) {
  const emp = record.employee;
  const card = {
    _id: emp?._id || record._id,
    ...emp,
    name: emp?.name || record.employeeName,
    employeeCode: emp?.employeeCode || record.employeeCode,
    designation: emp?.designation || record.designation,
    isActive: emp ? emp.isActive : true,
  } as EmployeeListItem;
  return (
    <div className="flex flex-col gap-4 border-b border-wz-border pb-1.5">
      <EmployeeModalCard employee={card} />
      <div className="flex gap-6 text-sm font-semibold max-md:flex-col max-md:gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-xs tracking-[0.5px] text-wz-text-muted uppercase">Reporting Manager</span>
          <span className="text-wz-heading">{managerDisplayName(emp?.reportingManagerId)}</span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1 items-end text-right max-md:items-start max-md:text-left">
          <span className="text-xs tracking-[0.5px] text-wz-text-muted uppercase">People Manager</span>
          <span className="text-wz-heading">{managerDisplayName(emp?.peopleManagerId)}</span>
        </div>
      </div>
    </div>
  );
}

const Kpi = ({ label, mobileLabel, value }: { label: string; mobileLabel: string; value: number }) => (
  <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-xl border border-wz-border bg-white px-3 py-2 shadow-[0px_2px_8px_0px_rgba(0,0,0,0.03)]">
    <p className="m-0 text-[8px] leading-3 font-bold tracking-[0.8px] whitespace-nowrap text-wz-text-muted uppercase">
      <span className="max-md:hidden">{label}</span>
      <span className="md:hidden">{mobileLabel}</span>
    </p>
    <p className="m-0 text-xs leading-[15px] font-bold tracking-[-0.5px] text-wz-heading">{value}</p>
  </div>
);

/**
 * Figma Salary Breakdown — Admin/HR (525:196917, adjustments + Confirm & Update)
 * and the read-only employee view (525:198206 / mobile 525:198042).
 */
export default function SalaryBreakdownDrawer({ id, admin, onClose }: { id: string; admin: boolean; onClose: () => void }) {
  const query = usePayroll(id);
  const recalc = useCalculatePayroll();
  const [error, setError] = useState("");
  const r = query.data;
  // Processed payslips are locked: reopen first to change them.
  const editable = admin && Boolean(r) && r!.status !== "Processed";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !recalc.isPending) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, recalc.isPending]);

  const update = async () => {
    if (!r?.employeeId) return setError("This record has no linked employee to recalculate.");
    setError("");
    try {
      await recalc.mutateAsync({ employeeId: String(r.employeeId), month: monthNumber(r.month), year: r.year });
      showSuccessToast("Payroll recalculated.");
      onClose();
    } catch (err) {
      setError(errorText(err, "Could not recalculate payroll."));
    }
  };

  const incentive = Number(r?.calculationBreakdown?.incentiveDays) || 0;

  return (
    <div
      className="fixed inset-0 z-80 flex justify-end bg-[rgba(15,23,42,0.45)]"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !recalc.isPending) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="salary-breakdown-title"
        className="flex h-full w-full max-w-[450px] flex-col overflow-hidden rounded-l-2xl border border-wz-border bg-white shadow-[0px_16px_40px_0px_rgba(0,0,0,0.1)] max-md:max-w-[350px]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-wz-border px-6 py-4">
          <h2 id="salary-breakdown-title" className="m-0 text-xl leading-[25px] font-bold text-wz-heading">
            Salary Breakdown
          </h2>
          <button
            type="button"
            className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-wz-sm border border-wz-border bg-wz-neutral-50 p-0 text-wz-heading hover:bg-wz-neutral-100"
            aria-label="Close"
            onClick={onClose}
          >
            <X size={12} strokeWidth={2.5} />
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 py-4 [&>*]:shrink-0">
          {query.isLoading ? <p className="m-0 text-sm text-wz-text-muted">Loading…</p> : null}
          {query.isError ? (
            <p role="alert" className="m-0 text-sm text-wz-error">
              {errorText(query.error, "Could not load this payslip.")}
            </p>
          ) : null}
          {r ? (
            <>
              <Header record={r} />
              <div className="flex flex-col gap-3 border-b border-wz-border pb-1.5">
                <p className="m-0 text-[13px] leading-[18px] font-bold text-wz-heading">
                  Payroll for - {r.month} {r.year}
                  {r.totalDaysInMonth ? ` (${r.totalDaysInMonth} Days)` : ""}
                </p>
                <div className="flex gap-3">
                  <Kpi label="Present Days" mobileLabel="Present Days" value={r.presentDays ?? 0} />
                  <Kpi label="Paid Leaves/ Offs" mobileLabel="Paid Leaves" value={r.paidLeaveDays ?? 0} />
                  <Kpi label="Unpaid LOP Days" mobileLabel="Unpaid LOP" value={r.lopDays ?? 0} />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-[5px] bg-[#fff7e5] px-3 py-1.5 text-[10px] leading-[14px] font-semibold text-[#91550a]">
                  <span>{overtimeLine(r)}</span>
                  <span className="whitespace-nowrap">Incentive Days: {incentive}</span>
                </div>
              </div>
              <div className="flex gap-3">
                <Section
                  title="Earnings"
                  head="border-[#bbf7d0] bg-[#f0fdf4] text-[#166534]"
                  lines={r.earnings || []}
                  total={r.totalEarnings ?? r.grossSalary ?? 0}
                  totalTone="text-[#08704d]"
                />
                <Section
                  title="Deductions"
                  head="border-[#fecaca] bg-[#fef2f2] text-[#d92d20]"
                  lines={r.deductions || []}
                  total={r.totalDeduction ?? 0}
                  totalTone="text-[#ac2d25]"
                />
              </div>
              {r.employerContributions?.length ? (
                <div className="flex flex-col">
                  <div className={cn(sectionHead, "border-[#bfdbfe] bg-[#eff6ff] text-wz-primary")}>
                    <p className={sectionTitle}>Employer Contributions</p>
                    <p className="m-0 text-[9px] leading-3 text-[#596674]">Included in CTC · Not deducted from employee net pay</p>
                  </div>
                  <div className="rounded-b-[8px] border border-t-0 border-wz-border">
                    <Lines lines={r.employerContributions} tone="text-[#1950a3]" />
                  </div>
                </div>
              ) : null}
              {admin ? <Adjustments record={r} editable={editable} /> : null}
              <div className="flex items-center gap-3 rounded-[8px] bg-[#0a1f4a] p-2.5 text-white">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <p className="m-0 text-[11px] leading-[15px] font-semibold">NET SALARY PAYABLE</p>
                  <p className="m-0 text-[9px] leading-3">{rupeesInWords(r.netSalary)}</p>
                </div>
                <p className="m-0 text-xl leading-[26px] font-bold whitespace-nowrap">{money(r.netSalary)}</p>
              </div>
              {error ? (
                <p role="alert" className="m-0 text-sm text-wz-error">
                  {error}
                </p>
              ) : null}
            </>
          ) : null}
        </div>

        {editable ? (
          <div className="flex items-center gap-4 border-t border-wz-border px-6 py-4">
            <Button type="button" variant="secondary" className="flex-1" onClick={onClose} disabled={recalc.isPending}>
              Cancel
            </Button>
            <Button type="button" className="flex-1" onClick={() => void update()} disabled={recalc.isPending}>
              {recalc.isPending ? "Updating…" : "Confirm & Update"}
            </Button>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
