import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveExpense,
  bulkUploadExpenses,
  cancelExpense,
  createExpense,
  deleteExpense,
  getExpenseDashboard,
  getExpenses,
  reimburseExpense,
  rejectExpense,
  submitExpense,
  type ExpenseFilters,
  type ExpenseView,
} from "../services/expenseService";

const KEY = "expenses" as const;

export function useExpenses(view: ExpenseView, filters: ExpenseFilters, page: number) {
  return useQuery({
    queryKey: [KEY, "list", view, filters, page],
    queryFn: () => getExpenses(view, filters, page),
    placeholderData: keepPreviousData,
  });
}

export function useExpenseDashboard() {
  return useQuery({ queryKey: [KEY, "dashboard"], queryFn: getExpenseDashboard });
}

/** Every expense mutation refreshes the lists and the dashboard cards. */
function useExpenseMutation<V, R>(fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }),
  });
}

export const useCreateExpense = () => useExpenseMutation(createExpense);
export const useApproveExpense = () =>
  useExpenseMutation(({ id, comment }: { id: string; comment: string }) => approveExpense(id, comment));
export const useRejectExpense = () =>
  useExpenseMutation(({ id, comment }: { id: string; comment: string }) => rejectExpense(id, comment));
export const useReimburseExpense = () => useExpenseMutation(reimburseExpense);
export const useSubmitExpense = () => useExpenseMutation(submitExpense);
export const useCancelExpense = () => useExpenseMutation(cancelExpense);
export const useDeleteExpense = () => useExpenseMutation(deleteExpense);
export const useBulkUploadExpenses = () => useExpenseMutation(bulkUploadExpenses);
