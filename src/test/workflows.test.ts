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
    expect(canStartStep(workflow, "financial", new Set(["request", "inspection", "recommendation"]))).toBe(false);
    expect(canStartStep(workflow, "financial", new Set(["request", "inspection", "recommendation"]), { recommendation: "إصلاح" })).toBe(false);
    expect(canStartStep(workflow, "financial", new Set(["request", "inspection", "recommendation"]), { request: "طلب فحص", inspection: "ترشيح للاستبعاد", recommendation: "بيع" })).toBe(true);
    expect(canStartStep(workflow, "sale", new Set(["request", "inspection", "recommendation", "financial", "authorization"]), { request: "طلب فحص", inspection: "ترشيح للاستبعاد", recommendation: "بيع", financial: "إحالة لاعتماد البيع", authorization: "اعتماد بيع" })).toBe(true);
    expect(canStartStep(workflow, "sale", new Set(["request", "inspection", "recommendation", "financial", "authorization"]), { request: "طلب فحص", inspection: "إصلاح", recommendation: "بيع", financial: "إحالة لاعتماد البيع", authorization: "اعتماد بيع" })).toBe(false);
    expect(canStartStep(workflow, "close", new Set(["request", "inspection", "recommendation", "financial", "authorization"]))).toBe(false);
  });

  it("routes procurement and transport according to actual decisions", () => {
    const procurement = workflows.find((flow) => flow.id === "purchase-cycle")!;
    const trip = workflows.find((flow) => flow.id === "trip-cycle")!;
    expect(canStartStep(procurement, "rfq", new Set(["request"]), { request: "تغطية من المخزن" })).toBe(false);
    expect(canStartStep(procurement, "rfq", new Set(["request"]), { request: "طرح طلب عروض" })).toBe(true);
    expect(canStartStep(procurement, "order", new Set(["request", "rfq", "evaluation"]), { evaluation: "إعادة منافسة" })).toBe(false);
    expect(canStartStep(procurement, "order", new Set(["request", "rfq", "evaluation"]), { request: "طرح طلب عروض", rfq: "استقبال عروض", evaluation: "ترسية" })).toBe(true);
    expect(canStartStep(trip, "dispatch", new Set(["inspection"]), { inspection: "إيقاف" })).toBe(false);
    expect(canStartStep(trip, "dispatch", new Set(["inspection"]), { inspection: "جاهزة" })).toBe(true);
  });

  it("denies technical staff access to price and ledger packets, even if values exist", () => {
    const workflow = workflows.find((flow) => flow.id === "asset-sale")!;
    const docs = {
      inspection: { asset_number: "A100", condition: "خارج الخدمة", original_cost: 100000 },
      financial: { asset_number: "A100", original_cost: 100000, book_value: 27000 },
      sale: { asset_number: "A100", buyer: "Customer", sale_price: 31000 },
    };
    expect(projectWorkflowPacket(workflow, "financial", "technical", docs)).toBeNull();
    expect(projectWorkflowPacket(workflow, "sale", "technical", docs)).toBeNull();
    expect(projectWorkflowPacket(workflow, "inspection", "technical", docs)).toEqual({ asset_number: "A100", condition: "خارج الخدمة" });
    expect(projectWorkflowPacket(workflow, "financial", "finance", docs)).toEqual({ asset_number: "A100", original_cost: 100000, book_value: 27000 });
    expect(projectWorkflowPacket(workflow, "inspection", "sales", docs)).toBeNull();
    expect(projectWorkflowPacket(workflow, "sale", "sales", docs)).toEqual({ asset_number: "A100", buyer: "Customer", sale_price: 31000 });
    // Unknown values must not leak into the technical handoff, even if supplied in data.
    expect(projectWorkflowPacket(workflow, "inspection", "technical", docs)).not.toHaveProperty("original_cost");
  });

  it("finds the correct workflow for a form", () => {
    expect(workflowForForm("asset-sale-record")?.step.id).toBe("sale");
    expect(workflowForForm("asset-technical-report")?.step.id).toBe("inspection");
    expect(workflowForForm("internal-memo")).toBeUndefined();
  });
});
