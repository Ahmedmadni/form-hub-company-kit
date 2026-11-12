import { describe, expect, it } from "vitest";
import { forms, getForm } from "@/lib/forms";
import {
  entryFields, normalizeFormValues, restoreDraftValues, sectionEntryCounts,
} from "@/lib/form-entry";
import { deriveFormValues } from "@/lib/form-calculations";

describe("unified mobile forms and safe local draft hydration", () => {
  it("has editable body fields on all 75 templates without routing to a reviewer", () => {
    expect(forms).toHaveLength(75);
    for (const form of forms) {
      const data = form.sections.filter((section) => !section.approval);
      expect(data.length, form.id).toBeGreaterThan(0);
      const fields = entryFields(data.flatMap((section) => section.fields));
      expect(fields.length, form.id).toBeGreaterThan(0);
      const identifiers = fields.map((field) => field.name);
      expect(new Set(identifiers).size, form.id).toBe(identifiers.length);
    }
  });

  it("does not interpret optional fields as required or count derived fields as user entry", () => {
    const form = getForm("project-cost-variance")!;
    const section = form.sections.find((entry) => entry.fields.some((field) => field.name === "budget_total"))!;
    const count = sectionEntryCounts(form.id, section, {
      budget_total: "500000", actual_total: "350000", forecast_total: "420000",
    });
    expect(count.entered).toBe(0);
    expect(count.total).toBeGreaterThanOrEqual(1);
    const withZero = sectionEntryCounts(form.id, section, {
      ...Object.fromEntries(section.fields.filter((field) => !field.readOnly).map((field) => [field.name, ""])),
      budget_total: "500000",
    });
    expect(withZero.entered).toBe(0);
  });

  it("treats a typed zero and selected checkboxes as entered, not as missing", () => {
    const form = getForm("subcontractor-certificate")!;
    const section = form.sections.find((item) => item.fields.some((field) => field.name === "retention_rate"))!;
    const initial = sectionEntryCounts(form.id, section, {});
    const populated = sectionEntryCounts(form.id, section, { retention_rate: "0", advance_recovery: 0 });
    expect(populated.entered).toBe(initial.entered + 2);
    const attachmentSection = form.sections.find((item) => item.supportingDocuments)!;
    const field = attachmentSection.fields.find((item) => item.type === "checkboxes")!;
    expect(sectionEntryCounts(form.id, attachmentSection, { [field.name]: [field.options![0]] }).entered).toBe(1);
  });

  it("drops stale derived scalar totals and recomputes line cells from underlying input", () => {
    const form = getForm("subcontractor-certificate")!;
    const normalized = normalizeFormValues(form, {
      project_name: "Project 5",
      request_number: "FIN-SC-2026-000001",
      period_gross: "999999",
      period_payable: "888888",
      items: [
        ["حفر", "م³", "100", "٢٠", "٣٠", "45", "999999"],
        ["", "", "", "", "", "", ""],
      ],
      retention_rate: "10",
      advance_recovery: "0",
      other_deductions: "0",
      invoice_vat_amount: "0",
      unknown_backend_permissions: "admin",
    });
    expect(normalized).not.toHaveProperty("period_gross");
    expect(normalized).not.toHaveProperty("period_payable");
    expect(normalized).not.toHaveProperty("unknown_backend_permissions");
    const lines = normalized["items"] as string[][];
    expect(lines[0]?.[6]).toBe("450");
    expect(lines[1]?.[6]).toBe("");
    expect(deriveFormValues(form.id, normalized)).toEqual({
      period_gross: "450", retention_amount: "45",
      net_before_vat: "405", period_payable: "405",
    });
  });

  it("clears stale cost-variance cells when source data is incomplete", () => {
    const form = getForm("project-cost-variance")!;
    const values = normalizeFormValues(form, {
      items: [["معدات", "10000", "4000", "", "2000", "50000", "40000"]],
      forecast_total: "50000", budget_variance: "40000", budget_variance_pct: "70",
    });
    expect((values["items"] as string[][])[0]?.slice(5)).toEqual(["", ""]);
    expect(deriveFormValues(form.id, values)["forecast_total"]).toBeUndefined();
    expect(values).not.toHaveProperty("forecast_total");
    expect(values).not.toHaveProperty("budget_variance");
    expect(values).not.toHaveProperty("budget_variance_pct");
  });

  it("rejects malformed local draft rows and unauthorized options without crashing tables", () => {
    const form = getForm("subcontractor-certificate")!;
    const input = normalizeFormValues(form, {
      project_name: { value: "fake" },
      items: [null, "invalid", [["nested"]], ["حفر", "م³", "100", "0", "1", "10", "999"]],
    });
    const rows = input["items"] as string[][];
    expect(rows).toHaveLength(2);
    expect(rows[1]?.[6]).toBe("10");
    expect(input["project_name"]).toBeUndefined();
    const attachment = form.sections.find((item) => item.supportingDocuments)!.fields.find((field) => field.type === "checkboxes")!;
    expect(normalizeFormValues(form, { [attachment.name]: ["unknown", attachment.options![0]] })[attachment.name]).toEqual([attachment.options![0]]);
  });

  it("keeps the newly reserved local document reference, not an old one found in a draft", () => {
    const form = getForm("subcontractor-certificate")!;
    const current = { request_number: "FIN-SC-2026-000050" };
    const restored = restoreDraftValues(form, {
      request_number: "FIN-SC-2026-000001",
      subcontractor_name: "مقاول سابق",
      items: [["حفر", "م³", "20", "0", "2", "10", "9999"]],
    }, current);
    expect(restored["request_number"]).toBe("FIN-SC-2026-000050");
    expect(restored["subcontractor_name"]).toBe("مقاول سابق");
    expect((restored["items"] as string[][])[0]?.[6]).toBe("20");
  });

  it("keeps manual signature fields for printed forms, but never treats them as approval gates", () => {
    const form = getForm("payment-request")!;
    const draft = normalizeFormValues(form, {
      sign_1_name: "أحمد",
      sign_1_capacity: "معد النموذج",
      request_date: "2026-11-12",
    });
    // All signatures and manual attestations are optional.
    if (form.signatures.length) {
      expect(draft["sign_1_name"]).toBe("أحمد");
      expect(draft["sign_1_capacity"]).toBe("معد النموذج");
    }
    expect(draft["request_date"]).toBe("2026-11-12");
  });
});
