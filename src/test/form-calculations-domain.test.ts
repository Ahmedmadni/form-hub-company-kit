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

  it("uses the Saudi Riyal sign code for explicit monetary fields", () => {
    const field: FormField = { name: "total_wage", label: "إجمالي الأجر (ر.س)", type: "number", monetary: true };
    expect(isMoneyField(field)).toBe(true);
    expect(SAR_SYMBOL.codePointAt(0)).toBe(0x20c1);
  });
});
