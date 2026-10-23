import { describe, expect, it } from "vitest";
import { categories, forms, getForm } from "@/lib/forms";

describe("Detailed administrative forms", () => {
  it("includes detailed fields and review sections for all forty-two forms", () => {
    expect(forms).toHaveLength(42);
    for (const form of forms) {
      expect(form.sections.filter((s) => s.page !== 2).length).toBeGreaterThanOrEqual(3);
      expect(form.sections.filter((s) => s.approval)).toHaveLength(3);
      expect(form.sections.flatMap((s) => s.fields).some((f) => f.type === "checkboxes")).toBe(true);
      const names = form.sections.flatMap((s) => s.fields.map((f) => f.name));
      expect(new Set(names).size).toBe(names.length);
    }
  });
  it("includes fixed asset workflow forms with accounting and approval information", () => {
    const ids = ["asset-disposal", "asset-sale", "asset-transfer", "asset-inventory", "asset-acquisition", "asset-maintenance", "asset-damage-loss"];
    for (const id of ids) {
      const form = getForm(id);
      expect(form).toBeDefined();
      expect(form?.category).toBe("assets");
      expect(form?.sections.filter((section) => section.approval)).toHaveLength(3);
    }
    for (const id of ["asset-disposal", "asset-sale"]) {
      const names = getForm(id)?.sections.flatMap((section) => section.fields.map((field) => field.name)) ?? [];
      expect(names).toEqual(expect.arrayContaining(["original_cost", "accumulated_depreciation", "book_value"]));
    }
    const saleNames = getForm("asset-sale")?.sections.flatMap((section) => section.fields.map((field) => field.name));
    expect(saleNames).toEqual(expect.arrayContaining(["offer_value", "buyer", "payment_method"]));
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
  it("keeps the financial request review order from the supplied reference", () => {
    expect(getForm("payment-request")?.sections.filter((s) => s.approval).map((s) => s.title)).toEqual([
      "الإدارة المالية", "الرئيس التنفيذي", "العضو المنتدب — القرار النهائي",
    ]);
  });
  it("allows a custom signer name and capacity in every approval", () => {
    for (const form of forms) {
      for (const section of form.sections.filter((section) => section.approval)) {
        expect(section.fields.some((field) => field.name.endsWith("_name") && field.type === "text")).toBe(true);
        expect(section.fields.some((field) => field.name.endsWith("_capacity") && field.type === "text")).toBe(true);
        const capacity = section.fields.find((field) => field.name.endsWith("_capacity"));
        // A suggestion is not an already completed answer: recipients must be able to fill it.
        expect(capacity?.defaultValue).toBeUndefined();
        expect(capacity?.placeholder).toBe(section.title);
      }
    }
  });
  it("gives every form at least four detailed sections and supplementary documentation", () => {
    for (const form of forms) {
      expect(form.sections.filter((section) => section.page !== 2).length).toBeGreaterThanOrEqual(4);
      expect(form.sections.find((section) => section.title === "البيانات التكميلية والتوثيق")?.fields.length).toBeGreaterThanOrEqual(4);
    }
  });
});