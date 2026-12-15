import type { SessionUser } from "../../layouts/sessionUser";
import type { LeaveMetricCard } from "../leave/leaveViewModel";
import type { Asset, AssetHistoryLine, AssetInput, AssetStatus, MyAsset } from "../../services/assetService";

export type AssetTab = "all" | "available" | "assigned" | "maintenance" | "obsolete";

/** Admin/HR, or a custom role holding assets:manage, manage assets; everyone else sees their own. */
export const canManageAssets = (user: (SessionUser & { permissions?: string[] }) | null) =>
  user?.role === "Admin" || user?.role === "HR" || Boolean(user?.permissions?.includes("assets:manage"));

/** "Returned" is a first-version status that now means back in stock. */
export const tabOf = (status: AssetStatus): Exclude<AssetTab, "all"> =>
  status === "Assigned" ? "assigned" : status === "Maintenance" ? "maintenance" : status === "Retired" ? "obsolete" : "available";

export const STATUS_LABEL: Record<Exclude<AssetTab, "all">, string> = {
  available: "Available",
  assigned: "Assigned",
  maintenance: "Under Maintenance",
  obsolete: "Obsolete",
};

export const STATUS_BADGE: Record<Exclude<AssetTab, "all">, string> = {
  available: "bg-[#ecfdf3] text-[#12b76a]",
  assigned: "bg-[#eef4ff] text-[#1f5da3]",
  maintenance: "bg-[#fffaeb] text-[#f79009]",
  obsolete: "bg-[#fef3f2] text-[#d92d20]",
};

export const statusLabel = (status: AssetStatus) => STATUS_LABEL[tabOf(status)];

/** "2026-12-09T…" → "09/12/2026"; "-" when missing. */
export const formatDay = (value?: string | null) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" });
};

export const formatDateTime = (value?: string | null) => {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

/** Calendar day in India, for matching the date filter ("YYYY-MM-DD"). */
const dayKey = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }) : "";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** Purchase price, or the rent per cycle ("₹152/ month", "₹900/ 3 months"). */
export const priceLabel = (a: Pick<Asset, "acquisitionType" | "purchasePrice" | "rentalPrice" | "rentalCycleMonths">) => {
  if (a.acquisitionType === "Rented") {
    const months = a.rentalCycleMonths || 1;
    return `${rupees(a.rentalPrice || 0)}/ ${months === 1 ? "month" : `${months} months`}`;
  }
  return rupees(a.purchasePrice || 0);
};

export const assetMetrics = (assets: Asset[]): LeaveMetricCard[] => {
  const count = (tab: AssetTab) => assets.filter((a) => tabOf(a.status) === tab).length;
  const holders = new Set(assets.filter((a) => a.assignedEmployee).map((a) => a.assignedEmployee!._id)).size;
  return [
    { key: "total", label: "Total Assets", value: assets.length, hint: "All assets", hintTone: "green" },
    { key: "available", label: "Available Assets", value: count("available"), hint: "Yet to be Assigned", hintTone: "purple" },
    {
      key: "assigned",
      label: "Assigned Assets",
      value: count("assigned"),
      hint: `To ${holders} employee${holders === 1 ? "" : "s"}`,
      hintTone: "blue",
    },
    { key: "maintenance", label: "Under Maintenance", value: count("maintenance"), hint: "Temporarily unavailable", hintTone: "amber" },
    { key: "obsolete", label: "Obsolete Assets", value: count("obsolete"), hint: "Removed Assets", hintTone: "red" },
  ];
};

export type AssetFilters = { search: string; category: string; type: string; date: string; tab: AssetTab };

const matchesSearch = (a: { assetName: string; assetCode: string }, q: string, extra: string[] = []) => {
  const needle = q.trim().toLowerCase();
  return !needle || [a.assetName, a.assetCode, ...extra].some((v) => (v || "").toLowerCase().includes(needle));
};

/** Admin list. The date matches the purchase or the assigned day. Tabs are applied last so counts can use the rest. */
export const filterAssets = (assets: Asset[], f: Omit<AssetFilters, "tab">) =>
  assets.filter(
    (a) =>
      matchesSearch(a, f.search, [a.serialNumber || "", a.assignedEmployee?.name || "", a.assignedEmployee?.employeeCode || ""]) &&
      (!f.category || a.assetType === f.category) &&
      (!f.type || (a.acquisitionType || "Purchased") === f.type) &&
      (!f.date || dayKey(a.purchaseDate) === f.date || dayKey(a.assignedAt) === f.date),
  );

