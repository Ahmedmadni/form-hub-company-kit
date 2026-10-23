import { describe, expect, it, beforeEach } from "vitest";
import { autoNumberedForms, formatDocumentNumber, isAutoNumberedForm, reserveDocumentNumber } from "@/lib/document-numbering";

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

  it("covers the transaction documents that require system-generated numbers", () => {
    expect(autoNumberedForms).toEqual(["purchase-request", "price-quotation", "purchase-order", "payment-request"]);
    expect(isAutoNumberedForm("purchase-request")).toBe(true);
    expect(isAutoNumberedForm("price-quotation")).toBe(true);
    expect(isAutoNumberedForm("leave-request")).toBe(false);
    expect(formatDocumentNumber("purchase-order", 17, 2026)).toBe("PO-2026-000017");
  });
});
