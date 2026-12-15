import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Clock3,
  Eye,
  Plus,
  RotateCcw,
  Search,
  Send,
  SquarePen,
  X,
} from "lucide-react";
import {
  ConfirmDialog,
  Button,
  DateFilter,
  FilterSelect,
  Pagination,
  TabSwitcher,
  cn,
  showSuccessToast,
} from "../../design-system";
import { useAssets, useMarkObsolete, useMyAssets } from "../../hooks/useAssets";
import { useWorkLocations } from "../../hooks/useOrgStructure";
import { ApiError } from "../../lib/apiClient";
import { readSessionUser } from "../../layouts/sessionUser";
import { ASSET_CATEGORIES, type Asset } from "../../services/assetService";
import LeaveMetrics from "../leave/LeaveMetrics";
import {
  AssetFormModal,
  AssetHistoryPanel,
  AssignAssetModal,
  ReturnAssetModal,
  StatusBadge,
} from "./AssetModals";
import {
  assetMetrics,
  canManageAssets,
  filterAssets,
  filterMyAssets,
  formatDay,
  priceLabel,
  tabOf,
  type AssetTab,
} from "./assetViewModel";

const PAGE_SIZE = 10;
const th =
  "border-b border-wz-border bg-wz-neutral-50 px-3 py-3 text-left text-xs leading-[normal] font-semibold text-wz-heading";
const td =
  "border-b border-wz-border px-3 py-3.5 align-middle text-xs leading-[normal] text-wz-heading";
/** Columns Figma drops on mobile (525:217579). */
const desktopOnly = "max-md:hidden";

const errorText = (err: unknown, fallback: string) =>
  err instanceof ApiError || err instanceof Error
    ? err.message || fallback
    : fallback;

function Stack({ top, bottom }: { top: ReactNode; bottom?: ReactNode }) {
  return (
    <>
      <span className="block">{top || "-"}</span>
      {bottom ? (
        <span className="mt-0.5 block text-[10px] text-wz-text-muted">
          {bottom}
        </span>
      ) : null}
    </>
  );
}

function SearchBox({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="relative w-[280px] max-w-full max-md:w-auto max-md:min-w-[55%] max-md:flex-1">
      <Search
        size={16}
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-wz-text-muted"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search by assets name or code..."
        aria-label="Search assets"
        className="box-border h-10 w-full rounded-wz-md border border-wz-border bg-white py-0 pr-3 pl-9 text-[13px] text-wz-heading outline-none placeholder:text-wz-text-muted focus:border-wz-primary"
      />
    </label>
  );
}

