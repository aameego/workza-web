import { useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ChevronRight, Lock, ShieldCheck } from "lucide-react";
import { Avatar, Badge, Button, TabSwitcher, cn, showSuccessToast } from "../../design-system";
import { ApiError } from "../../lib/apiClient";
import {
  useMyCorrections,
  useMyProfile,
  useNotificationPrefs,
  useUpdateNotificationPref,
  useUploadProfilePhoto,
} from "../../hooks/useProfile";
import type { CorrectionSection, MyProfile } from "../../services/profileService";
import { PAY_TYPE_OPTIONS } from "../employees/employeeForm";
import { FAMILY_COVERAGE_OPTIONS } from "../employees/familyMembers";
import { effectiveEmploymentStatus, probationEndsLabel } from "../employees/employeeListHelpers";
import { maskAadhaar, maskAccountNumber } from "../employees/employeeViewFormat";
import EmployeeDocumentsPanel from "../employees/EmployeeDocumentsPanel";
import { NotificationsPanel } from "../notifications/NotificationsPage";
import ProfileCorrections from "./ProfileCorrections";
import { CorrectionModal, EducationModal, FamilyModal, PersonalModal } from "./ProfileModals";
import { ChangePasswordModal, TwoFactorModal } from "./SecurityModals";
import {
  CORRECTION_FIELDS,
  NOT_ASSIGNED,
  NOT_CONFIGURED,
  NOT_PROVIDED,
  NOTIFICATION_PREFS,
  fmtDate,
  fmtMoney,
  formatPhoneDisplay,
  orText,
  salaryMethod,
} from "./profileViewModel";

type Dialog = "personal" | "family" | "education" | "password" | "twofactor" | CorrectionSection | null;
type TopTab = "profile" | "security";
type ProfileSubTab = "overview" | "documents" | "salary";
type Row = [string, string];

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "U";

const coverageLabel = (v: string) => FAMILY_COVERAGE_OPTIONS.find((o) => o.value === v)?.label || orText(v);

const displayIdentityField = (key: string, value: string): string => {
  if (!value || !String(value).trim()) return NOT_PROVIDED;
  if (key === "aadhaarNumber") return maskAadhaar(value);
  return orText(value);
};

const displayBankField = (key: string, value: string): string => {
  if (!value || !String(value).trim()) return NOT_PROVIDED;
  if (key === "accountNumber") return maskAccountNumber(value);
  return orText(value);
};

/**
 * Figma Workza — My Profile:
 * - Two top tabs: "Profile" and "Notification & Security" (PRF-FG-01)
 * - Profile header card with Name (Code), Active & Probation badges, Edit Profile & Correction Requests buttons (PRF-FG-02)
 * - Profile sub-tabs: Overview / Documents / Salary Structure with two-column Overview layout (PRF-FG-03)
 * - Masked Aadhaar XXXX-XXXX-9812 and +91 XXXXX XXXXX phone formatting (PRF-FG-04)
 * - 3-col Notification Preferences beside Security card + Notifications list inside Notification & Security tab (PRF-FG-05, NTF-FG-06)
 */
