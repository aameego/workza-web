import { api } from "../lib/apiClient";

export const ASSET_CATEGORIES = ["Hardware", "Software", "Vehicle", "Furniture", "Other"] as const;
export const RETURN_CONDITIONS = [
  ["Good", "Good"],
  ["Damaged", "Damaged"],
  ["Non-functional", "Non Functional"],
  ["Missing parts", "Missing Parts"],
] as const;

/** Stored statuses; "Retired" is shown as Obsolete. */
export type AssetStatus = "Available" | "Assigned" | "Maintenance" | "Retired" | "Returned";
export type AcquisitionType = "Purchased" | "Rented";

export type AssetHistoryLine = {
  _id: string;
  action: "added" | "assigned" | "returned" | "obsolete";
  status: AssetStatus;
  at: string;
  byName?: string;
  byRole?: string;
  employeeName?: string;
  employeeCode?: string;
  condition?: string;
  reason?: string;
};

export type Asset = {
  _id: string;
  assetCode: string;
  assetName: string;
  assetType: string;
  acquisitionType?: AcquisitionType;
  serialNumber?: string;
  description?: string;
  status: AssetStatus;
  assignedTo?: string | null;
  assignedAt?: string | null;
  assignmentNotes?: string;
  assignedEmployee?: { _id: string; name: string; employeeCode: string; designation?: string } | null;
  assignedBy?: { name: string; employeeCode: string } | null;
  workLocation?: { _id: string; name: string; isActive?: boolean } | null;
  purchaseDate?: string | null;
  purchasePrice?: number;
  rentalPrice?: number;
  rentalCycleMonths?: number | null;
  warrantyExpiry?: string | null;
  contractFile?: { name: string } | null;
  history?: AssetHistoryLine[];
  createdAt?: string;
};

/** What an employee sees of their own assets. */
export type MyAsset = Pick<Asset, "_id" | "assetCode" | "assetName" | "assetType" | "status" | "assignedAt" | "assignedBy">;

export type AssetInput = {
  assetCode: string;
  assetName: string;
  assetType: string;
  acquisitionType: AcquisitionType;
  purchasePrice: string;
  rentalPrice: string;
  rentalCycleMonths: string;
  purchaseDate: string;
  warrantyExpiry: string;
  workLocation: string;
  serialNumber: string;
  description: string;
  /** Create only: assign straight away. */
  employeeId?: string;
  contractFile?: File | null;
};

type Envelope<T> = { success?: boolean; message?: string; data: T };

const formOf = (input: Record<string, string | File | null | undefined>) => {
  const fd = new FormData();
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined || value === null) continue;
    fd.append(key, value);
  }
  return fd;
};

export const getAssets = async () => (await api.get<Envelope<Asset[]>>("/assets")).data;
export const getMyAssets = async () => (await api.get<Envelope<MyAsset[]>>("/assets/my")).data;

export const createAsset = async (input: AssetInput) =>
  (await api.post<Envelope<Asset>>("/assets", { body: formOf(input) })).data;

export const updateAsset = async (id: string, input: AssetInput) => {
  const rest: Record<string, string | File | null | undefined> = { ...input };
  delete rest.employeeId;
  return (await api.put<Envelope<Asset>>(`/assets/${id}`, { body: formOf(rest) })).data;
};

export const assignAsset = async (id: string, employeeId: string, assignmentNotes: string) =>
  (await api.post<Envelope<Asset>>(`/assets/${id}/assign`, { json: { employeeId, assignmentNotes } })).data;

export const returnAsset = async (id: string, conditionOnReturn: string, reasonForReturn: string, images: File[]) => {
  const fd = formOf({ conditionOnReturn, reasonForReturn });
  images.forEach((file) => fd.append("images", file));
  return (await api.post<Envelope<Asset>>(`/assets/${id}/return`, { body: fd })).data;
};

export const markAssetObsolete = async (id: string) =>
  (await api.post<Envelope<Asset>>(`/assets/${id}/obsolete`)).data;

/** The contract needs the auth header, so fetch it and open it as a blob URL. */
export const openAssetContract = async (id: string) => {
  // Open the tab synchronously so the popup blocker treats it as a click.
  const tab = window.open("", "_blank");
  try {
    const { blob } = await api.getBlob(`/assets/${id}/contract`);
    const url = URL.createObjectURL(blob);
    if (tab) tab.location.href = url;
    else window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (err) {
    tab?.close();
    throw err;
  }
};
