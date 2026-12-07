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
export const validateEducationRows = (rows: EducationEntry[], now = new Date()): string => {
  const maxYear = now.getFullYear() + 6;
  const kept = rows.filter((r) => Object.values(r).some((v) => String(v ?? "").trim()));
  for (const [i, r] of kept.entries()) {
    if (Object.values(r).some((v) => !String(v ?? "").trim())) return `Education ${i + 1}: fill in every field`;
    const y = String(r.yearOfPassing).trim();
    if (!/^\d{4}$/.test(y) || Number(y) < 1950 || Number(y) > maxYear) {
      return `Education ${i + 1}: year of passing must be between 1950 and ${maxYear}`;
    }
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
  if (f.newPassword.length < 8) return "New password must be at least 8 characters.";
  if (!/[A-Za-z]/.test(f.newPassword) || !/\d/.test(f.newPassword)) return "New password must contain a letter and a number.";
  if (f.newPassword !== f.confirmPassword) return "Passwords do not match.";
  if (f.newPassword === f.currentPassword) return "New password must be different from the current one.";
  return "";
};

export const apiMessage = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

/** Status line shown for a correction request (employee and HR views). */
export const CORRECTION_STATUS: Record<"Pending" | "Approved" | "Rejected", { text: string; tone: string }> = {
  Pending: { text: "Pending · HR review required", tone: "text-[#9c5c08]" },
  Approved: { text: "Approved · Profile updated", tone: "text-[#12b76a]" },
  Rejected: { text: "Rejected by HR", tone: "text-[#d92d20]" },
};
