import type { Workflow } from "@/lib/workflows";

export type TransactionStatus = "draft" | "in_progress" | "pending_review" | "returned" | "rejected" | "completed" | "closed";
export type TransactionAction = "created" | "started" | "evidence_added" | "submitted" | "approved" | "returned" | "rejected" | "closed";

export interface TransactionRecord {
  transactionId: string;
  workflowId: string;
  documentNumber: string;
  status: TransactionStatus;
  currentStepId: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEvent {
  id: string;
  transactionId: string;
  documentNumber: string;
  stepId: string;
  actorId: string;
  actorRole: string;
  action: TransactionAction;
  outcome?: string;
  note?: string;
  evidenceRefs?: readonly string[];
  timestamp: string;
}

export interface StageTransition {
  fromStepId?: string;
  toStepId?: string;
  outcome: string;
  actorRole: string;
}

export function createDemoTransaction(workflow: Workflow, documentNumber: string, now = new Date().toISOString()): TransactionRecord {
  const first = workflow.steps[0];
  return {
    transactionId: `${workflow.id}:${documentNumber}`,
    workflowId: workflow.id,
    documentNumber,
    status: "draft",
    currentStepId: first?.id ?? "",
    createdAt: now,
    updatedAt: now,
  };
}

export function transitionStatus(action: TransactionAction): TransactionStatus {
  switch (action) {
    case "created": return "draft";
    case "started": return "in_progress";
    case "submitted": return "pending_review";
    case "returned": return "returned";
    case "rejected": return "rejected";
    case "closed": return "closed";
    case "approved": return "completed";
    default: return "in_progress";
  }
}

export function buildAuditEvent(input: Omit<AuditEvent, "id" | "timestamp"> & { id?: string; timestamp?: string }): AuditEvent {
  return {
    ...input,
    id: input.id ?? `${input.transactionId}:${input.stepId}:${input.action}:${Date.now()}`,
    timestamp: input.timestamp ?? new Date().toISOString(),
  };
}
