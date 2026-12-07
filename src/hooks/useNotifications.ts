import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getInbox, getUnreadCount, markAllNotificationsRead, markNotificationRead } from "../services/notificationService";

const KEY = "notifications" as const;

export function useInbox(category: string, month: string) {
  return useInfiniteQuery({
    queryKey: [KEY, "inbox", category, month],
    queryFn: ({ pageParam }) => getInbox({ page: pageParam, category, month }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length + 1 : undefined),
  });
}

/** Drives the top-bar bell dot; refreshes every minute. */
export function useUnreadCount() {
  return useQuery({ queryKey: [KEY, "unread"], queryFn: getUnreadCount, refetchInterval: 60_000 });
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id?: string) => (id ? markNotificationRead(id) : markAllNotificationsRead()),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [KEY] }),
  });
}
