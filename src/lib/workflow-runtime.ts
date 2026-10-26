import type { DepartmentRole, Workflow, WorkflowStep } from "@/lib/workflows";
import { canViewApproval, canViewField } from "@/lib/form-access";
import { formPolicies } from "@/lib/form-policies";
import type { WorkflowSnapshot } from "@/lib/workflow-engine";

export interface WorkflowProgress {
  completed: number;
  total: number;
  percent: number;
  current?: WorkflowStep;
  next?: WorkflowStep;
  blocked: readonly { step: WorkflowStep; reasons: readonly string[] }[];
}

export interface WorkflowRoleView {
  step: WorkflowStep;
  isOwner: boolean;
  canRead: boolean;
  visibleFieldCount: number;
  totalFieldCount: number;
}

/** Return the first stage that is not completed/rejected. */
export function nextWorkflowStep(workflow: Workflow, snapshot: WorkflowSnapshot): WorkflowStep | undefined {
  return workflow.steps.find((step) => snapshot[step.id]?.status !== "completed" && snapshot[step.id]?.status !== "rejected");
}

/**
 * Summarise a workflow without mutating its state. The UI can use this to
 * explain exactly where a transaction is and why a later stage is blocked.
 */
export function summarizeWorkflow(
  workflow: Workflow,
  snapshot: WorkflowSnapshot,
  readiness: (stepId: string) => { ready: boolean; reasons: readonly string[] },
): WorkflowProgress {
  const completed = workflow.steps.filter((step) => snapshot[step.id]?.status === "completed").length;
  const current = workflow.steps.find((step) => {
    const status = snapshot[step.id]?.status;
    return status === "in_progress" || status === "submitted" || status === "returned";
  });
  const next = current ? undefined : nextWorkflowStep(workflow, snapshot);
  const blocked = workflow.steps
    .map((step) => ({ step, readiness: readiness(step.id) }))
    .filter(({ step, readiness }) => snapshot[step.id]?.status !== "completed" && snapshot[step.id]?.status !== "rejected" && !readiness.ready)
    .map(({ step, readiness }) => ({ step, reasons: readiness.reasons }));
  return {
    completed,
    total: workflow.steps.length,
    percent: workflow.steps.length ? Math.round((completed / workflow.steps.length) * 100) : 0,
    ...(current ? { current } : {}),
    ...(next ? { next } : {}),
    blocked,
  };
}

/**
 * Calculate the role-aware view of a workflow. Readers can inspect the stage;
 * only the owner is the operational party responsible for completing it.
 * Field visibility remains delegated to the form's field policy.
 */
export function workflowRoleView(
  workflow: Workflow,
  role: DepartmentRole,
  formFields: Readonly<Record<string, readonly string[]>> = {},
): readonly WorkflowRoleView[] {
  return workflow.steps
    .filter((step) => step.readers.includes(role) || step.owner === role)
    .map((step) => {
      const policyFields = formFields[step.formId] ?? [];
      const visibleFieldCount = policyFields.length
        ? policyFields.filter((field) => canViewField(step.formId, field, role)).length
        : 0;
      return {
        step,
        isOwner: step.owner === role,
        canRead: step.readers.includes(role) || step.owner === role,
        visibleFieldCount,
        totalFieldCount: policyFields.length,
      };
    });
}

/** Identify a role's approval responsibility for the current form. */
export function roleCanApproveForm(formId: string, role: DepartmentRole): boolean {
  const policy = formPolicies[formId];
  if (!policy) return false;
  return policy.owner === role || policy.approvals.some((approval) => canViewApproval(approval.title, role));
}
