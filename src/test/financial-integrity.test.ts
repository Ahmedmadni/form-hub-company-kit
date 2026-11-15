import { describe, expect, it } from "vitest";
import { deriveFormValues, completeItemRow } from "@/lib/form-calculations";
import { reviewStandaloneForm } from "@/lib/form-validation";
import { normalizeFormValues } from "@/lib/form-entry";
import { getForm } from "@/lib/forms";

const line = (desc: string, qty: string, price: string) => [desc, "حبة", qty, price, ""];

describe("Financial line-item and tax integrity", () => {
  it("reconciles displayed procurement line rounding with the document subtotal", () => {
    const cols = ["الصنف / الوصف", "الوحدة", "الكمية", "سعر الوحدة", "الإجمالي"];
    const rows = [line("A", "1", "0.335"), line("B", "1", "0.335")];
    expect(rows.map(row => completeItemRow(cols, row)[4])).toEqual(["0.34", "0.34"]);
    expect(deriveFormValues("purchase-order", { items: rows, vat_rate: "15" }))
      .toEqual({ subtotal: "0.68", vat_amount: "0.1", total: "0.78" });
  });

  it("rejects incomplete and negative priced lines rather than publishing partial totals", () => {
    for (const rows of [
      [line("A", "2", "10"), line("", "2", "10")],
      [line("A", "-2", "10")], [line("A", "2", "-10")],
      [line("A", "0", "10")], [line("A", "2", "")],
    ]) {
      const result = deriveFormValues("purchase-order", { items: rows, vat_rate: "15" });
      expect(result["subtotal"]).toBeUndefined();
      expect(result["total"]).toBeUndefined();
    }
    expect(deriveFormValues("purchase-request", {
      items: [line("A", "2", "10"), line("B", "2", "")],
    })["estimated_total"]).toBeUndefined();
  });

  it("never uses stale subtotal or invalid rate/discount to derive a payable figure", () => {
    expect(deriveFormValues("purchase-order", { subtotal: "999", vat_rate: "15" }))
      .toEqual({});
    for (const settings of [
      { vat_rate: "-1", discount: "0" },
      { vat_rate: "101", discount: "0" },
      { vat_rate: "bad", discount: "0" },
      { vat_rate: "15", discount: "-1" },
      { vat_rate: "15", discount: "150" },
      { vat_rate: "15", discount: "bad" },
    ]) {
      const result = deriveFormValues("price-quotation", { items: [line("A", "2", "50")], ...settings });
      expect(result["subtotal"]).toBe("100");
      expect(result["total"]).toBeUndefined();
      expect(result["vat_amount"]).toBeUndefined();
    }
    expect(deriveFormValues("purchase-order", {
      items: [line("A", "2", "50")], vat_rate: "0",
    })).toEqual({ subtotal: "100", vat_amount: "0", total: "100" });
  });

  it("keeps budget totals blank on negative requests", () => {
    expect(deriveFormValues("budget-request", {
      budget_lines: [["وقود", "500", "200", "-10", ""]],
    })["budget_total"]).toBeUndefined();
  });

  it("derives credit-note VAT from the rounded displayed tax and never from stale inputs", () => {
    expect(deriveFormValues("debit-credit-note", {
      note_lines: [["تعديل", "", "", "0.335"]], note_vat_rate: "15",
    })).toEqual({ note_net: "0.34", note_vat: "0.05", note_total: "0.39" });
    expect(deriveFormValues("debit-credit-note", { note_net: "400", note_vat_rate: "15" })).toEqual({});
    for (const invalid of ["-5", "101", "bad"]) {
      expect(deriveFormValues("debit-credit-note", {
        note_lines: [["تعديل", "", "", "100"]], note_vat_rate: invalid,
      })["note_total"]).toBeUndefined();
    }
  });

  it("refuses stale or incomplete value-by-quantity note totals", () => {
    expect(deriveFormValues("debit-credit-note", {
      note_lines: [["مرتجع", "2", "50", "99999"]], note_vat_rate: "15",
    })).toEqual({ note_net: "100", note_vat: "15", note_total: "115" });
    expect(deriveFormValues("debit-credit-note", {
      note_lines: [["مرتجع", "2", "", "99999"]], note_vat_rate: "15",
    })["note_total"]).toBeUndefined();
  });

  it("preserves manual amount-only note lines but corrects spoofed calculated amounts", () => {
    const form = getForm("debit-credit-note");
    if (!form) throw Error("Note template missing");
    const clean = normalizeFormValues(form, {
      note_lines: [["فرق سعر", "", "", "600"], ["مرتجع", "2", "500", "99999"]],
      note_net: "9999",
    });
    expect(clean["note_lines"]).toEqual([
      ["فرق سعر", "", "", "600"], ["مرتجع", "2", "500", "1000"],
    ]);
    expect(clean["note_net"]).toBeUndefined();
    expect(deriveFormValues(form.id, { ...clean, note_vat_rate: "15" }))
      .toEqual({ note_net: "1600", note_vat: "240", note_total: "1840" });
  });

  it("warns about malformed VAT, overspent budgets and partially described notes", () => {
    expect(reviewStandaloneForm("purchase-order", {
      supplier: "مورد", items: [line("بند", "1", "10")], vat_rate: "bad",
    }).some(issue => issue.code === "vat-range")).toBe(true);
    expect(reviewStandaloneForm("budget-request", {
      budget_lines: [["وقود", "100", "120", "10", ""]],
    }).some(issue => issue.code === "budget-overspent:0" && issue.severity === "warning")).toBe(true);
    const issues = reviewStandaloneForm("debit-credit-note", {
      note_type: "إشعار دائن", original_invoice: "INV-1", note_vat_rate: "bad",
      note_lines: [["تعديل", "2", "", ""]],
    }).map(issue => issue.code);
    expect(issues).toEqual(expect.arrayContaining([
      "note-vat-range", "note-amount:0", "note-partial-line:0",
    ]));
  });
});
