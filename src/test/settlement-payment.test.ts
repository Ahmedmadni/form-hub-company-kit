import { describe, expect, it } from "vitest";
import { getForm } from "@/lib/forms";
import { localizedHRForm } from "@/lib/hr-localization";
import { deriveFormValues } from "@/lib/form-calculations";
import { settlementLeadWorkingDays, settlementPaymentForm } from "@/lib/settlement-payment-spec";

describe("HR-ES-01 settlement rules", () => {
  it("retains the complete reference definition rather than appending generic approvals", () => {
    expect(localizedHRForm(settlementPaymentForm, "ar")).toBe(settlementPaymentForm);
    expect(getForm("final-settlement")).toBe(settlementPaymentForm);
    expect(settlementPaymentForm.sections).toHaveLength(9);
  });
  it("provides five individually completed and dated follow-up stages", () => {
    const stages = settlementPaymentForm.sections[0]?.fields.find((field) => field.name === "followup_stages")?.entries;
    expect(stages).toHaveLength(5);
    expect(stages?.every((stage) => stage.fields[0]?.type === "checkboxes" && stage.fields[1]?.type === "date")).toBe(true);
  });
  it("requires five working days after document completion", () => {
    expect(settlementLeadWorkingDays).toBe(5);
  });
  it("has ten independent document decisions and seven independent review checks", () => {
    expect(settlementPaymentForm.sections[5]?.fields[0]?.entries).toHaveLength(10);
    expect(settlementPaymentForm.sections[6]?.fields[0]?.entries).toHaveLength(7);
  });
  it("provides three signoffs with editable capacities", () => {
    const signoffs = settlementPaymentForm.sections[8]?.fields[0]?.entries;
    expect(signoffs).toHaveLength(3);
    expect(signoffs?.map((signoff) => signoff.fields[1]?.name)).toEqual(["hr_prepare_capacity", "finance_review_capacity", "finance_approve_capacity"]);
    expect(signoffs?.every((signoff) => signoff.fields[1]?.readOnly !== true)).toBe(true);
  });
  it("subtracts all four deductions including other deductions", () => {
    expect(deriveFormValues("final-settlement", { unpaid_wages: "3000", eosb: "4000", leave_due: "1000", other_entitlements: "500", loans: "100", custody_due: "50", lawful_deductions: "100", other_deductions: "250" })).toEqual({ total_entitlements: "8500", total_deductions: "500", net_settlement: "8000" });
  });
  it("does not assume missing deductions are zero or calculate legal severance", () => {
    expect(deriveFormValues("final-settlement", { unpaid_wages: "3000", eosb: "4000", leave_due: "1000", other_entitlements: "500", loans: "0", custody_due: "0", lawful_deductions: "0" })["net_settlement"]).toBeUndefined();
    expect(deriveFormValues("final-settlement", { basic_salary: "5000", service_years: "10" })["eosb"]).toBeUndefined();
  });
  it("sums the four salary components", () => {
    expect(deriveFormValues("final-settlement", { basic_salary: "5000", housing_allowance: "1500", transport_allowance: "500", other_allowances: "200" })["total_wage"]).toBe("7200");
  });
  it("keeps nested field identifiers unchanged when changing language", () => {
    const english = localizedHRForm(settlementPaymentForm, "en");
    expect(english.sections[8]?.fields[0]?.entries?.[0]?.fields[1]?.name).toBe("hr_prepare_capacity");
    expect(english.sections[5]?.fields[0]?.entries?.[0]?.fields[0]?.optionsEn).toEqual(["Available", "Unavailable"]);
  });
});