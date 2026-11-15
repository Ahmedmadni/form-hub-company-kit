import { describe, expect, it } from "vitest";
import {
  exportLocalReference, parseLocalReference, prepareSurveyTransfer, reviewProjectReferences,
  type LocalReference,
} from "@/lib/project-reference-review";

const surveyValues = {
  project_id: "P-1", contract_reference: "C-1", boq_item_ref: "B-1",
  measurement_unit: "م³", period_start: "2026-11-01", period_end: "2026-11-15",
  contract_quantity: "100", unit_rate: "20", approved_quantity_ref: "MEAS-1",
  items: [["قطاع 1", "10", "5", "15", "S-1"]],
};
const survey: LocalReference = {
  schema: "alostool-project-reference", version: 1, formId: "boq-quantity-survey",
  checksum: "test-source", values: surveyValues,
};
const certificate = {
  project_id: "P-1", subcontract_reference: "C-1", period_start: "2026-11-01",
  period_end: "2026-11-15", items: [
    ["", "", "", "", "", "", "", ""],
    ["حفر", "م³", "90", "8", "12", "18", "", "B-1"],
  ],
  item_references: [["B-1", "OLD-MEAS", "", "", ""]],
};

describe("Phase 14 — local document reference review", () => {
  it("round-trips a checked reference and rejects an edited payload", async () => {
    const exported = await exportLocalReference("boq-quantity-survey", surveyValues);
    const imported = await parseLocalReference(JSON.stringify(exported));
    expect(imported.formId).toBe("boq-quantity-survey");
    expect(imported.values["boq_item_ref"]).toBe("B-1");
    await expect(parseLocalReference(JSON.stringify({
      ...exported, values: { ...exported.values, boq_item_ref: "B-2" },
    }))).rejects.toThrow();
  });

  it("preserves blank row positions and only replaces the selected matching item", () => {
    const original = structuredClone(certificate);
    const result = prepareSurveyTransfer(certificate, survey, 1);
    expect(result.rows[0]).toEqual(certificate.items[0]);
    expect(result.rows[1]?.slice(2, 6)).toEqual(["100", "10", "15", "20"]);
    expect(result.itemReferences).toEqual([["B-1", "MEAS-1", "", "", ""]]);
    expect(certificate).toEqual(original);
    expect(() => prepareSurveyTransfer(certificate, survey, 0)).toThrow();
  });

  it("refuses cross-contract, cross-unit and ambiguous transfers", () => {
    expect(() => prepareSurveyTransfer({ ...certificate, subcontract_reference: "OTHER" }, survey, 1)).toThrow();
    expect(() => prepareSurveyTransfer({ ...certificate, items: [certificate.items[0],
      ["حفر", "م²", "90", "8", "12", "18", "", "B-1"]] }, survey, 1)).toThrow();
    expect(() => prepareSurveyTransfer({ ...certificate, items: [certificate.items[1], certificate.items[1]] }, survey, 1)).toThrow();
  });

  it("reports possible cost overlap and missing comparison data without claiming approval", () => {
    const findings = reviewProjectReferences("project-cost-variance", {
      project_id: "P-1", contract_reference: "C-1", cutoff_date: "2026-11-15",
      items: [["معدات", "100", "30", "20", "0", "50", "50"]],
      cost_references: [
        ["معدات", "فعلي", "DOC-1", "1", "SCOPE-1", "30", "2026-11-10"],
        ["معدات", "التزام", "DOC-1", "1", "SCOPE-1", "20", "2026-11-12"],
      ],
    }, []);
    expect(findings.some(f => f.code.startsWith("cost-overlap:") && f.status === "difference")).toBe(true);
    expect(findings.some(f => f.code === "no-source" && f.status === "unknown")).toBe(true);
  });

  it("links an imported certificate to actual and open commitment by document identifier", () => {
    const findings = reviewProjectReferences("project-cost-variance", {
      project_id: "P-1", contract_reference: "C-1", cutoff_date: "2026-11-15",
      cost_references: [
        ["معدات", "فعلي", "CERT-1", "L-1", "A", "30", "2026-11-10"],
        ["معدات", "التزام", "CERT-1", "L-2", "B", "20", "2026-11-12"],
      ],
    }, [{ ...survey, formId: "subcontractor-certificate", values: {
      project_id: "P-1", subcontract_reference: "C-1", request_number: "CERT-1",
    } }]);
    expect(findings.some(f => f.code === "certificate-cost-overlap:0" && f.status === "difference")).toBe(true);
  });

  it("flags reused certificate numbers and quantitative ranges across periods", () => {
    const prior: LocalReference = { ...survey, formId: "subcontractor-certificate", values: {
      project_id: "P-1", subcontract_reference: "C-1", request_number: "CERT-1",
      period_start: "2026-11-01", period_end: "2026-11-15",
      items: [["حفر", "م³", "100", "10", "20", "20", "200", "B-1"]],
    } };
    const current = { ...certificate, request_number: "CERT-1", items: [
      ["حفر", "م³", "100", "15", "25", "20", "200", "B-1"],
    ] };
    const overlap = reviewProjectReferences("subcontractor-certificate", current, [prior]);
    expect(overlap.some(f => f.code === "certificate-number-reused:0")).toBe(true);
    expect(overlap.some(f => f.code === "certificate-quantity-overlap:0:0" && f.status === "difference")).toBe(true);

    const touching = reviewProjectReferences("subcontractor-certificate", {
      ...current, request_number: "CERT-2", items: [
        ["حفر", "م³", "100", "20", "25", "20", "100", "B-1"],
      ],
    }, [prior]);
    expect(touching.some(f => f.code.startsWith("certificate-quantity-overlap:"))).toBe(false);

    const separatePeriod = reviewProjectReferences("subcontractor-certificate", {
      ...current, request_number: "CERT-3", period_start: "2026-11-16", period_end: "2026-11-30",
    }, [prior]);
    expect(separatePeriod.some(f => f.code.startsWith("certificate-quantity-overlap:"))).toBe(false);
    expect(separatePeriod.some(f => f.code === "certificate-quantity-reused:0:0")).toBe(true);

    const differentUnit = reviewProjectReferences("subcontractor-certificate", {
      ...current, items: [["حفر", "م²", "100", "15", "25", "20", "200", "B-1"]],
    }, [prior]);
    expect(differentUnit.some(f => f.code === "certificate-unit-mismatch:0:0")).toBe(true);
    expect(differentUnit.some(f => f.code.startsWith("certificate-quantity-overlap:"))).toBe(false);
  });
});
