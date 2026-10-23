import { describe, expect, it } from "vitest";
import { canViewApproval, canViewField } from "@/lib/form-access";

describe("role-aware form visibility", () => {
  it("keeps asset financial values away from technical viewers", () => {
    expect(canViewField("asset-financial-assessment", "book_value", "finance")).toBe(true);
    expect(canViewField("asset-financial-assessment", "book_value", "management")).toBe(true);
    expect(canViewField("asset-financial-assessment", "book_value", "technical")).toBe(false);
  });

  it("separates commercial buyer data from finance-only closeout data", () => {
    expect(canViewField("asset-sale-record", "buyer", "sales")).toBe(true);
    expect(canViewField("asset-sale-record", "buyer", "technical")).toBe(false);
    expect(canViewField("asset-sale-record", "payment_reference", "finance")).toBe(true);
    expect(canViewField("asset-sale-record", "payment_reference", "technical")).toBe(false);
  });

  it("hides approval panels from the requester and exposes the matching department", () => {
    expect(canViewApproval("الإدارة المالية — مراجعة الالتزام", "requester")).toBe(false);
    expect(canViewApproval("الإدارة المالية — مراجعة الالتزام", "finance")).toBe(true);
    expect(canViewApproval("الإدارة المالية — مراجعة الالتزام", "technical")).toBe(false);
    expect(canViewApproval("صاحب الصلاحية — القرار النهائي", "management")).toBe(true);
  });
});
