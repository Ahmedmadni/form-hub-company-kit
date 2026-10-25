import { describe, expect, it } from "vitest";
import { paginateDocumentBlocks } from "@/lib/document-pagination";
import { localizedHRForm } from "@/lib/hr-localization";
import { getForm } from "@/lib/forms";

describe("Space-aware document signoffs", () => {
  it("keeps signatures below content when there is available space", () => {
    expect(paginateDocumentBlocks([350, 100, 180], 800)).toEqual([[0, 1, 2]]);
  });
  it("continues an entire signoff on the next page only when needed", () => {
    expect(paginateDocumentBlocks([650, 100, 180], 800)).toEqual([[0, 1], [2]]);
  });
  it("includes a petty-cash cost center", () => {
    const base = getForm("petty-cash");
    if (!base) throw new Error("Missing petty cash");
    expect(localizedHRForm(base, "ar").sections.flatMap((s) => s.fields).some((f) => f.name === "cost_center")).toBe(true);
  });
  it("includes expected expenses with an editable amount column", () => {
    const base = getForm("petty-cash");
    if (!base) throw new Error("Missing petty cash");
    const table = localizedHRForm(base, "ar").sections.flatMap((s) => s.fields).find((f) => f.name === "expected_expenses");
    expect(table?.type).toBe("table");
    expect(table?.columns).toContain("المبلغ المتوقع (ر.س)");
  });
  it("requires requester, budget responsible, then authorized approval without duplicate signatures", () => {
    const base = getForm("petty-cash");
    if (!base) throw new Error("Missing petty cash");
    const form = localizedHRForm(base, "ar");
    expect(form.signatures).toEqual(["طالب العهدة"]);
    expect(form.sections.filter((s) => s.approval).map((s) => s.title)).toEqual([
      "الإدارة المالية — مسؤول الموازنة / مراجعة التغطية",
      "الإدارة المالية / صاحب الصلاحية — اعتماد العهدة",
    ]);
    expect(form.sections.filter((s) => s.approval).every((s) => s.fields.some((f) => f.name.endsWith("_signature")))).toBe(true);
  });
});