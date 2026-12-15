import { describe, expect, it } from "vitest";
import type { Asset, AssetHistoryLine } from "../../services/assetService";
import {
  assetForm,
  assetMetrics,
  canManageAssets,
  fileError,
  filterAssets,
  historyTitle,
  newestFirst,
  priceLabel,
  tabOf,
  validateAssetForm,
  CONTRACT_TYPES,
} from "./assetViewModel";

const asset = (over: Partial<Asset> = {}): Asset => ({
  _id: "a1",
  assetCode: "LAP-001",
  assetName: "Dell Latitude",
  assetType: "Hardware",
  acquisitionType: "Purchased",
  status: "Available",
  purchaseDate: "2026-10-28T00:00:00.000Z",
  purchasePrice: 15127,
  ...over,
});

describe("asset view model", () => {
  it("maps stored statuses to the Figma tabs", () => {
    expect(tabOf("Available")).toBe("available");
    expect(tabOf("Returned")).toBe("available");
    expect(tabOf("Assigned")).toBe("assigned");
    expect(tabOf("Maintenance")).toBe("maintenance");
    expect(tabOf("Retired")).toBe("obsolete");
  });

  it("lets Admin, HR and assets:manage holders manage", () => {
    expect(canManageAssets({ role: "HR" } as never)).toBe(true);
    expect(canManageAssets({ role: "Manager", permissions: ["assets:manage"] } as never)).toBe(true);
    expect(canManageAssets({ role: "Employee", permissions: [] } as never)).toBe(false);
  });

  it("shows purchase price or rent per cycle", () => {
    expect(priceLabel(asset())).toBe("₹15,127");
    expect(priceLabel(asset({ acquisitionType: "Rented", rentalPrice: 152, rentalCycleMonths: 1 }))).toBe("₹152/ month");
    expect(priceLabel(asset({ acquisitionType: "Rented", rentalPrice: 900, rentalCycleMonths: 3 }))).toBe("₹900/ 3 months");
  });

  it("counts KPIs and distinct holders", () => {
    const holder = (id: string) => ({ _id: id, name: id, employeeCode: id });
    const m = assetMetrics([
      asset(),
      asset({ _id: "2", status: "Assigned", assignedEmployee: holder("e1") }),
      asset({ _id: "3", status: "Assigned", assignedEmployee: holder("e1") }),
      asset({ _id: "4", status: "Maintenance" }),
      asset({ _id: "5", status: "Retired" }),
    ]);
    expect(m.map((x) => x.value)).toEqual([5, 1, 2, 1, 1]);
    expect(m[2].hint).toBe("To 1 employee");
  });

  it("filters by search, category, type and purchase or assigned day", () => {
    const rows = [
      asset(),
      asset({ _id: "2", assetName: "EV Scooter", assetCode: "AST009", assetType: "Vehicle", acquisitionType: "Rented", purchaseDate: "2026-11-01T00:00:00.000Z", assignedAt: "2026-12-09T06:00:00.000Z" }),
    ];
    const f = { search: "", category: "", type: "", date: "" };
    expect(filterAssets(rows, { ...f, search: "ast0" }).map((a) => a._id)).toEqual(["2"]);
    expect(filterAssets(rows, { ...f, category: "Hardware" }).map((a) => a._id)).toEqual(["a1"]);
    expect(filterAssets(rows, { ...f, type: "Rented" }).map((a) => a._id)).toEqual(["2"]);
    expect(filterAssets(rows, { ...f, date: "2026-12-09" }).map((a) => a._id)).toEqual(["2"]);
    expect(filterAssets(rows, { ...f, date: "2026-10-28" }).map((a) => a._id)).toEqual(["a1"]);
  });

  it("titles history lines and sorts newest first", () => {
    const line = (action: AssetHistoryLine["action"], at: string, extra: Partial<AssetHistoryLine> = {}): AssetHistoryLine => ({
      _id: at,
      action,
      status: "Available",
      at,
      ...extra,
    });
    expect(historyTitle(line("assigned", "x", { employeeName: "Pihu Nair", employeeCode: "EMP009" }))).toBe("Asset assigned to Pihu Nair (EMP009)");
    expect(historyTitle(line("returned", "x"))).toBe("Asset taken Back!");
    expect(newestFirst([line("added", "2026-01-01"), line("returned", "2026-03-01")]).map((l) => l.action)).toEqual(["returned", "added"]);
  });

  it("validates the form like the API", () => {
    const empty = validateAssetForm(assetForm());
    expect(Object.keys(empty).sort()).toEqual(["assetCode", "assetName", "assetType", "purchaseDate", "purchasePrice"]);
    const rented = { ...assetForm(asset()), acquisitionType: "Rented" as const, rentalPrice: "10", rentalCycleMonths: "1.5" };
    expect(validateAssetForm(rented)).toEqual({ rentalCycleMonths: "Enter whole months from 1 to 120." });
    const future = { ...assetForm(asset()), purchaseDate: "2999-01-01" };
    expect(validateAssetForm(future).purchaseDate).toMatch(/future/);
    const warranty = { ...assetForm(asset()), warrantyExpiry: "2026-01-01" };
    expect(validateAssetForm(warranty).warrantyExpiry).toMatch(/before/);
  });

  it("prefills the edit form from the asset in India's calendar", () => {
    const f = assetForm(asset({ purchaseDate: "2026-10-27T20:00:00.000Z", workLocation: { _id: "wl1", name: "Delhi" } }));
    expect(f.purchaseDate).toBe("2026-10-28");
    expect(f.purchasePrice).toBe("15127");
    expect(f.workLocation).toBe("wl1");
  });

  it("refuses wrong file types and sizes", () => {
    expect(fileError(new File(["x"], "a.exe"), CONTRACT_TYPES)).toMatch(/use PDF/);
    expect(fileError(new File(["x"], "lease.PDF"), CONTRACT_TYPES)).toBe("");
    expect(fileError(new File([], "a.pdf"), CONTRACT_TYPES)).toMatch(/empty/);
  });
});
