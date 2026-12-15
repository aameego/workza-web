import { api } from "../lib/apiClient";

export type WorkLocation = {
  _id: string;
  name: string;
  description?: string;
  landmark: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  allowOutsideGeofence: boolean;
  isActive: boolean;
  departmentCount?: number;
};

export type WorkLocationPayload = {
  name: string;
  description: string;
  landmark: string;
  latitude: number;
  longitude: number;
  geofenceRadiusMeters: number;
  allowOutsideGeofence: boolean;
};

export type Designation = {
  _id: string;
  name: string;
  description?: string;
  isActive: boolean;
  employeeCount?: number;
  department?: {
    _id: string;
    name?: string;
    shift?: { _id: string; shiftName?: string } | null;
    workLocation?: { _id: string; name?: string } | null;
  } | null;
};

export type DesignationPayload = { name: string; department: string; description: string };

export type OrgEntity = "work-locations" | "departments" | "designations";

export const getWorkLocations = () => api.get<WorkLocation[]>("/department/work-locations");
export const createWorkLocation = (payload: WorkLocationPayload) =>
  api.post<WorkLocation>("/department/work-locations", { json: payload });
export const updateWorkLocation = (id: string, payload: WorkLocationPayload) =>
  api.put<WorkLocation>(`/department/work-locations/${id}`, { json: payload });

export const getDesignations = () => api.get<Designation[]>("/department/designations");
export const createDesignation = (payload: DesignationPayload) =>
  api.post<Designation>("/department/designations", { json: payload });
export const updateDesignation = (id: string, payload: DesignationPayload) =>
  api.put<Designation>(`/department/designations/${id}`, { json: payload });

export const setStatus = (entity: OrgEntity, id: string, isActive: boolean) =>
  api.patch(`/department/${entity}/${id}/status`, { json: { isActive } });
