import { describe, expect, it } from "vitest";
import { canAccessStep, canEditStep, canPerformAction, isEditableTransaction, visibleStepFields } from "@/lib/transaction-access";
import type { WorkflowStep } from "@/lib/workflows";
import type { TransactionRecord } from "@/lib/transaction-model";

const step: WorkflowStep = {
  id: "financial", title: "التقييم المالي", formId: "asset-financial-assessment", owner: "finance",
  readers: ["finance", "management"], requires: ["recommendation"], evidence: ["القيمة الدفترية"], sensitivity: "financial",
};
const record: TransactionRecord = {
  transactionId: "asset-sale:AST-2026-000001", workflowId: "asset-sale", documentNumber: "AST-2026-000001",
  status: "in_progress", currentStepId: "financial", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("transaction access", () => {
  it("allows readers to view but only the owner to edit", () => {
    expect(canAccessStep(step, "management")).toBe(true);
    expect(canEditStep(step, "management")).toBe(false);
    expect(canEditStep(step, "finance")).toBe(true);
  });
  it("allows owner workflow actions and blocks readers from mutating the stage", () => {
    expect(canPerformAction(step, "finance", "submit")).toBe(true);
    expect(canPerformAction(step, "management", "submit")).toBe(false);
    expect(canPerformAction(step, "management", "approve")).toBe(false);
  });
  it("prevents edits after the transaction reaches a terminal state", () => {
    expect(isEditableTransaction(record, step, "finance")).toBe(true);
    expect(isEditableTransaction({ ...record, status: "completed" }, step, "finance")).toBe(false);
  });
  it("returns only explicitly allowed fields", () => {
    expect(visibleStepFields(["asset_id", "book_value", "buyer", "sale_price"], ["asset_id", "book_value"])).toEqual(["asset_id", "book_value"]);
  });
});
