import { api } from "../lib/apiClient";

export type ResignationStatus = "Pending" | "Verified" | "Approved" | "Released" | "Rejected" | "Withdrawn";

export type ResignationPerson = { _id: string; name?: string; email?: string; employeeCode?: string; designation?: string };

type Done = { completedAt?: string | null; completedBy?: string };

export type ExitCycle = {
  hrConfirmation?: Done & { noticePeriodDays?: number; approvedLastWorkingDay?: string; policyNotes?: string; validated?: boolean };
  exitInitiation?: Done & {
    dueDate?: string;
    owners?: Partial<Record<"knowledgeTransfer" | "assets" | "exitInterview" | "settlement", string>>;
    notifyOwners?: boolean;
  };
  knowledgeTransfer?: Done & { recipient?: string; completionDate?: string; notes?: string; managerVerified?: boolean };
  assets?: Done & {
    verifiedBy?: string;
    completionDate?: string;
    notes?: string;
    devicesReturned?: boolean;
    propertyReturned?: boolean;
    accessRevoked?: boolean;
    images?: string[];
  };
  exitInterview?: Done & {
    date?: string;
    interviewer?: string;
    responses?: string;
    notes?: string;
    questionnaireReceived?: boolean;
    issueExperienceLetter?: boolean;
    issueRelievingLetter?: boolean;
    rolesAndResponsibilities?: string;
    conductEvaluation?: string;
  };
  settlement?: Done & {
    totalDues?: number;
    deductions?: number;
    recoveries?: number;
    finalAmount?: number;
    settlementDate?: string;
    financeVerified?: boolean;
    notes?: string;
  };
};

export type ExitStage = keyof ExitCycle;

export type Resignation = {
  _id: string;
  employeeId?: ResignationPerson | string | null;
  reportingManager?: ResignationPerson | string | null;
  status: ResignationStatus;
  submissionDate?: string;
  createdAt?: string;
  reasonForLeaving?: string;
  lastWorkingDay?: string;
  requestedLastWorkingDay?: string;
  policyNoticePeriodDays?: number;
  noticePeriodDays?: number;
  managerRemark?: string;
  correctionNote?: string;
  correctionRequestedBy?: string;
  rejectionReason?: string;
  resignationLetterUrl?: string | null;
  experienceLetter?: string;
  relievingLetter?: string;
  fnfDocumentUrl?: string | null;
  isExperienceLetterIssued?: boolean;
  isRelievingLetterIssued?: boolean;
  finalSettlementDate?: string;
  fnfAmount?: number;
  lettersSentAt?: string | null;
  fnfSentAt?: string | null;
  lastAction?: { by?: string; at?: string };
  exitCycle?: ExitCycle;
};

/** mine: own requests · team: reportees (manager) · hr: HR sign-off (manager-approved onwards). */
export type ResignationScope = "mine" | "team" | "hr";

export type ResignationFilters = { type?: string; status?: string; month?: string; search?: string };

export type ResignationPage = { rows: Resignation[]; total: number; pages: number };

export const getResignations = async (
  scope: ResignationScope,
  filters: ResignationFilters,
  page: number,
  limit = 10,
): Promise<ResignationPage> => {
  const res = await api.get<{ data?: Resignation[]; pagination?: { total?: number; pages?: number } }>(
    "/resignation/getResignation",
    { params: { scope, ...filters, page, limit } },
  );
  return { rows: res.data || [], total: res.pagination?.total ?? 0, pages: Math.max(res.pagination?.pages ?? 1, 1) };
};

export const getResignation = async (id: string): Promise<Resignation | null> =>
  (await api.get<{ data?: Resignation }>(`/resignation/record/${id}`)).data ?? null;

export type ResignationContext = {
  employee?: ResignationPerson;
  manager?: ResignationPerson | null;
  noticePeriodDays: number;
  noticeLastWorkingDay: string;
  activeRequest?: { _id: string; status: ResignationStatus } | null;
};

export const getResignationContext = (employeeId?: string) =>
  api.get<ResignationContext>("/resignation/context", { params: { employeeId } });

export type CreateResignationBody = {
  lastWorkingDay: string;
  reasonForLeaving: string;
  /** HR filing on someone's behalf. */
  employeeId?: string;
  letter?: File | null;
};

export const createResignation = async ({ letter, ...fields }: CreateResignationBody) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v) form.append(k, v);
  if (letter) form.append("resignationLetter", letter);
  return api.post<{ data?: Resignation }>("/resignation/createResignation", { body: form });
};

export const withdrawResignation = (id: string) => api.patch(`/resignation/withdraw/${id}`);

export const reviewResignation = (id: string, action: "approve" | "reject" | "request-corrections", reason: string) =>
  api.patch(`/resignation/review/${id}`, { json: { action, reason } });

export const saveExitStage = (id: string, stage: ExitStage, body: Record<string, unknown>, images?: File[]) => {
  if (stage !== "assets") return api.patch<{ data?: Resignation }>(`/resignation/exit-cycle/${id}/${stage}`, { json: body });
  const form = new FormData();
  for (const [k, v] of Object.entries(body)) {
    if (Array.isArray(v)) v.forEach((x) => form.append(k, String(x)));
    else if (v !== undefined && v !== null) form.append(k, String(v));
  }
  (images || []).forEach((f) => form.append("images", f));
  return api.patch<{ data?: Resignation }>(`/resignation/exit-cycle/${id}/assets`, { body: form });
};

export type ResignationFileType = "resignationLetterUrl" | "experienceLetter" | "relievingLetter" | "fnfDocumentUrl" | "assetImage";

export const fetchResignationFile = async (id: string, type: ResignationFileType, index?: number) =>
  (await api.getBlob(`/resignation/record/${id}/file`, { params: { type, index } })).blob;

/** Files need the auth header, so fetch and open as a blob URL (tab opened first for the popup blocker). */
export const openResignationFile = async (id: string, type: ResignationFileType, index?: number) => {
  const tab = window.open("", "_blank");
  try {
    const url = URL.createObjectURL(await fetchResignationFile(id, type, index));
    if (tab) tab.location.href = url;
    else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    tab?.close();
    throw err;
  }
};
