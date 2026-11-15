import type { FormDef, FormField, FormSection } from "@/lib/forms";
import { completeItemRow, isDerivedField, normalizeNumericText } from "@/lib/form-calculations";

export type EntryCounts = { entered: number; total: number };

/** Unwrap nested panels and structured financial tables into their actual inputs. */
export function entryFields(fields: readonly FormField[]): FormField[] {
  return fields.flatMap((field) =>
    field.type === "panels" || field.type === "structured-table"
      ? entryFields(field.entries?.flatMap((entry) => entry.fields) ?? [])
      : [field]);
}

const hasValue = (value: unknown): boolean => {
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.some(hasValue);
  return false;
};

/** Informational only: fields may be optional; this is NOT a required-field validation. */
export function sectionEntryCounts(
  formId: string, section: FormSection, values: Readonly<Record<string, unknown>>,
): EntryCounts {
  const fields = entryFields(section.fields).filter((field) =>
    !field.readOnly && !isDerivedField(formId, field.name));
  return {
    entered: fields.filter((field) => hasValue(values[field.name])).length,
    total: fields.length,
  };
}

const scalar = (value: unknown, type: FormField["type"]): string | undefined => {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  const result = String(value).slice(0, 16000);
  return type === "number" ? normalizeNumericText(result) : result;
};

/**
 * Normalize locally restored drafts and tabular edits so stale derived cells
 * cannot masquerade as approved, payable or complete figures.
 * Whitelist form fields: unknown keys and malformed arrays are never restored.
 */
export function normalizeFormValues(
  form: FormDef,
  input: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  const allowed = new Map(entryFields(form.sections.flatMap((section) => section.fields))
    .map((field) => [field.name, field]));
  // Header and manual handwritten attestation inputs are separate from sections.
  allowed.set("request_date", { name: "request_date", label: "تاريخ المستند", type: "date" });
  allowed.set("request_number", { name: "request_number", label: "الرقم المرجعي", type: "text" });
  form.signatures.forEach((_, index) => {
    for (const suffix of ["name", "capacity", "signature", "date"]) {
      const name = "sign_" + (index + 1) + "_" + suffix;
      allowed.set(name, { name, label: name, type: suffix === "date" ? "date" : "text" });
    }
  });

  for (const [name, field] of allowed) {
    if (isDerivedField(form.id, name)) continue;
    const value = input[name];
    if (value === undefined || value === null) continue;
    if (field.type === "table") {
      if (!Array.isArray(value)) continue;
      const columns = field.columns ?? [];
      const lines = value.slice(0, 30).filter((item): item is unknown[] => Array.isArray(item));
      output[name] = lines.map((line) => {
        const source = columns.map((_, index) => scalar(line[index], "text") ?? "");
        const normalized = completeItemRow(columns, source);
        // Debit/credit notes may contain a value-only contractual adjustment.
        // If both quantity and unit price are blank, preserve the explicitly
        // entered amount; otherwise always derive it from quantity × price.
        if (form.id === "debit-credit-note" && name === "note_lines" &&
          !source[1]?.trim() && !source[2]?.trim()) normalized[3] = source[3] ?? "";
        return normalized;
      });
    } else if (field.type === "checkboxes") {
      if (!Array.isArray(value)) continue;
      const options = new Set(field.options ?? []);
      output[name] = value.filter((item): item is string =>
        typeof item === "string" && options.has(item));
    } else {
      const text = scalar(value, field.type);
      if (text !== undefined) output[name] = text;
    }
  }
  return output;
}

/** A new local reference remains reserved; importing a draft must not reuse an older document number. */
export function restoreDraftValues(
  form: FormDef,
  draft: Readonly<Record<string, unknown>>,
  current: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const clean = normalizeFormValues(form, draft);
  delete clean["request_number"];
  const reserved = scalar(current["request_number"], "text");
  if (reserved) clean["request_number"] = reserved;
  return clean;
}
