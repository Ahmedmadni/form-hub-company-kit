import { describe, expect, it } from "vitest";
import { forms } from "@/lib/forms";
import { canStartStep, projectWorkflowPacket, workflowForForm, workflows } from "@/lib/workflows";

describe("Multi-department workflow definitions", () => {
  it("uses existing form IDs and acyclic prerequisite ordering", () => {
    const known = new Set(forms.map((form) => form.id));
    for (const workflow of workflows) {
      const steps = new Set<string>();
      for (const step of workflow.steps) {
        expect(known.has(step.formId)).toBe(true);
        expect(steps.has(step.id)).toBe(false);
        expect(step.requires.every((id) => steps.has(id))).toBe(true);
        expect(step.readers).toContain(step.owner);
        steps.add(step.id);
      }
    }
  });

  it("requires technical report, recommendation, financial assessment and approval before recording a sale", () => {
    const workflow = workflows.find((flow) => flow.id === "asset-sale")!;
    expect(workflow.steps.map((step) => step.formId)).toEqual([
      "asset-disposal", "asset-technical-report", "asset-disposal-recommendation",
      "asset-financial-assessment", "asset-sale", "asset-sale-record", "asset-sale-close",
    ]);
    expect(canStartStep(workflow, "request", new Set())).toBe(true);
    expect(canStartStep(workflow, "sale", new Set(["request", "inspection"]))).toBe(false);
    expect(canStartStep(workflow, "sale", new Set(["request", "inspection", "recommendation", "financial", "authorization"]))).toBe(true);
    expect(canStartStep(workflow, "close", new Set(["request", "inspection", "recommendation", "financial", "authorization"]))).toBe(false);
  });

  it("denies technical staff access to price and ledger packets, even if values exist", () => {
    const workflow = workflows.find((flow) => flow.id === "asset-sale")!;
    const docs = {
      inspection: { asset_number: "A100", condition: "خارج الخدمة", original_cost: 100000 },
      financial: { asset_number: "A100", original_cost: 100000, book_value: 27000 },
      sale: { asset_number: "A100", buyer: "Customer", sale_price: 31000 },
    };
    const whitelist = {
      inspection: ["asset_number", "condition"],
      financial: ["asset_number", "original_cost", "book_value"],
      sale: ["asset_number", "buyer", "sale_price"],
    };
    expect(projectWorkflowPacket(workflow, "financial", "technical", docs, whitelist)).toBeNull();
    expect(projectWorkflowPacket(workflow, "sale", "technical", docs, whitelist)).toBeNull();
    expect(projectWorkflowPacket(workflow, "inspection", "technical", docs, whitelist)).toEqual({ asset_number: "A100", condition: "خارج الخدمة" });
    expect(projectWorkflowPacket(workflow, "financial", "finance", docs, whitelist)).toEqual({ asset_number: "A100", original_cost: 100000, book_value: 27000 });
    expect(projectWorkflowPacket(workflow, "inspection", "sales", docs, whitelist)).toBeNull();
    expect(projectWorkflowPacket(workflow, "sale", "sales", docs, whitelist)).toEqual({ asset_number: "A100", buyer: "Customer", sale_price: 31000 });
    expect(projectWorkflowPacket(workflow, "inspection", "technical", docs, {})).toEqual({});
  });

  it("finds the correct workflow for a form", () => {
    expect(workflowForForm("asset-sale-record")?.step.id).toBe("sale");
    expect(workflowForForm("asset-technical-report")?.step.id).toBe("inspection");
    expect(workflowForForm("internal-memo")).toBeUndefined();
  });
});
