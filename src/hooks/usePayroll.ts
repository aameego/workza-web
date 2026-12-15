import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addAdjustment,
  approvePayroll,
  bulkAssignStructures,
  calculateAllPayroll,
  calculatePayroll,
  deletePayroll,
  emailPayslip,
  getMyPayslips,
  getPayroll,
  getPayrolls,
  releasePayroll,
  removeAdjustment,
  reopenPayroll,
  type PayrollFilters,
  type PayrollTab,
} from "../services/payrollService";

const KEY = "payroll" as const;

export function usePayrolls(period: { month: string; year: number }, tab: PayrollTab, filters: PayrollFilters, page: number) {
  return useQuery({
    queryKey: [KEY, "list", period, tab, filters, page],
    queryFn: () => getPayrolls(period, tab, filters, page),
    placeholderData: keepPreviousData,
  });
}

export const useMyPayslips = () => useQuery({ queryKey: [KEY, "mine"], queryFn: getMyPayslips });

export const usePayroll = (id: string) => useQuery({ queryKey: [KEY, "one", id], queryFn: () => getPayroll(id) });

/** Every payroll write refreshes lists, counts and the open breakdown. */
function usePayrollMutation<V, R>(fn: (vars: V) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => qc.invalidateQueries({ queryKey: [KEY] }) });
}

export const useCalculatePayroll = () => usePayrollMutation(calculatePayroll);
export const useCalculateAllPayroll = () => usePayrollMutation(calculateAllPayroll);
export const useApprovePayroll = () => usePayrollMutation(approvePayroll);
export const useDeletePayroll = () => usePayrollMutation(deletePayroll);
export const useReleasePayroll = () => usePayrollMutation(releasePayroll);
export const useReopenPayroll = () => usePayrollMutation(reopenPayroll);
export const useEmailPayslip = () => usePayrollMutation(emailPayslip);
export const useAddAdjustment = () => usePayrollMutation(addAdjustment);
export const useRemoveAdjustment = () => usePayrollMutation(removeAdjustment);
export const useBulkAssignStructures = () => usePayrollMutation(bulkAssignStructures);
