import { describe, expect, it, vi } from "vitest";
import { PDFDocument } from "pdf-lib";
import { toJpeg } from "html-to-image";
import { inflateSync } from "node:zlib";
import { buildFillablePdfBytes } from "@/lib/fillable-pdf";

vi.mock("html-to-image", () => ({
  toJpeg: vi.fn(async () => "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAACAAIDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD3+iiigD//2Q=="),
}));

describe("PDF font network outage fallback", () => {
  it("creates A4 fillable PDF even if font service is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    Object.defineProperty(document, "fonts", {
      configurable: true, value: { ready: Promise.resolve() },
    });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, right: 794, bottom: 1123,
      width: 794, height: 1123, toJSON: () => ({}),
    });
    const root = document.createElement("div");
    root.innerHTML = '<div data-pdf-page style="background:#fff"><input data-field="signature_name" value=""><input data-field="net_amount" value="2300"></div>';
    const bytes = await buildFillablePdfBytes(root, "offline.pdf");
    const pdf = await PDFDocument.load(bytes);
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getForm().getTextField("signature_name").isReadOnly()).toBe(false);
    expect(pdf.getForm().getFieldMaybe("net_amount")).toBeUndefined();
    expect(root.classList.contains("pdf-capture")).toBe(false);
    expect(vi.mocked(fetch)).toHaveBeenCalledTimes(1);
    // Prevent returning a fully opaque red image as a replacement for a
    // missing company logo (it would cover the A4 letterhead).
    const placeholder = vi.mocked(toJpeg).mock.calls[0]?.[1]?.imagePlaceholder;
    expect(placeholder).toMatch(/^data:image\/png;base64,/);
    const pngBytes = Buffer.from(String(placeholder).split(",")[1] ?? "", "base64");
    expect(pngBytes.readUInt8(25)).toBe(6); // PNG RGBA
    const idat = pngBytes.indexOf(Buffer.from("IDAT"));
    expect(idat).toBeGreaterThan(0);
    const size = pngBytes.readUInt32BE(idat - 4);
    const raw = inflateSync(pngBytes.subarray(idat + 4, idat + 4 + size));
    expect(raw[4]).toBe(0); // fully transparent alpha

  });
});
