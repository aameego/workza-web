import { useState } from "react";
import { Button, Field, Input, Modal, Select } from "../../../design-system";
import { ApiError } from "../../../lib/apiClient";
import {
  useCreateSalaryComponent,
  useUpdateSalaryComponent,
} from "../../../hooks/useSalarySettings";
import type { CalculationType, SalaryComponent } from "../../../services/salaryComponentService";
import { evaluateFormula, validateFormula } from "../salaryFormula";
import FormulaExpressionField from "./FormulaExpressionField";

/**
 * Overtime (OT) is a special earning paid per hour:
 *   payout = overtime hours (from attendance) × hourly rate
 *
 * This dedicated modal configures only the hourly rate, via one of:
 *   - Fixed per-hour rate
 *   - % of a base component (converted to hourly using 26 days × 8 hrs)
 *   - Custom formula (the formula result is the hourly rate)
 *
 * OT is always outside CTC, so category/CTC/threshold/cap are not exposed.
 */
const OT_MODES: Array<{ value: CalculationType; label: string }> = [
  { value: "FixedMonthly", label: "Fixed per-hour rate" },
  { value: "PercentOfComponent", label: "% of component (per hour)" },
  { value: "CustomFormula", label: "Custom formula (per hour)" },
];

const OVERTIME_COMPONENT_CODE = "OT";

type OtForm = {
  name: string;
  calculationType: CalculationType;
  /** Fixed ₹/hr, or percentage as typed (12 = 12%). */
  rate: number | "";
  baseComponent: string;
  formulaExpression: string;
};

const normalizeOtType = (type?: string): CalculationType => {
  if (type === "Manual" || type === "Formula") {
    return type === "Manual" ? "FixedMonthly" : "CustomFormula";
  }
  return OT_MODES.some((m) => m.value === type)
    ? (type as CalculationType)
    : "FixedMonthly";
};

const formFor = (component: SalaryComponent | null): OtForm => {
  const mode = normalizeOtType(component?.calculationType);
  return {
    name: component?.name || "Overtime",
    calculationType: mode,
    rate:
      mode === "PercentOfComponent"
        ? Number(((component?.rate || 0) * 100).toFixed(4))
        : (component?.rate ?? 0),
    baseComponent: component?.baseComponent || "",
    formulaExpression: component?.formulaExpression || "",
  };
};

export type OvertimeComponentModalProps = {
  open: boolean;
  component: SalaryComponent | null;
  components: SalaryComponent[];
  onClose: () => void;
};

