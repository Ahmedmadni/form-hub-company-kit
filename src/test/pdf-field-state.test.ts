import { describe, expect, it } from "vitest";
import { getPdfFieldState } from "@/lib/pdf-field-state";

describe("Partially completed PDF export", () => {
  it("preserves entered Arabic, numbers and dates, leaving empty cells fillable", () => {
    const root = document.createElement("div");
    root.innerHTML = '<input data-field="name"><input data-field="amount"><input type="date" data-field="date"><textarea data-field="reason"></textarea><input data-field="empty"><input data-field="name">';
    const entries = ["أحمد المدني", "1250.50", "2026-10-23", "شراء قطع غيار\nللمركبة"];
    root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-field]").forEach((el, i) => { el.value = entries[i] ?? ""; });
    const state = getPdfFieldState(root);
    expect([...state.completedText]).toEqual(["name", "amount", "date", "reason"]);
    expect(state.completedText.has("empty")).toBe(false);
    expect(root.querySelector<HTMLInputElement>('[data-field="name"]')?.value).toBe("أحمد المدني");
  });
  it("keeps whitespace-only inputs editable rather than fixing them into the page", () => {
    const root = document.createElement("div");
    root.innerHTML = '<input data-field="approval_capacity" placeholder="الإدارة المالية"><textarea data-field="notes"></textarea>';
    root.querySelector<HTMLInputElement>('[data-field="approval_capacity"]')!.value = "  ";
    root.querySelector<HTMLTextAreaElement>('[data-field="notes"]')!.value = String.fromCharCode(10) + "  ";
    expect(getPdfFieldState(root).completedText.size).toBe(0);
  });
  it("preserves selected radio groups and keeps unanswered groups fillable", () => {
    const root = document.createElement("div");
    root.innerHTML = '<input type="radio" data-radio="priority" checked><input type="radio" data-radio="priority"><input type="radio" data-radio="decision">';
    expect([...getPdfFieldState(root).completedRadios]).toEqual(["priority"]);
  });
  it("preserves checked attachments while keeping unchecked attachments editable", () => {
    const root = document.createElement("div");
    root.innerHTML = '<input type="checkbox" data-checkbox="invoice" checked><input type="checkbox" data-checkbox="contract">';
    expect([...getPdfFieldState(root).completedCheckboxes]).toEqual(["invoice"]);
  });
});