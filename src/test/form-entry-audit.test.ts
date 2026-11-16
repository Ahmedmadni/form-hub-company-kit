import { describe, expect, it } from "vitest";
import { forms } from "@/lib/forms";
import { entryFields } from "@/lib/form-entry";
import { isAutoNumberedForm, numberingConfig } from "@/lib/document-numbering";

/** Audit the entire installed catalogue, not only the forms with monetary calculations. */
describe("79-template entry clarity and consistency audit", () => {
  it("identifies every template with a title, department and local number configuration", () => {
    const ids = new Set(forms.map((form) => form.id));
    expect(ids.size).toBe(79);
    for (const form of forms) {
      expect(form.title.trim().length, form.id).toBeGreaterThanOrEqual(4);
      expect(form.description.trim().length, form.id).toBeGreaterThanOrEqual(8);
      expect(form.sections.length, form.id).toBeGreaterThanOrEqual(2);
      expect(isAutoNumberedForm(form.id), form.id).toBe(true);
      expect(numberingConfig(form.id)?.prefix.trim().length, form.id).toBeGreaterThan(1);
    }
  });

  it("ensures every visible editable field has a real label and a stable identifier", () => {
    for (const form of forms) {
      const sectionTitles = new Set<string>();
      for (const section of form.sections) {
        expect(section.title.trim().length, form.id).toBeGreaterThan(3);
        expect(sectionTitles.has(section.title), form.id + ":" + section.title).toBe(false);
        sectionTitles.add(section.title);
        const fields = entryFields(section.fields);
        expect(fields.length, form.id + ":" + section.title).toBeGreaterThan(0);
        for (const field of fields) {
          expect(field.name.trim().length, form.id + ": " + field.label).toBeGreaterThan(1);
          expect(field.label.trim().length, form.id + ":" + field.name).toBeGreaterThan(1);
          // Legacy detail_* identifiers remain for draft compatibility; assess the user-facing label.
          expect(!/^(?:تفاصيل|بيانات إضافية|Detail|Field)\s*\d+$/i.test(field.label.trim()), form.id + ":" + field.name).toBe(true);
        }
      }
    }
  });

  it("gives every list and tabular input meaningful choices and column names", () => {
    for (const form of forms) for (const section of form.sections) {
      for (const field of entryFields(section.fields)) {
        if (field.type === "select" || field.type === "checkboxes") {
          expect((field.options ?? []).length, form.id + ":" + field.name).toBeGreaterThan(0);
          expect(field.options?.every((option) => option.trim().length > 0), form.id + ":" + field.name).toBe(true);
        }
        if (field.type === "table") {
          expect((field.columns ?? []).length, form.id + ":" + field.name).toBeGreaterThanOrEqual(2);
          expect(field.columns?.every((column) => column.trim().length > 0), form.id + ":" + field.name).toBe(true);
        }
      }
    }
  });
});
