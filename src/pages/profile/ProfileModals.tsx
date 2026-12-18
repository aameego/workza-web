import { useRef, useState, type ReactNode } from "react";
import { Button, Field, Input, Modal, Select, TextArea, showSuccessToast } from "../../design-system";
import { useCreateCorrection, useUpdateMyProfile } from "../../hooks/useProfile";
import type { CorrectionSection, EducationEntry, MyProfile, ProfileUpdate } from "../../services/profileService";
import {
  BLOOD_GROUP_OPTIONS,
  GENDER_OPTIONS,
  RELATION_OPTIONS,
} from "../employees/employeeForm";
import {
  FAMILY_COVERAGE_OPTIONS,
  FAMILY_RELATIONS,
  createEmptyFamilyMember,
  familyMembersToForm,
  localToday,
  toDateOnly,
  validateFamilyMembers,
  type FamilyMemberForm,
} from "../employees/familyMembers";
import {
  CORRECTION_FIELDS,
  QUALIFICATION_LEVELS,
  apiMessage,
  SECTION_LABEL,
  documentError,
  emptyEducation,
  fileSummary,
  orText,
  validateEducationRows,
  validatePersonName,
  validatePhone10,
  validateProfileDob,
} from "./profileViewModel";

const MARITAL = ["Single", "Married", "Divorced", "Widowed", "Separated"];

/** Figma edit dialog: intro line, two-column fields, Cancel / primary footer. */
export function EditDialog({
  title,
  intro,
  primary,
  busy,
  error,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  intro?: ReactNode;
  primary: string;
  busy: boolean;
  error: string;
  onSubmit: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal
      open
      size="lg"
      title={title}
      onClose={onClose}
      footer={
        <div className="grid w-full grid-cols-2 gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy} onClick={onSubmit}>
            {busy ? "Saving…" : primary}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {intro ? <div className="m-0 text-xs leading-[18px] text-wz-text-muted">{intro}</div> : null}
        {children}
        {error ? (
          <p className="m-0 text-sm text-wz-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

const Grid = ({ children }: { children: ReactNode }) => (
  <div className="grid grid-cols-2 gap-x-3 gap-y-4 max-md:grid-cols-1">{children}</div>
);

function Choice({ id, label, value, options, onChange, required, placeholder = "Select" }: {
  id: string;
  label: string;
  value: string;
  options: readonly string[] | readonly { value: string; label: string }[];
  onChange: (v: string) => void;
  required?: boolean;
  placeholder?: string;
}) {
  return (
    <Field label={label} required={required} htmlFor={id}>
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{placeholder}</option>
        {options.map((o) => {
          const [v, l] = typeof o === "string" ? [o, o] : [o.value, o.label];
          return (
            <option key={v} value={v}>
              {l}
            </option>
          );
        })}
      </Select>
    </Field>
  );
}

/** Shared save: PUT /profile, toast, close. */
function useSave(onClose: () => void, message: string) {
  const mutation = useUpdateMyProfile();
  const [error, setError] = useState("");
  const save = async (body: ProfileUpdate) => {
    try {
      await mutation.mutateAsync(body);
      showSuccessToast(message);
      onClose();
    } catch (err) {
      setError(apiMessage(err, "Could not save your changes."));
    }
  };
  return { save, error, setError, busy: mutation.isPending };
}

/** Figma 359:62478. Email / phone stay locked once validly set on an employee record. */
export function PersonalModal({ profile, onClose }: { profile: MyProfile; onClose: () => void }) {
  const phoneLocked = Boolean(profile.phone && profile.employeeId && /^[0-9]{10}$/.test(profile.phone));
  const minDob = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 100);
    return d.toISOString().slice(0, 10);
  })();
  const [f, setF] = useState({
    name: profile.name || "",
    email: profile.email || "",
    phone: profile.phone || "",
    dob: toDateOnly(profile.dob),
    permanentAddress: profile.permanentAddress || "",
  });
  const { save, error, setError, busy } = useSave(onClose, "Personal details updated");
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });

  const submit = () => {
    const nameErr = validatePersonName("Full Name", f.name, true);
    if (nameErr) return setError(nameErr);
    if (!phoneLocked) {
      const phoneErr = validatePhone10(f.phone);
      if (phoneErr) return setError(phoneErr);
    }
    const dobErr = validateProfileDob(f.dob);
    if (dobErr) return setError(dobErr);
    if (f.permanentAddress.trim().length > 500) {
      return setError("Permanent address must be at most 500 characters.");
    }
    void save({
      name: f.name.trim(),
      ...(profile.email ? {} : { email: f.email.trim() }),
      ...(phoneLocked ? {} : { phone: f.phone.trim() }),
      dob: f.dob,
      permanentAddress: f.permanentAddress.trim(),
    });
  };

  return (
    <EditDialog
      title="Edit personal details"
      intro="Update your personal details and permanent address. Organization, role and salary details are managed by HR."
      primary="Save changes"
      busy={busy}
      error={error}
      onSubmit={submit}
      onClose={onClose}
    >
      <Grid>
        <Field label="Full Name" required htmlFor="pf-name">
          <Input id="pf-name" value={f.name} maxLength={80} onChange={(e) => set("name")(e.target.value)} />
        </Field>
        <Field label="Email Address" htmlFor="pf-email" hint={profile.email ? "Contact HR to change" : undefined}>
          <Input id="pf-email" type="email" value={f.email} disabled={Boolean(profile.email)} placeholder="Enter email address" onChange={(e) => set("email")(e.target.value)} />
        </Field>
        <Field label="Phone Number" htmlFor="pf-phone" hint={phoneLocked ? "Contact HR to change" : undefined}>
          <Input
            id="pf-phone"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={f.phone}
            disabled={phoneLocked}
            placeholder="10-digit mobile number"
            onChange={(e) => set("phone")(e.target.value.replace(/\D/g, ""))}
          />
        </Field>
        <Field label="Date of Birth" htmlFor="pf-dob">
          <Input id="pf-dob" type="date" min={minDob} max={localToday()} value={f.dob} onChange={(e) => set("dob")(e.target.value)} />
        </Field>
      </Grid>
      <Field label="Permanent Address" htmlFor="pf-address">
        <TextArea id="pf-address" rows={3} maxLength={500} value={f.permanentAddress} placeholder="Enter your complete permanent address" onChange={(e) => set("permanentAddress")(e.target.value)} />
      </Field>
    </EditDialog>
  );
}

