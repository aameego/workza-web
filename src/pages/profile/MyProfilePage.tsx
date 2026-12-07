import { useRef, useState, type ReactNode } from "react";
import { ChevronRight, Lock, ShieldCheck } from "lucide-react";
import { Avatar, Button, cn, showSuccessToast } from "../../design-system";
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
import ProfileCorrections from "./ProfileCorrections";
import { CorrectionModal, EducationModal, FamilyModal, PersonalModal } from "./ProfileModals";
import { ChangePasswordModal, TwoFactorModal } from "./SecurityModals";
import {
  CORRECTION_FIELDS,
  NOT_ASSIGNED,
  NOT_CONFIGURED,
  NOT_PROVIDED,
  NOTIFICATION_PREFS,
  PROFILE_SECTIONS,
  fmtDate,
  fmtMoney,
  orText,
  salaryMethod,
  sectionGroup,
  type SectionId,
} from "./profileViewModel";

type Dialog = "personal" | "family" | "education" | "password" | "twofactor" | CorrectionSection | null;
type Row = [string, string];

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "U";

const coverageLabel = (v: string) => FAMILY_COVERAGE_OPTIONS.find((o) => o.value === v)?.label || orText(v);

/**
 * Figma "Workza — My Profile" (359:60445 web, 359:62091 mobile): summary card,
 * section nav + section cards, edit dialogs, and My correction requests (359:60766).
 */
export default function MyProfilePage() {
  const [tab, setTab] = useState<"profile" | "corrections">("profile");
  const profile = useMyProfile();
  const corrections = useMyCorrections();
  const pending = (corrections.data || []).filter((c) => c.status === "Pending").length;

  return (
    <div className="flex flex-col gap-5 max-md:gap-4">
      <div className="flex gap-3 max-md:flex-col">
        <Button size="lg" variant={tab === "profile" ? "primary" : "secondary"} className="min-w-[180px]" onClick={() => setTab("profile")}>
          {tab === "profile" ? "My Profile" : "Back to My Profile"}
        </Button>
        <Button size="lg" variant={tab === "corrections" ? "primary" : "secondary"} className="min-w-[220px]" onClick={() => setTab("corrections")}>
          My correction requests
        </Button>
      </div>

      {tab === "corrections" ? (
        <ProfileCorrections query={corrections} />
      ) : profile.isLoading ? (
        <p className="m-0 text-sm text-wz-text-muted">Loading your profile…</p>
      ) : profile.isError || !profile.data ? (
        <p className="m-0 text-sm text-wz-error">Could not load your profile.</p>
      ) : (
        <ProfileView p={profile.data} pending={pending} onShowCorrections={() => setTab("corrections")} />
      )}
    </div>
  );
}

