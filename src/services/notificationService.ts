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

export const getInbox = async (q: { page: number; category: string; month: string }) => {
  const params = new URLSearchParams({ page: String(q.page), limit: "20" });
  if (q.category !== "all") params.set("category", q.category);
  if (q.month) params.set("month", q.month);
  return (await api.get<{ data: InboxPage }>(`/notification/inbox?${params}`)).data;
};

export const getUnreadCount = async () =>
  (await api.get<{ data: { unreadCount: number } }>("/notification/unread-count")).data.unreadCount;

export const markNotificationRead = (id: string) => api.patch(`/notification/inbox/${id}/read`);
export const markAllNotificationsRead = () => api.post("/notification/inbox/read-all");
