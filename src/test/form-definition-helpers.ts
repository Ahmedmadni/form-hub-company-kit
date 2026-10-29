import type { FormDef, FormField } from "@/lib/forms";

export function flattenFields(fields: readonly FormField[]): FormField[] {
  return fields.flatMap((field) => [field, ...flattenFields(field.entries?.flatMap((entry) => entry.fields) ?? [])]);
}

/** Reference forms can place the same signoff contract in a shared panel. */
export function formSignoffs(form: FormDef) {
  return form.sections.flatMap((section) => section.approval
    ? [{ title: section.title, fields: section.fields }]
    : flattenFields(section.fields).flatMap((field) => (field.entries ?? [])
      .filter((entry) => entry.fields.some((child) => child.name.endsWith("_signature")))
      .map((entry) => ({ title: entry.label, fields: entry.fields }))));
}