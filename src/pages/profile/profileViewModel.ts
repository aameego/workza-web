import { ApiError } from "../../lib/apiClient";
import type { CorrectionSection, EducationEntry, MyProfile } from "../../services/profileService";

export const NOT_PROVIDED = "Not provided";
export const NOT_ASSIGNED = "Not assigned";
export const NOT_CONFIGURED = "Not configured";

export const orText = (v: unknown, empty = NOT_PROVIDED): string => {
  const s = v == null ? "" : String(v).trim();
  return s || empty;
};

/** "19 Nov 2026" in org time, or the fallback. */
export const fmtDate = (v?: string | null, empty = NOT_PROVIDED): string => {
  if (!v) return empty;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return empty;
  return d.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" });
};

export const fmtMoney = (n?: number | null): string =>
  n ? `₹${Math.round(n).toLocaleString("en-IN")}` : NOT_CONFIGURED;

/** Figma "PROFILE SECTIONS" nav, in page order. */
export const PROFILE_SECTIONS = [
  ["personal", "Personal details"],
  ["organization", "Organization & role"],
  ["family", "Family & personal"],
  ["members", "Family Members (ESIC / Medical)"],
  ["address", "Address"],
  ["identity", "Identity & Compliance"],
  ["bank", "Bank Details"],
  ["education", "Education"],
  ["employment", "Employment"],
  ["access", "App Access"],
  ["salary", "Salary Structure"],
  ["notifications", "Notifications"],
  ["security", "Security"],
] as const;

export type SectionId = (typeof PROFILE_SECTIONS)[number][0];

/**
 * Figma "… details" frames (359:66109–66479): picking a section shows only its
 * group. Personal details is the default "All details" view (null).
 */
const SECTION_GROUPS: SectionId[][] = [
  ["family", "members", "address"],
  ["employment", "access"],
  ["notifications", "security"],
];

export const sectionGroup = (id: SectionId): SectionId[] | null =>
  id === "personal" ? null : SECTION_GROUPS.find((g) => g.includes(id)) || [id];

export const NOTIFICATION_PREFS = [
  ["emailAlert", "Email Alerts"],
  ["pushNotification", "Push Notifications"],
  ["payrollAlert", "Payroll Alerts"],
  ["attendanceAlert", "Attendance Alerts"],
  ["leaveRequest", "Leave Requests"],
] as const;

/** Fields an employee can ask HR to correct (labels match the backend). */
export const CORRECTION_FIELDS: Record<CorrectionSection, [string, string][]> = {
  identity: [
    ["aadhaarNumber", "Aadhaar Number"],
    ["nameAsPerAadhaar", "Name as on Aadhaar"],
    ["panNumber", "PAN Number"],
    ["nameAsPerPan", "Name as on PAN"],
    ["uan", "UAN"],
    ["pfNumber", "PF Number"],
    ["esicNumber", "ESIC Number"],
  ],
  bank: [
    ["bankName", "Bank Name"],
    ["accountHolderName", "Account Holder Name"],
    ["accountNumber", "Account Number"],
    ["ifscCode", "IFSC Code"],
  ],
};

export const SECTION_LABEL: Record<CorrectionSection, string> = {
  identity: "Identity & Compliance",
  bank: "Bank Details",
};

export const QUALIFICATION_LEVELS = [
  "10th",
  "12th",
  "Diploma",
  "Graduate",
  "Post Graduate",
  "Doctorate",
  "Other",
] as const;

export const emptyEducation = (): EducationEntry => ({
  level: "",
  degree: "",
  institute: "",
  location: "",
  yearOfPassing: "",
  score: "",
});

/** Same rules as the backend: blank rows dropped, kept rows fully filled. */
export const validateEducationScore = (score: unknown, index = 0): string => {
  const raw = String(score ?? "").trim();
  const n = index + 1;
  if (!raw) return `Education ${n}: fill in every field`;
  if (raw.length > 20) return `Education ${n}: percentage / CGPA is too long`;
  const cgpaMatch = raw.match(/^(\d+(?:\.\d{1,2})?)\s*(?:\/\s*10|cgpa)$/i);
  const pctMatch = raw.match(/^(\d+(?:\.\d{1,2})?)\s*%?$/);
  if (cgpaMatch) {
    const val = Number(cgpaMatch[1]);
    if (!Number.isFinite(val) || val < 0 || val > 10) return `Education ${n}: CGPA must be between 0 and 10`;
    return "";
  }
  if (pctMatch) {
    const val = Number(pctMatch[1]);
    if (!Number.isFinite(val) || val < 0 || val > 100) return `Education ${n}: percentage / CGPA must be between 0 and 100`;
    return "";
  }
  return `Education ${n}: percentage / CGPA must be a number between 0 and 100`;
};

