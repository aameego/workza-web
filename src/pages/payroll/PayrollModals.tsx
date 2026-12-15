import { useState, type ReactNode } from "react";
import * as XLSX from "xlsx";
import {
  Avatar,
  Button,
  ConfirmDialog,
  Field,
  FileUploadZone,
  Input,
  Modal,
  SegmentedToggle,
  Select,
  showSuccessToast,
  type ConfirmTone,
  type UploadState,
} from "../../design-system";
import { useBulkUploadMonthAttendance, useDownloadMonthlyUploadTemplate, useMarkMonthAttendance } from "../../hooks/useAttendance";
import {
  useApprovePayroll,
  useBulkAssignStructures,
  useCalculateAllPayroll,
  useCalculatePayroll,
  useDeletePayroll,
  useEmailPayslip,
  useReleasePayroll,
  useReopenPayroll,
} from "../../hooks/usePayroll";
import { initialsFor } from "../../layouts/sessionUser";
import { ApiError } from "../../lib/apiClient";
import { fileNameFromContentDisposition, saveDownload } from "../../lib/saveDownload";
import type { EmployeeSearchResult } from "../../services/employeeService";
import type { PayrollRecord } from "../../services/payrollService";
import { formatBulkMonthUploadResult, validateAttendanceUploadFile } from "../attendance/attendanceEditHelpers";
import { MONTH_NAMES } from "../attendance/attendanceMonthOptions";
import SearchableEmployeeSelect from "../attendance/SearchableEmployeeSelect";

const errorText = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

export type YearMonth = { year: number; month: number };

/** The current month and the 12 before it, plus `picked` if it is older. */
const monthChoices = (picked: YearMonth) => {
  const now = new Date();
  const out = Array.from({ length: 13 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    return { year: d.getFullYear(), month: d.getMonth() + 1 };
  });
  if (!out.some((m) => m.year === picked.year && m.month === picked.month)) out.push(picked);
  return out;
};

