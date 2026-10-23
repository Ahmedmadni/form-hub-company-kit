import type { Workflow } from "@/lib/workflows";

const keyPrefix = "form-hub-company-kit:last-document:";

export interface ParentDocumentReference {
  workflowId: string;
  parentStepId: string;
  parentFormId: string;
  parentTitle: string;
}

export function rememberDocumentNumber(formId: string, documentNumber: string): void {
  if (typeof window === "undefined" || !documentNumber) return;
  window.localStorage.setItem(`${keyPrefix}${formId}`, documentNumber);
}

export function lastDocumentNumber(formId: string): string | undefined {
  if (typeof window === "undefined") return undefined;
  return window.localStorage.getItem(`${keyPrefix}${formId}`) ?? undefined;
}

/** Find the immediate workflow predecessors of a form across all configured workflows. */
export function parentDocumentReferences(formId: string, workflows: readonly Workflow[]): readonly ParentDocumentReference[] {
  const result: ParentDocumentReference[] = [];
  for (const workflow of workflows) {
    for (const step of workflow.steps) {
      if (step.formId !== formId) continue;
      for (const parentId of step.requires) {
        const parent = workflow.steps.find((candidate) => candidate.id === parentId);
        if (!parent) continue;
        result.push({
          workflowId: workflow.id,
          parentStepId: parent.id,
          parentFormId: parent.formId,
          parentTitle: parent.title,
        });
      }
    }
  }
  return result;
}

export function primaryParentDocument(formId: string, workflows: readonly Workflow[]): ParentDocumentReference | undefined {
  return parentDocumentReferences(formId, workflows)[0];
}
