import { describe, expect, it } from "vitest";
import { deriveFormValues, isDerivedField, isMoneyField, completeItemRow, calculatedTableColumn, normalizeNumericText, SAR_SYMBOL } from "@/lib/form-calculations";
import type { FormField } from "@/lib/forms";

describe("domain calculations", () => {
  it("calculates the job offer total wage", () => {
    expect(deriveFormValues("job-offer", {
      basic_salary: "10000",
      housing_allowance: "2500",
      transport_allowance: "1000",
      other_allowances: "500",
    })["total_wage"]).toBe("14000");
    expect(isDerivedField("job-offer", "total_wage")).toBe(true);
  });

  it("calculates final settlement as entitlements minus verified obligations", () => {
    expect(deriveFormValues("final-settlement", {
      unpaid_wages: "12000",
      leave_due: "3000",
      eosb: "15000",
      other_entitlements: "1000",
      loans: "2000",
      custody_due: "500",
      lawful_deductions: "500",
      other_deductions: "0",
    })["net_settlement"]).toBe("28000");
    expect(isDerivedField("final-settlement", "net_settlement")).toBe(true);
  });

  it("calculates acquisition cost and maintenance estimate", () => {
    expect(deriveFormValues("asset-acquisition", {
      purchase_price: "100000",
      transport: "5000",
      installation: "3000",
      other_direct: "2000",
    })["capitalized_cost"]).toBe("110000");
    expect(deriveFormValues("asset-maintenance", { parts: "1200", labor: "800" })["total"]).toBe("2000");
  });

  it("sums the training programme fee and travel into the total cost", () => {
    expect(deriveFormValues("training-request", { course_fee: "3500", travel_cost: "1800" })["training_total"]).toBe("5300");
    expect(deriveFormValues("training-request", { course_fee: "3500" })["training_total"]).toBeUndefined();
    expect(isDerivedField("training-request", "training_total")).toBe(true);
  });

  it("sums requested budget lines and leaves the total empty without lines", () => {
    expect(deriveFormValues("budget-request", {
      budget_lines: [
        ["صيانة مركبات", "50000", "20000", "30000", ""],
        ["قطع غيار", "80000", "65000", "25000", ""],
        ["", "", "", "", ""],
      ],
    })["budget_total"]).toBe("55000");
    expect(deriveFormValues("budget-request", { budget_lines: [["صيانة مركبات", "50000", "20000", "", ""]] })["budget_total"]).toBeUndefined();
    expect(isDerivedField("budget-request", "budget_total")).toBe(true);
  });

  it("completes the budget line balance after the request", () => {
    expect(completeItemRow(
      ["البند", "المعتمد الحالي", "المصروف حتى تاريخه", "المطلوب", "الرصيد بعد الطلب"],
      ["صيانة مركبات", "50000", "20000", "30000", ""],
    )).toEqual(["صيانة مركبات", "50000", "20000", "30000", "0"]);
    expect(completeItemRow(
      ["البند", "المعتمد الحالي", "المصروف حتى تاريخه", "المطلوب", "الرصيد بعد الطلب"],
      ["صيانة مركبات", "50000", "20000", "", ""],
    )[4]).toBe("");
  });

  it("uses the actual asset form field names for expected and realized gains", () => {
    expect(deriveFormValues("asset-financial-assessment", {
      original_cost: "100000",
      accumulated_depreciation: "60000",
      impairment: "0",
      estimated_market_value: "50000",
    })).toEqual({ book_value: "40000", expected_gain_loss: "10000" });
    expect(deriveFormValues("asset-sale-close", {
      original_cost: "100000",
      accumulated_depreciation: "60000",
      impairment: "0",
      net_sale_proceeds: "47000",
    })).toEqual({ book_value: "40000", gain_loss: "7000" });
  });

  it("derives debit and credit note values from lines and the VAT rate", () => {
    expect(deriveFormValues("debit-credit-note", {
      note_lines: [
        ["مرتجع قطع غيار", "2", "500", "1000", ""],
        ["فرق سعر", "", "", "600", ""],
      ],
      note_vat_rate: "15",
    })).toEqual({ note_net: "1600", note_vat: "240", note_total: "1840" });
    expect(deriveFormValues("debit-credit-note", { note_lines: [["مرتجع", "", "", "1000", ""]], note_vat_rate: "15" })["note_total"]).toBe("1150");
    expect(deriveFormValues("debit-credit-note", { note_lines: [["مرتجع", "", "", "1000", ""]] })["note_vat"]).toBeUndefined();
    expect(isDerivedField("debit-credit-note", "note_total")).toBe(true);
  });



  it("recalculates estimated purchase values and invoice note line amounts", () => {
    const request = ["الصنف", "الوحدة", "الكمية", "السعر التقديري", "الإجمالي"];
    expect(calculatedTableColumn(request)).toBe(4);
    expect(completeItemRow(request, ["متر مكعب", "م3", "3", "120.5", ""])[4]).toBe("361.5");
    expect(completeItemRow(["الوصف", "الكمية", "سعر الوحدة", "القيمة"], ["فاتورة", "2", "25", ""])[3]).toBe("50");
    expect(completeItemRow(request, ["متر مكعب", "م3", "3", "", "800"])[4]).toBe("");
  });

  it("avoids presenting a partial budget or invoice note as the full total", () => {
    expect(deriveFormValues("budget-request", { budget_lines: [
      ["A", "1000", "200", "200", ""], ["B", "500", "100", "", ""],
    ] })["budget_total"]).toBeUndefined();
    expect(deriveFormValues("debit-credit-note", { note_lines: [
      ["مرتجع", "1", "100", "100"], ["تعديل سعر", "", "", ""],
    ], note_vat_rate: "15" })["note_total"]).toBeUndefined();
  });

  it("recognizes Arabic digits and decimal separators in financial inputs", () => {
    expect(normalizeNumericText("١٬٢٣٤٫٥")).toBe("1234.5");
    expect(deriveFormValues("cash-advance", { amount: "١٢٠٠", installments: "٦" })["installment_amount"]).toBe("200");
  });


  it("calculates excavated geometric dimensions without equating them to certified quantities", () => {
    const cols = ["القطاع", "الطول (م)", "العرض (م)", "العمق (م)", "الحجم الهندسي (م³)"];
    expect(calculatedTableColumn(cols)).toBe(4);
    expect(completeItemRow(cols, ["A", "12", "2.5", "1.2", ""])[4]).toBe("36");
    expect(completeItemRow(cols, ["A", "12", "2.5", "", "999"])[4]).toBe("");
    expect(deriveFormValues("excavation-daily-measurement", {
      items: [["A", "12", "2.5", "1.2", ""], ["B", "4", "2", "1.25", ""]],
      contract_unit_rate: "18.75", survey_verified_m3: "40",
    })).toEqual({ geometric_volume_m3: "46", estimated_work_value: "862.5" });
    expect(deriveFormValues("excavation-daily-measurement", {
      items: [["A", "12", "2.5", "1.2", ""], ["B", "4", "", "1.25", ""]],
      contract_unit_rate: "18.75",
    })["estimated_work_value"]).toBeUndefined();
  });

  it("calculates haulage trips and geometric load volume separately from ticket verification", () => {
    const columns = ["رقم الشاحنة", "عدد الرحلات", "حمولة الرحلة التقديرية (م³)", "الكمية التقديرية (م³)", "مراجع التذاكر"];
    expect(calculatedTableColumn(columns)).toBe(3);
    expect(completeItemRow(columns, ["T1", "3", "14.5", "", "1001-1003"])[3]).toBe("43.5");
    expect(deriveFormValues("hauling-daily-log", {
      items: [["T1", "3", "14.5", "", "1001-1003"], ["T2", "2", "12", "", "1004-1005"]],
      haul_rate_per_m3: "8", ticket_verified_m3: "55",
    })).toEqual({ total_trips: "5", estimated_haul_volume_m3: "67.5", estimated_haul_cost: "540" });
    expect(deriveFormValues("hauling-daily-log", {
      items: [["T1", "2.5", "14", "", ""]],
    })["total_trips"]).toBeUndefined();
  });

  it("splits equipment engine, idle and scheduled downtime with no double-counting of fuel", () => {
    expect(deriveFormValues("equipment-daily-log", {
      hour_meter_start: "1500", hour_meter_end: "1508",
      idle_hours: "2", scheduled_hours: "10", downtime_hours: "2",
      hourly_rate_ex_fuel: "75", fuel_liters: "60", fuel_price_per_liter: "2",
      output_quantity_m3: "180",
    })).toEqual({
      engine_hours: "8", productive_hours: "6", available_hours: "8",
      fuel_cost: "120", operating_cost: "720",
      productivity_m3_per_hour: "30", unit_cost: "4",
    });
    expect(deriveFormValues("equipment-daily-log", {
      hour_meter_start: "1600", hour_meter_end: "1599", idle_hours: "0",
    })["engine_hours"]).toBeUndefined();
    expect(deriveFormValues("equipment-daily-log", {
      hour_meter_start: "1", hour_meter_end: "4", idle_hours: "5",
    })["productive_hours"]).toBeUndefined();
  });

  it("reports project daily progress without turning a projection into a payment certificate", () => {
    expect(deriveFormValues("project-daily-progress", {
      contract_quantity: "1000", completed_before: "350", planned_today: "100",
      actual_today: "120", unit_rate: "25", daily_direct_cost: "1800",
    })).toEqual({
      cumulative_completed: "470", remaining_quantity: "530", completion_percent: "47",
      estimated_completed_value: "11750", daily_variance_quantity: "20", daily_cost_per_unit: "15",
    });
    expect(deriveFormValues("project-daily-progress", {
      contract_quantity: "0", completed_before: "350", actual_today: "120",
    })["completion_percent"]).toBeUndefined();
    for (const name of ["engine_hours", "estimated_haul_volume_m3", "geometric_volume_m3", "completion_percent"]) {
      const formId = name === "engine_hours" ? "equipment-daily-log" :
        name === "estimated_haul_volume_m3" ? "hauling-daily-log" :
          name === "geometric_volume_m3" ? "excavation-daily-measurement" : "project-daily-progress";
      expect(isDerivedField(formId, name)).toBe(true);
    }
  });

  it("uses the Saudi Riyal sign code for explicit monetary fields", () => {
    const field: FormField = { name: "total_wage", label: "إجمالي الأجر (ر.س)", type: "number", monetary: true };
    expect(isMoneyField(field)).toBe(true);
    expect(SAR_SYMBOL.codePointAt(0)).toBe(0x20c1);
  });
});
