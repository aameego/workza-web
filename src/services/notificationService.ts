import { api } from "../lib/apiClient";

export type NotificationCategory = "employee" | "attendance" | "leave" | "payroll" | "expenses" | "requests" | "documents" | "others";

export type InboxItem = {
  _id: string;
  type: string;
  category: NotificationCategory;
  title: string;
  body: string;
  /** Vendor-relative app path, e.g. "/leave". */
  path: string;
  readAt: string | null;
  createdAt: string;
};

export type InboxPage = { items: InboxItem[]; unreadCount: number; hasMore: boolean };

export const getInbox = async (q: { page: number; category: string; month: string; unreadOnly?: boolean; limit?: number }) => {
  const params = new URLSearchParams({ page: String(q.page), limit: String(q.limit || 20) });
  if (q.category && q.category !== "all") params.set("category", q.category);
  if (q.month && q.month !== "all") params.set("month", q.month);
  if (q.unreadOnly) params.set("unreadOnly", "true");
  return (await api.get<{ data: InboxPage }>(`/notification/inbox?${params}`)).data;
};

export const getUnreadCount = async () =>
  (await api.get<{ data: { unreadCount: number } }>("/notification/unread-count")).data.unreadCount;

export const markNotificationRead = (id: string) => api.patch(`/notification/inbox/${id}/read`);
export const markAllNotificationsRead = () => api.post("/notification/inbox/read-all");

const CATEGORY_ACTIONS: Record<NotificationCategory, string> = {
  leave: "View Leave",
  attendance: "View Attendance",
  payroll: "View Payroll",
  expenses: "View Expenses",
  employee: "View Details",
  requests: "View Request",
  documents: "View Document",
  others: "View",
};

export const notificationActionLabel = (n: Pick<InboxItem, "type" | "category" | "path">): string => {
  if (!n.path) return "Mark as read";
  if (n.type?.startsWith("regularization") || n.path.includes("/regularization")) {
    return "View Regularization";
  }
  return CATEGORY_ACTIONS[n.category] || CATEGORY_ACTIONS.others;
};
