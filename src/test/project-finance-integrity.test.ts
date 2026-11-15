import { describe, expect, it } from "vitest";
import { completeItemRow, deriveFormValues } from "@/lib/form-calculations";
import { reviewStandaloneForm } from "@/lib/form-validation";

const subcontractColumns = [
  "البند / وصف العمل", "الوحدة", "كمية العقد", "الكمية السابقة الموثقة",
  "الكمية التراكمية الموثقة", "سعر الوحدة (ر.س)", "قيمة أعمال الفترة (ر.س)",
];
const boqColumns = [
  "القطاع / الموقع", "الكمية السابقة الموثقة", "كمية الفترة المقاسة",
  "التراكمي المحسوب", "مرجع الرفع",
];
const surveyedColumns = [
  "القطاع / الموقع", "الكمية السابقة المثبتة", "كمية الفترة المقاسة",
  "التراكمي المحسوب", "مرجع الرفع",
];
const costColumns = [
  "بند التكلفة", "الموازنة (ر.س)", "الفعلي (ر.س)",
  "التزامات غير مصروفة (ر.س)", "أعمال متبقية غير ملتزم بها (ر.س)",
  "التكلفة المتوقعة عند الإقفال (ر.س)", "انحراف الموازنة (ر.س)",
];

describe("Phase 13 — project finance numerical integrity", () => {
  it("sums printed subcontractor line amounts, not an undisclosed unrounded gross", () => {
    const items = [
      ["حفر", "م³", "100", "0", "1", "0.335", ""],
      ["ردم", "م³", "100", "0", "1", "0.335", ""],
    ];
    expect(items.map(row => completeItemRow(subcontractColumns, row)[6]))
      .toEqual(["0.34", "0.34"]);
    expect(deriveFormValues("subcontractor-certificate", {
      items, retention_rate: "10", advance_recovery: "0",
      other_deductions: "0", invoice_vat_amount: "0",
    })).toEqual({
      period_gross: "0.68", retention_amount: "0.07",
      net_before_vat: "0.61", period_payable: "0.61",
    });
  });

  it("withholds subcontractor gross from missing measurement units or incomplete lines", () => {
    const base = {
      retention_rate: "0", advance_recovery: "0",
      other_deductions: "0", invoice_vat_amount: "0",
    };
    const items = [["حفر", "", "100", "0", "10", "5", ""]];
    expect(deriveFormValues("subcontractor-certificate", { ...base, items }))
      .toEqual({});
    expect(reviewStandaloneForm("subcontractor-certificate", { ...base, items })
      .some(issue => issue.code === "subcontract-unit:0")).toBe(true);
  });

  it("never subtracts prior certificates again after taking quantity differences", () => {
    expect(deriveFormValues("subcontractor-certificate", {
      items: [["نقل", "م³", "800", "240", "270", "22", ""]],
      retention_rate: "0", advance_recovery: "0", other_deductions: "0",
      invoice_vat_amount: "0",
    })).toEqual({
      period_gross: "660", retention_amount: "0",
      net_before_vat: "660", period_payable: "660",
    });
  });

  it("reconciles BOQ per-sector cumulative quantities to three decimals", () => {
    const items = [
      ["قطاع A", "0.0005", "0.0005", "", "SUR-1"],
      ["قطاع B", "0.0005", "0.0005", "", "SUR-2"],
    ];
    expect(items.map(row => completeItemRow(surveyedColumns, row)[3]))
      .toEqual(["0.002", "0.002"]);
    expect(deriveFormValues("boq-quantity-survey", {
      items, contract_quantity: "0.01",
    })).toEqual({
      prior_quantity_total: "0.002",
      period_quantity_total: "0.002",
      cumulative_quantity_total: "0.004",
      quantity_remaining: "0.006",
    });
  });

  it("flags repeated BOQ locations as review warnings, rather than double-counting silently", () => {
    const issues = reviewStandaloneForm("boq-quantity-survey", {
      project_name: "P", measurement_date: "2026-11-15", boq_item_ref: "B-3",
      measurement_unit: "م³", contract_quantity: "200",
      items: [["A1", "10", "2", "", "S-1"], [" A1 ", "15", "3", "", "S-2"]],
    });
    expect(issues.some(issue =>
      issue.code === "boq-duplicate-sector:1" && issue.severity === "warning")).toBe(true);
  });

  it("reconciles all project cost components and variance from rounded line inputs", () => {
    const items = [
      ["معدات", "0.335", "0.335", "0.335", "0.335", "", ""],
      ["ترحيل", "0.335", "0.335", "0.335", "0.335", "", ""],
    ];
    expect(items.map(row => completeItemRow(costColumns, row).slice(5)))
      .toEqual([["1.02", "-0.68"], ["1.02", "-0.68"]]);
    expect(deriveFormValues("project-cost-variance", { items })).toEqual({
      budget_total: "0.68", actual_total: "0.68",
      open_commitments_total: "0.68", uncommitted_remaining_total: "0.68",
      forecast_total: "2.04", budget_variance: "-1.36",
      budget_variance_pct: "-200",
    });
  });

  it("warns about later cutoff dates and duplicate cost categories without blocking exports", () => {
    const issues = reviewStandaloneForm("project-cost-variance", {
      project_name: "P", report_date: "2026-11-15", cutoff_date: "2026-11-17",
      budget_version: "V3",
      items: [
        ["معدات", "100", "25", "10", "5", "", ""],
        [" معدات ", "80", "20", "10", "5", "", ""],
      ],
    });
    expect(issues.some(issue => issue.code === "cost-cutoff-after-report" &&
      issue.severity === "warning")).toBe(true);
    expect(issues.some(issue => issue.code === "cost-duplicate:1" &&
      issue.severity === "warning")).toBe(true);
  });

  it("warns about repeated subcontractor descriptions without claiming a contractual error", () => {
    const issues = reviewStandaloneForm("subcontractor-certificate", {
      project_name: "P", subcontractor_name: "مقاول", subcontract_reference: "SC1",
      period_end: "2026-11-15", boq_measurement_ref: "SUR",
      items: [
        ["حفر", "م³", "100", "10", "20", "10", ""],
        [" حفر ", "م³", "100", "20", "30", "10", ""],
      ],
    });
    expect(issues.some(issue =>
      issue.code === "subcontract-duplicate:1" && issue.severity === "warning")).toBe(true);
  });
});
