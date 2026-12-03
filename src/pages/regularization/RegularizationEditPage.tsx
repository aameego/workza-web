import { useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Button,
  ConfirmDialog,
  Field,
  Input,
  SegmentedToggle,
  Select,
  TabSwitcher,
  TextArea,
  cn,
  showSuccessToast,
} from "../../design-system";
import { ApiError } from "../../lib/apiClient";
import { useAttendanceMonth, useDirectEditAttendance } from "../../hooks/useAttendance";
import { useDirectEditLeave, useLeaveRequests, useLeaveTypeOptions } from "../../hooks/useLeave";
import { useCreateRegularization, useInvalidateRegularization } from "../../hooks/useRegularization";
import { readSessionUser } from "../../layouts/sessionUser";
import { getMonthlyAttendance } from "../../services/attendanceService";
import { canDirectEditAttendance } from "../attendance/attendanceAccess";
import {
  ATTENDANCE_STATUSES,
  stripsTimesForStatus,
  toTimeInputValue,
  validateDirectEditAttendance,
} from "../attendance/attendanceEditHelpers";
import SearchableEmployeeSelect from "../attendance/SearchableEmployeeSelect";
import { toDateInputValue } from "../leave/leaveViewModel";
import { formatRegDate, monthWorkingDates, paidHours } from "./regularizationViewModel";

type Kind = "attendance" | "leave";
const NOTE_MAX = 500;
const today = () => toDateInputValue(new Date().toISOString());
const apiMessage = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

/**
 * Figma Edit Records page. Admin/HR (359:59188 / 59543 / 59453): "Edit an
 * Employee Record", applied directly with an audit note. Everyone else
 * (359:59261 / 59637): "What would you like to fix?", sent for approval.
 */
export default function RegularizationEditPage() {
  const direct = canDirectEditAttendance(readSessionUser());
  const [kind, setKind] = useState<Kind>("attendance");
  const Form = direct
    ? kind === "attendance"
      ? DirectAttendanceForm
      : DirectLeaveForm
    : kind === "attendance"
      ? RequestAttendanceForm
      : RequestLeaveForm;

  return (
    // Fills the viewport below the 60px top bar so the footer bar sits at the bottom.
    <div className="flex min-h-[calc(100dvh-108px)] flex-col gap-5 max-[900px]:min-h-[calc(100dvh-92px)] max-md:min-h-0">
      <h2 className="m-0 border-b border-wz-border pb-2.5 text-base leading-6 font-semibold text-wz-heading">
        {direct ? "Edit an Employee Record" : "What would you like to fix?"}
      </h2>
      <TabSwitcher
        aria-label="Record type"
        value={kind}
        onChange={setKind}
        className="self-start border-b-0"
        items={[
          { value: "attendance", label: "Attendance" },
          { value: "leave", label: "Leave" },
        ]}
      />
      {/* Keyed so switching type starts a clean form. */}
      <Form key={kind} />
    </div>
  );
}

/** Two columns on web, one on mobile (pairs like Check In / Check Out stay side by side). */
const Grid = ({ children }: { children: ReactNode }) => (
  <div className="grid grid-cols-2 gap-x-4 gap-y-5 max-md:grid-cols-1">{children}</div>
);
const Pair = ({ children }: { children: ReactNode }) => (
  <div className="col-span-2 grid grid-cols-2 gap-4 max-md:col-span-1">{children}</div>
);

/**
 * Web: sticky bar along the bottom of the page. Mobile (359:61215): the two
 * buttons sit above the form instead (order-first in the page column).
 */
function Footer({ primary, error, loading, onPrimary }: { primary: string; error: string; loading?: boolean; onPrimary: () => void }) {
  const navigate = useNavigate();
  const { vendorSlug } = useParams();
  return (
    <>
      {error ? (
        <p className="m-0 text-sm text-wz-error" role="alert">
          {error}
        </p>
      ) : null}
      <div
        className={cn(
          "sticky bottom-0 z-10 -mx-6 -mb-6 mt-auto flex justify-end gap-3 border-t border-wz-border bg-white px-6 py-4 max-[900px]:-mx-4 max-[900px]:-mb-4 max-[900px]:px-4",
          "max-md:static max-md:order-first max-md:m-0 max-md:border-0 max-md:bg-transparent max-md:p-0",
        )}
      >
        <Button variant="secondary" onClick={() => navigate(`/${vendorSlug}/regularization`)}>
          Cancel Changes
        </Button>
        <Button disabled={loading} onClick={onPrimary}>
          {loading ? "Submitting…" : primary}
        </Button>
      </div>
    </>
  );
}

