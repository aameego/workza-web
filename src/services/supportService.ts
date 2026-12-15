import { api } from "../lib/apiClient";

export const TICKET_CATEGORIES = ["General", "Payroll", "Leave", "Attendance", "Documents", "Policy", "Grievance", "Other"] as const;
export const TICKET_PRIORITIES = ["Low", "Medium", "High"] as const;

export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export type TicketDisplayStatus = "Needs Reply" | "Replied" | "Unassigned" | "Closed";

export type TicketPerson = { _id: string; name: string; code: string; designation?: string };

export type TicketPermissions = {
  canReply: boolean;
  canAssign: boolean;
  canRedirect: boolean;
  canResolve: boolean;
  canReopen: boolean;
};

export type TicketRow = TicketPermissions & {
  _id: string;
  ticketCode: string;
  subject: string;
  category: string;
  priority: TicketPriority;
  status: "Open" | "Closed";
  displayStatus: TicketDisplayStatus;
  description: string;
  requester: TicketPerson | null;
  owner: TicketPerson | null;
  createdAt: string;
  lastActivityAt: string;
  messageCount: number;
  hasUnread: boolean;
};

export type TicketActivity = {
  type: "created" | "assigned" | "redirected" | "resolved" | "reopened";
  at: string;
  byName?: string;
  toName?: string;
  note?: string;
};

export type TicketMessage = {
  _id: string;
  senderUserId: string;
  senderRole: string;
  senderName: string;
  senderSide: "requester" | "support";
  message: string;
  createdAt: string;
};

export type TicketDetail = Omit<TicketRow, "description" | "messageCount" | "hasUnread"> & {
  closedAt?: string | null;
  closeNote?: string;
  activity: TicketActivity[];
  /** Which side of the conversation the viewer writes on. */
  viewerSide: "requester" | "support";
};

export type HrContact = {
  _id: string;
  name: string;
  email?: string;
  role: string;
  employeeCode?: string;
  designation?: string;
};

export type RaiseTicketInput = {
  hrUserId: string;
  subject: string;
  category: string;
  priority: string;
  message: string;
  /** HR/Admin raising for an employee or consultant. */
  employeeId?: string;
};

type Envelope<T> = { success: boolean; data: T; message?: string };

export const getTickets = async () => (await api.get<Envelope<TicketRow[]>>("/helpdesk/tickets")).data;
export const getTicket = async (id: string) =>
  (await api.get<Envelope<{ ticket: TicketDetail; messages: TicketMessage[] }>>(`/helpdesk/tickets/${id}`)).data;
export const getHrContacts = async () => (await api.get<Envelope<HrContact[]>>("/helpdesk/hr-contacts")).data;

export const raiseTicket = async (input: RaiseTicketInput) =>
  (await api.post<Envelope<{ _id: string; ticketCode: string }>>("/helpdesk/tickets", { json: input })).data;
export const replyToTicket = (id: string, message: string) => api.post(`/helpdesk/tickets/${id}/messages`, { json: { message } });
export const assignTicket = (id: string, hrUserId: string, mode: "assign" | "redirect", note = "") =>
  api.patch(`/helpdesk/tickets/${id}/${mode}`, { json: { hrUserId, note } });
export const resolveTicket = (id: string, note: string) => api.patch(`/helpdesk/tickets/${id}/close`, { json: { note } });
export const reopenTicket = (id: string) => api.patch(`/helpdesk/tickets/${id}/reopen`, { json: {} });
