import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveLoanRequest,
  cancelLoanRequest,
  createLoanRequest,
  getLoanConfig,
  getLoanRequest,
  getLoanRequests,
  getLoanStatistics,
  recordLoanPayment,
  rejectLoanRequest,
  skipLoanMonth,
  type LoanFilters,
  type LoanScope,
} from "../services/advanceLoanService";

const KEY = "advance-loan" as const;

export function useLoanRequests(scope: LoanScope, filters: LoanFilters, page: number) {
  return useQuery({
    queryKey: [KEY, "requests", scope, filters, page],
    queryFn: () => getLoanRequests(scope, filters, page),
    placeholderData: keepPreviousData,
  });
}

/**
 * Own totals for the "My" cards. ponytail: there is no self-statistics endpoint,
 * so it sums the newest 500 own requests client-side.
 */
export function useMyLoanRequestsAll(enabled: boolean) {
  return useQuery({
    queryKey: [KEY, "requests", "mine", "all"],
    queryFn: async () => (await getLoanRequests("mine", {}, 1, 500)).requests,
    enabled,
  });
}

export function useLoanStatistics(enabled: boolean) {
  return useQuery({ queryKey: [KEY, "statistics"], queryFn: getLoanStatistics, enabled });
}

export function useLoanRequest(id: string | null) {
  return useQuery({ queryKey: [KEY, "request", id], queryFn: () => getLoanRequest(id!), enabled: Boolean(id) });
}

export function useLoanConfig(enabled: boolean) {
  return useQuery({ queryKey: [KEY, "config"], queryFn: getLoanConfig, enabled });
}

/** Every write refreshes lists, cards and any open detail view. */
function useLoanMutation<V>(fn: (v: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }) });
}

export const useCreateLoanRequest = () => useLoanMutation(createLoanRequest);
export const useCancelLoanRequest = () => useLoanMutation(cancelLoanRequest);
export const useApproveLoanRequest = () =>
  useLoanMutation((v: { id: string; comments?: string; disbursedDate: string }) =>
    approveLoanRequest(v.id, { comments: v.comments, disbursedDate: v.disbursedDate }),
  );
export const useRejectLoanRequest = () =>
  useLoanMutation((v: { id: string; reason: string }) => rejectLoanRequest(v.id, v.reason));
export const useSkipLoanMonth = () =>
  useLoanMutation((v: { id: string; reason: string }) => skipLoanMonth(v.id, v.reason));
export const useRecordLoanPayment = () =>
  useLoanMutation((v: { id: string } & Parameters<typeof recordLoanPayment>[1]) => {
    const { id, ...body } = v;
    return recordLoanPayment(id, body);
  });