function ProfileView({ p, pending, onShowCorrections }: { p: MyProfile; pending: number; onShowCorrections: () => void }) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [view, setView] = useState<SectionId>("personal");
  const group = sectionGroup(view);
  const shows = (id: SectionId) => !group || group.includes(id);
  const photoInput = useRef<HTMLInputElement>(null);
  const photo = useUploadProfilePhoto();
  const close = () => setDialog(null);

  const changePhoto = async (file?: File) => {
    if (!file) return;
    try {
      await photo.mutateAsync(file);
      showSuccessToast("Profile photo updated");
    } catch (err) {
      window.alert(err instanceof ApiError ? err.message : "Could not upload the photo.");
    }
  };

  const goTo = (id: SectionId) => {
    setView(id);
    window.scrollTo({ top: 0 });
  };

  const s = p.salary;
  const sections: { id: SectionId; title: string; tag: "self" | "hr" | "correction"; rows: Row[]; note?: string; action?: [string, Dialog] }[] = [
    {
      id: "personal",
      title: "Personal details",
      tag: "self",
      rows: [
        ["Full Name", orText(p.name)],
        ["Email Address", orText(p.email)],
        ["Phone Number", orText(p.phone)],
        ["Date of Birth", fmtDate(p.dob)],
      ],
      action: ["Edit personal details", "personal"],
    },
    {
      id: "organization",
      title: "Organization & role",
      tag: "hr",
      rows: [
        ["Employee Code", orText(p.employeeCode)],
        ["Department", orText(p.department, NOT_ASSIGNED)],
        ["Designation", orText(p.designation, NOT_ASSIGNED)],
        ["Work Location", orText(p.location, NOT_ASSIGNED)],
        ["Reporting Manager", orText(p.reportingManager?.name, NOT_ASSIGNED)],
        ["People Manager", orText(p.peopleManager, NOT_ASSIGNED)],
        ["Date of Joining", fmtDate(p.dateOfJoining)],
      ],
    },
    {
      id: "family",
      title: "Family & personal",
      tag: "self",
      rows: [
        ["Father / Husband Name", orText(p.family.fatherHusbandName)],
        ["Relationship with Member", orText(p.family.relationWithMember)],
        ["Gender", orText(p.family.gender)],
        ["Nationality", orText(p.family.nationality)],
        ["Marital Status", orText(p.family.maritalStatus)],
        ["Blood Group", orText(p.bloodGroup)],
        ["Emergency Contact Name", orText(p.family.emergencyContactName)],
        ["Emergency Contact Number", orText(p.emergencyContact)],
      ],
      action: ["Edit family details", "family"],
    },
    {
      id: "members",
      title: "Family Members (ESIC / Medical)",
      tag: "self",
      rows: (p.familyMembers.length ? p.familyMembers : [{ name: "", relation: "", dob: "", coverage: "" }]).flatMap(
        (m, i): Row[] => [
          [`Family Member ${i + 1} Name`, orText(m.name)],
          ["Relationship with Member", orText(m.relation)],
          ["Member Date of Birth", fmtDate(m.dob)],
          ["Covered Under", m.coverage ? coverageLabel(m.coverage) : orText("")],
        ],
      ),
      action: ["Edit family members", "family"],
    },
    {
      id: "address",
      title: "Address",
      tag: "self",
      rows: [["Permanent Address", orText(p.permanentAddress)]],
      action: ["Edit address", "personal"],
    },
    {
      id: "identity",
      title: "Identity & Compliance",
      tag: "correction",
      rows: CORRECTION_FIELDS.identity.map(([k, label]): Row => [label, orText(p.identity[k])]),
      note: "Submit the specific field, corrected value, reason and supporting document. HR reviews every change.",
      action: ["Request identity correction", "identity"],
    },
    {
      id: "bank",
      title: "Bank Details",
      tag: "correction",
      rows: CORRECTION_FIELDS.bank.map(([k, label]): Row => [label, orText(p.bank[k])]),
      action: ["Request bank correction", "bank"],
    },
    {
      id: "education",
      title: "Education",
      tag: "self",
      rows: (p.education.length ? p.education : [null]).flatMap((e, i): Row[] => {
        const n = ` · ${i + 1}`;
        return [
          [`Qualification Level${n}`, orText(e?.level)],
          [`Degree/ Course Name${n}`, orText(e?.degree)],
          [`School/ University Name${n}`, orText(e?.institute)],
          [`Location${n}`, orText(e?.location)],
          [`Year of Passing${n}`, orText(e?.yearOfPassing)],
          [`Percentage / CGPA${n}`, orText(e?.score)],
        ];
      }),
      action: ["Edit education", "education"],
    },
    {
      id: "employment",
      title: "Employment",
      tag: "hr",
      rows: [
        ["Client", orText(p.employment.client, NOT_ASSIGNED)],
        ["Probation End Date", fmtDate(p.probationEndDate)],
        ["Relieving Date", fmtDate(p.employment.relievingDate)],
        ["Pay Type", orText(PAY_TYPE_OPTIONS.find((o) => o.value === p.employment.payType)?.label || p.employment.payType, NOT_CONFIGURED)],
        ["Assignment", orText(p.employment.assignment, NOT_ASSIGNED)],
        ["Employment Status", orText(p.employmentStatus)],
        ["Payroll Cadence", orText(p.employment.payrollCadence, NOT_CONFIGURED)],
      ],
    },
    {
      id: "access",
      title: "App Access",
      tag: "hr",
      rows: [
        ["App Login", "Managed by HR"],
        ["Login Role", orText(p.appAccess.role)],
        ["Password", "Never displayed — manage in Security"],
      ],
      note: "Login roles and access are set by HR. Passwords are never shown in your profile.",
    },
    {
      id: "salary",
      title: "Salary Structure",
      tag: "hr",
      rows: [
        ["Monthly CTC", fmtMoney(s ? s.ctcAnnual / 12 : 0)],
        ["Daily Wage", fmtMoney(s?.dailyWage)],
        ["Salary setup method", salaryMethod(s)],
        ["Structure Template", orText(s?.templateName, NOT_CONFIGURED)],
        ["Salary Components", s?.components.length ? s.components.join(", ") : NOT_CONFIGURED],
      ],
      note: "Salary is configured by HR using a structure template or selected components. Contact HR for changes.",
    },
  ];

  return (
    <div className="flex flex-col gap-5 max-md:gap-4">
      {/* Summary card (hidden in the single-section "details" views) */}
      {group ? null : (
      <section className="flex flex-col gap-4 rounded-wz-md border border-wz-border bg-white p-5 max-md:p-4">
        <div className="flex items-start gap-5 max-md:flex-col">
          <Avatar size="lg" src={p.photoDisplayUrl || undefined} initials={initialsOf(p.name)} alt={p.name} className="!size-20 !text-xl" />
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="m-0 text-[22px] leading-[33px] font-semibold break-words text-wz-heading">{p.name}</h2>
            <span className="text-[13px] break-all text-wz-text-muted">{orText(p.email)}</span>
            <span className="text-[13px] font-semibold text-wz-primary">
              {p.role} · {p.department || "Department not assigned"}
            </span>
          </div>
        </div>
        <p className="m-0 text-[13px] leading-5 text-wz-text-muted">
          Update your personal, family, address and education details. Employment, role and salary are view only; request identity or bank corrections from HR.
        </p>
        <div className="flex flex-wrap gap-3 max-md:flex-col">
          <Button size="lg" className="min-w-[160px]" onClick={() => setDialog("personal")}>
            Edit profile
          </Button>
          <Button size="lg" variant="secondary" className="min-w-[160px]" disabled={photo.isPending} onClick={() => photoInput.current?.click()}>
            {photo.isPending ? "Uploading…" : "Change Photo"}
          </Button>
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
          {pending ? (
            <Button size="lg" variant="secondary" className="min-w-[220px]" onClick={onShowCorrections}>
              {pending} pending correction{pending === 1 ? "" : "s"}
            </Button>
          ) : null}
        </div>
      </section>
      )}

      <div className="flex items-start gap-5">
        {/* Section nav (web only; mobile shows every card in order) */}
        <nav aria-label="Profile sections" className="sticky top-[84px] flex w-[210px] shrink-0 flex-col gap-4 rounded-wz-md border border-wz-border bg-white p-4 max-md:hidden">
          <span className="text-[11px] leading-[17px] font-semibold text-wz-text-muted">PROFILE SECTIONS</span>
          {PROFILE_SECTIONS.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => goTo(id)}
              aria-current={(group ? group.includes(id) : id === "personal") ? "true" : undefined}
              className={cn(
                "cursor-pointer border-0 bg-transparent p-0 text-left text-xs leading-[18px]",
                (group ? group.includes(id) : id === "personal") ? "font-semibold text-wz-primary" : "text-wz-text-muted hover:text-wz-heading",
              )}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex min-w-0 flex-1 flex-col gap-4">
          {sections
            .filter((sec) => shows(sec.id))
            .map((sec) => (
              <SectionCard key={sec.id} {...sec} onAction={sec.action && (p.employeeId || sec.id === "personal") ? () => setDialog(sec.action![1]) : undefined} />
            ))}
          {shows("notifications") ? <NotificationsCard /> : null}
          {shows("security") ? (
            <SecurityCard twoFactor={p.security.twoFactor} onPassword={() => setDialog("password")} onTwoFactor={() => setDialog("twofactor")} />
          ) : null}
        </div>
      </div>

      {dialog === "personal" ? <PersonalModal profile={p} onClose={close} /> : null}
      {dialog === "family" ? <FamilyModal profile={p} onClose={close} /> : null}
      {dialog === "education" ? <EducationModal profile={p} onClose={close} /> : null}
      {dialog === "password" ? <ChangePasswordModal onClose={close} /> : null}
      {dialog === "twofactor" ? <TwoFactorModal enabled={p.security.twoFactor} email={p.email} onClose={close} /> : null}
      {dialog === "identity" || dialog === "bank" ? (
        <CorrectionModal profile={p} section={dialog} onClose={close} onSent={onShowCorrections} />
      ) : null}
    </div>
  );
}

