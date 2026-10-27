import { describe, expect, it } from "vitest";
import { deriveFormValues, isDerivedField, isMoneyField, SAR_SYMBOL } from "@/lib/form-calculations";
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

  it("uses the Saudi Riyal sign code for explicit monetary fields", () => {
    const field: FormField = { name: "total_wage", label: "إجمالي الأجر (ر.س)", type: "number", monetary: true };
    expect(isMoneyField(field)).toBe(true);
    expect(SAR_SYMBOL.codePointAt(0)).toBe(0x20c1);
  });
});