export const validateEducationRows = (rows: EducationEntry[], now = new Date()): string => {
  const maxYear = now.getFullYear() + 6;
  const kept = rows.filter((r) => Object.values(r).some((v) => String(v ?? "").trim()));
  for (const [i, r] of kept.entries()) {
    if (Object.values(r).some((v) => !String(v ?? "").trim())) return `Education ${i + 1}: fill in every field`;
    const y = String(r.yearOfPassing).trim();
    if (!/^\d{4}$/.test(y) || Number(y) < 1950 || Number(y) > maxYear) {
      return `Education ${i + 1}: year of passing must be between 1950 and ${maxYear}`;
    }
    const scoreErr = validateEducationScore(r.score, i);
    if (scoreErr) return scoreErr;
  }
  return "";
};

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_TYPES = [".pdf", ".jpg", ".jpeg", ".png"];

export const documentError = (file: File | null): string => {
  if (!file) return "Upload a supporting document.";
  const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  if (!DOCUMENT_TYPES.includes(ext)) return "Upload a PDF, JPG or PNG file.";
  if (file.size > MAX_DOCUMENT_BYTES) return "The document must be 5 MB or smaller.";
  return "";
};

export const fileSummary = (file: File): string => {
  const kb = file.size / 1024;
  const size = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(kb))} KB`;
  return `${file.name} · ${file.name.split(".").pop()?.toUpperCase()} · ${size}`;
};

export const salaryMethod = (s: MyProfile["salary"]): string =>
  !s ? NOT_CONFIGURED : s.templateName ? "Structure template" : s.components.length ? "Selected components" : NOT_CONFIGURED;

/** Mirrors the backend rule for PATCH /profile/password. */
export const validatePasswordChange = (f: { currentPassword: string; newPassword: string; confirmPassword: string }): string => {
  if (!f.currentPassword || !f.newPassword || !f.confirmPassword) return "Fill in all three password fields.";
  if (f.newPassword !== f.newPassword.trim()) return "New password cannot start or end with spaces.";
  if (f.newPassword.length < 8) return "New password must be at least 8 characters.";
  if (!/[A-Za-z]/.test(f.newPassword) || !/\d/.test(f.newPassword)) return "New password must contain a letter and a number.";
  if (f.newPassword !== f.confirmPassword) return "Passwords do not match.";
  if (f.newPassword === f.currentPassword) return "New password must be different from the current one.";
  return "";
};

const PERSON_NAME_RE = /^[A-Za-z][\sA-Za-z.]*$/;

export const validatePersonName = (label: string, value: string, required = false): string => {
  const v = String(value ?? "").trim();
  if (!v) return required ? `${label} is required.` : "";
  if (v.length > 100) return `${label} must be at most 100 characters.`;
  if (!PERSON_NAME_RE.test(v)) return `${label} must contain letters and spaces only.`;
  return "";
};

export const validatePhone10 = (value: string): string => {
  const v = String(value ?? "").trim();
  if (!v) return "";
  return /^[0-9]{10}$/.test(v) ? "" : "Phone number must be exactly 10 digits.";
};

export const validateProfileDob = (value: string, now = new Date()): string => {
  const v = String(value ?? "").trim();
  if (!v) return "";
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return "Invalid date of birth.";
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  if (d > today) return "Date of birth cannot be in the future.";
  const minAge = new Date(today);
  minAge.setFullYear(minAge.getFullYear() - 18);
  if (d > minAge) return "Must be at least 18 years old.";
  const oldest = new Date(today);
  oldest.setFullYear(oldest.getFullYear() - 100);
  if (d < oldest) return "Date of birth cannot be more than 100 years ago.";
  return "";
};

/** Format 10-digit Indian phone as "+91 98212 12345" for display (PRF-FG-04). */
export const formatPhoneDisplay = (value: string | null | undefined): string => {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  return String(value || "").trim() || NOT_PROVIDED;
};

export const apiMessage = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

/** Status line shown for a correction request (employee and HR views). */
export const CORRECTION_STATUS: Record<"Pending" | "Approved" | "Rejected", { text: string; tone: string }> = {
  Pending: { text: "Pending · HR review required", tone: "text-[#9c5c08]" },
  Approved: { text: "Approved · Profile updated", tone: "text-[#12b76a]" },
  Rejected: { text: "Rejected by HR", tone: "text-[#d92d20]" },
};
