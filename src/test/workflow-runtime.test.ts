import { describe, expect, it } from "vitest";
import { workflows } from "@/lib/workflows";
import { summarizeWorkflow, nextWorkflowStep, roleCanApproveForm, workflowRoleView } from "@/lib/workflow-runtime";
import type { WorkflowSnapshot } from "@/lib/workflow-engine";

describe("workflow runtime", () => {
  it("finds the next stage instead of allowing users to skip the chain", () => {
    const workflow = workflows.find((item) => item.id === "asset-sale")!;
    const snapshot: WorkflowSnapshot = {
      request: { status: "completed", evidence: [], outcome: "طلب فحص" },
    };
    expect(nextWorkflowStep(workflow, snapshot)?.id).toBe("inspection");
  });

  it("reports blocked stages with progress", () => {
    const workflow = workflows.find((item) => item.id === "purchase-cycle")!;
    const snapshot: WorkflowSnapshot = {
      request: { status: "completed", evidence: ["وصف الاحتياج"], outcome: "طرح طلب عروض" },
    };
    const summary = summarizeWorkflow(workflow, snapshot, (stepId) => {
      const ready = stepId === "rfq";
      return ready ? { ready: true, reasons: [] } : { ready: false, reasons: ["مرحلة سابقة غير مكتملة"] };
    });
    expect(summary.completed).toBe(1);
    expect(summary.percent).toBe(17);
    expect(summary.next?.id).toBe("rfq");
    expect(summary.blocked.map((item) => item.step.id)).toContain("evaluation");
  });

  it("limits the workflow view to departments that own or can read a stage", () => {
    const workflow = workflows.find((item) => item.id === "asset-sale")!;
    const financeView = workflowRoleView(workflow, "finance");
    const ids = financeView.map((item) => item.step.id);
    expect(ids).toEqual(expect.arrayContaining(["financial", "authorization", "sale", "close"]));
    expect(ids).not.toContain("inspection");
  });

  it("recognizes HR and finance approval responsibility from the form policy", () => {
    expect(roleCanApproveForm("job-offer", "hr")).toBe(true);
    expect(roleCanApproveForm("final-settlement", "finance")).toBe(true);
    expect(roleCanApproveForm("job-offer", "warehouse")).toBe(false);
  });
});
