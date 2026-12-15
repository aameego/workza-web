import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createDesignation,
  createWorkLocation,
  getDesignations,
  getWorkLocations,
  setStatus,
  updateDesignation,
  updateWorkLocation,
  type DesignationPayload,
  type OrgEntity,
  type WorkLocationPayload,
} from "../services/orgStructureService";
import { DEPARTMENTS_KEY } from "./useDepartments";
import { DEPARTMENT_NAMES_QUERY_KEY } from "./useDepartmentNames";

export const WORK_LOCATIONS_KEY = "work-locations" as const;
export const DESIGNATIONS_KEY = "designations" as const;

const useInvalidateOrg = () => {
  const qc = useQueryClient();
  return () => {
    for (const key of [WORK_LOCATIONS_KEY, DESIGNATIONS_KEY, DEPARTMENTS_KEY, DEPARTMENT_NAMES_QUERY_KEY]) {
      void qc.invalidateQueries({ queryKey: [key] });
    }
  };
};

export const useWorkLocations = (enabled = true) =>
  useQuery({ queryKey: [WORK_LOCATIONS_KEY], queryFn: getWorkLocations, enabled });

export const useDesignations = (enabled = true) =>
  useQuery({ queryKey: [DESIGNATIONS_KEY], queryFn: getDesignations, enabled });

export function useSaveWorkLocation() {
  const invalidate = useInvalidateOrg();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: string; payload: WorkLocationPayload }) =>
      id ? updateWorkLocation(id, payload) : createWorkLocation(payload),
    onSuccess: invalidate,
  });
}

export function useSaveDesignation() {
  const invalidate = useInvalidateOrg();
  return useMutation({
    mutationFn: ({ id, payload }: { id?: string; payload: DesignationPayload }) =>
      id ? updateDesignation(id, payload) : createDesignation(payload),
    onSuccess: invalidate,
  });
}

export function useSetOrgStatus() {
  const invalidate = useInvalidateOrg();
  return useMutation({
    mutationFn: ({ entity, id, isActive }: { entity: OrgEntity; id: string; isActive: boolean }) =>
      setStatus(entity, id, isActive),
    onSuccess: invalidate,
  });
}