function MonthField({ label, value, onChange }: { label: string; value: YearMonth; onChange: (v: YearMonth) => void }) {
  return (
    <Field label={label} required>
      <Select
        value={`${value.year}-${value.month}`}
        onChange={(e) => {
          const [year, month] = e.target.value.split("-").map(Number);
          onChange({ year: year!, month: month! });
        }}
      >
        {monthChoices(value).map((m) => (
          <option key={`${m.year}-${m.month}`} value={`${m.year}-${m.month}`}>
            {MONTH_NAMES[m.month - 1]} {m.year}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** Figma "Selected Employee": avatar, name, code • designation. */
function SelectedEmployee({ employee }: { employee: EmployeeSearchResult | null }) {
  if (!employee) return <div className="max-md:hidden" />;
  return (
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
  );
}

function Footer({ formId, busy, label, onClose }: { formId: string; busy: boolean; label: string; onClose: () => void }) {
  return (
    <>
      <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
        Cancel
      </Button>
      <Button type="submit" form={formId} disabled={busy}>
        {busy ? "Please wait…" : label}
      </Button>
    </>
  );
}

const ErrorLine = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="col-span-2 m-0 text-sm text-wz-error">
      {children}
    </p>
  ) : null;

/** Figma Calculate Payroll — Per Employee (525:214860) / All Employees (525:215285). */
export function CalculatePayrollModal({
  period,
  selfEmployeeId,
  onClose,
  onDone,
}: {
  period: YearMonth;
  selfEmployeeId?: string;
  onClose: () => void;
  /** Called with the month that was calculated, so the list can show it. */
  onDone: (ym: YearMonth) => void;
}) {
  const [mode, setMode] = useState<"one" | "all">("one");
  const [ym, setYm] = useState(period);
  const [employee, setEmployee] = useState<EmployeeSearchResult | null>(null);
  const [error, setError] = useState("");
  const one = useCalculatePayroll();
  const all = useCalculateAllPayroll();
  const busy = one.isPending || all.isPending;
  const close = () => !busy && onClose();

  const submit = async () => {
    setError("");
    if (mode === "one" && !employee) return setError("Please select an employee.");
    try {
      const res =
        mode === "one"
          ? await one.mutateAsync({ employeeId: employee!._id, ...ym })
          : await all.mutateAsync(ym);
      showSuccessToast(res.message || "Payroll calculated.");
      onDone(ym);
      onClose();
    } catch (err) {
      setError(errorText(err, "Payroll calculation failed. Please try again."));
    }
  };

  return (
    <Modal open title="Calculate Payroll" onClose={close} footer={<Footer formId="calc-payroll" busy={busy} label="Calculate Payroll" onClose={close} />}>
      <form
        id="calc-payroll"
        noValidate
        className="grid grid-cols-2 gap-6 max-md:grid-cols-1"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <SegmentedToggle
          label="Select Calculate Payroll Type"
          value={mode}
          options={[
            ["one", "Per Employee"],
            ["all", "All Employees"],
          ]}
          onChange={(v) => {
            setMode(v);
            setError("");
          }}
          disabled={busy}
        />
        <MonthField label="Payroll Month" value={ym} onChange={setYm} />
        {mode === "one" ? (
          <>
            <Field label="Employee/ Consultant" required>
              <SearchableEmployeeSelect
                value={employee?._id || ""}
                onChange={(_, emp) => {
                  setEmployee(emp || null);
                  setError("");
                }}
                disabled={busy}
                hasError={Boolean(error && !employee)}
                excludeIds={selfEmployeeId ? [selfEmployeeId] : []}
              />
            </Field>
            <SelectedEmployee employee={employee} />
          </>
        ) : (
          <p className="col-span-2 m-0 rounded-wz-sm bg-[#fff7e5] px-3 py-1.5 text-[11px] font-semibold text-[#91550a] max-md:col-span-1">
            Calculates payroll for every active employee for {MONTH_NAMES[ym.month - 1]} {ym.year}. Processed payslips are skipped.
          </p>
        )}
        <ErrorLine>{error}</ErrorLine>
      </form>
    </Modal>
  );
}

/** Figma Payroll - Mark Month Attendance: Per Employee (525:195211) / Bulk Upload (525:195292). */
export function MarkMonthAttendanceModal({
  period,
  selfEmployeeId,
  onClose,
}: {
  period: YearMonth;
  selfEmployeeId?: string;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<"one" | "bulk">("one");
  const [ym, setYm] = useState(period);
  const [employee, setEmployee] = useState<EmployeeSearchResult | null>(null);
  const [workingDays, setWorkingDays] = useState("");
  const [incentiveDays, setIncentiveDays] = useState("");
  const [overtimeHours, setOvertimeHours] = useState("");
  const [error, setError] = useState("");
  const [upload, setUpload] = useState<UploadState | null>(null);
  const mark = useMarkMonthAttendance();
  const bulk = useBulkUploadMonthAttendance();
  const template = useDownloadMonthlyUploadTemplate();
  const busy = mark.isPending || bulk.isPending;
  const close = () => !busy && onClose();

  const submit = async () => {
    setError("");
    if (mode === "bulk") {
      if (upload?.status === "done") return onClose();
      return setError("Upload the filled template to continue.");
    }
    if (!employee) return setError("Please select an employee.");
    if (!workingDays.trim()) return setError("Total Working Days is required.");
    const ot = overtimeHours.trim();
    if (ot && !(Number(ot) >= 0 && Number(ot) <= 744)) return setError("Overtime Hours must be between 0 and 744.");
    try {
      await mark.mutateAsync({
        employeeId: employee._id,
        month: MONTH_NAMES[ym.month - 1]!,
        year: ym.year,
        totalWorkingDays: workingDays.trim(),
        incentiveDays: incentiveDays.trim() || "0",
        overtimeHours: ot || "0",
        notes: "",
      });
      showSuccessToast("Monthly attendance saved. Recalculate payroll to apply it.");
      onClose();
    } catch (err) {
      setError(errorText(err, "Unable to save attendance. Please try again."));
    }
  };

  const onFile = async (file: File) => {
    const invalid = validateAttendanceUploadFile(file);
    if (invalid) return setUpload({ name: file.name, status: "error", message: invalid });
    setUpload({ name: file.name, status: "uploading" });
    try {
      const result = await bulk.mutateAsync(file);
      setUpload({ name: file.name, status: "done", message: formatBulkMonthUploadResult(result) });
    } catch (err) {
      setUpload({ name: file.name, status: "error", message: errorText(err, "Monthly attendance upload failed.") });
    }
  };

  const onTemplate = async () => {
    setError("");
    try {
      const { blob, headers } = await template.mutateAsync(ym);
      await saveDownload(
        blob,
        fileNameFromContentDisposition(
          headers.get("content-disposition"),
          `attendance-month-template-${ym.year}-${String(ym.month).padStart(2, "0")}.xlsx`,
        ),
      );
    } catch (err) {
      setError(errorText(err, "Unable to download the template. Please try again."));
    }
  };

  const num = (value: string, set: (v: string) => void, opts: { step: string; max?: number; placeholder: string }) => (
    <Input type="number" min={0} max={opts.max} step={opts.step} placeholder={opts.placeholder} value={value} onChange={(e) => set(e.target.value)} disabled={busy} />
  );

  return (
    <Modal open title="Payroll - Mark Month Attendance" onClose={close} footer={<Footer formId="payroll-mark-month" busy={busy} label="Save & Proceed" onClose={close} />}>
      <form
        id="payroll-mark-month"
        noValidate
        className="grid grid-cols-2 gap-6 max-md:grid-cols-1"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="col-span-2 max-md:col-span-1">
          <SegmentedToggle
            label="Select Mark Attendance Type"
            value={mode}
            options={[
              ["one", "Per Employee"],
              ["bulk", "Bulk Upload"],
            ]}
            onChange={(v) => {
              setMode(v);
              setError("");
            }}
            disabled={busy}
          />
        </div>
        {mode === "one" ? (
          <>
            <Field label="Employee/ Consultant" required>
              <SearchableEmployeeSelect
                value={employee?._id || ""}
                onChange={(_, emp) => {
                  setEmployee(emp || null);
                  setError("");
                }}
                disabled={busy}
                hasError={Boolean(error && !employee)}
                excludeIds={selfEmployeeId ? [selfEmployeeId] : []}
              />
            </Field>
            <SelectedEmployee employee={employee} />
            <MonthField label="Attendance Month" value={ym} onChange={setYm} />
            <Field label="Total Working Days" required>
              {num(workingDays, setWorkingDays, { step: "0.5", max: 31, placeholder: "e.g., 26" })}
            </Field>
            <Field label="Incentive Days">{num(incentiveDays, setIncentiveDays, { step: "0.5", max: 31, placeholder: "0" })}</Field>
            <Field label="Overtime Hours (OT)">{num(overtimeHours, setOvertimeHours, { step: "any", max: 744, placeholder: "0" })}</Field>
            <p className="col-span-2 m-0 rounded-wz-sm bg-[#fff7e5] px-3 py-1.5 text-[11px] font-semibold text-[#91550a] max-md:col-span-1">
              An existing monthly record for this month is replaced. Months that already have daily attendance can't be marked here.
            </p>
          </>
        ) : (
          <div className="col-span-2 flex flex-col gap-4 max-md:col-span-1">
            <MonthField label="Attendance Month" value={ym} onChange={setYm} />
            <FileUploadZone
              title="Upload File"
              accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              hint="Supported formats: XLSX or XLS · Max 5 MB"
              upload={upload}
              onFile={(f) => void onFile(f)}
              onClear={() => setUpload(null)}
              onDownloadTemplate={() => void onTemplate()}
              templateBusy={template.isPending}
              disabled={busy}
            />
          </div>
        )}
        <ErrorLine>{error}</ErrorLine>
      </form>
    </Modal>
  );
}

const ASSIGN_COLUMNS = ["EmployeeCode", "Salary Structure Name", "Annual CTC"];

/** No Figma frame: the old app's Excel bulk assign (EmployeeCode, Salary Structure Name, Annual CTC). */
export function BulkAssignStructureModal({ onClose }: { onClose: () => void }) {
  const [upload, setUpload] = useState<UploadState | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const assign = useBulkAssignStructures();

  const onFile = async (file: File) => {
    setErrors([]);
    if (!/\.(xlsx|xls)$/i.test(file.name)) return setUpload({ name: file.name, status: "error", message: "Upload the template as XLSX or XLS." });
    if (file.size > 5 * 1024 * 1024) return setUpload({ name: file.name, status: "error", message: "File must be 5 MB or smaller." });
    setUpload({ name: file.name, status: "uploading" });
    try {
      const res = await assign.mutateAsync(file);
      setErrors(res.errors || []);
      const message = `${res.inserted} assigned, ${res.skipped} skipped.`;
      setUpload({ name: file.name, status: res.inserted ? "done" : "error", message });
      if (res.inserted) showSuccessToast(`Salary structures assigned: ${message}`);
    } catch (err) {
      setUpload({ name: file.name, status: "error", message: errorText(err, "Bulk assign failed.") });
    }
  };

  const onTemplate = () => {
    const sheet = XLSX.utils.aoa_to_sheet([ASSIGN_COLUMNS, ["EMP-0001", "Standard Structure", 360000]]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Assign Structures");
    XLSX.writeFile(book, "bulk-assign-salary-structure.xlsx");
  };

  return (
    <Modal open title="Bulk Assign Salary Structure" onClose={() => !assign.isPending && onClose()}>
      <FileUploadZone
        title="Upload File"
        accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
        hint="Columns: EmployeeCode, Salary Structure Name (exact), Annual CTC (blank keeps the current CTC) · XLSX or XLS · Max 5 MB"
        upload={upload}
        onFile={(f) => void onFile(f)}
        onClear={() => {
          setUpload(null);
          setErrors([]);
        }}
        onDownloadTemplate={onTemplate}
        disabled={assign.isPending}
      >
        {errors.length ? (
          <ul aria-label="Skipped rows" className="m-0 flex max-h-40 list-none flex-col gap-1 overflow-auto p-0 text-xs text-wz-error">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : null}
      </FileUploadZone>
    </Modal>
  );
}

export type PayrollAction = "approve" | "delete" | "release" | "reopen" | "email";

const ACTION_COPY: Record<PayrollAction, { title: string; message: string; tone: ConfirmTone; label: string; done: string }> = {
  release: {
    title: "Release Payslip?",
    message: "Release the payslip to the selected employee? It will be available on their workza portal.",
    tone: "neutral",
    label: "Confirm",
    done: "Payslip released.",
  },
  delete: {
    title: "Delete Payroll Record?",
    message: "This action will delete the selected payroll record. You will need to recalculate payroll to generate it again for this employee.",
    tone: "destructive",
    label: "Delete",
    done: "Payroll record deleted.",
  },
  approve: {
    title: "Approve Payroll Record?",
    message: "The selected payroll record will be approved and made available to share with the employee.",
    tone: "success",
    label: "Approve",
    done: "Payroll record approved.",
  },
  reopen: {
    title: "Reopen Payroll?",
    message: "Reopen payslip for the selected employee? This will reset the approval status to pending.",
    tone: "neutral",
    label: "Confirm",
    done: "Payroll reopened.",
  },
  // No Figma frame; same neutral confirm as Release.
  email: {
    title: "Send Payslip?",
    message: "Email this payslip to the employee?",
    tone: "neutral",
    label: "Send",
    done: "Payslip sent.",
  },
};

/** Figma confirmation dialogs 525:184509 / 184511 / 184515 / 184517. */
export function PayrollActionDialog({ row, action, onClose }: { row: PayrollRecord; action: PayrollAction; onClose: () => void }) {
  const [error, setError] = useState("");
  const mutations = {
    approve: useApprovePayroll(),
    delete: useDeletePayroll(),
    release: useReleasePayroll(),
    reopen: useReopenPayroll(),
    email: useEmailPayslip(),
  };
  const m = mutations[action];
  const copy = ACTION_COPY[action];

  const confirm = async () => {
    setError("");
    try {
      const res = (await m.mutateAsync(row._id)) as { message?: string } | undefined;
      showSuccessToast(action === "email" && res?.message ? res.message : copy.done);
      onClose();
    } catch (err) {
      setError(errorText(err, "Action failed. Please try again."));
    }
  };

  return (
    <ConfirmDialog
      open
      title={copy.title}
      message={
        <>
          {copy.message}
          <span className="mt-1 block font-semibold text-wz-heading">
            {row.employeeName} ({row.employeeCode}) · {row.month} {row.year}
          </span>
        </>
      }
      tone={copy.tone}
      confirmLabel={copy.label}
      loading={m.isPending}
      onConfirm={() => void confirm()}
      onClose={() => !m.isPending && onClose()}
    >
      {error ? (
        <p role="alert" className="m-0 text-xs text-wz-error">
          {error}
        </p>
      ) : null}
    </ConfirmDialog>
  );
}
