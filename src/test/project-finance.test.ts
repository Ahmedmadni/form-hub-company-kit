import { describe, expect, it } from "vitest";
import { getForm } from "@/lib/forms";
import { calculatedTableColumn, calculatedTableColumns, completeItemRow, deriveFormValues, isDerivedField } from "@/lib/form-calculations";
import { reviewStandaloneForm } from "@/lib/form-validation";

describe("project finance standalone forms", () => {
  it("registers all project finance forms without workflow-dependent fields", () => {
    for (const id of ["subcontractor-certificate", "boq-quantity-survey", "project-cost-variance"]) {
      const form = getForm(id);
      expect(form).toBeDefined();
      expect(form!.sections.filter((section) => section.approval)).toHaveLength(1);
      expect(form!.sections.find((section) => section.approval)?.title).toContain("اختياري");
      expect(form!.sections.some((section) => section.supportingDocuments)).toBe(true);
      expect(form!.signatures).toEqual([]);
    }
  });

  it("computes only incremental documented subcontractor work — without double-subtracting previous statements", () => {
    const cols = ["بند العمل", "الوحدة", "كمية العقد", "الكمية السابقة الموثقة", "الكمية التراكمية الموثقة", "سعر الوحدة (ر.س)", "قيمة أعمال الفترة (ر.س)"];
    expect(calculatedTableColumn(cols)).toBe(6);
    expect(completeItemRow(cols, ["حفر", "م³", "600", "100", "180", "25", ""])[6]).toBe("2000");
    const values = {
      items: [
        ["حفر", "م³", "600", "100", "180", "25", ""],
        ["ترحيل", "م³", "400", "50", "90", "10", ""],
      ],
      retention_rate: "10",
      advance_recovery: "200",
      other_deductions: "50",
      invoice_vat_amount: "330",
    };
    expect(deriveFormValues("subcontractor-certificate", values)).toEqual({
      period_gross: "2400", retention_amount: "240", net_before_vat: "1910", period_payable: "2240",
    });
    expect(isDerivedField("subcontractor-certificate", "period_payable")).toBe(true);
  });

  it("leaves the subcontractor totals blank when lines or deductions are incomplete or inconsistent", () => {
    expect(deriveFormValues("subcontractor-certificate", {
      items: [["حفر", "م³", "100", "50", "40", "12", ""]],
      retention_rate: "10", advance_recovery: "0", other_deductions: "0",
    })["period_gross"]).toBeUndefined();
    const base = {
      items: [["حفر", "م³", "100", "0", "10", "12", ""]],
      retention_rate: "10", advance_recovery: "0", other_deductions: "0",
    };
    expect(deriveFormValues("subcontractor-certificate", base)["net_before_vat"]).toBe("108");
    expect(deriveFormValues("subcontractor-certificate", base)["period_payable"]).toBeUndefined();
    expect(deriveFormValues("subcontractor-certificate", { ...base, invoice_vat_amount: "0" })["period_payable"]).toBe("108");
    expect(deriveFormValues("subcontractor-certificate", {
      ...base, other_deductions: "300",
    })["net_before_vat"]).toBeUndefined();
  });

  it("calculates per-sector survey quantities only for one BOQ item and one unit", () => {
    const columns = ["القطاع", "الكمية السابقة المثبتة", "كمية الفترة المقاسة", "التراكمي المحسوب", "مرجع الرفع"];
    expect(calculatedTableColumns(columns)).toEqual([3]);
    expect(completeItemRow(columns, ["A", "100", "30", "", "SUR-1"])[3]).toBe("130");
    expect(deriveFormValues("boq-quantity-survey", {
      items: [["A", "100", "30", "", "SUR-1"], ["B", "50", "20", "", "SUR-2"]],
      contract_quantity: "300",
    })).toEqual({
      prior_quantity_total: "150", period_quantity_total: "50",
      cumulative_quantity_total: "200", quantity_remaining: "100",
    });
    expect(deriveFormValues("boq-quantity-survey", {
      items: [["A", "100", "30", ""], ["B", "50", "", ""]],
      contract_quantity: "300",
    })["period_quantity_total"]).toBeUndefined();
  });

  it("calculates forecast cost from actual plus unspent commitments plus uncommitted remainder", () => {
    const cols = ["بند التكلفة", "الموازنة (ر.س)", "الفعلي (ر.س)", "التزامات غير مصروفة (ر.س)",
      "أعمال متبقية غير ملتزم بها (ر.س)", "التكلفة المتوقعة عند الإقفال (ر.س)", "انحراف الموازنة (ر.س)"];
    expect(calculatedTableColumns(cols)).toEqual([5, 6]);
    expect(completeItemRow(cols, ["معدات", "10000", "4000", "2000", "1500", "", ""]).slice(5)).toEqual(["7500", "2500"]);
    const result = deriveFormValues("project-cost-variance", {
      items: [
        ["معدات", "10000", "4000", "2000", "1500", "", ""],
        ["نقل", "5000", "3500", "1000", "1000", "", ""],
      ],
    });
    expect(result).toEqual({
      budget_total: "15000", actual_total: "7500", open_commitments_total: "3000",
      uncommitted_remaining_total: "2500", forecast_total: "13000",
      budget_variance: "2000", budget_variance_pct: "13.33",
    });
    expect(isDerivedField("project-cost-variance", "forecast_total")).toBe(true);
  });

  it("does not show a falsely complete forecast when a cost line is partial or budget is zero", () => {
    expect(deriveFormValues("project-cost-variance", {
      items: [["معدات", "100", "25", "10", "5", "", ""], ["نقل", "50", "10", "", "5", "", ""]],
    })["forecast_total"]).toBeUndefined();
    expect(deriveFormValues("project-cost-variance", {
      items: [["معدات", "0", "25", "10", "5", "", ""]],
    })["budget_variance_pct"]).toBeUndefined();
  });

  it("detects overspending, undocumented quantity increases, and incomplete invoice VAT", () => {
    const cost = reviewStandaloneForm("project-cost-variance", {
      project_name: "P", report_date: "2026-11-12",
      items: [["حفارات", "1000", "1500", "0", "0", "", ""]],
    });
    expect(cost.some((issue) => issue.code === "forecast-over-budget" && issue.severity === "warning")).toBe(true);

    const survey = reviewStandaloneForm("boq-quantity-survey", {
      project_name: "P", measurement_date: "2026-11-12",
      boq_item_ref: "BOQ-2", measurement_unit: "م³",
      contract_quantity: "100", items: [["A", "80", "30", "", ""]],
    });
    expect(survey.some((issue) => issue.code === "over-boq" && issue.severity === "warning")).toBe(true);

    const subcontractor = reviewStandaloneForm("subcontractor-certificate", {
      project_name: "P", subcontractor_name: "مقاول تجريبي", period_end: "2026-11-12",
      items: [["حفر", "م³", "100", "50", "60", "20", ""]],
      retention_rate: "0", advance_recovery: "0", other_deductions: "0",
    });
    expect(subcontractor.some((issue) => issue.code === "vat-document" && issue.severity === "error")).toBe(true);
  });
});
