import { useEffect, useRef } from "react";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getInbox, getUnreadCount, markAllNotificationsRead, markNotificationRead } from "../services/notificationService";

const KEY = "notifications" as const;

export function useInbox(category: string, month: string, unreadOnly = false, limit = 20) {
  return useInfiniteQuery({
    queryKey: [KEY, "inbox", category, month, unreadOnly, limit],
    queryFn: ({ pageParam }) => getInbox({ page: pageParam, category, month, unreadOnly, limit }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (last.hasMore ? pages.length + 1 : undefined),
    refetchInterval: 20_000,
    refetchOnWindowFocus: true,
  });
}

/** Drives the top-bar bell dot and refreshes the inbox when new alerts arrive. */
export function useUnreadCount(enabled = true) {
  const qc = useQueryClient();
  const prev = useRef<number | undefined>(undefined);
  const query = useQuery({
    queryKey: [KEY, "unread"],
    queryFn: getUnreadCount,
    enabled,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });

  useEffect(() => {
    if (typeof query.data !== "number") return;
    if (prev.current !== undefined && query.data !== prev.current) {
      void qc.invalidateQueries({ queryKey: [KEY, "inbox"] });
    }
    prev.current = query.data;
  }, [query.data, qc]);

  return query;
}

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id?: string) => (id ? markNotificationRead(id) : markAllNotificationsRead()),
    onSuccess: () => void qc.invalidateQueries({ queryKey: [KEY] }),
  });
}