export default function MyProfilePage() {
  const [tab, setTab] = useState<TopTab>("profile");
  const [showCorrections, setShowCorrections] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const profile = useMyProfile();
  const corrections = useMyCorrections();
  const pending = (corrections.data || []).filter((c) => c.status === "Pending").length;

  const closeDialog = () => setDialog(null);

  return (
    <div className="flex flex-col gap-5 max-md:gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabSwitcher
          aria-label="Profile sections"
          value={tab}
          onChange={(next) => {
            setTab(next);
            setShowCorrections(false);
          }}
          items={[
            { value: "profile", label: "Profile" },
            { value: "security", label: "Notification & Security" },
          ]}
        />
        {showCorrections ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowCorrections(false)}
          >
            <ArrowLeft size={14} aria-hidden />
            Back to Profile
          </Button>
        ) : null}
      </div>

      {profile.isLoading ? (
        <p className="m-0 text-sm text-wz-text-muted">Loading your profile…</p>
      ) : profile.isError || !profile.data ? (
        <p className="m-0 text-sm text-wz-error">Could not load your profile.</p>
      ) : showCorrections ? (
        <ProfileCorrections query={corrections} />
      ) : tab === "security" ? (
        <NotificationAndSecurityTab
          profile={profile.data}
          onOpenPassword={() => setDialog("password")}
          onOpenTwoFactor={() => setDialog("twofactor")}
        />
      ) : (
        <ProfileTabView
          p={profile.data}
          pending={pending}
          onOpenDialog={setDialog}
          onShowCorrections={() => setShowCorrections(true)}
        />
      )}

      {profile.data ? (
        <>
          {dialog === "personal" ? <PersonalModal profile={profile.data} onClose={closeDialog} /> : null}
          {dialog === "family" ? <FamilyModal profile={profile.data} onClose={closeDialog} /> : null}
          {dialog === "education" ? <EducationModal profile={profile.data} onClose={closeDialog} /> : null}
          {dialog === "password" ? <ChangePasswordModal onClose={closeDialog} /> : null}
          {dialog === "twofactor" ? (
            <TwoFactorModal enabled={profile.data.security.twoFactor} email={profile.data.email} onClose={closeDialog} />
          ) : null}
          {dialog === "identity" || dialog === "bank" ? (
            <CorrectionModal
              profile={profile.data}
              section={dialog}
              onClose={closeDialog}
              onSent={() => setShowCorrections(true)}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}

function ProfileTabView({
  p,
  pending,
  onOpenDialog,
  onShowCorrections,
}: {
  p: MyProfile;
  pending: number;
  onOpenDialog: (d: Dialog) => void;
  onShowCorrections: () => void;
}) {
  const [subTab, setSubTab] = useState<ProfileSubTab>("overview");
  const photoInput = useRef<HTMLInputElement>(null);
  const photo = useUploadProfilePhoto();

  const changePhoto = async (file?: File) => {
    if (!file) return;
    try {
      await photo.mutateAsync(file);
      showSuccessToast("Profile photo updated");
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : "Could not upload the photo.");
    }
  };

  const effStatus = effectiveEmploymentStatus({
    employmentStatus: p.employmentStatus ?? undefined,
    probationEndDate: p.probationEndDate,
  });
  const probLabel = probationEndsLabel({
    _id: p.employeeId || "",
    name: p.name,
    employmentStatus: p.employmentStatus ?? undefined,
    probationEndDate: p.probationEndDate,
  } as Parameters<typeof probationEndsLabel>[0]);

  const personalRows: Row[] = [
    ["Full Name", orText(p.name)],
    ["Email Address", orText(p.email)],
    ["Phone Number", p.phone ? formatPhoneDisplay(p.phone) : NOT_PROVIDED],
    ["Date of Birth", fmtDate(p.dob)],
    ["Permanent Address", orText(p.permanentAddress)],
  ];

  const familyRows: Row[] = [
    ["Father / Husband Name", orText(p.family.fatherHusbandName)],
    ["Relationship with Member", orText(p.family.relationWithMember)],
    ["Gender", orText(p.family.gender)],
    ["Nationality", orText(p.family.nationality)],
    ["Marital Status", orText(p.family.maritalStatus)],
    ["Blood Group", orText(p.bloodGroup)],
    ["Emergency Contact Name", orText(p.family.emergencyContactName)],
    ["Emergency Contact Number", p.emergencyContact ? formatPhoneDisplay(p.emergencyContact) : NOT_PROVIDED],
  ];

  const memberRows: Row[] = p.familyMembers.length
    ? p.familyMembers.flatMap((m, i): Row[] => [
        [`Family Member ${i + 1} Name`, orText(m.name)],
        ["Relationship with Member", orText(m.relation)],
        ["Member Date of Birth", fmtDate(m.dob)],
        ["Covered Under", m.coverage ? coverageLabel(m.coverage) : NOT_PROVIDED],
      ])
    : [["Members", "No family members added"]];

  const educationRows: Row[] = p.education.length
    ? p.education.flatMap((e, i): Row[] => {
        const n = p.education.length > 1 ? ` · ${i + 1}` : "";
        return [
          [`Qualification Level${n}`, orText(e.level)],
          [`Degree / Course Name${n}`, orText(e.degree)],
          [`School / University Name${n}`, orText(e.institute)],
          [`Location${n}`, orText(e.location)],
          [`Year of Passing${n}`, orText(e.yearOfPassing)],
          [`Percentage / CGPA${n}`, orText(e.score)],
        ];
      })
    : [["Qualifications", "No education entries added"]];

  const employmentRows: Row[] = [
    ["Employee ID", orText(p.employeeCode)],
    ["Department", orText(p.department, NOT_ASSIGNED)],
    ["Designation", orText(p.designation, NOT_ASSIGNED)],
    ["Work Location", orText(p.location, NOT_ASSIGNED)],
    ["Reporting Manager", orText(p.reportingManager?.name, NOT_ASSIGNED)],
    ["People Manager", orText(p.peopleManager, NOT_ASSIGNED)],
    ["Date of Joining", fmtDate(p.dateOfJoining)],
    ["Client", orText(p.employment.client, NOT_ASSIGNED)],
    ["Probation End Date", fmtDate(p.probationEndDate)],
    ["Relieving Date", fmtDate(p.employment.relievingDate)],
    ["Pay Type", orText(PAY_TYPE_OPTIONS.find((o) => o.value === p.employment.payType)?.label || p.employment.payType, NOT_CONFIGURED)],
    ["Assignment", orText(p.employment.assignment, NOT_ASSIGNED)],
    ["Employment Status", effStatus === "probation" ? "Probation" : orText(effStatus || p.employmentStatus)],
    ["Payroll Cadence", orText(p.employment.payrollCadence, NOT_CONFIGURED)],
    ["Login Role", orText(p.appAccess.role)],
  ];

  const identityRows: Row[] = CORRECTION_FIELDS.identity.map(([k, label]): Row => [
    label,
    displayIdentityField(k, p.identity[k] || ""),
  ]);

  const bankRows: Row[] = CORRECTION_FIELDS.bank.map(([k, label]): Row => [
    label,
    displayBankField(k, p.bank[k] || ""),
  ]);

  const s = p.salary;
  const selfEditableAllowed = (requiresEmp = false) => !requiresEmp || Boolean(p.employeeId);

  return (
    <div className="flex flex-col gap-5 max-md:gap-4">
      {/* Figma PRF-FG-02 Header Card */}
      <section className="flex items-center justify-between gap-4 rounded-wz-xl border border-wz-border bg-white p-5 max-md:flex-col max-md:items-stretch max-md:p-4">
        <div className="flex items-center gap-4 max-md:items-start">
          <div className="relative shrink-0">
            <Avatar
              size="lg"
              src={p.photoDisplayUrl || undefined}
              initials={initialsOf(p.name)}
              alt={p.name}
              className="!size-20 !text-xl"
            />
            <button
              type="button"
              disabled={photo.isPending}
              onClick={() => photoInput.current?.click()}
              className="mt-1.5 block w-full cursor-pointer border-0 bg-transparent p-0 text-center text-[11px] font-semibold text-wz-primary hover:underline"
            >
              {photo.isPending ? "Uploading…" : "Change Photo"}
            </button>
            <input
              ref={photoInput}
              type="file"
              accept="image/png,image/jpeg"
              hidden
              onChange={(e) => {
                void changePhoto(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>

          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="m-0 text-xl leading-7 font-bold break-words text-wz-heading">
                {p.employeeCode ? `${p.name} (${p.employeeCode})` : p.name}
              </h2>
              <Badge status="success" size="md">Active</Badge>
              {effStatus === "probation" ? (
                <Badge status="info" size="md" title={probLabel || undefined}>
                  Probation{probLabel ? ` · ${probLabel}` : ""}
                </Badge>
              ) : null}
            </div>
            <span className="text-[13px] font-medium text-wz-primary">
              {p.designation || p.role} · {p.department || "Department not assigned"}
              {p.location ? ` · ${p.location}` : ""}
            </span>
            <span className="text-[13px] break-all text-wz-text-muted">
              {orText(p.email)}
              {p.phone ? ` · ${formatPhoneDisplay(p.phone)}` : ""}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5 max-md:w-full">
          <Button size="md" onClick={() => onOpenDialog("personal")}>
            Edit Profile
          </Button>
          <Button size="md" variant="secondary" onClick={onShowCorrections}>
            Correction Requests{pending ? ` (${pending})` : ""}
          </Button>
        </div>
      </section>

      {/* Figma PRF-FG-03 Sub-tabs */}
      <TabSwitcher
        aria-label="Profile details sections"
        value={subTab}
        onChange={setSubTab}
        items={[
          { value: "overview", label: "Overview" },
          { value: "documents", label: "Documents" },
          { value: "salary", label: "Salary Structure" },
        ]}
      />

      {subTab === "overview" ? (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          {/* Left column: Self-editable sections */}
          <div className="flex flex-col gap-5">
            <SectionCard
              title="Personal & Contact Details"
              tag="self"
              rows={personalRows}
              actionLabel="Edit Personal Details"
              onAction={() => onOpenDialog("personal")}
            />
            <SectionCard
              title="Family & Medical Details"
              tag="self"
              rows={familyRows}
              actionLabel={selfEditableAllowed(true) ? "Edit Family Details" : undefined}
              onAction={selfEditableAllowed(true) ? () => onOpenDialog("family") : undefined}
            />
            <SectionCard
              title="Family Members (ESIC / Medical)"
              tag="self"
              rows={memberRows}
              actionLabel={selfEditableAllowed(true) ? "Manage Family Members" : undefined}
              onAction={selfEditableAllowed(true) ? () => onOpenDialog("family") : undefined}
            />
            <SectionCard
              title="Education"
              tag="self"
              rows={educationRows}
              actionLabel={selfEditableAllowed(true) ? "Edit Education" : undefined}
              onAction={selfEditableAllowed(true) ? () => onOpenDialog("education") : undefined}
            />
          </div>

          {/* Right column: Employment Details, Statutory & Compliance, Bank Details */}
          <div className="flex flex-col gap-5">
            <SectionCard
              title="Employment Details"
              tag="hr"
              rows={employmentRows}
              note="Organization, role and employment details are managed by HR."
            />
            <SectionCard
              title="Statutory & Compliance"
              tag="correction"
              rows={identityRows}
              note="Submit the specific field, corrected value, reason and supporting document. HR reviews every change."
              actionLabel={selfEditableAllowed(true) ? "Request Identity Correction" : undefined}
              onAction={selfEditableAllowed(true) ? () => onOpenDialog("identity") : undefined}
            />
            <SectionCard
              title="Bank Details"
              tag="correction"
              rows={bankRows}
              actionLabel={selfEditableAllowed(true) ? "Request Bank Correction" : undefined}
              onAction={selfEditableAllowed(true) ? () => onOpenDialog("bank") : undefined}
            />
          </div>
        </div>
      ) : null}

      {subTab === "documents" ? (
        p.employeeId ? (
          <EmployeeDocumentsPanel employeeId={p.employeeId} canUpload={Boolean(p.employeeId)} />
        ) : (
          <section className="rounded-wz-xl border border-wz-border bg-white p-6 text-sm text-wz-text-muted">
            Documents are available once your account is linked to an employee profile.
          </section>
        )
      ) : null}

      {subTab === "salary" ? (
        <section className="flex flex-col gap-4 rounded-wz-xl border border-wz-border bg-white p-5 max-md:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-base leading-6 font-semibold text-wz-heading">Salary Structure</h3>
              <p className="m-0 text-xs text-wz-text-muted">
                Salary is configured by HR using a structure template or selected components.
              </p>
            </div>
            <span className="rounded-[4px] bg-[#ecf2fc] px-2.5 py-1 text-[11px] font-semibold text-wz-primary">
              HR-managed · View only
            </span>
          </div>

          <dl className="m-0 grid grid-cols-3 gap-4 max-md:grid-cols-1">
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-semibold text-wz-text-muted">Annual CTC</dt>
              <dd className="m-0 text-base font-bold text-wz-heading">{fmtMoney(s?.ctcAnnual)}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-semibold text-wz-text-muted">Monthly Gross</dt>
              <dd className="m-0 text-base font-bold text-wz-heading">
                {fmtMoney(s?.monthlyGross ?? (s ? s.ctcAnnual / 12 : 0))}
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-semibold text-wz-text-muted">Daily Wage</dt>
              <dd className="m-0 text-base font-bold text-wz-heading">{fmtMoney(s?.dailyWage)}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-semibold text-wz-text-muted">Pay Type</dt>
              <dd className="m-0 text-sm text-wz-heading">{orText(s?.wageType, NOT_CONFIGURED)}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-semibold text-wz-text-muted">Setup Method</dt>
              <dd className="m-0 text-sm text-wz-heading">{salaryMethod(s)}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-semibold text-wz-text-muted">Structure Template</dt>
              <dd className="m-0 text-sm text-wz-heading">{orText(s?.templateName, NOT_CONFIGURED)}</dd>
            </div>
          </dl>

          <div className="flex flex-col gap-2 border-t border-wz-border pt-3">
            <span className="text-xs font-semibold text-wz-heading">Salary Components</span>
            {s?.components?.length ? (
              <div className="flex flex-wrap gap-2">
                {s.components.map((comp) => (
                  <span
                    key={comp}
                    className="rounded-wz-md border border-wz-border bg-wz-neutral-50 px-2.5 py-1 text-xs font-medium text-wz-heading"
                  >
                    {comp}
                  </span>
                ))}
              </div>
            ) : (
              <p className="m-0 text-sm text-wz-text-muted">{NOT_CONFIGURED}</p>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}

/** Figma PRF-FG-05 & NTF-FG-06: 3-col notification preferences beside Security card + inbox list below. */
function NotificationAndSecurityTab({
  profile,
  onOpenPassword,
  onOpenTwoFactor,
}: {
  profile: MyProfile;
  onOpenPassword: () => void;
  onOpenTwoFactor: () => void;
}) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <NotificationsCard />
        </div>
        <div className="lg:col-span-4">
          <SecurityCard
            twoFactor={profile.security.twoFactor}
            onPassword={onOpenPassword}
            onTwoFactor={onOpenTwoFactor}
          />
        </div>
      </div>
      <NotificationsPanel />
    </div>
  );
}

const CARD = "flex h-full flex-col items-start gap-4 rounded-wz-xl border border-wz-border bg-white p-5 max-md:p-4 [&>dl]:w-full";
const EMPTY = new Set<string>([NOT_PROVIDED, NOT_CONFIGURED, NOT_ASSIGNED]);

/** Figma PRF-FG-05: 3-column alert preference toggles beside Security card. */
function NotificationsCard() {
  const prefs = useNotificationPrefs();
  const save = useUpdateNotificationPref();
  return (
    <section id="profile-notifications" className={CARD}>
      <div className="flex flex-col gap-1">
        <h3 className="m-0 text-base leading-6 font-semibold text-wz-heading">Notification Preferences</h3>
        <p className="m-0 text-[13px] leading-5 text-wz-text-muted">Manage alerts &amp; updates across channels and modules.</p>
      </div>
      {prefs.isError ? <p className="m-0 text-[13px] text-wz-error">Could not load your notification settings.</p> : null}
      <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {NOTIFICATION_PREFS.map(([key, label]) => {
          const on = prefs.data?.[key] ?? false;
          return (
            <label
              key={key}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-wz-md border border-wz-border bg-wz-neutral-50 px-3 py-2.5 text-[13px] leading-5 font-medium text-wz-heading"
            >
              <span>{label}</span>
              <input
                type="checkbox"
                role="switch"
                className="peer sr-only"
                checked={on}
                disabled={!prefs.data}
                onChange={(e) =>
                  save.mutate(
                    { [key]: e.target.checked },
                    {
                      onSuccess: () => showSuccessToast("Notification preference updated"),
                      onError: (err) => window.alert(err instanceof ApiError ? err.message : "Could not save the setting."),
                    },
                  )
                }
              />
              <span
                aria-hidden
                className={cn(
                  "relative h-5 w-9 shrink-0 rounded-full transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-wz-primary",
                  on ? "bg-wz-primary" : "bg-[#dde3eb]",
                )}
              >
                <span className={cn("absolute top-[3px] h-[14px] w-[18px] rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.15)] transition-[left]", on ? "left-[15px]" : "left-[3px]")} />
              </span>
            </label>
          );
        })}
      </div>
    </section>
  );
}

/** Figma Security card (PRF-FG-05). */
function SecurityCard({ twoFactor, onPassword, onTwoFactor }: { twoFactor: boolean; onPassword: () => void; onTwoFactor: () => void }) {
  const row = (icon: ReactNode, label: string, onClick: () => void, status?: string) => (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-wz-md border border-wz-border bg-wz-neutral-50 px-3 py-2.5 text-left text-sm leading-[1.6] font-semibold text-wz-heading hover:border-wz-primary hover:text-wz-primary"
    >
      <span className="flex items-center gap-2">
        {icon}
        {label}
      </span>
      <span className="flex items-center gap-2 text-xs font-normal text-wz-text-muted">
        {status}
        <ChevronRight size={16} aria-hidden />
      </span>
    </button>
  );
  return (
    <section id="profile-security" className={CARD}>
      <div className="flex flex-col gap-1">
        <h3 className="m-0 text-base leading-6 font-semibold text-wz-heading">Security</h3>
        <p className="m-0 text-[13px] leading-5 text-wz-text-muted">Account protection</p>
      </div>
      {row(<ShieldCheck size={16} aria-hidden />, "Change Password", onPassword)}
      {row(<Lock size={16} aria-hidden />, "2FA Authentication", onTwoFactor, twoFactor ? "On" : "Off")}
    </section>
  );
}

const TAG_TEXT = {
  self: "Self-editable",
  hr: "HR-managed · View only",
  correction: "Corrections require HR approval",
} as const;

function SectionCard({
  title,
  tag,
  rows,
  note,
  actionLabel,
  onAction,
}: {
  title: string;
  tag: keyof typeof TAG_TEXT;
  rows: Row[];
  note?: string;
  actionLabel?: string;
  onAction?: () => void;
}): ReactNode {
  return (
    <section className={CARD}>
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <h3 className="m-0 text-base leading-6 font-semibold text-wz-heading">{title}</h3>
        <span className="rounded-[4px] px-2 py-1 text-[11px] leading-[17px] font-semibold bg-[#ecf2fc] text-wz-primary">
          {TAG_TEXT[tag]}
        </span>
      </div>
      <dl className="m-0 grid grid-cols-2 gap-4 max-md:grid-cols-1">
        {rows.map(([label, value], i) => (
          <div key={`${label}-${i}`} className="flex min-w-0 flex-col gap-1">
            <dt className="text-xs leading-[18px] font-semibold text-wz-text-muted">{label}</dt>
            <dd className={cn("m-0 text-sm leading-[21px] break-words", EMPTY.has(value) ? "text-wz-text-muted" : "font-medium text-wz-heading")}>
              {value}
            </dd>
          </div>
        ))}
      </dl>
      {note ? <p className="m-0 text-xs leading-[18px] text-wz-text-muted">{note}</p> : null}
      {actionLabel && onAction ? (
        <Button size="md" variant="secondary" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
    </section>
  );
}
