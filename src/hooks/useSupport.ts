import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  assignTicket,
  getHrContacts,
  getTicket,
  getTickets,
  raiseTicket,
  reopenTicket,
  replyToTicket,
  resolveTicket,
  type RaiseTicketInput,
} from "../services/supportService";

export const SUPPORT_KEY = "support" as const;

export const useTickets = () => useQuery({ queryKey: [SUPPORT_KEY, "list"], queryFn: getTickets });
export const useTicket = (id: string) =>
  useQuery({ queryKey: [SUPPORT_KEY, "ticket", id], queryFn: () => getTicket(id), enabled: Boolean(id) });
export const useHrContacts = (enabled = true) =>
  useQuery({ queryKey: [SUPPORT_KEY, "hr"], queryFn: getHrContacts, enabled, staleTime: 5 * 60_000 });

const useSupportMutation = <V, R = unknown>(fn: (vars: V) => Promise<R>) => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: [SUPPORT_KEY] }) });
};

export const useRaiseTicket = () => useSupportMutation((input: RaiseTicketInput) => raiseTicket(input));
export const useReply = () => useSupportMutation(({ id, message }: { id: string; message: string }) => replyToTicket(id, message));
export const useAssignTicket = () =>
  useSupportMutation(({ id, hrUserId, mode, note }: { id: string; hrUserId: string; mode: "assign" | "redirect"; note?: string }) =>
    assignTicket(id, hrUserId, mode, note),
  );
export const useResolveTicket = () => useSupportMutation(({ id, note }: { id: string; note: string }) => resolveTicket(id, note));
export const useReopenTicket = () => useSupportMutation((id: string) => reopenTicket(id));