export const filterMyAssets = (assets: MyAsset[], search: string, date: string) =>
  assets.filter((a) => matchesSearch(a, search) && (!date || dayKey(a.assignedAt) === date));

/* ---------------- History ---------------- */

export const historyTitle = (line: AssetHistoryLine) => {
  if (line.action === "added") return "Asset Added!";
  if (line.action === "obsolete") return "Moved to Obsolete";
  if (line.action === "returned") return "Asset taken Back!";
  const who = line.employeeName || "employee";
  return `Asset assigned to ${who}${line.employeeCode ? ` (${line.employeeCode})` : ""}`;
};

export const newestFirst = (lines: AssetHistoryLine[] = []) =>
  [...lines].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

/* ---------------- Form ---------------- */

export type AssetFormErrors = Partial<Record<keyof AssetInput, string>>;

const isoDay = (value?: string | null) => (value ? dayKey(value) : "");

export const assetForm = (a?: Asset | null): AssetInput => ({
  assetCode: a?.assetCode ?? "",
  assetName: a?.assetName ?? "",
  assetType: a?.assetType ?? "",
  acquisitionType: a?.acquisitionType ?? "Purchased",
  purchasePrice: a && a.acquisitionType !== "Rented" ? String(a.purchasePrice ?? "") : "",
  rentalPrice: a?.acquisitionType === "Rented" ? String(a.rentalPrice ?? "") : "",
  rentalCycleMonths: a?.rentalCycleMonths ? String(a.rentalCycleMonths) : "",
  purchaseDate: isoDay(a?.purchaseDate),
  warrantyExpiry: isoDay(a?.warrantyExpiry),
  workLocation: a?.workLocation?._id ?? "",
  serialNumber: a?.serialNumber ?? "",
  description: a?.description ?? "",
  employeeId: "",
  contractFile: null,
});

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });

export const CONTRACT_TYPES = [".pdf", ".jpg", ".jpeg", ".png", ".docx", ".xlsx", ".xls"];
export const IMAGE_TYPES = [".jpg", ".jpeg", ".png", ".pdf"];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** "" when the file is fine, else why it is refused. */
export const fileError = (file: File, allowed: string[]) => {
  const ext = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  if (!allowed.includes(ext)) return `${file.name}: use ${allowed.map((e) => e.slice(1).toUpperCase()).join(", ")}.`;
  if (file.size > MAX_FILE_BYTES) return `${file.name} is larger than 10 MB.`;
  if (!file.size) return `${file.name} is empty.`;
  return "";
};

/** Same rules as the API, so most mistakes show next to the field. */
export function validateAssetForm(f: AssetInput): AssetFormErrors {
  const e: AssetFormErrors = {};
  if (!f.assetCode.trim()) e.assetCode = "Asset code is required.";
  else if (f.assetCode.trim().length > 50) e.assetCode = "Use at most 50 characters.";
  if (!f.assetName.trim()) e.assetName = "Asset name is required.";
  else if (f.assetName.trim().length > 120) e.assetName = "Use at most 120 characters.";
  if (!f.assetType) e.assetType = "Select a category.";
  const money = (v: string) => v.trim() !== "" && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 1e9;
  if (f.acquisitionType === "Rented") {
    if (!money(f.rentalPrice)) e.rentalPrice = "Enter a rental price of 0 or more.";
    const months = Number(f.rentalCycleMonths);
    if (!Number.isInteger(months) || months < 1 || months > 120) e.rentalCycleMonths = "Enter whole months from 1 to 120.";
  } else if (!money(f.purchasePrice)) e.purchasePrice = "Enter a purchase price of 0 or more.";
  if (!f.purchaseDate) e.purchaseDate = "Purchase date is required.";
  else if (f.purchaseDate > today()) e.purchaseDate = "Purchase date cannot be in the future.";
  if (f.warrantyExpiry && f.purchaseDate && f.warrantyExpiry < f.purchaseDate) {
    e.warrantyExpiry = "Warranty expiry cannot be before the purchase date.";
  }
  if (f.serialNumber.trim().length > 100) e.serialNumber = "Use at most 100 characters.";
  if (f.description.trim().length > 500) e.description = "Use at most 500 characters.";
  if (f.contractFile) {
    const err = fileError(f.contractFile, CONTRACT_TYPES);
    if (err) e.contractFile = err;
  }
  return e;
}
