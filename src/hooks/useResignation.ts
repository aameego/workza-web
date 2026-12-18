import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createResignation,
  getResignation,
  getResignationContext,
  getResignations,
  reviewResignation,
  saveExitStage,
  withdrawResignation,
  type ExitStage,
  type ResignationFilters,
  type ResignationScope,
} from "../services/resignationService";

const KEY = "resignation" as const;

export function useResignations(scope: ResignationScope, filters: ResignationFilters, page: number) {
  return useQuery({
    queryKey: [KEY, "list", scope, filters, page],
    queryFn: () => getResignations(scope, filters, page),
    placeholderData: keepPreviousData,
  });
}

export function useResignation(id: string | null) {
  return useQuery({ queryKey: [KEY, "record", id], queryFn: () => getResignation(id!), enabled: Boolean(id) });
}

/** Manager, notice-period LWD and any open request for the form's employee. */
export function useResignationContext(employeeId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: [KEY, "context", employeeId ?? "self"],
    queryFn: () => getResignationContext(employeeId),
    enabled,
    retry: false,
  });
}

/** Every write refreshes lists, contexts and open detail views. */
function useResignationMutation<V, R>(fn: (v: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }) });
}

export const useCreateResignation = () => useResignationMutation(createResignation);
export const useWithdrawResignation = () => useResignationMutation(withdrawResignation);
export const useReviewResignation = () =>
  useResignationMutation((v: { id: string; action: "approve" | "reject" | "request-corrections"; reason: string }) =>
    reviewResignation(v.id, v.action, v.reason),
  );
export const useSaveExitStage = () =>
  useResignationMutation((v: { id: string; stage: ExitStage; body: Record<string, unknown>; images?: File[] }) =>
    saveExitStage(v.id, v.stage, v.body, v.images),
  );