/** Figma 359:62820: family & personal fields, then ESIC / medical family members. */
export function FamilyModal({ profile, onClose }: { profile: MyProfile; onClose: () => void }) {
  const [family, setFamily] = useState({ ...profile.family });
  const [bloodGroup, setBloodGroup] = useState(profile.bloodGroup || "");
  const [emergencyContact, setEmergencyContact] = useState(profile.emergencyContact || "");
  const [members, setMembers] = useState<FamilyMemberForm[]>(() => {
    const rows = familyMembersToForm(profile.familyMembers);
    return rows.length ? rows : [createEmptyFamilyMember()];
  });
  const { save, error, setError, busy } = useSave(onClose, "Family details updated");
  const setF = (k: keyof typeof family) => (v: string) => setFamily({ ...family, [k]: v });
  const setM = (i: number, k: keyof FamilyMemberForm, v: string) =>
    setMembers(members.map((m, j) => (j === i ? { ...m, [k]: v } : m)));

  const submit = () => {
    const fatherErr = validatePersonName("Father / Husband Name", family.fatherHusbandName);
    if (fatherErr) return setError(fatherErr);
    const natErr = validatePersonName("Nationality", family.nationality);
    if (natErr) return setError(natErr);
    const ecNameErr = validatePersonName("Emergency Contact Name", family.emergencyContactName);
    if (ecNameErr) return setError(ecNameErr);
    if (emergencyContact && !/^\d{10}$/.test(emergencyContact.trim())) return setError("Emergency contact number must be 10 digits.");
    const check = validateFamilyMembers(members);
    if (check.errors.length) return setError(check.errors[0]!.message);
    void save({ family, bloodGroup, emergencyContact: emergencyContact.trim(), familyMembers: check.members });
  };

  return (
    <EditDialog
      title="Edit family details"
      intro="Keep your personal background, emergency contacts and medical dependants up to date."
      primary="Save changes"
      busy={busy}
      error={error}
      onSubmit={submit}
      onClose={onClose}
    >
      <Grid>
        <Field label="Father / Husband Name" htmlFor="ff-father">
          <Input id="ff-father" value={family.fatherHusbandName} placeholder="Enter full name" onChange={(e) => setF("fatherHusbandName")(e.target.value)} />
        </Field>
        <Choice id="ff-rel" label="Relationship with Member" value={family.relationWithMember} options={RELATION_OPTIONS} placeholder="Select relationship" onChange={setF("relationWithMember")} />
        <Choice id="ff-gender" label="Gender" value={family.gender} options={GENDER_OPTIONS} placeholder="Select gender" onChange={setF("gender")} />
        <Field label="Nationality" htmlFor="ff-nat">
          <Input id="ff-nat" value={family.nationality} placeholder="Enter nationality" onChange={(e) => setF("nationality")(e.target.value)} />
        </Field>
        <Choice id="ff-marital" label="Marital Status" value={family.maritalStatus} options={MARITAL} placeholder="Select marital status" onChange={setF("maritalStatus")} />
        <Choice id="ff-blood" label="Blood Group" value={bloodGroup} options={BLOOD_GROUP_OPTIONS} placeholder="Select blood group" onChange={setBloodGroup} />
        <Field label="Emergency Contact Name" htmlFor="ff-ecn">
          <Input id="ff-ecn" value={family.emergencyContactName} placeholder="Enter full name" onChange={(e) => setF("emergencyContactName")(e.target.value)} />
        </Field>
        <Field label="Emergency Contact Number" htmlFor="ff-ec">
          <Input id="ff-ec" type="tel" inputMode="numeric" maxLength={10} value={emergencyContact} placeholder="Enter contact number" onChange={(e) => setEmergencyContact(e.target.value.replace(/\D/g, ""))} />
        </Field>
      </Grid>
      <div className="flex flex-col gap-1">
        <h4 className="m-0 text-sm font-semibold text-wz-heading">Family Members (ESIC / Medical)</h4>
        <p className="m-0 text-xs text-wz-text-muted">Optional section. All fields below become required once you start adding a member.</p>
      </div>
      {members.length === 0 ? (
        <p className="m-0 text-xs text-wz-text-muted">No family members added. Click &ldquo;Add Family Member&rdquo; below or save to clear.</p>
      ) : (
        members.map((m, i) => {
          const rowStarted = Boolean(m.name.trim() || m.relation || m.dob || m.coverage);
          return (
            <Grid key={i}>
              <Field label={`Family Member ${i + 1} Name`} required={rowStarted} htmlFor={`fm-name-${i}`}>
                <Input id={`fm-name-${i}`} value={m.name} placeholder="Enter full name" onChange={(e) => setM(i, "name", e.target.value)} />
              </Field>
              <Choice id={`fm-rel-${i}`} label="Relationship with Member" required={rowStarted} value={m.relation} options={FAMILY_RELATIONS} placeholder="Select relationship" onChange={(v) => setM(i, "relation", v)} />
              <Field label="Member Date of Birth" required={rowStarted} htmlFor={`fm-dob-${i}`}>
                <Input id={`fm-dob-${i}`} type="date" max={localToday()} value={m.dob} onChange={(e) => setM(i, "dob", e.target.value)} />
              </Field>
              <Choice id={`fm-cov-${i}`} label="Covered Under" required={rowStarted} value={m.coverage} options={FAMILY_COVERAGE_OPTIONS} onChange={(v) => setM(i, "coverage", v)} />
              <button type="button" className="cursor-pointer self-start border-0 bg-transparent p-0 text-left text-xs text-wz-error" onClick={() => setMembers(members.filter((_, j) => j !== i))}>
                Remove member {i + 1}
              </button>
            </Grid>
          );
        })
      )}
      <Button variant="secondary" className="w-[180px] max-md:w-full" disabled={members.length >= 10} onClick={() => setMembers([...members, createEmptyFamilyMember()])}>
        Add Family Member
      </Button>
    </EditDialog>
  );
}

