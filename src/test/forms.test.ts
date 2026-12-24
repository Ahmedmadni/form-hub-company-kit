import { describe, expect, it } from "vitest";
import { categories, forms, getForm } from "@/lib/forms";
import { flattenFields, formSignoffs } from "./form-definition-helpers";

describe("Detailed administrative forms", () => {
  it("includes detailed fields and documentation for all seventy-nine forms", () => {
    expect(forms).toHaveLength(79);
    for (const form of forms) {
      expect(form.sections.filter((s) => s.page !== 2).length).toBeGreaterThanOrEqual(2);
      expect(formSignoffs(form).length).toBeGreaterThanOrEqual(1);
      expect(
        form.sections.some((s) => s.supportingDocuments || flattenFields(s.fields).some((f) => f.type === "checkboxes")),
        `Supporting documents or checks are missing in ${form.id}`,
      ).toBe(true);
      const names = flattenFields(form.sections.flatMap((s) => s.fields)).map((f) => f.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });
  it("includes recruitment, interview, discipline and termination templates with separate HR review routes", () => {
    const hrIds = ["recruitment-requisition","interview-evaluation","job-offer","probation-evaluation",
      "written-warning","disciplinary-hearing","mutual-termination","termination-notice",
      "dismissal-review","resignation-acknowledgement","final-settlement","exit-interview","appointment-decision","nonrenewal-notice"];
    for (const id of hrIds) {
      const form = getForm(id);
      expect(form?.category).toBe("hr");
      expect(form?.titleEn).toBeTruthy();
      expect(form ? formSignoffs(form).length : 0).toBeGreaterThan(0);
      expect(form?.sections.some((section) => section.fields.some((field) => field.labelEn))).toBe(true);
      expect(form?.notice).toBeTruthy();
    }
  });
  it("includes fixed asset workflow forms with accounting and approval information", () => {
    const ids = ["asset-disposal", "asset-sale", "asset-transfer", "asset-inventory", "asset-acquisition", "asset-maintenance", "asset-damage-loss", "asset-technical-report", "asset-disposal-recommendation", "asset-financial-assessment", "asset-sale-record", "asset-sale-close"];
    for (const id of ids) {
      const form = getForm(id);
      expect(form).toBeDefined();
      expect(form?.category).toBe("assets");
      expect(form?.sections.filter((section) => section.approval).length).toBeGreaterThanOrEqual(1);
    }
    for (const id of ["asset-sale", "asset-financial-assessment", "asset-sale-close"]) {
      const names = getForm(id)?.sections.flatMap((section) => section.fields.map((field) => field.name)) ?? [];
      expect(names).toEqual(expect.arrayContaining(["original_cost", "accumulated_depreciation", "book_value"]));
    }
    const saleNames = getForm("asset-sale")?.sections.flatMap((section) => section.fields.map((field) => field.name));
    expect(saleNames).toEqual(expect.arrayContaining(["offer_value", "buyer", "payment_method"]));
  });
  it("separates technical and recommendation forms from sensitive ledger and buyer data", () => {
    for (const id of ["asset-disposal", "asset-technical-report", "asset-disposal-recommendation"]) {
      const fields = getForm(id)!.sections.flatMap((section) => section.fields.map((field) => field.name));
      expect(fields).not.toContain("original_cost");
      expect(fields).not.toContain("book_value");
      expect(fields).not.toContain("sale_price");
      expect(fields).not.toContain("buyer");
    }
    const actualSale = getForm("asset-sale-record")!.sections.flatMap((section) => section.fields.map((field) => field.name));
    expect(actualSale).toEqual(expect.arrayContaining(["buyer", "sale_price", "payment_reference", "sale_approval_ref"]));
    expect(getForm("asset-financial-assessment")!.sections.flatMap((section) => section.fields.map((field) => field.name))).toContain("book_value");
  });
  it("tracks asset capitalization, maintenance and incident-specific fields", () => {
    const requiredById: Record<string, string[]> = {
      "asset-acquisition": ["purchase_price", "capitalized_cost", "ready_date", "useful_life"],
      "asset-maintenance": ["fault_description", "maintenance_type", "total_estimate", "expense_type"],
      "asset-damage-loss": ["incident_type", "incident_details", "insurance_reference", "book_value"],
    };
    for (const [id, required] of Object.entries(requiredById)) {
      const names = getForm(id)?.sections.flatMap((section) => section.fields.map((field) => field.name)) ?? [];
      expect(names).toEqual(expect.arrayContaining(required));
    }
  });
  it("uses unique IDs, codes, valid categories and all department groups", () => {
    expect(new Set(forms.map((form) => form.id)).size).toBe(forms.length);
    expect(new Set(forms.map((form) => form.code)).size).toBe(forms.length);
    for (const form of forms) expect(categories.some((category: { id: string }) => category.id === form.category)).toBe(true);
    for (const id of ["warehouse", "fleet", "operations", "hse", "projects", "it", "legal"]) {
      expect(forms.some((form) => form.category === id)).toBe(true);
    }
  });
  it("validates form field structures, approval routing and printable page allocation", () => {
    expect(new Set(categories.map((category) => category.id)).size).toBe(categories.length);
    for (const form of forms) {
      expect(form.title.trim()).not.toBe("");
      expect(form.code).toMatch(/^[A-Z]{2,4}-[A-Z]{2}-[0-9]{2}$/);
      expect(form.sections.some((section) => section.page === 2 && !section.approval)).toBe(true);
      for (const section of form.sections) {
        expect(section.title.trim()).not.toBe("");
        if (section.approval) expect(section.page).toBe(2);
        for (const field of section.fields) {
          expect(field.name.trim()).not.toBe("");
          expect(field.label.trim()).not.toBe("");
          if (field.type === "table") {
            expect(field.columns?.length).toBeGreaterThan(0);
            expect(field.rows ?? 0).toBeGreaterThan(0);
          }
          if (field.type === "select" || field.type === "checkboxes") {
            expect(field.options?.length).toBeGreaterThan(0);
          }
        }
      }
    }
  });
  it("keeps the financial request review order from the supplied reference", () => {
    expect(getForm("payment-request")?.sections.filter((s) => s.approval).map((s) => s.title)).toEqual([
      "الإدارة المالية", "الرئيس التنفيذي", "العضو المنتدب — القرار النهائي",
    ]);
  });
  it("allows a custom signer name and capacity in every approval", () => {
    for (const form of forms) {
      for (const section of formSignoffs(form)) {
        expect(section.fields.some((field) => field.name.endsWith("_name") && field.type === "text")).toBe(true);
        expect(section.fields.some((field) => field.name.endsWith("_capacity") && field.type === "text")).toBe(true);
        const capacity = section.fields.find((field) => field.name.endsWith("_capacity"));
        // A suggestion is not an already completed answer: recipients must be able to fill it.
        expect(capacity?.defaultValue).toBeUndefined();
        expect(capacity?.placeholder).toBe(section.title);
      }
    }
  });
  it("uses specialized fields for formerly generic IT and legal forms", () => {
    for (const id of ["it-access", "contract-review"]) {
      const form = getForm(id)!;
      const names = flattenFields(form.sections.flatMap((section) => section.fields)).map((field) => field.name);
      expect(names.some((name) => /^detail_\d+/.test(name))).toBe(false);
      expect(form.sections.length).toBeGreaterThanOrEqual(2);
    }
  });
});