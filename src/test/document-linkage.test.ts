import { describe, expect, it } from "vitest";
import { workflows } from "@/lib/workflows";
import { parentDocumentReferences, primaryParentDocument } from "@/lib/document-linkage";

describe("document linkage", () => {
  it("links the asset financial assessment to the recommendation stage", () => {
    const parent = primaryParentDocument("asset-financial-assessment", workflows);
    expect(parent?.workflowId).toBe("asset-sale");
    expect(parent?.parentStepId).toBe("recommendation");
    expect(parent?.parentFormId).toBe("asset-disposal-recommendation");
  });

  it("links the asset sale record to the authorization stage, not the technical report", () => {
    const parent = primaryParentDocument("asset-sale-record", workflows);
    expect(parent?.parentStepId).toBe("authorization");
    expect(parent?.parentFormId).toBe("asset-sale");
  });

  it("supports multiple workflow parents when a form is reused", () => {
    const parents = parentDocumentReferences("payment-request", workflows);
    expect(parents.length).toBeGreaterThan(0);
    expect(parents.map((parent) => parent.workflowId)).toContain("purchase-cycle");
  });
});
