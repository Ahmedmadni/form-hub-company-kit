import { describe, expect, it } from "vitest";
import { describePrintLayoutIssues, inspectPrintLayout } from "@/lib/print-layout";

function createPage() {
  const root = document.createElement("div");
  root.innerHTML = `
    <article data-pdf-page>
      <main class="document-body"><section id="content"></section></main>
      <footer class="document-footer"></footer>
      <input data-field="asset_number" value="AST-10" />
      <textarea data-field="notes"></textarea>
    </article>
  `;
  const body = root.querySelector<HTMLElement>(".document-body")!;
  Object.defineProperties(body, {
    clientHeight: { configurable: true, value: 300 },
    scrollHeight: { configurable: true, value: 300 },
  });
  const footer = root.querySelector<HTMLElement>(".document-footer")!;
  footer.getBoundingClientRect = () => ({ top: 500 } as DOMRect);
  const content = root.querySelector<HTMLElement>("#content")!;
  content.getBoundingClientRect = () => ({ bottom: 470 } as DOMRect);
  return { root, body, footer, content };
}

describe("A4 print preflight", () => {
  it("accepts content fitting inside its page without field overflow", () => {
    const { root } = createPage();
    expect(inspectPrintLayout(root)).toEqual([]);
  });

  it("detects document content exceeding the footer boundary", () => {
    const { root, content } = createPage();
    content.getBoundingClientRect = () => ({ bottom: 530 } as DOMRect);
    expect(inspectPrintLayout(root)).toContainEqual({ page: 1, type: "page-overflow" });
  });

  it("detects document-body scroll overflow even when the last element is short", () => {
    const { root, body } = createPage();
    Object.defineProperty(body, "scrollHeight", { configurable: true, value: 350 });
    expect(inspectPrintLayout(root)).toContainEqual({ page: 1, type: "page-overflow" });
  });

  it("detects entered field text that may be clipped in export", () => {
    const { root } = createPage();
    const notes = root.querySelector<HTMLTextAreaElement>("textarea")!;
    notes.value = "ملحوظات طويلة حول الأصل";
    Object.defineProperties(notes, {
      clientHeight: { configurable: true, value: 20 },
      scrollHeight: { configurable: true, value: 60 },
    });
    const issues = inspectPrintLayout(root);
    expect(issues).toContainEqual({ page: 1, type: "field-overflow", field: "notes" });
    expect(describePrintLayoutIssues(issues)).toContain("خانات");
  });

  it("ignores empty fields and processes the supplied page element directly", () => {
    const { root } = createPage();
    const input = root.querySelector<HTMLInputElement>("input")!;
    input.value = "";
    Object.defineProperties(input, { clientWidth: { configurable: true, value: 10 }, scrollWidth: { configurable: true, value: 100 } });
    expect(inspectPrintLayout(root.querySelector<HTMLElement>("[data-pdf-page]")!)).toEqual([]);
  });
});
