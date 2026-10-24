import type { DepartmentRole, WorkflowStep } from "@/lib/workflows";
import type { TransactionRecord } from "@/lib/transaction-model";

export type TransactionActionPermission = "view" | "edit" | "submit" | "approve" | "return" | "reject";

export function canAccessStep(step: WorkflowStep, role: DepartmentRole): boolean {
  return step.owner === role || step.readers.includes(role);
}

export function canEditStep(step: WorkflowStep, role: DepartmentRole): boolean {
  return step.owner === role;
}

export function canPerformAction(step: WorkflowStep, role: DepartmentRole, action: TransactionActionPermission): boolean {
  if (action === "view") return canAccessStep(step, role);
  if (action === "edit" || action === "submit") return canEditStep(step, role);
  if (action === "approve" || action === "return" || action === "reject") return canEditStep(step, role);
  return false;
}

export function isEditableTransaction(record: TransactionRecord, step: WorkflowStep, role: DepartmentRole): boolean {
  if (record.currentStepId !== step.id) return false;
  if (record.status === "rejected" || record.status === "completed" || record.status === "closed") return false;
  return canEditStep(step, role);
}

export function visibleStepFields(fields: readonly string[], allowedFields: readonly string[]): readonly string[] {
  const allow = new Set(allowedFields);
  return fields.filter((field) => allow.has(field));
}