const CARD = "flex scroll-mt-[84px] flex-col items-start gap-4 rounded-wz-md border border-wz-border bg-white p-5 max-md:p-4 [&>dl]:w-full [&>span]:w-full";
const EMPTY = new Set<string>([NOT_PROVIDED, NOT_CONFIGURED]);

/** Figma 359:60748 / 359:62414: alert preferences; each switch saves immediately. */
function NotificationsCard() {
  const prefs = useNotificationPrefs();
  const save = useUpdateNotificationPref();
  return (
    <section id="profile-notifications" className={CARD}>
      <h3 className="m-0 text-base leading-6 font-semibold text-wz-heading">Notifications</h3>
      <p className="m-0 text-[13px] leading-5 text-wz-text-muted">Manage alerts &amp; updates</p>
      {prefs.isError ? <p className="m-0 text-[13px] text-wz-error">Could not load your notification settings.</p> : null}
      {NOTIFICATION_PREFS.map(([key, label]) => {
        const on = prefs.data?.[key] ?? false;
        return (
          <label key={key} className="flex w-full cursor-pointer items-center justify-between gap-4 text-[13px] leading-5 text-wz-heading">
            {label}
            <input
              type="checkbox"
              role="switch"
              className="peer sr-only"
              checked={on}
              disabled={!prefs.data}
              onChange={(e) =>
                save.mutate(
                  { [key]: e.target.checked },
                  { onError: (err) => window.alert(err instanceof ApiError ? err.message : "Could not save the setting.") },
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
    </section>
  );
}

/** Figma Security card (359:54909 web, 359:58404 mobile). */
function SecurityCard({ twoFactor, onPassword, onTwoFactor }: { twoFactor: boolean; onPassword: () => void; onTwoFactor: () => void }) {
  const row = (icon: ReactNode, label: string, onClick: () => void, status?: string) => (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent p-0 text-left text-sm leading-[1.6] font-semibold text-wz-heading hover:text-wz-primary"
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
  id,
  title,
  tag,
  rows,
  note,
  action,
  onAction,
}: {
  id: SectionId;
  title: string;
  tag: keyof typeof TAG_TEXT;
  rows: Row[];
  note?: string;
  action?: [string, Dialog];
  onAction?: () => void;
}): ReactNode {
  return (
    <section id={`profile-${id}`} className={CARD}>
      <h3 className="m-0 text-base leading-6 font-semibold text-wz-heading">{title}</h3>
      <span className="rounded-[4px] bg-[#ecf2fc] p-2 text-[11px] leading-[17px] font-semibold text-wz-primary">{TAG_TEXT[tag]}</span>
      <dl className="m-0 grid grid-cols-3 gap-4 max-md:grid-cols-1">
        {rows.map(([label, value], i) => (
          <div key={`${label}-${i}`} className="flex min-w-0 flex-col gap-1.5">
            <dt className="text-xs leading-[18px] font-semibold text-wz-heading">{label}</dt>
            <dd className={cn("m-0 text-sm leading-[21px] break-words", EMPTY.has(value) ? "text-wz-text-muted" : "text-wz-heading")}>{value}</dd>
          </div>
        ))}
      </dl>
      {note ? <p className="m-0 text-xs leading-[18px] text-wz-text-muted">{note}</p> : null}
      {action && onAction ? (
        <Button size="lg" variant={tag === "self" && id === "personal" ? "primary" : "secondary"} className="w-[260px] max-md:w-full" onClick={onAction}>
          {action[0]}
        </Button>
      ) : null}
    </section>
  );
}
