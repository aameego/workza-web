import { useEffect, useRef, useState, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import {
  Avatar,
  Button,
  Field,
  FileUploadZone,
  Input,
  Modal,
  SegmentedToggle,
  Select,
  TextArea,
  cn,
  showSuccessToast,
} from "../../design-system";
import { useAssignAsset, useReturnAsset, useSaveAsset } from "../../hooks/useAssets";
import { ApiError } from "../../lib/apiClient";
import {
  ASSET_CATEGORIES,
  RETURN_CONDITIONS,
  openAssetContract,
  type Asset,
  type AssetInput,
} from "../../services/assetService";
import type { EmployeeSearchResult } from "../../services/employeeService";
import type { WorkLocation } from "../../services/orgStructureService";
import SearchableEmployeeSelect from "../attendance/SearchableEmployeeSelect";
import {
  CONTRACT_TYPES,
  IMAGE_TYPES,
  STATUS_BADGE,
  assetForm,
  fileError,
  formatDateTime,
  formatDay,
  historyTitle,
  newestFirst,
  priceLabel,
  statusLabel,
  tabOf,
  validateAssetForm,
  type AssetFormErrors,
} from "./assetViewModel";

const errorText = (err: unknown, fallback: string) =>
  err instanceof ApiError || err instanceof Error ? err.message || fallback : fallback;

const initials = (name?: string) =>
  (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("") || "-";

function Footer({ onCancel, label, saving, formId }: { onCancel: () => void; label: string; saving: boolean; formId: string }) {
  return (
    <div className="flex w-full gap-4">
      <Button type="button" variant="secondary" className="flex-1" onClick={onCancel} disabled={saving}>
        Cancel
      </Button>
      <Button type="submit" form={formId} className="flex-1" disabled={saving}>
        {saving ? "Saving…" : label}
      </Button>
    </div>
  );
}

const ApiAlert = ({ children }: { children: ReactNode }) =>
  children ? (
    <p role="alert" className="m-0 rounded-wz-md border border-wz-error/35 bg-wz-error/8 px-3.5 py-2.5 text-xs text-wz-error">
      {children}
    </p>
  ) : null;

export function StatusBadge({ status }: { status: Asset["status"] }) {
  return (
    <span className={cn("inline-flex rounded-[6px] px-2 py-1 text-[10px] leading-[13px] font-semibold whitespace-nowrap", STATUS_BADGE[tabOf(status)])}>
      {statusLabel(status)}
    </span>
  );
}

/** Figma "Selected Employee": avatar, name, code • designation. */
function PersonCard({ name, code, designation }: { name?: string; code?: string; designation?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Avatar initials={initials(name)} size="md" />
      <div className="min-w-0">
        <p className="m-0 truncate text-base leading-normal font-semibold text-wz-heading">{name || "-"}</p>
        <p className="m-0 truncate text-xs text-wz-text-muted">
          {code || "-"}
          {designation ? <> &nbsp;•&nbsp; {designation}</> : null}
        </p>
      </div>
    </div>
  );
}

/* ---------------- Add / Edit / View ---------------- */

export function AssetFormModal({
  asset,
  workLocations,
  readOnly = false,
  onClose,
}: {
  asset: Asset | null;
  workLocations: WorkLocation[];
  readOnly?: boolean;
  onClose: () => void;
}) {
  const [form, setForm] = useState<AssetInput>(() => assetForm(asset));
  const [errors, setErrors] = useState<AssetFormErrors>({});
  const [apiError, setApiError] = useState("");
  const [employee, setEmployee] = useState<EmployeeSearchResult | null>(null);
  const save = useSaveAsset();
  const set = <K extends keyof AssetInput>(key: K, value: AssetInput[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const rented = form.acquisitionType === "Rented";
  // Inactive locations can't be picked, but an asset already there keeps showing it.
  const locations = workLocations.filter((l) => l.isActive !== false || l._id === form.workLocation);
  const title = readOnly ? "Asset Details" : asset ? "Edit Asset" : "Add Asset";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError("");
    const next = validateAssetForm(form);
    setErrors(next);
    if (Object.keys(next).length) return;
    try {
      await save.mutateAsync({ id: asset?._id, input: form });
      showSuccessToast(asset ? "Asset updated." : form.employeeId ? "Asset added and assigned." : "Asset added.");
      onClose();
    } catch (err) {
      setApiError(errorText(err, "Could not save the asset."));
    }
  };

  const fieldProps = (key: keyof AssetInput) => ({
    id: `asset-${key}`,
    disabled: readOnly,
    invalid: Boolean(errors[key]),
  });

  return (
    <Modal
      open
      title={title}
      onClose={() => !save.isPending && onClose()}
      footer={
        readOnly ? (
          <Button type="button" variant="secondary" className="w-full" onClick={onClose}>
            Close
          </Button>
        ) : (
          <Footer formId="asset-form" onCancel={onClose} saving={save.isPending} label={asset ? "Save Changes" : "Add Asset"} />
        )
      }
    >
      <form id="asset-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <div className="grid grid-cols-2 gap-6 max-md:grid-cols-1 max-md:gap-5">
          <Field label="Asset Code" htmlFor="asset-assetCode" required error={errors.assetCode}>
            <Input {...fieldProps("assetCode")} value={form.assetCode} maxLength={50} placeholder="e.g. LAP-001" onChange={(e) => set("assetCode", e.target.value.toUpperCase())} />
          </Field>
          <Field label="Asset Name" htmlFor="asset-assetName" required error={errors.assetName}>
            <Input {...fieldProps("assetName")} value={form.assetName} maxLength={120} placeholder="e.g. Dell Latitude 5440" onChange={(e) => set("assetName", e.target.value)} />
          </Field>
          <Field label="Category" htmlFor="asset-assetType" required error={errors.assetType}>
            <Select {...fieldProps("assetType")} value={form.assetType} onChange={(e) => set("assetType", e.target.value)}>
              <option value="">Select</option>
              {ASSET_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </Field>
          <SegmentedToggle
            label="Select Type"
            value={form.acquisitionType}
            options={[
              ["Purchased", "Purchased"],
              ["Rented", "Rented"],
            ]}
            disabled={readOnly}
            onChange={(v) => set("acquisitionType", v)}
          />
        </div>
        {rented ? (
          <div className="grid grid-cols-2 gap-6 max-md:grid-cols-1 max-md:gap-5">
            <Field label="Rental Price (in ₹)" htmlFor="asset-rentalPrice" required error={errors.rentalPrice}>
              <Input {...fieldProps("rentalPrice")} type="number" min={0} inputMode="decimal" value={form.rentalPrice} placeholder="0" onChange={(e) => set("rentalPrice", e.target.value)} />
            </Field>
            <Field label="Rental Cycle (in Months)" htmlFor="asset-rentalCycleMonths" required error={errors.rentalCycleMonths}>
              <Input {...fieldProps("rentalCycleMonths")} type="number" min={1} max={120} step={1} inputMode="numeric" value={form.rentalCycleMonths} placeholder="Enter no. here" onChange={(e) => set("rentalCycleMonths", e.target.value)} />
            </Field>
          </div>
        ) : (
          <Field label="Purchase Price (in ₹)" htmlFor="asset-purchasePrice" required error={errors.purchasePrice}>
            <Input {...fieldProps("purchasePrice")} type="number" min={0} inputMode="decimal" value={form.purchasePrice} placeholder="0" onChange={(e) => set("purchasePrice", e.target.value)} />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-6 max-md:grid-cols-1 max-md:gap-5">
          <Field label="Purchase Date" htmlFor="asset-purchaseDate" required error={errors.purchaseDate}>
            <Input {...fieldProps("purchaseDate")} type="date" max={new Date().toLocaleDateString("en-CA")} value={form.purchaseDate} onChange={(e) => set("purchaseDate", e.target.value)} />
          </Field>
          <Field label="Warranty Expiry" htmlFor="asset-warrantyExpiry" error={errors.warrantyExpiry}>
            <Input {...fieldProps("warrantyExpiry")} type="date" min={form.purchaseDate || undefined} value={form.warrantyExpiry} onChange={(e) => set("warrantyExpiry", e.target.value)} />
          </Field>
          <Field label="Assigned Work Location" htmlFor="asset-workLocation" error={errors.workLocation}>
            <Select {...fieldProps("workLocation")} value={form.workLocation} onChange={(e) => set("workLocation", e.target.value)}>
              <option value="">Select</option>
              {locations.map((l) => (
                <option key={l._id} value={l._id}>
                  {l.name}
                  {l.isActive === false ? " (Inactive)" : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Serial Number" htmlFor="asset-serialNumber" error={errors.serialNumber}>
            <Input {...fieldProps("serialNumber")} value={form.serialNumber} maxLength={100} placeholder="Enter here" onChange={(e) => set("serialNumber", e.target.value)} />
          </Field>
        </div>
        <Field label="Description" htmlFor="asset-description" error={errors.description}>
          <TextArea id="asset-description" disabled={readOnly} value={form.description} maxLength={500} rows={3} placeholder="Add asset details" onChange={(e) => set("description", e.target.value)} />
        </Field>
        {!asset ? (
          <div className="grid grid-cols-2 items-end gap-6 max-md:grid-cols-1 max-md:gap-5">
            <Field label="Assign to Employee/ Consultant" htmlFor="asset-employee">
              <SearchableEmployeeSelect
                value={form.employeeId || ""}
                onChange={(id, emp) => {
                  set("employeeId", id);
                  setEmployee(id ? emp || null : null);
                }}
                placeholder="Select"
                allowClear
              />
            </Field>
            {employee ? (
              <div className="flex flex-col gap-2">
                <span className="text-[13px] leading-[18px] font-semibold text-wz-heading">Selected Employee</span>
                <PersonCard name={employee.name} code={employee.employeeCode} designation={employee.designation} />
              </div>
            ) : null}
          </div>
        ) : asset.assignedEmployee ? (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] leading-[18px] font-semibold text-wz-heading">Assigned To</span>
            <PersonCard name={asset.assignedEmployee.name} code={asset.assignedEmployee.employeeCode} designation={asset.assignedEmployee.designation} />
          </div>
        ) : null}
        {readOnly ? (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] leading-[18px] font-semibold text-wz-heading">Asset Contract File</span>
            {asset?.contractFile ? (
              <button
                type="button"
                className="w-fit cursor-pointer border-0 bg-transparent p-0 text-left text-sm text-wz-primary underline"
                onClick={() => openAssetContract(asset._id).catch(() => setApiError("Could not open the contract file."))}
              >
                {asset.contractFile.name || "View contract"}
              </button>
            ) : (
              <span className="text-sm text-wz-text-muted">No file attached</span>
            )}
          </div>
        ) : (
          <FileUploadZone
            title="Asset Contract File"
            accept={CONTRACT_TYPES.join(",")}
            hint="Supported formats: JPEG, JPG, PNG, XLS, XLSX, DOCX or PDF · Max 10 MB"
            onFile={(file) => {
              const err = fileError(file, CONTRACT_TYPES);
              setErrors((e) => ({ ...e, contractFile: err || undefined }));
              set("contractFile", err ? null : file);
              if (err) setErrors((e) => ({ ...e, contractFile: err }));
            }}
            onClear={() => set("contractFile", null)}
            upload={
              form.contractFile
                ? { name: form.contractFile.name, status: "done" }
                : errors.contractFile
                  ? { name: "File refused", status: "error", message: errors.contractFile }
                  : asset?.contractFile
                    ? { name: asset.contractFile.name, status: "done", message: "Current file. Upload another to replace it." }
                    : null
            }
          />
        )}
        <ApiAlert>{apiError}</ApiAlert>
      </form>
    </Modal>
  );
}

/* ---------------- Assign ---------------- */

export function AssignAssetModal({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const [employee, setEmployee] = useState<EmployeeSearchResult | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [apiError, setApiError] = useState("");
  const assign = useAssignAsset();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError("");
    if (!employee) return setError("Select who gets the asset.");
    try {
      await assign.mutateAsync({ id: asset._id, employeeId: employee._id, notes: notes.trim() });
      showSuccessToast(`${asset.assetName} assigned to ${employee.name || "the employee"}.`);
      onClose();
    } catch (err) {
      setApiError(errorText(err, "Could not assign the asset."));
    }
  };

  return (
    <Modal
      open
      title="Assign Asset"
      onClose={() => !assign.isPending && onClose()}
      footer={<Footer formId="assign-form" onCancel={onClose} saving={assign.isPending} label="Assign Asset" />}
    >
      <form id="assign-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3 rounded-wz-md bg-[#f1f4f8] px-3 py-2.5">
          <div className="min-w-0">
            <p className="m-0 truncate text-sm font-semibold text-wz-heading">{asset.assetName}</p>
            <p className="m-0 text-xs text-wz-text-muted">{asset.assetCode}</p>
          </div>
          <StatusBadge status={asset.status} />
        </div>
        <div className="grid grid-cols-2 items-end gap-6 max-md:grid-cols-1 max-md:gap-5">
          <Field label="Assign To" htmlFor="assign-employee" required error={error}>
            <SearchableEmployeeSelect
              value={employee?._id || ""}
              hasError={Boolean(error)}
              onChange={(id, emp) => {
                setEmployee(id ? emp || null : null);
                setError("");
              }}
              placeholder="Select"
            />
          </Field>
          {employee ? (
            <div className="flex flex-col gap-2">
              <span className="text-[13px] leading-[18px] font-semibold text-wz-heading">Selected Employee</span>
              <PersonCard name={employee.name} code={employee.employeeCode} designation={employee.designation} />
            </div>
          ) : null}
        </div>
        <Field label="Note" htmlFor="assign-note">
          <TextArea id="assign-note" value={notes} maxLength={500} rows={3} placeholder="e.g. Includes charger and bag" onChange={(e) => setNotes(e.target.value)} />
        </Field>
        <ApiAlert>{apiError}</ApiAlert>
      </form>
    </Modal>
  );
}

/* ---------------- Return ---------------- */

const MAX_IMAGES = 5;

function ImageThumb({ file, onRemove }: { file: File; onRemove: () => void }) {
  const isImage = file.type.startsWith("image/");
  const imgRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!isImage || !imgRef.current) return;
    const url = URL.createObjectURL(file);
    imgRef.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file, isImage]);
  return (
    <div className="relative size-20 shrink-0 overflow-hidden rounded-wz-md border border-wz-border bg-wz-neutral-50">
      {isImage ? (
        <img ref={imgRef} alt={file.name} className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center p-1 text-center text-[10px] break-all text-wz-text-muted">{file.name}</span>
      )}
      <button
        type="button"
        aria-label={`Remove ${file.name}`}
        onClick={onRemove}
        className="absolute top-1 right-1 inline-flex size-5 cursor-pointer items-center justify-center rounded-full border-0 bg-white/90 text-wz-heading"
      >
        <X size={12} aria-hidden />
      </button>
    </div>
  );
}

export function ReturnAssetModal({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const [condition, setCondition] = useState("Good");
  const [reason, setReason] = useState("");
  const [images, setImages] = useState<File[]>([]);
  const [imageError, setImageError] = useState("");
  const [apiError, setApiError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const giveBack = useReturnAsset();
  const holder = asset.assignedEmployee;

  const addImages = (list: FileList | null) => {
    const picked = Array.from(list || []);
    const bad = picked.map((f) => fileError(f, IMAGE_TYPES)).find(Boolean);
    const ok = picked.filter((f) => !fileError(f, IMAGE_TYPES));
    const next = [...images, ...ok].slice(0, MAX_IMAGES);
    setImages(next);
    setImageError(bad || (images.length + ok.length > MAX_IMAGES ? `Attach at most ${MAX_IMAGES} images.` : ""));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setApiError("");
    try {
      await giveBack.mutateAsync({ id: asset._id, condition, reason: reason.trim(), images });
      showSuccessToast(condition === "Good" ? "Asset returned and available again." : "Asset returned and moved to maintenance.");
      onClose();
    } catch (err) {
      setApiError(errorText(err, "Could not return the asset."));
    }
  };

  return (
    <Modal
      open
      title="Return Asset"
      onClose={() => !giveBack.isPending && onClose()}
      footer={<Footer formId="return-form" onCancel={onClose} saving={giveBack.isPending} label="Return Asset" />}
    >
      <form id="return-form" noValidate onSubmit={submit} className="flex flex-col gap-5">
        <div className="flex items-center justify-between gap-3 rounded-wz-md bg-[#f1f4f8] px-3 py-2.5">
          <PersonCard name={holder?.name} code={holder?.employeeCode} designation={holder?.designation} />
          <div className="shrink-0 text-right">
            <p className="m-0 text-sm font-semibold text-wz-heading">{asset.assetName}</p>
            <p className="m-0 text-xs text-wz-text-muted">{asset.assetCode}</p>
          </div>
        </div>
        <Field label="Condition" htmlFor="return-condition" required hint="Anything other than Good moves the asset to Maintenance.">
          <Select id="return-condition" value={condition} onChange={(e) => setCondition(e.target.value)}>
            {RETURN_CONDITIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] leading-[18px] font-semibold text-wz-heading">Assets Collection Images</span>
          <div className="flex flex-wrap gap-3">
            {images.map((file, i) => (
              <ImageThumb key={`${file.name}-${i}`} file={file} onRemove={() => setImages(images.filter((_, j) => j !== i))} />
            ))}
            {images.length < MAX_IMAGES ? (
              <button
                type="button"
                aria-label="Add images"
                onClick={() => inputRef.current?.click()}
                className="inline-flex size-20 cursor-pointer items-center justify-center rounded-wz-md border-[1.5px] border-dashed border-wz-border bg-white text-wz-heading hover:bg-wz-neutral-50"
              >
                <Plus size={20} aria-hidden />
              </button>
            ) : null}
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={IMAGE_TYPES.join(",")}
              className="hidden"
              onChange={(e) => {
                addImages(e.target.files);
                e.target.value = "";
              }}
            />
          </div>
          <span className="text-xs text-wz-text-muted">JPEG, JPG, PNG or PDF · up to 5 files · Max 10 MB each</span>
          {imageError ? (
            <span role="alert" className="text-xs text-wz-error">
              {imageError}
            </span>
          ) : null}
        </div>
        <Field label="Reason" htmlFor="return-reason">
          <TextArea id="return-reason" value={reason} maxLength={500} rows={3} placeholder="Enter here" onChange={(e) => setReason(e.target.value)} />
        </Field>
        <ApiAlert>{apiError}</ApiAlert>
      </form>
    </Modal>
  );
}

/* ---------------- History ---------------- */

/** Figma "Asset - History" (525:196698): right-hand panel on desktop, full screen on mobile. */
export function AssetHistoryPanel({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const lines = newestFirst(asset.history);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[rgba(10,31,74,0.35)]" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Asset history"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-[450px] max-w-full flex-col overflow-hidden rounded-l-2xl bg-white max-md:w-full max-md:rounded-none"
      >
        <header className="flex items-center justify-between border-b border-wz-border px-6 py-4">
          <h2 className="m-0 text-xl font-bold text-wz-heading">Asset - History</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="inline-flex size-6 cursor-pointer items-center justify-center rounded-wz-sm border border-wz-border bg-wz-neutral-50 text-wz-heading"
          >
            <X size={12} aria-hidden />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-4">
          <div className="flex items-center justify-between gap-3">
            <p className="m-0 min-w-0 truncate text-xl font-bold text-wz-heading">
              {asset.assetName} <span className="text-sm font-medium text-wz-text-muted">{asset.assetCode}</span>
            </p>
            <StatusBadge status={asset.status} />
          </div>
          <div className="flex justify-between gap-3 border-b border-wz-border pb-3">
            <div className="min-w-0">
              <p className="m-0 text-xs font-semibold tracking-[0.6px] text-wz-text-muted uppercase">Assigned To</p>
              <p className="m-0 truncate text-sm font-semibold text-wz-heading">
                {asset.assignedEmployee?.name || "-"}{" "}
                <span className="text-xs font-medium text-wz-text-muted">{asset.assignedEmployee?.employeeCode}</span>
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="m-0 text-xs font-semibold tracking-[0.6px] text-wz-text-muted uppercase">Assigned Date</p>
              <p className="m-0 text-sm font-semibold text-wz-heading">{formatDay(asset.assignedAt)}</p>
            </div>
          </div>
          <div className="flex items-center justify-between border-b border-wz-border pb-2">
            <h3 className="m-0 text-sm font-semibold text-wz-heading">Assigned Assets</h3>
            <span className="text-xs text-wz-text-muted">
              {lines.length} event{lines.length === 1 ? "" : "s"} · newest first
            </span>
          </div>
          {lines.length === 0 ? (
            <p className="m-0 text-sm text-wz-text-muted">No history recorded for this asset yet.</p>
          ) : (
            <ol className="m-0 flex list-none flex-col gap-4 p-0">
              {lines.map((line, i) => (
                <li key={line._id} className="relative flex gap-3">
                  <span className="flex w-3 shrink-0 flex-col items-center">
                    <span className={cn("mt-1 size-2.5 rounded-full border-2 border-white ring-2", line.action === "added" ? "bg-[#12b76a] ring-[#d1fadf]" : "bg-wz-primary ring-[#dbe7f5]")} />
                    {i < lines.length - 1 ? <span className="mt-1 w-px flex-1 bg-wz-border" /> : null}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-2 rounded-wz-md border border-wz-border p-2.5 shadow-[0_1px_2px_rgba(10,31,74,0.04)]">
                    <div className="flex items-start justify-between gap-2">
                      <p className="m-0 text-[13px] font-semibold text-wz-heading">{historyTitle(line)}</p>
                      <StatusBadge status={line.status} />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Avatar initials={initials(line.byName)} size="sm" />
                        <div className="min-w-0">
                          <p className="m-0 truncate text-[11px] font-semibold text-wz-heading">{line.byName || "-"}</p>
                          <p className="m-0 truncate text-[10px] text-wz-text-muted">{line.byRole}</p>
                        </div>
                      </div>
                      <span className="shrink-0 text-[10px] text-wz-text-muted">{formatDateTime(line.at)}</span>
                    </div>
                    {line.action === "returned" ? (
                      <p className="m-0 text-[11px] text-wz-text-muted">
                        <span className="font-semibold text-wz-heading">Condition:</span> {line.condition || "Good"}
                        {line.reason ? (
                          <>
                            <br />
                            <span className="font-semibold text-wz-heading">Reason:</span> {line.reason}
                          </>
                        ) : null}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
          <p className="m-0 text-xs text-wz-text-muted">
            {asset.acquisitionType || "Purchased"} · {priceLabel(asset)} · Added {formatDay(asset.createdAt)}
          </p>
        </div>
      </aside>
    </div>
  );
}
