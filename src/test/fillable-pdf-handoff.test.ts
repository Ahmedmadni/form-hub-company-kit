import { afterEach, describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { buildFillablePdfBytes } from "@/lib/fillable-pdf";
import { toJpeg } from "html-to-image";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AdministrativeDecision } from "@/components/AdministrativeDecision";

vi.mock("html-to-image", () => ({
  toJpeg: vi.fn(async () => "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q=="),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Electronically fillable PDF handoff", () => {
  it("exports the bilingual administrative decision with shared ID/date fields and editable unfinished signoffs", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ text: async () => "" })));
    Object.defineProperty(document, "fonts", { configurable: true, value: { ready: Promise.resolve() } });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 794, bottom: 1123, width: 794, height: 1123, toJSON: () => ({}) });
    const root = document.createElement("div");
    const decision = (values: Record<string, unknown>) => {
      root.innerHTML = `<div data-pdf-page>${renderToStaticMarkup(createElement(AdministrativeDecision, { values, set: () => {} }))}</div>`;
    };
    decision({});
    const blank = await PDFDocument.load(await buildFillablePdfBytes(root, "decision-blank.pdf"));
    expect(blank.getPageCount()).toBe(1);
    expect(blank.getForm().getTextField("employee_id").acroField.getWidgets()).toHaveLength(2);
    expect(blank.getForm().getTextField("effective_date").acroField.getWidgets()).toHaveLength(2);
    blank.getForm().getTextField("employee_id").setText("1025");
    const forwarded = await PDFDocument.load(await blank.save());
    expect(forwarded.getForm().getTextField("employee_id").getText()).toBe("1025");
    expect(forwarded.getForm().getTextField("employee_id").acroField.getWidgets()).toHaveLength(2);

    decision({ employee_name: "أحمد المدني", employee_id: "1025", effective_date: "2026-11-09" });
    const completed = await PDFDocument.load(await buildFillablePdfBytes(root, "decision-completed.pdf"));
    for (const name of ["employee_name", "employee_id", "effective_date"]) {
      expect(completed.getForm().getFieldMaybe(name)).toBeUndefined();
    }
    for (const name of ["employee_name_en", "assigned_position", "decision_ceo_capacity", "decision_ceo_name", "decision_ceo_signature"]) {
      expect(completed.getForm().getTextField(name).isReadOnly()).toBe(false);
    }
    expect(root.querySelectorAll('input[type="date"]')).toHaveLength(2);
  });
  it("keeps answered fields on the page, exports every unanswered control as a real AcroForm, and survives edits by the next reviewer", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ text: async () => "" })));
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: Promise.resolve() },
    });

    const root = document.createElement("div");
    root.innerHTML = `
      <div data-pdf-page style="background:white">
        <input data-field="request_number" value="REQ-01">
        <input data-field="requester_name" value="أحمد المدني">
        <input data-field="amount" value="">
        <input type="date" data-field="required_date" value="">
        <input type="radio" data-radio="priority" data-option="عادي" checked>
        <input type="radio" data-radio="priority" data-option="عاجل">
        <input type="checkbox" data-checkbox="invoice" checked>
        <input type="checkbox" data-checkbox="contract">
      </div>
      <div data-pdf-page style="background:white">
        <input data-field="request_number" value="REQ-01">
        <textarea data-field="review_notes"></textarea>
        <input data-field="sign_1_name">
        <input data-field="sign_1_signature">
        <input type="radio" data-radio="review_decision" data-option="قبول">
        <input type="radio" data-radio="review_decision" data-option="رفض">
      </div>
    `;
    const rect = (left: number, top: number, width: number, height: number) =>
      ({ x: left, y: top, left, top, right: left + width, bottom: top + height, width, height, toJSON: () => ({}) });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return this.hasAttribute("data-pdf-page") ? rect(0, 0, 794, 1123) : rect(48, 80, 160, 20);
    });

    const bytes = await buildFillablePdfBytes(root, "اختبار-طلب.pdf");
    expect(root.querySelector('[data-field="required_date"]')?.getAttribute("type")).toBe("date");
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(2);
    const fields = pdf.getForm().getFields().map((field) => field.getName());
    expect(fields).toEqual(expect.arrayContaining([
      "amount", "required_date", "contract", "review_notes",
      "sign_1_name", "sign_1_signature", "review_decision",
    ]));
    expect(fields).not.toContain("requester_name");
    expect(fields).not.toContain("request_number");
    expect(fields).not.toContain("invoice");
    expect(fields).not.toContain("priority");
    expect(pdf.getForm().getRadioGroup("review_decision").getOptions()).toHaveLength(2);
    expect(pdf.getForm().getTextField("review_notes").isMultiline()).toBe(true);

    // Reviewer two fills missing fields, then forwards the saved PDF to reviewer three.
    pdf.getForm().getTextField("amount").setText("5000");
    pdf.getForm().getTextField("sign_1_name").setText("Finance Reviewer");
    pdf.getForm().getRadioGroup("review_decision").select("option_1");
    pdf.getForm().getCheckBox("contract").check();

    const forwarded = await PDFDocument.load(await pdf.save());
    expect(forwarded.getForm().getTextField("amount").getText()).toBe("5000");
    expect(forwarded.getForm().getTextField("sign_1_name").getText()).toBe("Finance Reviewer");
    expect(forwarded.getForm().getRadioGroup("review_decision").getSelected()).toBe("option_1");
    expect(forwarded.getForm().getCheckBox("contract").isChecked()).toBe(true);
    expect(forwarded.getForm().getTextField("sign_1_signature")).toBeDefined();

    // A request number printed on both pages is the same editable PDF field.
    root.querySelectorAll<HTMLInputElement>('[data-field="request_number"]').forEach((input) => {
      input.value = "";
    });
    const blankRequest = await PDFDocument.load(await buildFillablePdfBytes(root, "طلب.pdf"));
    expect(blankRequest.getForm().getTextField("request_number").acroField.getWidgets()).toHaveLength(2);
  });
  it("captures empty dates without native hints, preserves entered dates, then restores calendar controls", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ text: async () => "" })));
    Object.defineProperty(document, "fonts", { configurable: true, value: { ready: Promise.resolve() } });
    const root = document.createElement("div");
    root.innerHTML = '<div data-pdf-page><input type="date" data-field="empty_date"><input type="date" data-field="filled_date" value="2026-10-25"></div>';
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ x: 0, y: 0, left: 0, top: 0, right: 794, bottom: 1123, width: 794, height: 1123, toJSON: () => ({}) });
    const original = await vi.mocked(toJpeg)(root);
    vi.mocked(toJpeg).mockImplementationOnce(async () => {
      expect(root.querySelector('[data-field="empty_date"]')?.getAttribute("type")).toBe("text");
      expect(root.querySelector<HTMLInputElement>('[data-field="empty_date"]')?.value).toBe("");
      expect(root.querySelector<HTMLInputElement>('[data-field="filled_date"]')?.value).toBe("2026-10-25");
      return original;
    });
    const pdf = await PDFDocument.load(await buildFillablePdfBytes(root, "dates.pdf"));
    expect(pdf.getForm().getTextField("empty_date").getText()).toBeUndefined();
    expect(pdf.getForm().getFieldMaybe("filled_date")).toBeUndefined();
    expect(root.querySelector('[data-field="empty_date"]')?.getAttribute("type")).toBe("date");
    expect(root.querySelector<HTMLInputElement>('[data-field="filled_date"]')?.value).toBe("2026-10-25");
  });
});