function Table({
  head,
  empty,
  children,
  width = "min-w-[960px] max-md:min-w-[620px]",
}: {
  head: [string, boolean?, string?][];
  empty: string | null;
  children: ReactNode;
  width?: string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className={cn("w-full border-collapse", width)}>
        <thead>
          <tr>
            {head.map(([label, mobile = true, extra]) => (
              <th key={label} className={cn(th, !mobile && desktopOnly, extra)}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {empty ? (
            <tr>
              <td
                colSpan={head.length}
                className="px-6 py-12 text-center text-sm text-wz-text-secondary"
              >
                {empty}
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}

function Pager({
  page,
  total,
  onPage,
  noun,
}: {
  page: number;
  total: number;
  onPage: (p: number) => void;
  noun: string;
}) {
  if (!total) return null;
  const pages = Math.max(Math.ceil(total / PAGE_SIZE), 1);
  const summary = `Showing ${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, total)} of ${total} ${noun}`;
  return (
    <>
      <div className="max-md:hidden">
        <Pagination
          page={page}
          pages={pages}
          onPageChange={onPage}
          summary={summary}
        />
      </div>
      <div className="md:hidden">
        <Pagination
          page={page}
          pages={pages}
          onPageChange={onPage}
          summary={summary}
          variant="compact"
        />
      </div>
    </>
  );
}

function useDebounced(value: string) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), 250);
    return () => window.clearTimeout(t);
  }, [value]);
  return debounced;
}

/* ---------------- Employee: my assets ---------------- */

function MyAssets() {
  const [searchInput, setSearchInput] = useState("");
  const [date, setDate] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebounced(searchInput);
  const query = useMyAssets();
  const rows = useMemo(
    () => filterMyAssets(query.data ?? [], search, date),
    [query.data, search, date],
  );
  const pageSafe = Math.min(
    page,
    Math.max(Math.ceil(rows.length / PAGE_SIZE), 1),
  );
  const empty = query.isLoading
    ? "Loading…"
    : query.isError
      ? errorText(query.error, "Could not load your assets.")
      : rows.length === 0
        ? search || date
          ? "No assets match these filters."
          : "No assets are assigned to you."
        : null;

  return (
    <div className="flex min-w-0 flex-col gap-6 max-md:gap-4">
      <div className="flex items-center gap-4 max-md:gap-3">
        <SearchBox
          value={searchInput}
          onChange={(v) => {
            setSearchInput(v);
            setPage(1);
          }}
        />
        <DateFilter
          value={date}
          onChange={(v) => {
            setDate(v);
            setPage(1);
          }}
        />
      </div>
      <div className="overflow-hidden rounded-wz-xl border border-wz-border bg-white">
        <Table
          width="min-w-[640px] max-md:min-w-[420px]"
          empty={empty}
          head={[
            ["Assets Name & Code"],
            ["Assigned Date"],
            ["Category"],
            ["Assigned By"],
          ]}
        >
          {rows
            .slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE)
            .map((a) => (
              <tr key={a._id}>
                <td className={td}>
                  <Stack top={a.assetName} bottom={a.assetCode} />
                </td>
                <td className={td}>{formatDay(a.assignedAt)}</td>
                <td className={td}>{a.assetType}</td>
                <td className={td}>
                  <Stack
                    top={a.assignedBy?.name}
                    bottom={a.assignedBy?.employeeCode}
                  />
                </td>
              </tr>
            ))}
        </Table>
        <Pager
          page={pageSafe}
          total={rows.length}
          onPage={setPage}
          noun="assets"
        />
      </div>
    </div>
  );
}

/* ---------------- Admin / HR ---------------- */

type Dialog =
  | { kind: "form"; asset: Asset | null; readOnly?: boolean }
  | { kind: "assign" | "return" | "history" | "obsolete"; asset: Asset };

function ActionButton({
  label,
  onClick,
  children,
  danger,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "inline-flex size-7 cursor-pointer items-center justify-center rounded-wz-sm border-0 bg-transparent hover:bg-wz-neutral-50",
        danger ? "text-[#d92d20]" : "text-wz-heading",
      )}
    >
      {children}
    </button>
  );
}

