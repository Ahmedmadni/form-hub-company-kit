import { describe, expect, it } from "vitest";
import { formPolicies } from "@/lib/form-policies";
import { allowedForwardOutcomes, evaluateStepReadiness, simulateWorkflowEvent, type WorkflowSnapshot } from "@/lib/workflow-engine";
import { canStartStep, workflows } from "@/lib/workflows";

const asset = workflows.find((workflow) => workflow.id === "asset-sale")!;
const goodOutcomes: Record<string, string> = {
  request: "طلب فحص", inspection: "ترشيح للاستبعاد",
  recommendation: "بيع", financial: "إحالة لاعتماد البيع",
  authorization: "اعتماد بيع", sale: "إتمام بيع",
};
const history = (outcomes: Record<string, string>): WorkflowSnapshot =>
  Object.fromEntries(Object.entries(outcomes).map(([id, outcome]) =>
    [id, { status: "completed" as const, outcome, evidence: [] }],
  ));

describe("workflow state and decision validation", () => {
  it("explicitly defines valid continuation decisions for every stage in every process", () => {
    expect(Object.keys(allowedForwardOutcomes)).toHaveLength(workflows.length);
    for (const workflow of workflows) {
      const approvals = allowedForwardOutcomes[workflow.id]!;
      expect(Object.keys(approvals)).toHaveLength(workflow.steps.length);
      for (const step of workflow.steps) {
        const validDecisions = formPolicies[step.formId]?.outcomes ?? [];
        expect(approvals[step.id]?.length).toBeGreaterThan(0);
        for (const outcome of approvals[step.id] ?? []) {
          expect(validDecisions).toContain(outcome);
        }
      }
    }
  });

  it("completes the approved route of each of the fourteen transaction processes", () => {
    for (const workflow of workflows) {
      let snapshot: WorkflowSnapshot = {};
      for (const stage of workflow.steps) {
        const started = simulateWorkflowEvent(workflow, snapshot, { kind: "start", stepId: stage.id });
        expect(started.ok, `Start failed: ${workflow.id} / ${stage.id}: ${started.message}`).toBe(true);
        snapshot = started.snapshot;
        for (const evidence of stage.evidence) {
          const attached = simulateWorkflowEvent(workflow, snapshot, {
            kind: "evidence", stepId: stage.id, item: evidence, selected: true,
          });
          expect(attached.ok).toBe(true);
          snapshot = attached.snapshot;
        }
        const submitted = simulateWorkflowEvent(workflow, snapshot, { kind: "submit", stepId: stage.id });
        expect(submitted.ok).toBe(true);
        const outcome = allowedForwardOutcomes[workflow.id]![stage.id]![0]!;
        const approved = simulateWorkflowEvent(workflow, submitted.snapshot, {
          kind: "complete", stepId: stage.id, outcome,
        });
        expect(approved.ok, `Decision failed: ${workflow.id} / ${stage.id}: ${approved.message}`).toBe(true);
        snapshot = approved.snapshot;
      }
      expect(Object.values(snapshot).every((record) => record.status === "completed")).toBe(true);
      expect(Object.keys(snapshot)).toHaveLength(workflow.steps.length);
    }
  });

  it("blocks a sale if an ANCESTOR's inspection was repair rather than disposal", () => {
    const correct = history(Object.fromEntries(Object.entries(goodOutcomes).filter(([id]) => id !== "sale")));
    expect(evaluateStepReadiness(asset, "sale", correct).ready).toBe(true);
    const bad = history({ ...goodOutcomes, inspection: "إصلاح" });
    const readiness = evaluateStepReadiness(asset, "sale", bad);
    expect(readiness.ready).toBe(false);
    expect(readiness.reasons.some((reason) => reason.includes("تقرير الفحص الفني"))).toBe(true);
    expect(canStartStep(asset, "sale", new Set(Object.keys(goodOutcomes).filter((id) => id !== "sale")), { ...goodOutcomes, recommendation: "إصلاح" })).toBe(false);
  });

  it("refuses missing evidence, invalid outcomes and out-of-order approvals", () => {
    let snapshot: WorkflowSnapshot = {};
    const cannotSkip = simulateWorkflowEvent(asset, snapshot, { kind: "start", stepId: "sale" });
    expect(cannotSkip.ok).toBe(false);

    const begin = simulateWorkflowEvent(asset, snapshot, { kind: "start", stepId: "request" });
    expect(begin.ok).toBe(true);
    snapshot = begin.snapshot;
    expect(simulateWorkflowEvent(asset, snapshot, { kind: "submit", stepId: "request" }).ok).toBe(false);

    for (const evidence of asset.steps[0]!.evidence) {
      const result = simulateWorkflowEvent(asset, snapshot, { kind: "evidence", stepId: "request", item: evidence, selected: true });
      expect(result.ok).toBe(true);
      snapshot = result.snapshot;
    }
    const submitted = simulateWorkflowEvent(asset, snapshot, { kind: "submit", stepId: "request" });
    expect(submitted.ok).toBe(true);
    expect(simulateWorkflowEvent(asset, submitted.snapshot, { kind: "complete", stepId: "request", outcome: "اعتماد بيع" }).ok).toBe(false);
    const completed = simulateWorkflowEvent(asset, submitted.snapshot, { kind: "complete", stepId: "request", outcome: "طلب فحص" });
    expect(completed.ok).toBe(true);
    expect(completed.snapshot["request"]?.outcome).toBe("طلب فحص");
    expect(evaluateStepReadiness(asset, "inspection", completed.snapshot).ready).toBe(true);
    expect(evaluateStepReadiness(asset, "financial", completed.snapshot).ready).toBe(false);
  });

  it("keeps returned stages editable but blocks rejected stages and downstream steps", () => {
    const workflow = workflows.find((item) => item.id === "petty-cash-settlement")!;
    let snapshot: WorkflowSnapshot = {};
    const first = simulateWorkflowEvent(workflow, snapshot, { kind: "start", stepId: "custody" });
    snapshot = first.snapshot;
    for (const item of workflow.steps[0]!.evidence) {
      snapshot = simulateWorkflowEvent(workflow, snapshot, { kind: "evidence", stepId: "custody", item, selected: true }).snapshot;
    }
    snapshot = simulateWorkflowEvent(workflow, snapshot, { kind: "submit", stepId: "custody" }).snapshot;
    const returned = simulateWorkflowEvent(workflow, snapshot, { kind: "return", stepId: "custody", note: "أرفق البيان" });
    expect(returned.ok).toBe(true);
    expect(evaluateStepReadiness(workflow, "custody", returned.snapshot).ready).toBe(true);
    const reopen = simulateWorkflowEvent(workflow, returned.snapshot, { kind: "start", stepId: "custody" });
    expect(reopen.snapshot["custody"]?.evidence.length).toBe(workflow.steps[0]?.evidence.length);
    const resubmit = simulateWorkflowEvent(workflow, reopen.snapshot, { kind: "submit", stepId: "custody" });
    const rejected = simulateWorkflowEvent(workflow, resubmit.snapshot, { kind: "reject", stepId: "custody", note: "مرفوض" });
    expect(rejected.ok).toBe(true);
    expect(evaluateStepReadiness(workflow, "custody", rejected.snapshot).ready).toBe(false);
    expect(evaluateStepReadiness(workflow, "settle", rejected.snapshot).ready).toBe(false);
  });

  it("prevents manually forged statuses from bypassing a declined intermediate decision", () => {
    const tampered = history({ ...goodOutcomes, recommendation: "إصلاح", sale: "إتمام بيع" });
    expect(evaluateStepReadiness(asset, "close", tampered).ready).toBe(false);
  });
});
