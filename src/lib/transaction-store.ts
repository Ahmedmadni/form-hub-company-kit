import type { Workflow } from "@/lib/workflows";
import type { AuditEvent, TransactionAction, TransactionRecord } from "@/lib/transaction-model";
import { buildAuditEvent, transitionStatus } from "@/lib/transaction-model";

export interface TransactionState {
  record: TransactionRecord;
  events: readonly AuditEvent[];
  values: Readonly<Record<string, unknown>>;
}

const PREFIX = "company-form-kit:transactions:v1:";

function key(transactionId: string) { return `${PREFIX}${transactionId}`; }

export function loadTransaction(transactionId: string): TransactionState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key(transactionId));
    return raw ? JSON.parse(raw) as TransactionState : null;
  } catch { return null; }
}

export function saveTransaction(state: TransactionState): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key(state.record.transactionId), JSON.stringify(state));
}

export function createTransactionState(workflow: Workflow, documentNumber: string, actorId = "current-user", actorRole = workflow.steps[0]?.owner ?? "admin", now = new Date().toISOString()): TransactionState {
  const first = workflow.steps[0];
  const record: TransactionRecord = {
    transactionId: `${workflow.id}:${documentNumber}`,
    workflowId: workflow.id,
    documentNumber,
    status: "draft",
    currentStepId: first?.id ?? "",
    createdAt: now,
    updatedAt: now,
  };
  const event = buildAuditEvent({ transactionId: record.transactionId, documentNumber, stepId: record.currentStepId, actorId, actorRole, action: "created", timestamp: now });
  return { record, events: [event], values: {} };
}

export function recordAction(state: TransactionState, action: TransactionAction, actorId: string, actorRole: string, outcome?: string, note?: string, evidenceRefs?: readonly string[], now = new Date().toISOString()): TransactionState {
  const record = { ...state.record, status: transitionStatus(action), updatedAt: now };
  const event = buildAuditEvent({ transactionId: record.transactionId, documentNumber: record.documentNumber, stepId: record.currentStepId, actorId, actorRole, action, ...(outcome === undefined ? {} : { outcome }), ...(note === undefined ? {} : { note }), ...(evidenceRefs === undefined ? {} : { evidenceRefs }), timestamp: now });
  const next = { record, events: [...state.events, event], values: state.values };
  saveTransaction(next);
  return next;
}

export function setTransactionValues(state: TransactionState, values: Readonly<Record<string, unknown>>, actorId: string, actorRole: string, now = new Date().toISOString()): TransactionState {
  const next = { ...state, record: { ...state.record, updatedAt: now }, values: { ...state.values, ...values } };
  const event = buildAuditEvent({ transactionId: next.record.transactionId, documentNumber: next.record.documentNumber, stepId: next.record.currentStepId, actorId, actorRole, action: "evidence_added", note: "Form values updated", timestamp: now });
  next.events = [...state.events, event];
  saveTransaction(next);
  return next;
}