/** Figma 359:63172: repeatable education blocks. */
export function EducationModal({ profile, onClose }: { profile: MyProfile; onClose: () => void }) {
  const [rows, setRows] = useState<EducationEntry[]>(() =>
    profile.education.length ? profile.education.map((e) => ({ ...e, yearOfPassing: String(e.yearOfPassing ?? "") })) : [emptyEducation()],
  );
  const { save, error, setError, busy } = useSave(onClose, "Education updated");
  const set = (i: number, k: keyof EducationEntry, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  const submit = () => {
    const message = validateEducationRows(rows);
    if (message) return setError(message);
    void save({ education: rows });
  };

  return (
    <EditDialog title="Edit education" intro="Add or update your qualifications and education history." primary="Save changes" busy={busy} error={error} onSubmit={submit} onClose={onClose}>
      {rows.length === 0 ? (
        <p className="m-0 text-xs text-wz-text-muted">No education entries. Click &ldquo;Add Education&rdquo; below or save to clear.</p>
      ) : (
        rows.map((r, i) => (
          <div key={i} className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h4 className="m-0 text-sm font-semibold text-wz-heading">Education {i + 1}</h4>
              <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-xs text-wz-error" onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
            <Grid>
              <Choice id={`ed-level-${i}`} label="Qualification Level" required value={r.level} options={QUALIFICATION_LEVELS} onChange={(v) => set(i, "level", v)} />
              <Field label="Degree/ Course Name" required htmlFor={`ed-degree-${i}`}>
                <Input id={`ed-degree-${i}`} value={r.degree} placeholder="e.g., B.Tech in CSE" onChange={(e) => set(i, "degree", e.target.value)} />
              </Field>
              <Field label="School/ University Name" required htmlFor={`ed-inst-${i}`}>
                <Input id={`ed-inst-${i}`} value={r.institute} placeholder="Enter school or university" onChange={(e) => set(i, "institute", e.target.value)} />
              </Field>
              <Field label="Location" required htmlFor={`ed-loc-${i}`}>
                <Input id={`ed-loc-${i}`} value={r.location} placeholder="Enter location" onChange={(e) => set(i, "location", e.target.value)} />
              </Field>
              <Field label="Year of Passing" required htmlFor={`ed-year-${i}`}>
                <Input id={`ed-year-${i}`} inputMode="numeric" maxLength={4} value={String(r.yearOfPassing)} placeholder="YYYY" onChange={(e) => set(i, "yearOfPassing", e.target.value.replace(/\D/g, ""))} />
              </Field>
              <Field label="Percentage / CGPA" required htmlFor={`ed-score-${i}`}>
                <Input id={`ed-score-${i}`} maxLength={20} value={r.score} placeholder="e.g., 85% or 8.5 CGPA" onChange={(e) => set(i, "score", e.target.value)} />
              </Field>
            </Grid>
          </div>
        ))
      )}
      <Button variant="secondary" className="w-[180px] max-md:w-full" disabled={rows.length >= 10} onClick={() => setRows([...rows, emptyEducation()])}>
        Add Education
      </Button>
    </EditDialog>
  );
}

/** Figma 359:63525 / 359:63873: send an identity or bank correction to HR. */
export function CorrectionModal({
  profile,
  section: initialSection,
  onClose,
  onSent,
}: {
  profile: MyProfile;
  section: CorrectionSection;
  onClose: () => void;
  onSent: () => void;
}) {
  const [section, setSection] = useState<CorrectionSection>(initialSection);
  const [field, setField] = useState("");
  const [value, setValue] = useState("");
  const [reason, setReason] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const mutation = useCreateCorrection();
  const current = field ? orText(profile[section][field]) : "";

  const submit = async () => {
    const personFieldErr = ["bankName", "accountHolderName", "nameAsPerAadhaar", "nameAsPerPan"].includes(field)
      ? validatePersonName(CORRECTION_FIELDS[section].find(([k]) => k === field)?.[1] || "Value", value, true)
      : "";
    const message = !field
      ? "Choose the field to correct."
      : !value.trim()
        ? "Enter the corrected value."
        : personFieldErr
          ? personFieldErr
          : reason.trim().length < 3
            ? "Enter a reason for the correction (at least 3 characters)."
            : documentError(file);
    setError(message);
    if (message || !file) return;
    try {
      await mutation.mutateAsync({ section, field, requestedValue: value.trim(), reason: reason.trim(), document: file });
      showSuccessToast("Correction request sent to HR");
      onClose();
      onSent();
    } catch (err) {
      setError(apiMessage(err, "Could not send the request."));
    }
  };

  return (
    <EditDialog
      title={section === "bank" ? "Request bank correction" : "Request identity correction"}
      intro={
        <div className="flex flex-col gap-1 rounded-[6px] bg-[#ebf2fb] px-3 py-2.5 text-wz-primary">
          <span className="text-xs font-semibold">HR approval required</span>
          <span className="text-[11px] leading-4">
            This submits a correction request. Your existing identity or bank record stays unchanged until HR approves it.
          </span>
        </div>
      }
      primary="Send request to HR"
      busy={mutation.isPending}
      error={error}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <Choice
        id="cr-section"
        label="Section"
        value={section}
        options={(Object.keys(SECTION_LABEL) as CorrectionSection[]).map((k) => ({ value: k, label: SECTION_LABEL[k] }))}
        onChange={(v) => {
          setSection((v || initialSection) as CorrectionSection);
          setField("");
        }}
      />
      <Choice
        id="cr-field"
        label="Field to correct"
        required
        value={field}
        options={CORRECTION_FIELDS[section].map(([value, label]) => ({ value, label }))}
        placeholder="Select field"
        onChange={setField}
      />
      {field ? (
        <div className="flex flex-col gap-1 rounded-[6px] bg-wz-neutral-100 px-3 py-2.5">
          <span className="text-[11px] font-semibold text-wz-heading">Current value · Read only</span>
          <span className="text-[13px] text-wz-text-muted">{current}</span>
        </div>
      ) : null}
      <Field label="Corrected value" required htmlFor="cr-value">
        <Input id="cr-value" value={value} maxLength={80} placeholder="Enter the correct value" onChange={(e) => setValue(e.target.value)} />
      </Field>
      <Field label="Reason for correction" required htmlFor="cr-reason">
        <TextArea id="cr-reason" rows={3} maxLength={500} value={reason} placeholder="Explain what is wrong and what the supporting document shows" onChange={(e) => setReason(e.target.value)} />
      </Field>
      <div className="flex flex-col items-start gap-2">
        <span className="text-[13px] leading-[18px] font-semibold text-wz-heading">
          Supporting document <span className="text-wz-error">*</span>
        </span>
        <Button variant="secondary" className="w-[180px] max-md:w-full" onClick={() => fileInput.current?.click()}>
          Upload document
        </Button>
        <input ref={fileInput} type="file" accept=".pdf,.jpg,.jpeg,.png" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
        {file ? <span className="text-xs text-wz-primary">{fileSummary(file)}</span> : null}
        <span className="text-[11px] text-wz-text-muted">PDF, JPG or PNG · Up to 5 MB. Documents are shared with HR for review.</span>
      </div>
    </EditDialog>
  );
}