export function OvertimeComponentModal({
  open,
  component,
  components,
  onClose,
}: OvertimeComponentModalProps) {
  const [form, setForm] = useState<OtForm>(() => formFor(component));
  const [error, setError] = useState<string | null>(null);

  const createMutation = useCreateSalaryComponent();
  const updateMutation = useUpdateSalaryComponent();
  const saving = createMutation.isPending || updateMutation.isPending;

  const setField = <K extends keyof OtForm>(key: K, value: OtForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (error) setError(null);
  };

  const baseOptions = components.filter(
    (c) =>
      c.category === "Earning" &&
      String(c.code || "").toUpperCase() !== OVERTIME_COMPONENT_CODE,
  );

  const handleSave = async () => {
    if (!form.name.trim()) {
      setError("Component name is required.");
      return;
    }
    if (form.calculationType === "FixedMonthly" && !(Number(form.rate) > 0)) {
      setError("Enter a per-hour rate greater than 0.");
      return;
    }
    if (form.calculationType === "PercentOfComponent") {
      if (!form.baseComponent) {
        setError("Select the base component for the percentage.");
        return;
      }
      if (!(Number(form.rate) > 0)) {
        setError("Enter a percentage greater than 0.");
        return;
      }
    }
    if (form.calculationType === "CustomFormula") {
      const expr = form.formulaExpression.trim();
      const fErr = validateFormula(expr, OVERTIME_COMPONENT_CODE, components);
      if (fErr) {
        setError(fErr);
        return;
      }
      const evalRes = evaluateFormula(expr, {
        BASIC: 30000,
        HRA: 15000,
        GROSS: 50000,
        CTC: 60000,
      });
      if (!evalRes.ok) {
        setError(`Formula error: ${evalRes.error}`);
        return;
      }
    }

    const payload = {
      name: form.name.trim(),
      code: OVERTIME_COMPONENT_CODE,
      category: "Earning" as const,
      calculationType: form.calculationType,
      rate:
        form.calculationType === "PercentOfComponent"
          ? Number(form.rate) / 100
          : Number(form.rate) || 0,
      baseComponent:
        form.calculationType === "PercentOfComponent" ? form.baseComponent : "",
      formulaExpression:
        form.calculationType === "CustomFormula"
          ? form.formulaExpression.trim()
          : "",
      defaultValue: 0,
      threshold: null,
      cap: null,
      isPartOfCTC: false,
      isStatutory: false,
      showOnPayslip: true,
      isEmployerContribution: false,
    };

    try {
      if (component) {
        await updateMutation.mutateAsync({
          code: component.code,
          data: payload,
        });
      } else {
        await createMutation.mutateAsync(payload);
      }
      onClose();
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : "Failed to save the overtime component.",
      );
    }
  };

  return (
    <Modal
      open={open}
      title={component ? "Update Overtime Component" : "Add Overtime Component"}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="primary" type="button" onClick={() => void handleSave()} disabled={saving}>
            {saving ? "Saving…" : component ? "Update Component" : "Add Component"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-wz-4">
        {error ? (
          <div
            className="rounded-wz-md border border-wz-error/35 bg-wz-error/8 px-3.5 py-2.5 text-xs text-wz-error"
            role="alert"
          >
            {error}
          </div>
        ) : null}

        <Field label="Component name" htmlFor="ot-name" required>
          <Input
            id="ot-name"
            value={form.name}
            onChange={(e) => setField("name", e.target.value)}
            maxLength={100}
            placeholder="Overtime"
          />
        </Field>

        <Field label="How is the hourly rate set?" htmlFor="ot-mode">
          <Select
            id="ot-mode"
            value={form.calculationType}
            onChange={(e) =>
              setField("calculationType", normalizeOtType(e.target.value))
            }
          >
            {OT_MODES.map((mode) => (
              <option key={mode.value} value={mode.value}>
                {mode.label}
              </option>
            ))}
          </Select>
          <p className="m-0 text-xs leading-4 text-wz-text-muted">
            Overtime pay = overtime hours × hourly rate. Always outside CTC.
          </p>
        </Field>

        {form.calculationType === "FixedMonthly" ? (
          <Field
            label="Per-hour rate (₹/hr)"
            htmlFor="ot-rate"
            required
            hint={`Overtime pay = overtime hours × ₹${Number(form.rate) || 0}/hr.`}
          >
            <Input
              id="ot-rate"
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              value={form.rate}
              onChange={(e) =>
                setField("rate", e.target.value === "" ? "" : Number(e.target.value))
              }
              placeholder="e.g. 250"
            />
          </Field>
        ) : null}

        {form.calculationType === "PercentOfComponent" ? (
          <div className="grid grid-cols-1 gap-wz-4 sm:grid-cols-2">
            <Field label="Base component" htmlFor="ot-base" required>
              <Select
                id="ot-base"
                value={form.baseComponent}
                onChange={(e) => setField("baseComponent", e.target.value)}
              >
                <option value="">Select base component…</option>
                {baseOptions.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Percentage (12 = 12%)"
              htmlFor="ot-rate"
              required
              hint="Per-hour rate = percentage of the base monthly amount."
            >
              <Input
                id="ot-rate"
                type="number"
                min={0}
                step="any"
                inputMode="decimal"
                value={form.rate}
                onChange={(e) =>
                  setField("rate", e.target.value === "" ? "" : Number(e.target.value))
                }
                placeholder="e.g. 10"
              />
            </Field>
          </div>
        ) : null}

        {form.calculationType === "CustomFormula" ? (
          <FormulaExpressionField
            id="ot-formula"
            value={form.formulaExpression}
            onChange={(value) => setField("formulaExpression", value)}
            components={components.filter((c) => c.code !== OVERTIME_COMPONENT_CODE)}
            selfCode={OVERTIME_COMPONENT_CODE}
            hint="The formula result is the per-hour rate, multiplied by overtime hours. Example: BASIC * 0.1"
          />
        ) : null}
      </div>
    </Modal>
  );
}

export default OvertimeComponentModal;
