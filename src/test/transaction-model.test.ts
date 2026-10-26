import { describe, expect, it } from "vitest";
import { buildAuditEvent, createDemoTransaction, transitionStatus } from "@/lib/transaction-model";
import { buildReservation, formatDocumentNumber, sequenceKey } from "@/lib/sequential-numbering";
import { workflows } from "@/lib/workflows";

describe("transaction domain", () => {
  it("creates a transaction at the first workflow stage", () => {
    const workflow = workflows.find((item) => item.id === "asset-sale")!;
    const tx = createDemoTransaction(workflow, "AST-DP-2026-000001", "2026-10-24T10:00:00.000Z");
    expect(tx.currentStepId).toBe(workflow.steps[0]?.id);
    expect(tx.status).toBe("draft");
    expect(tx.transactionId).toBe("asset-sale:AST-DP-2026-000001");
  });

  it("maps workflow actions to explicit transaction states", () => {
    expect(transitionStatus("created")).toBe("draft");
    expect(transitionStatus("started")).toBe("in_progress");
    expect(transitionStatus("submitted")).toBe("pending_review");
    expect(transitionStatus("returned")).toBe("returned");
    expect(transitionStatus("approved")).toBe("completed");
    expect(transitionStatus("closed")).toBe("closed");
  });

  it("creates immutable-style audit event data with actor and timestamp", () => {
    const event = buildAuditEvent({ transactionId: "t1", documentNumber: "PR-2026-000001", stepId: "request", actorId: "u1", actorRole: "purchasing", action: "submitted", outcome: "طرح طلب عروض" },);
    expect(event.id).toContain("t1:request:submitted:");
    expect(event.timestamp).toBeTruthy();
  });

  it("formats sequence numbers without employee input", () => {
    expect(sequenceKey("purchase-request", 2026)).toBe("purchase-request:2026");
    expect(formatDocumentNumber("PR", 2026, 1)).toBe("PR-2026-000001");
    expect(formatDocumentNumber("PR", 2026, 27)).toBe("PR-2026-000027");
    expect(buildReservation({ key: "purchase-request:2026", prefix: "PR", year: 2026, nextValue: 28 }, "2026-10-24T10:00:00.000Z").documentNumber).toBe("PR-2026-000028");
  });
});