function AdminAssets() {
  const [searchInput, setSearchInput] = useState("");
  const [category, setCategory] = useState("");
  const [type, setType] = useState("");
  const [date, setDate] = useState("");
  const [tab, setTab] = useState<AssetTab>("all");
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [toolbarError, setToolbarError] = useState("");
  const search = useDebounced(searchInput);
  const query = useAssets();
  const locations = useWorkLocations();
  const obsolete = useMarkObsolete();
  const assets = useMemo(() => query.data ?? [], [query.data]);

  // Dialogs show the latest copy of their asset after a save refetches the list.
  const live = (a: Asset) => assets.find((x) => x._id === a._id) || a;

  const filtered = useMemo(
    () => filterAssets(assets, { search, category, type, date }),
    [assets, search, category, type, date],
  );
  const tabCount = (t: AssetTab) =>
    t === "all"
      ? filtered.length
      : filtered.filter((a) => tabOf(a.status) === t).length;
  const rows =
    tab === "all" ? filtered : filtered.filter((a) => tabOf(a.status) === tab);
  const pageSafe = Math.min(
    page,
    Math.max(Math.ceil(rows.length / PAGE_SIZE), 1),
  );
  const reset =
    <T,>(fn: (v: T) => void) =>
    (v: T) => {
      fn(v);
      setPage(1);
    };

  const empty = query.isLoading
    ? "Loading…"
    : query.isError
      ? errorText(query.error, "Could not load assets.")
      : rows.length === 0
        ? search || category || type || date || tab !== "all"
          ? "No assets match these filters."
          : "No assets yet. Add the first one."
        : null;

  const confirmObsolete = async () => {
    if (dialog?.kind !== "obsolete") return;
    try {
      await obsolete.mutateAsync(dialog.asset._id);
      showSuccessToast(`${dialog.asset.assetName} moved to obsolete.`);
    } catch (err) {
      setToolbarError(errorText(err, "Could not move the asset to obsolete."));
    }
    setDialog(null);
  };

  const actionsFor = (a: Asset) => {
    const t = tabOf(a.status);
    return (
      <div className="flex items-center justify-center gap-0.5">
        <ActionButton
          label={`View ${a.assetName}`}
          onClick={() => setDialog({ kind: "form", asset: a, readOnly: true })}
        >
          <Eye size={14} aria-hidden />
        </ActionButton>
        {t === "available" || t === "assigned" ? (
          <ActionButton
            label={`Edit ${a.assetName}`}
            onClick={() => setDialog({ kind: "form", asset: a })}
          >
            <SquarePen size={14} aria-hidden />
          </ActionButton>
        ) : null}
        {t === "maintenance" ? (
          <ActionButton
            danger
            label={`Move ${a.assetName} to obsolete`}
            onClick={() => setDialog({ kind: "obsolete", asset: a })}
          >
            <X size={14} aria-hidden />
          </ActionButton>
        ) : null}
        <ActionButton
          label={`History of ${a.assetName}`}
          onClick={() => setDialog({ kind: "history", asset: a })}
        >
          <Clock3 size={14} aria-hidden />
        </ActionButton>
        {t === "available" || t === "maintenance" ? (
          <ActionButton
            label={`Assign ${a.assetName}`}
            onClick={() => setDialog({ kind: "assign", asset: a })}
          >
            <Send size={14} aria-hidden />
          </ActionButton>
        ) : null}
        {t === "assigned" ? (
          <ActionButton
            label={`Return ${a.assetName}`}
            onClick={() => setDialog({ kind: "return", asset: a })}
          >
            <RotateCcw size={14} aria-hidden />
          </ActionButton>
        ) : null}
      </div>
    );
  };

  return (
    <div className="flex min-w-0 flex-col gap-6 max-md:gap-4">
      <LeaveMetrics metrics={assetMetrics(assets)} className="xl:grid-cols-5" />

      {/* One wrapping row: Figma mobile puts search + Category first, then Type, Date and Add. */}
      <div className="flex flex-wrap items-center gap-4 max-md:gap-2">
        <SearchBox value={searchInput} onChange={reset(setSearchInput)} />
        <FilterSelect
          aria-label="Category"
          value={category}
          onChange={(e) => reset(setCategory)(e.target.value)}
        >
          <option value="">Category</option>
          {ASSET_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect
          aria-label="Type"
          value={type}
          onChange={(e) => reset(setType)(e.target.value)}
        >
          <option value="">Type</option>
          <option value="Purchased">Purchased</option>
          <option value="Rented">Rented</option>
        </FilterSelect>
        <DateFilter value={date} onChange={reset(setDate)} />
        <Button
          size="toolbar"
          type="button"
          className="ml-auto max-md:gap-1 max-md:px-3"
          onClick={() => setDialog({ kind: "form", asset: null })}
        >
          <Plus className="size-4" aria-hidden />
          Add Assets
        </Button>
      </div>

      <div className="min-w-0 overflow-x-auto">
        <TabSwitcher
          aria-label="Asset status"
          value={tab}
          onChange={reset(setTab)}
          className="w-max flex-nowrap [&>*]:shrink-0"
          items={(
            [
              "all",
              "available",
              "assigned",
              "maintenance",
              "obsolete",
            ] as AssetTab[]
          ).map((t) => ({
            value: t,
            label:
              t === "all"
                ? "All"
                : t === "maintenance"
                  ? "Under Maintenance"
                  : t[0]!.toUpperCase() + t.slice(1),
            count: tabCount(t),
          }))}
        />
      </div>

      {toolbarError ? (
        <div
          role="alert"
          className="rounded-wz-md border border-wz-error/35 bg-wz-error/8 px-3.5 py-2.5 text-xs text-wz-error"
        >
          {toolbarError}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-wz-xl border border-wz-border bg-white">
        <Table
          empty={empty}
          head={[
            ["Assets Name & Code"],
            ["Assigned To"],
            ["Assigned Date", false],
            ["Category & Type"],
            ["Work Location", false],
            ["Purchase Date"],
            ["Warranty Expiry", false],
            ["Purchase/ Rental Price", false],
            ["Assigned By", false],
            ["Status"],
            ["Actions", true, "text-center"],
          ]}
        >
          {rows
            .slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE)
            .map((a) => (
              <tr key={a._id}>
                <td className={td}>
                  <Stack top={a.assetName} bottom={a.assetCode} />
                </td>
                <td className={td}>
                  <Stack
                    top={a.assignedEmployee?.name}
                    bottom={a.assignedEmployee?.employeeCode}
                  />
                </td>
                <td className={cn(td, desktopOnly)}>
                  {formatDay(a.assignedAt)}
                </td>
                <td className={td}>
                  <Stack
                    top={a.assetType}
                    bottom={a.acquisitionType || "Purchased"}
                  />
                </td>
                <td className={cn(td, desktopOnly)}>
                  {a.workLocation?.name || "-"}
                </td>
                <td className={td}>{formatDay(a.purchaseDate)}</td>
                <td className={cn(td, desktopOnly)}>
                  {formatDay(a.warrantyExpiry)}
                </td>
                <td className={cn(td, desktopOnly, "whitespace-nowrap")}>
                  {priceLabel(a)}
                </td>
                <td className={cn(td, desktopOnly)}>
                  <Stack
                    top={a.assignedBy?.name}
                    bottom={a.assignedBy?.employeeCode}
                  />
                </td>
                <td className={td}>
                  <StatusBadge status={a.status} />
                </td>
                <td className={td}>{actionsFor(a)}</td>
              </tr>
            ))}
        </Table>
        <Pager
          page={pageSafe}
          total={rows.length}
          onPage={setPage}
          noun="assets"
        />
      </div>

      {dialog?.kind === "form" ? (
        <AssetFormModal
          key={dialog.asset?._id ?? "new"}
          asset={dialog.asset ? live(dialog.asset) : null}
          readOnly={dialog.readOnly}
          workLocations={locations.data ?? []}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "assign" ? (
        <AssignAssetModal
          asset={live(dialog.asset)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "return" ? (
        <ReturnAssetModal
          asset={live(dialog.asset)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "history" ? (
        <AssetHistoryPanel
          asset={live(dialog.asset)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      <ConfirmDialog
        open={dialog?.kind === "obsolete"}
        title="Move Asset to Obsolete?"
        message="This action will permanently mark the asset as obsolete and cannot be undone. You won't be able to restore its previous status."
        tone="destructive"
        confirmLabel="Move to Obsolete"
        loading={obsolete.isPending}
        onConfirm={() => void confirmObsolete()}
        onClose={() => !obsolete.isPending && setDialog(null)}
      />
    </div>
  );
}

export default function AssetsPage() {
  return canManageAssets(readSessionUser()) ? <AdminAssets /> : <MyAssets />;
}
