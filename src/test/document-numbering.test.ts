import { describe, expect, it, beforeEach } from "vitest";
import { autoNumberedForms, formatDocumentNumber, isAutoNumberedForm, reserveDocumentNumber } from "@/lib/document-numbering";
import { catalogTopics } from "@/lib/catalog";

describe("automatic document numbering", () => {
  beforeEach(() => localStorage.clear());

  it("numbers purchase requisitions sequentially per year", () => {
    expect(reserveDocumentNumber("purchase-request", new Date(2026, 9, 23))).toBe("PR-2026-000001");
    expect(reserveDocumentNumber("purchase-request", new Date(2026, 9, 23))).toBe("PR-2026-000002");
    expect(reserveDocumentNumber("purchase-request", new Date(2027, 0, 1))).toBe("PR-2027-000001");
  });

  it("keeps quotation numbers independent from purchase requests", () => {
    expect(reserveDocumentNumber("purchase-request", new Date(2026, 9, 23))).toBe("PR-2026-000001");
    expect(reserveDocumentNumber("price-quotation", new Date(2026, 9, 23))).toBe("QT-2026-000001");
    expect(reserveDocumentNumber("price-quotation", new Date(2026, 9, 23))).toBe("QT-2026-000002");
  });

  it("numbers every catalog form without employee-entered references", () => {
    const catalogIds = new Set(catalogTopics.flatMap((topic) => topic.formIds));
    expect(autoNumberedForms).toHaveLength(catalogIds.size);
    expect(new Set(autoNumberedForms)).toEqual(catalogIds);
    for (const id of catalogIds) expect(isAutoNumberedForm(id)).toBe(true);
  });

  it("keeps numbering independent between different document types", () => {
    expect(reserveDocumentNumber("purchase-request", new Date(2026, 9, 23))).toBe("PR-2026-000001");
    expect(reserveDocumentNumber("rfq", new Date(2026, 9, 23))).toBe("RFQ-2026-000001");
    expect(reserveDocumentNumber("purchase-request", new Date(2026, 9, 23))).toBe("PR-2026-000002");
    expect(reserveDocumentNumber("price-quotation", new Date(2026, 9, 23))).toBe("QT-2026-000001");
  });

  it("formats an existing sequence consistently", () => {
    expect(formatDocumentNumber("purchase-order", 17, 2026)).toBe("PO-2026-000017");
    expect(formatDocumentNumber("job-offer", 4, 2026)).toBe("HR-OF-2026-000004");
  });
});
