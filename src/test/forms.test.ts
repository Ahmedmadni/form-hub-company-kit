import { describe, expect, it } from "vitest";
import { forms, getForm } from "@/lib/forms";

describe("Detailed administrative forms", () => {
  it("includes detailed fields and review sections for all eight forms", () => {
    expect(forms).toHaveLength(8);
    for (const form of forms) {
      expect(form.sections.filter((s) => s.page !== 2).length).toBeGreaterThanOrEqual(3);
      expect(form.sections.filter((s) => s.approval)).toHaveLength(3);
      expect(form.sections.flatMap((s) => s.fields).some((f) => f.type === "checkboxes")).toBe(true);
      const names = form.sections.flatMap((s) => s.fields.map((f) => f.name));
      expect(new Set(names).size).toBe(names.length);
    }
  });
  it("keeps the financial request review order from the supplied reference", () => {
    expect(getForm("payment-request")?.sections.filter((s) => s.approval).map((s) => s.title)).toEqual([
      "الإدارة المالية", "الرئيس التنفيذي", "العضو المنتدب — القرار النهائي",
    ]);
  });
});