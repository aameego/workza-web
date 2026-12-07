import { api } from "../lib/apiClient";

export type FamilyMember = { name: string; relation: string; dob: string; coverage: string };
export type EducationEntry = {
  level: string;
  degree: string;
  institute: string;
  location: string;
  yearOfPassing: number | string;
  score: string;
};

export type MyProfile = {
  name: string;
  email: string;
  phone: string;
  role: string;
  location: string;
  department: string;
  designation: string;
  reportingManager: { name?: string } | null;
  peopleManager: string;
  employeeId: string | null;
  employeeCode: string;
  employmentStatus: string | null;
  probationEndDate: string | null;
  dateOfJoining: string | null;
  dob: string | null;
  bloodGroup: string;
  emergencyContact: string;
  permanentAddress: string;
  photoDisplayUrl: string;
  family: {
    fatherHusbandName: string;
    relationWithMember: string;
    gender: string;
    nationality: string;
    maritalStatus: string;
    emergencyContactName: string;
  };
  familyMembers: FamilyMember[];
  education: EducationEntry[];
  /** Aadhaar / account numbers arrive masked. */
  identity: Record<string, string>;
  bank: Record<string, string>;
  employment: { client: string; relievingDate: string | null; payType: string; assignment: string; payrollCadence: string };
  appAccess: { role: string };
  security: { twoFactor: boolean };
  salary: {
    wageType: string;
    ctcAnnual: number;
    monthlyGross: number;
    dailyWage: number;
    templateName: string;
    components: string[];
  } | null;
};

export type ProfileUpdate = Partial<{
  name: string;
  email: string;
  phone: string;
  dob: string;
  bloodGroup: string;
  emergencyContact: string;
  permanentAddress: string;
  family: Partial<MyProfile["family"]>;
  familyMembers: FamilyMember[];
  education: EducationEntry[];
}>;

export type CorrectionSection = "identity" | "bank";

export type CorrectionRequest = {
  _id: string;
  code: string;
  section: CorrectionSection;
  sectionLabel: string;
  field: string;
  fieldLabel: string;
  currentValue: string;
  requestedValue: string;
  reason: string;
  documentName: string;
  documentUrl: string;
  status: "Pending" | "Approved" | "Rejected";
  reviewNote: string;
  reviewedAt: string | null;
  createdAt: string;
  /** Only on the HR review list. */
  employee?: { name: string; employeeCode: string };
};

export const getMyProfile = async () => (await api.get<{ data: MyProfile }>("/profile")).data;

export const updateMyProfile = async (body: ProfileUpdate) =>
  (await api.put<{ data: MyProfile }>("/profile", { json: body })).data;

export const uploadProfilePhoto = async (file: File) => {
  const body = new FormData();
  body.append("photo", file);
  return (await api.post<{ data: MyProfile }>("/profile/photo", { body })).data;
};

export const getMyCorrections = async () =>
  (await api.get<{ data: CorrectionRequest[] }>("/profile/corrections")).data;

export type CorrectionStatus = CorrectionRequest["status"];

/** HR / Admin queue (backend: Admin, HR or employees:manage). */
export const getCorrectionsForReview = async (status: CorrectionStatus) =>
  (await api.get<{ data: CorrectionRequest[] }>(`/profile/corrections/review?status=${status}`)).data;

export const decideCorrection = ({ id, decision, note }: { id: string; decision: "approve" | "reject"; note?: string }) =>
  api.patch(`/profile/corrections/${id}/${decision}`, { json: { note } });

export const createCorrection = (v: {
  section: CorrectionSection;
  field: string;
  requestedValue: string;
  reason: string;
  document: File;
}) => {
  const body = new FormData();
  body.append("section", v.section);
  body.append("field", v.field);
  body.append("requestedValue", v.requestedValue);
  body.append("reason", v.reason);
  body.append("document", v.document);
  return api.post("/profile/corrections", { body });
};

/** Backend field names on the per-user `Notification` preference doc. */
export type NotificationPrefKey = "emailAlert" | "pushNotification" | "payrollAlert" | "attendanceAlert" | "leaveRequest";
export type NotificationPrefs = Record<NotificationPrefKey, boolean>;

/** A missing doc or unset flag means "on" (the push sender treats it the same way). */
export const getNotificationPrefs = async (): Promise<NotificationPrefs> => {
  const d = (await api.get<{ data: Partial<NotificationPrefs> | null }>("/notification/update")).data || {};
  return {
    emailAlert: d.emailAlert !== false,
    pushNotification: d.pushNotification !== false,
    payrollAlert: d.payrollAlert !== false,
    attendanceAlert: d.attendanceAlert !== false,
    leaveRequest: d.leaveRequest !== false,
  };
};

export const updateNotificationPref = (change: Partial<NotificationPrefs>) =>
  api.post("/notification/update", { json: change });

export const changeMyPassword = (body: { currentPassword: string; newPassword: string; confirmPassword: string }) =>
  api.patch("/profile/password", { json: body });

export const requestTwoFactorCode = () => api.post<{ message: string }>("/profile/2fa/code");
export const enableTwoFactor = (otp: string) => api.post("/profile/2fa", { json: { otp } });
export const disableTwoFactor = (password: string) => api.delete("/profile/2fa", { json: { password } });
