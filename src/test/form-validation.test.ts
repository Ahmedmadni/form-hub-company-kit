import { describe, expect, it } from "vitest";
import { isValidSaudiIban, reviewStandaloneForm } from "@/lib/form-validation";

describe("standalone form review (without approval routing)", () => {
  it("accepts a verified Saudi IBAN and rejects a malformed number", () => {
    expect(isValidSaudiIban("SA0380000000608010167519")).toBe(true);
    expect(isValidSaudiIban("SA0480000000608010167519")).toBe(false);
    expect(isValidSaudiIban("SA038")).toBe(false);
  });
  it("checks transfer payment data without preventing paper or PDF output", () => {
    const issues = reviewStandaloneForm("payment-request", {
      request_type: "سداد مورد / مقاول", payment_method: "تحويل بنكي",
      beneficiary: "مورد تجريبي", amount: "-300", purpose: "فاتورة خدمات",
      iban: "SA0480000000608010167519",
    });
    expect(issues.map((issue) => issue.code)).toEqual(expect.arrayContaining([
      "invalid:amount", "iban", "invoice-reference",
    ]));
    expect(issues.some((issue) => issue.severity === "warning")).toBe(true);
  });
  it("identifies incomplete procurement rows, invalid rates and oversized discounts", () => {
    const issues = reviewStandaloneForm("purchase-order", {
      supplier: "مورد تجريبي", items: [["مواسير", "قطعة", "2", "100", ""], ["وصلات", "قطعة", "0", "30", ""]],
      discount: "300", vat_rate: "120",
    });
    expect(issues.map((issue) => issue.code)).toEqual(expect.arrayContaining([
      "quantity:1", "vat-range", "discount-over",
    ]));
  });
  it("never presumes the Saudi VAT rate and accepts an explicit zero rate", () => {
    const issues = reviewStandaloneForm("purchase-order", {
      supplier: "مورد", items: [["عنصر", "قطعة", "1", "200", "200"]],
      vat_rate: "0", discount: "0",
    });
    expect(issues.some((issue) => issue.severity === "error")).toBe(false);
  });
  it("warns about negative project budget without claiming central budget enforcement", () => {
    const issues = reviewStandaloneForm("budget-request", {
      budget_lines: [["وقود", "500", "450", "200", ""]],
    });
    expect(issues.some((issue) => issue.code === "budget-negative:0" && issue.severity === "warning")).toBe(true);
  });

  it("flags impossible excavation, hauling and equipment readings", () => {
    expect(reviewStandaloneForm("equipment-daily-log", {
      project_name: "P1", work_date: "2026-11-12", equipment_id: "EX-01",
      hour_meter_start: "950", hour_meter_end: "942", idle_hours: "8",
      scheduled_hours: "10", downtime_hours: "11",
    }).map((issue) => issue.code)).toEqual(expect.arrayContaining([
      "meter-backwards", "downtime-hours",
    ]));
    expect(reviewStandaloneForm("excavation-daily-measurement", {
      project_name: "P1", work_date: "2026-11-12",
      items: [["Sector A", "12", "", "2", ""]],
    }).map((issue) => issue.code)).toContain("excavation-size:0:2");
    expect(reviewStandaloneForm("hauling-daily-log", {
      project_name: "P1", work_date: "2026-11-12",
      source_location: "A", destination_location: "B",
      items: [["Truck 3", "2.5", "15", "", ""]],
    }).map((issue) => issue.code)).toContain("hauling-trips:0");
  });

  it("distinguishes over-contract production from a certified invoice", () => {
    const warnings = reviewStandaloneForm("project-daily-progress", {
      project_name: "P1", work_date: "2026-11-12", boq_item_ref: "BOQ-1", unit: "م³",
      contract_quantity: "100", completed_before: "85", actual_today: "20", unit_rate: "40",
    });
    expect(warnings.some((issue) => issue.code === "over-contract" && issue.severity === "warning")).toBe(true);
    expect(warnings.some((issue) => issue.code === "progress-evidence")).toBe(true);
    expect(warnings.some((issue) => issue.severity === "error")).toBe(false);
  });

});
