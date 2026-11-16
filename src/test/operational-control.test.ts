import { describe, expect, it } from "vitest";
import { forms } from "@/lib/forms";
import { deriveFormValues, completeItemRow, calculatedTableColumns } from "@/lib/form-calculations";
import { reviewStandaloneForm } from "@/lib/form-validation";
import { exportControlReference, parseControlReference, reviewControlReferences } from "@/lib/control-reference-review";

const clientColumns = forms.find((form) => form.id === "client-interim-certificate")!.sections.flatMap((section) => section.fields).find((field) => field.name === "items")!.columns!;
const supplierColumns = forms.find((form) => form.id === "supplier-three-way-match")!.sections.flatMap((section) => section.fields).find((field) => field.name === "items")!.columns!;

describe("four independent control documents", () => {
  it("values a client claim from period quantities and never subtracts the previous certificate again", () => {
    const input = { items: [["B1", "أعمال", "م³", "100", "20", "25", "0.335", "", ""]],
      current_deductions: "0", advance_recovery: "0", retention_amount: "0", invoice_vat_amount: "0" };
    expect(deriveFormValues("client-interim-certificate", input)).toMatchObject({
      period_gross: "1.68", cumulative_gross: "8.38", net_period_claim: "1.68",
    });
    expect(completeItemRow(clientColumns, input.items[0]!)[7]).toBe("1.68");
    expect(calculatedTableColumns(clientColumns)).toEqual([7, 8]);
    expect(deriveFormValues("client-interim-certificate", { items: input.items })["net_period_claim"]).toBeUndefined();
  });

  it("keeps proposed and approved change values apart, including negative duration", () => {
    const result = deriveFormValues("change-order-evaluation", {
      proposed_items: [["B1", "وصف", "م³", "10", "100", "12", "110", ""]],
      approved_items: [["B1", "م³", "10", "100", "11", "105", "", "CO1"]],
      current_completion_date: "2026-11-10", proposed_completion_date: "2026-11-15", approved_completion_date: "2026-11-08",
    });
    expect(result).toMatchObject({ proposed_value_impact: "320", approved_value_impact: "155",
      proposed_duration_impact_days: "5", approved_duration_impact_days: "-2" });
    expect(deriveFormValues("change-order-evaluation", {
      proposed_items: [["B1", "وصف", "م³", "10", "100", "12", "110", ""]],
    })["approved_value_impact"]).toBeUndefined();
  });

  it("holds invoice amount above the available order and received quantities", () => {
    const input = { items: [["P1", "قطعة", "10", "20", "5", "7", "22", "", "", "", "", ""]],
      invoice_vat_amount: "23.10" };
    expect(deriveFormValues("supplier-three-way-match", input)).toMatchObject({
      invoice_subtotal: "154", matched_subtotal: "100", held_subtotal: "54", invoice_total_with_vat: "177.1",
    });
    expect(completeItemRow(supplierColumns, input.items[0]!).slice(7)).toEqual(["2", "2", "154", "100", "54"]);
    expect(reviewStandaloneForm("supplier-three-way-match", {
      ...input, supplier_name: "مورد", supplier_id: "S1", invoice_number: "I1",
      purchase_order_ref: "PO1", goods_receipt_ref: "GR1", match_status: "مطابقة حسابية مكتملة",
    }).map((issue) => issue.code)).toContain("match-status-conflict");
  });

  it("keeps stock surplus and shortage separate without posting a ledger or inventory change", () => {
    const result = deriveFormValues("stock-count-adjustment", { items: [
      ["P1", "صنف أول", "قطعة", "10", "8", "", "3.5", "", "", "", ""],
      ["P2", "صنف ثان", "قطعة", "2", "4", "", "1.25", "", "", "", ""],
    ] });
    expect(result).toMatchObject({ surplus_value_total: "2.5", shortage_value_total: "7", net_count_value_difference: "-4.5" });
    expect(result).not.toHaveProperty("book_balance");
  });

  it("reports duplicate codes and incomplete evidence instead of treating an unfinished calculation as approved", () => {
    const issues = reviewStandaloneForm("stock-count-adjustment", {
      warehouse_location: "مخزن 1", cutoff_date: "2026-11-16", committee_lead: "لجنة",
      book_balance_source: "كشف", book_balance_reference: "REF",
      items: [["P1", "صنف", "قطعة", "10", "8", "", "3.5", "", "", "", ""],
        ["P1", "صنف", "قطعة", "10", "8", "", "3.5", "", "", "", ""]],
    });
    expect(issues.map((issue) => issue.code)).toEqual(expect.arrayContaining(["stock-duplicate:1", "stock-recount:0"]));
  });

  it("imports a checked reference, rejects tampering and spots a repeated client certificate", async () => {
    const input = { project_id: "P1", contract_reference: "C1", certificate_number: "4",
      period_start: "2026-11-01", period_end: "2026-11-10",
      items: [["B1", "أعمال", "م³", "100", "20", "25", "1", "", ""]] };
    const reference = await exportControlReference("client-interim-certificate", input);
    const parsed = await parseControlReference(JSON.stringify(reference));
    const findings = reviewControlReferences("client-interim-certificate", input, [parsed]);
    expect(findings.map((finding) => finding.code)).toContain("client-number-reused:0");
    await expect(parseControlReference(JSON.stringify({ ...reference,
      values: { ...reference.values, certificate_number: "5" },
    }))).rejects.toThrow();
  });
});
