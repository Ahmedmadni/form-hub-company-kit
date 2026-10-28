import { describe, expect, it } from "vitest";
import { forms, getForm } from "@/lib/forms";
import { localizedHRForm } from "@/lib/hr-localization";
import { deriveFormValues, isDerivedField, isMoneyField, tableMoneyColumn, completeItemRow, SAR_SYMBOL } from "@/lib/form-calculations";
import { formPolicies } from "@/lib/form-policies";

describe("Saudi bilingual HR and financial templates", () => {
  it("covers all existing and new HR forms in both languages without mutating stored values", () => {
    const hr = forms.filter((form) => form.category === "hr");
    expect(hr).toHaveLength(20);
    for (const form of hr) {
      const originalName = form.title;
      const english = localizedHRForm(form, "en");
      const arabic = localizedHRForm(form, "ar");
      expect(arabic.title).toBe(form.title);
      expect(arabic.sections.length).toBeGreaterThanOrEqual(form.sections.length);
      expect(english.title).not.toBe(originalName);
      expect(english.title).toMatch(/[A-Za-z]/);
      expect(english.sections.length).toBe(form.sections.length);
      for (let i = 0; i < form.sections.length; i++) {
        const fields = english.sections[i]!.fields;
        expect(fields.length).toBe(form.sections[i]!.fields.length);
        expect(english.sections[i]!.title).toMatch(/[A-Za-z]/);
        for (let j = 0; j < fields.length; j++) {
          expect(fields[j]!.name).toBe(form.sections[i]!.fields[j]!.name);
          expect(fields[j]!.label).toMatch(/[A-Za-z]/);
          expect(fields[j]!.options?.length).toBe(form.sections[i]!.fields[j]!.options?.length);
        }
      }
      expect(form.title).toBe(originalName);
      expect(formPolicies[form.id]).toBeDefined();
    }
  });
  it("keeps Arabic HR choice labels Arabic and English options aligned to their saved Arabic values", () => {
    const form = getForm("leave-request")!;
    const ar = localizedHRForm(form, "ar");
    const en = localizedHRForm(form, "en");
    const original = ar.sections.flatMap((section) => section.fields).find((field) => field.name === "leave_type")!;
    const translated = en.sections.flatMap((section) => section.fields).find((field) => field.name === "leave_type")!;
    expect(original.labelEn).toBeUndefined();
    expect(original.options).toEqual(translated.options);
    expect(translated.optionsEn?.length).toBe(original.options?.length);
    expect(translated.optionsEn?.[0]).not.toBe(original.options?.[0]);
    expect(original.options?.[0]).toMatch(/[ء-ي]/);
    expect(translated.optionsEn?.[0]).toMatch(/[A-Za-z]/);
  });
  it("calculates arithmetic totals but not legal severance entitlement", () => {
    expect(deriveFormValues("business-trip", { travel_cost:"100.5", housing_cost:"80", allowance:"20" })["total"]).toBe("200.5");
    expect(deriveFormValues("cash-advance", { amount:"1200", installments:"6" })["installment_amount"]).toBe("200");
    expect(deriveFormValues("expense-settlement", { advanced_amount:"1350", approved_amount:"1200" })["difference"]).toBe("150");
    expect(deriveFormValues("cash-advance", { amount:"1200", installments:"0" })["installment_amount"]).toBeUndefined();
    expect(deriveFormValues("asset-financial-assessment", { original_cost:"100000", accumulated_depreciation:"60000", impairment:"5000" })["book_value"]).toBe("35000");
    expect(deriveFormValues("asset-sale-close", { original_cost:"100000", accumulated_depreciation:"60000", impairment:"5000", net_sale_proceeds:"40000" })["gain_loss"]).toBe("5000");
    expect(deriveFormValues("job-offer", { basic_salary:"5000", housing_allowance:"1500", transport_allowance:"500", other_allowances:"0" })["total_wage"]).toBe("7000");
    expect(deriveFormValues("final-settlement", { unpaid_wages:"3000", leave_due:"1000", eosb:"4000", other_entitlements:"500", loans:"250", custody_due:"0", lawful_deductions:"0", other_deductions:"0" })["net_settlement"]).toBe("8250");
    expect(deriveFormValues("final-settlement", { unpaid_wages:"3000" })["net_settlement"]).toBeUndefined();
    expect(isDerivedField("asset-damage-loss", "book_value")).toBe(false);
  });
  it("sums approved procurement line arithmetic while requiring a selected tax rate", () => {
    const cols = ["الصنف", "الوحدة", "الكمية", "سعر الوحدة", "الإجمالي"];
    expect(completeItemRow(cols, ["Oil", "L", "4", "20", ""])[4]).toBe("80");
    expect(completeItemRow(cols, ["Oil", "L", "4", "", "75"])[4]).toBe("");
    const values = {
      items:[["Oil", "L", "4", "20", "80"],["Bolts", "pcs", "3", "15", "45"]],
      discount:"25", vat_rate:"15",
    };
    expect(deriveFormValues("purchase-order", values)).toEqual(expect.objectContaining({
      subtotal:"125",vat_amount:"15",total:"115",
    }));
    expect(deriveFormValues("purchase-order", { ...values, vat_rate:"" })["total"]).toBeUndefined();
  });
  it("shows U+20C1 only for money rather than all numeric identifiers, quantities or dates", () => {
    expect(SAR_SYMBOL.codePointAt(0)).toBe(0x20c1);
    expect(isMoneyField({ name:"amount",label:"المبلغ",type:"number" })).toBe(true);
    expect(isMoneyField({ name:"hr_11_3",label:"Unpaid wages (SAR)",type:"number" })).toBe(true);
    expect(isMoneyField({ name:"days",label:"عدد الأيام",type:"number" })).toBe(false);
    expect(isMoneyField({ name:"vat_rate",label:"نسبة الضريبة (%)",type:"number" })).toBe(false);
    expect(isMoneyField({ name:"employee_id",label:"Employee ID",type:"number" })).toBe(false);
    expect(tableMoneyColumn("سعر الوحدة")).toBe(true);
    expect(tableMoneyColumn("الكمية")).toBe(false);
  });
  it("keeps legal notices on disciplinary and termination drafts", () => {
    for (const id of ["written-warning","disciplinary-hearing","mutual-termination","termination-notice","dismissal-review","final-settlement"]) {
      const form = getForm(id)!;
      expect(form.notice).toBeTruthy();
      expect(form.noticeEn).toBeTruthy();
    }
  });
});