function TextField({ id, label, value, onChange, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <Field label={label} required htmlFor={id}>
      <TextArea id={id} rows={3} maxLength={NOTE_MAX} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </Field>
  );
}

function StatusSelect({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label} required htmlFor={id}>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled>
          Select Status
        </option>
        {ATTENDANCE_STATUSES.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function TimeInputs({ checkIn, checkOut, setIn, setOut, noTimes, required, prefix = "" }: {
  checkIn: string;
  checkOut: string;
  setIn: (v: string) => void;
  setOut: (v: string) => void;
  noTimes: boolean;
  required: boolean;
  prefix?: string;
}) {
  return (
    <Pair>
      <Field label={`${prefix}Check In`} required={required && !noTimes} htmlFor="reg-in">
        <Input id="reg-in" type="time" disabled={noTimes} value={noTimes ? "" : checkIn} onChange={(e) => setIn(e.target.value)} />
      </Field>
      <Field label={`${prefix}Check Out`} required={required && !noTimes} htmlFor="reg-out">
        <Input id="reg-out" type="time" disabled={noTimes} value={noTimes ? "" : checkOut} onChange={(e) => setOut(e.target.value)} />
      </Field>
    </Pair>
  );
}

const Strip = ({ tone, children }: { tone: "green" | "amber"; children: ReactNode }) => (
  <p
    className={cn(
      "col-span-2 m-0 rounded-[6px] px-3 py-2 text-[11px] leading-4 font-semibold max-md:col-span-1",
      tone === "green" ? "bg-[#ecf8f3] text-[#2f7d5b]" : "bg-[#fff7e8] text-[#9a6412]",
    )}
  >
    {children}
  </p>
);

/* ---------------- Admin / HR: direct edits ---------------- */

function DirectAttendanceForm() {
  const [employeeId, setEmployeeId] = useState("");
  const [level, setLevel] = useState<"day" | "month">("day");
  const [date, setDate] = useState("");
  const [monthValue, setMonthValue] = useState("");
  const [status, setStatus] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [auditNote, setAuditNote] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const mutation = useDirectEditAttendance();
  const invalidate = useInvalidateRegularization();
  const noTimes = stripsTimesForStatus(status);
  const month = level === "month";
  const hours = noTimes ? "" : paidHours(checkIn, checkOut);

  const review = () => {
    const anchor = month ? (monthValue ? `${monthValue}-01` : "") : date;
    const message = !employeeId
      ? "Select an employee."
      : !anchor
        ? month
          ? "Select the attendance month."
          : "Select the attendance date."
        : !status
          ? "Select an attendance status."
          : validateDirectEditAttendance({
              employeeId,
              date: anchor,
              status,
              // Month level: default times are optional.
              checkIn: month && !checkIn && !checkOut ? "00:00" : checkIn,
              checkOut: month && !checkIn && !checkOut ? "00:00" : checkOut,
              auditNote,
            });
    setError(message);
    if (!message) setConfirming(true);
  };

  const payload = (d: string) => ({
    employeeId,
    date: d,
    status,
    checkIn: noTimes || !checkIn ? null : checkIn,
    checkOut: noTimes || !checkOut ? null : checkOut,
    auditNote: auditNote.trim(),
  });

  const save = async () => {
    setSaving(true);
    try {
      if (!month) {
        await mutation.mutateAsync(payload(date));
        showSuccessToast("Attendance record updated");
      } else {
        const [y, m] = monthValue.split("-").map(Number);
        const cal = await getMonthlyAttendance(y!, m!, { target: "org", employeeId });
        const dates = monthWorkingDates(y!, m!, cal);
        // ponytail: one direct edit per day (no bulk endpoint); locked or rejected days are skipped.
        let updated = 0;
        for (const d of dates) {
          try {
            await mutation.mutateAsync(payload(d));
            updated += 1;
          } catch {
            /* locked payroll day or backend rule: skip */
          }
        }
        if (!updated) throw new Error("No working days in that month could be updated.");
        showSuccessToast(`Updated ${updated} of ${dates.length} working days`);
      }
      invalidate();
      setConfirming(false);
      setAuditNote("");
    } catch (err) {
      setConfirming(false);
      setError(err instanceof Error && !(err instanceof ApiError) ? err.message : apiMessage(err, "Could not update the attendance record."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Grid>
        <Field label="Employee/ Consultant Name" required>
          <SearchableEmployeeSelect value={employeeId} onChange={setEmployeeId} placeholder="Select employee" />
        </Field>
        <SegmentedToggle
          label="Select Mark Attendance Type"
          value={level}
          onChange={setLevel}
          options={[
            ["day", "Day level"],
            ["month", "Month level"],
          ]}
        />
        {month ? (
          <Field label="Attendance Month" required htmlFor="reg-date">
            <Input id="reg-date" type="month" max={today().slice(0, 7)} value={monthValue} onChange={(e) => setMonthValue(e.target.value)} />
          </Field>
        ) : (
          <Field label="Attendance Date" required htmlFor="reg-date">
            <Input id="reg-date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        )}
        <StatusSelect id="reg-status" label="Attendance Status" value={status} onChange={setStatus} />
        <TimeInputs
          checkIn={checkIn}
          checkOut={checkOut}
          setIn={setCheckIn}
          setOut={setCheckOut}
          noTimes={noTimes}
          required={!month}
          prefix={month ? "Default " : ""}
        />
        {month ? (
          <Strip tone="amber">
            Applies to every past working day of the month (holidays and week-offs are skipped). Locked payroll days are skipped.
          </Strip>
        ) : hours ? (
          <Strip tone="green">Paid hours: {hours}</Strip>
        ) : null}
      </Grid>
      <TextField id="reg-audit" label="Audit Note" value={auditNote} onChange={setAuditNote} placeholder="Explain why this direct correction is required" />
      <Footer primary="Review Changes" error={error} onPrimary={review} />
      <ConfirmDialog
        open={confirming}
        title="Apply this correction?"
        message={`${status}${noTimes || !checkIn ? "" : ` · ${checkIn} / ${checkOut}`} for ${month ? `every working day of ${monthValue}` : formatRegDate(date)}. The change applies immediately and the employee is notified.`}
        confirmLabel="Apply"
        loading={saving}
        onConfirm={() => void save()}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}

type LeaveDraft = { requestType: "Leave" | "WFH"; leaveType: string; dayPart: string; startDate: string; endDate: string; reason: string };
const EMPTY_LEAVE: LeaveDraft = { requestType: "Leave", leaveType: "", dayPart: "full", startDate: "", endDate: "", reason: "" };

const leaveError = (f: LeaveDraft): string =>
  !f.leaveType
    ? "Select a leave type."
    : !f.startDate || !f.endDate
      ? "Select the start and end dates."
      : f.endDate < f.startDate
        ? "End date must be on or after the start date."
        : f.dayPart !== "full" && f.startDate !== f.endDate
          ? "Half day applies to a single date only."
          : f.reason.trim().length < 3
            ? "Please provide a reason (at least 3 characters)."
            : "";

/** Leave | WFH, leave type, day type, dates, reason (Figma 359:59453 / 359:59637). */
function LeaveFields({ form, set, reasonLabel }: { form: LeaveDraft; set: (f: LeaveDraft) => void; reasonLabel: string }) {
  const typeOptions = useLeaveTypeOptions();
  const wfh = form.requestType === "WFH";
  return (
    <>
      <Grid>
        <SegmentedToggle
          label="Request Type"
          value={form.requestType}
          onChange={(v) => set({ ...form, requestType: v, leaveType: v === "WFH" ? "WFH" : "" })}
          options={[
            ["Leave", "Leave"],
            ["WFH", "WFH"],
          ]}
        />
        <Field label="Leave Type" required htmlFor="reg-leave-type">
          <Select id="reg-leave-type" value={form.leaveType} disabled={wfh} onChange={(e) => set({ ...form, leaveType: e.target.value })}>
            <option value="" disabled>
              Select leave type
            </option>
            {wfh ? <option value="WFH">Work From Home (WFH)</option> : null}
            {typeOptions
              .filter((o) => o.value !== "WFH")
              .map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
          </Select>
        </Field>
        <Field label="Day Type" required htmlFor="reg-day-type">
          <Select id="reg-day-type" value={form.dayPart} onChange={(e) => set({ ...form, dayPart: e.target.value })}>
            <option value="full">Full Day</option>
            <option value="first-half">First Half</option>
            <option value="second-half">Second Half</option>
          </Select>
        </Field>
        <div className="max-md:hidden" />
        <Pair>
          <Field label="Start Date" required htmlFor="reg-start">
            <Input id="reg-start" type="date" value={form.startDate} onChange={(e) => set({ ...form, startDate: e.target.value })} />
          </Field>
          <Field label="End Date" required htmlFor="reg-end">
            <Input id="reg-end" type="date" min={form.startDate || undefined} value={form.endDate} onChange={(e) => set({ ...form, endDate: e.target.value })} />
          </Field>
        </Pair>
      </Grid>
      <TextField id="reg-leave-reason" label={reasonLabel} value={form.reason} onChange={(reason) => set({ ...form, reason })} placeholder="Briefly explain what should be corrected and why" />
    </>
  );
}

function DirectLeaveForm() {
  const [employeeId, setEmployeeId] = useState("");
  const [form, setForm] = useState<LeaveDraft>(EMPTY_LEAVE);
  const [auditNote, setAuditNote] = useState("");
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const requests = useLeaveRequests({ employeeId, limit: 50 }, Boolean(employeeId));
  const mutation = useDirectEditLeave();
  const invalidate = useInvalidateRegularization();
  // The backend corrects an existing leave, so edit the one these dates overlap.
  const target = (requests.data?.requests || []).find(
    (r) =>
      (r.status === "Pending" || r.status === "Approved") &&
      toDateInputValue(r.startDate) <= form.endDate &&
      toDateInputValue(r.endDate) >= form.startDate,
  );

  const review = () => {
    const message = !employeeId
      ? "Select an employee."
      : leaveError(form) ||
        (auditNote.trim().length < 3
          ? "Please enter an audit note (at least 3 characters)."
          : !target
            ? "This employee has no pending or approved leave on these dates to correct. Apply new leave from the Leave module."
            : "");
    setError(message);
    if (!message) setConfirming(true);
  };

  const save = async () => {
    if (!target) return;
    try {
      await mutation.mutateAsync({
        leaveRequestId: target._id,
        payload: { ...form, reason: form.reason.trim(), auditNote: auditNote.trim() },
      });
      invalidate();
      showSuccessToast("Leave record updated");
      setConfirming(false);
      setAuditNote("");
    } catch (err) {
      setConfirming(false);
      setError(apiMessage(err, "Could not update the leave record."));
    }
  };

  return (
    <>
      <Grid>
        <Field label="Employee/ Consultant Name" required>
          <SearchableEmployeeSelect value={employeeId} onChange={setEmployeeId} placeholder="Select employee" />
        </Field>
      </Grid>
      <LeaveFields form={form} set={setForm} reasonLabel="Reason" />
      <TextField id="reg-audit" label="Audit Note" value={auditNote} onChange={setAuditNote} placeholder="Explain why this direct correction is required" />
      <Footer primary="Review Changes" error={error} onPrimary={review} />
      <ConfirmDialog
        open={confirming}
        title="Apply this correction?"
        message={`${form.requestType === "WFH" ? "WFH" : form.leaveType} from ${formatRegDate(form.startDate)} to ${formatRegDate(form.endDate)}. The change applies immediately and the employee is notified.`}
        confirmLabel="Apply"
        loading={mutation.isPending}
        onConfirm={() => void save()}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}

/* ---------------- Employee / Manager: requests for approval ---------------- */

const useSubmitted = () => {
  const navigate = useNavigate();
  const { vendorSlug } = useParams();
  return () => {
    showSuccessToast("Regularization request submitted");
    navigate(`/${vendorSlug}/regularization`);
  };
};

function RecordPanel({ tone, title, rows }: { tone: "amber" | "green"; title: string; rows: [string, string][] }) {
  return (
    <div className={cn("flex flex-1 flex-col gap-1.5 rounded-[6px] px-3 py-2.5 text-[10px] leading-[14px]", tone === "amber" ? "bg-[#fff7e8]" : "bg-[#ecf8f3]")}>
      <span className={cn("font-bold", tone === "amber" ? "text-[#9a6412]" : "text-[#2f7d5b]")}>{title}</span>
      {rows.map(([k, v]) => (
        <span key={k} className="flex justify-between gap-3 text-wz-heading">
          <span className="font-semibold">{k}</span>
          <span>{v}</span>
        </span>
      ))}
    </div>
  );
}

function RequestAttendanceForm() {
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const mutation = useCreateRegularization();
  const done = useSubmitted();
  const noTimes = stripsTimesForStatus(status);
  const [y, m, d] = date.split("-").map(Number);
  const month = useAttendanceMonth(y || 0, m || 0, { target: "self" }, Boolean(date));
  const current = date ? month.data?.dayRecords?.[String(d)]?.[0] : undefined;
  const curIn = toTimeInputValue(current?.checkIn);
  const curOut = toTimeInputValue(current?.checkOut);

  const submit = async () => {
    const message = !date
      ? "Select the attendance date."
      : !status
        ? "Select the requested attendance status."
        : !noTimes && (!checkIn || !checkOut)
          ? "Check-in and check-out times are required for this status."
          : !noTimes && checkOut < checkIn
            ? "Check-out must be on or after check-in."
            : reason.trim().length < 3
              ? "Please provide a reason (at least 3 characters)."
              : "";
    setError(message);
    if (message) return;
    try {
      await mutation.mutateAsync({
        kind: "attendance",
        requested: { date, status, checkIn: noTimes ? null : checkIn, checkOut: noTimes ? null : checkOut },
        reason: reason.trim(),
      });
      done();
    } catch (err) {
      setError(apiMessage(err, "Could not submit the request."));
    }
  };

  return (
    <>
      <Grid>
        <Field label="Attendance Date" required htmlFor="reg-date">
          <Input id="reg-date" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <StatusSelect id="reg-status" label="Requested Attendance Status" value={status} onChange={setStatus} />
        <TimeInputs checkIn={checkIn} checkOut={checkOut} setIn={setCheckIn} setOut={setCheckOut} noTimes={noTimes} required />
      </Grid>
      {/* Current record → requested update (Figma 359:59261) */}
      <div className="flex items-center gap-4 max-md:flex-col max-md:items-stretch max-md:gap-2">
        <RecordPanel
          tone="amber"
          title="CURRENT RECORD:"
          rows={[
            ["Attendance Status", current?.status || "No Record"],
            ["Check In/ Out", `${curIn || "-"} / ${curOut || "-"}`],
            ["Total Hours", paidHours(curIn, curOut) || "-"],
          ]}
        />
        <span className="text-wz-text-muted max-md:rotate-90 max-md:self-center" aria-hidden>
          →
        </span>
        <RecordPanel
          tone="green"
          title="REQUESTED UPDATE:"
          rows={[
            ["Attendance Status", status || "-"],
            ["Check In/ Out", noTimes ? "- / -" : `${checkIn || "-"} / ${checkOut || "-"}`],
            ["Total Hours", (noTimes ? "" : paidHours(checkIn, checkOut)) || "-"],
          ]}
        />
      </div>
      <TextField id="reg-reason" label="Reason for Correction" value={reason} onChange={setReason} placeholder="Briefly explain what should be corrected and why" />
      <Footer primary="Submit Request" error={error} loading={mutation.isPending} onPrimary={() => void submit()} />
    </>
  );
}

function RequestLeaveForm() {
  const [form, setForm] = useState<LeaveDraft>(EMPTY_LEAVE);
  const [error, setError] = useState("");
  const mutation = useCreateRegularization();
  const done = useSubmitted();

  const submit = async () => {
    const message = leaveError(form);
    setError(message);
    if (message) return;
    const reason = form.reason.trim();
    try {
      await mutation.mutateAsync({ kind: "leave", requested: { ...form, reason }, reason });
      done();
    } catch (err) {
      setError(apiMessage(err, "Could not submit the request."));
    }
  };

  return (
    <>
      <LeaveFields form={form} set={setForm} reasonLabel="Reason for correction" />
      <Footer primary="Submit Request" error={error} loading={mutation.isPending} onPrimary={() => void submit()} />
    </>
  );
}
