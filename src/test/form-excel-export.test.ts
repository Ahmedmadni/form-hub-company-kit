import { describe, expect, it } from "vitest";
import { getForm, forms } from "@/lib/forms";
import { buildFormXlsxBytes, hasExportableTable, zipXlsxParts } from "@/lib/form-excel-export";

const decoder = new TextDecoder();
/** Decode uncompressed local ZIP parts and assert correct ZIP framing. */
const readZip = (data: Uint8Array): Map<string, string> => {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const contents = new Map<string, string>();
  let position = 0;
  while (view.getUint32(position, true) === 0x04034b50) {
    const method = view.getUint16(position + 8, true);
    expect(method).toBe(0);
    const size = view.getUint32(position + 18, true);
    const nameLength = view.getUint16(position + 26, true);
    const extraLength = view.getUint16(position + 28, true);
    const start = position + 30;
    const name = decoder.decode(data.subarray(start, start + nameLength));
    const from = start + nameLength + extraLength;
    const content = decoder.decode(data.subarray(from, from + size));
    expect(contents.has(name)).toBe(false);
    contents.set(name, content);
    position = from + size;
  }
  expect(view.getUint32(position, true)).toBe(0x02014b50);
  const tail = data.byteLength - 22;
  expect(view.getUint32(tail, true)).toBe(0x06054b50);
  expect(view.getUint16(tail + 10, true)).toBe(contents.size);
  return contents;
};
const xmlPartsAreValid = (parts: Map<string, string>) => {
  // The app's JSDOM test setup provides a DOM parser. Parse each OOXML part
  // separately so Excel doesn't silently repair broken tags or entities.
  for (const [name, content] of parts) {
    if (!name.endsWith(".xml") && !name.endsWith(".rels")) continue;
    const document = new DOMParser().parseFromString(content, "application/xml");
    expect(document.querySelector("parsererror"), name).toBeNull();
  }
};

describe("offline real Excel workbook export", () => {
  it("writes a valid ZIP with CRC32, central directory, OOXML relationships and XML", () => {
    const data = zipXlsxParts([{ path: "sample.txt", body: "123456789" }]);
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    expect(view.getUint32(14, true)).toBe(0xcbf43926);
    expect(readZip(data).get("sample.txt")).toBe("123456789");
    const parts = readZip(buildFormXlsxBytes(getForm("subcontractor-certificate")!, {}));
    expect(parts.has("[Content_Types].xml")).toBe(true);
    expect(parts.has("_rels/.rels")).toBe(true);
    expect(parts.has("xl/workbook.xml")).toBe(true);
    expect(parts.has("xl/_rels/workbook.xml.rels")).toBe(true);
    expect(parts.has("xl/styles.xml")).toBe(true);
    expect(parts.has("xl/worksheets/sheet1.xml")).toBe(true);
    expect(parts.has("xl/worksheets/sheet2.xml")).toBe(true);
    expect(parts.get("xl/workbook.xml")).toContain('sheet name="بيانات النموذج"');
    expect(parts.get("xl/workbook.xml")).toContain('sheet name="البنود"');
    xmlPartsAreValid(parts);
  });

  it("exports subcontractor incremental period values, Arabic numbers and real numeric Excel cells", () => {
    const form = getForm("subcontractor-certificate")!;
    const parts = readZip(buildFormXlsxBytes(form, {
      request_number: "FIN-SC-2026-000010",
      request_date: "2026-11-12",
      subcontractor_name: "مقاول المقاولات",
      subcontract_reference: "000123",
      subcontractor_vat_id: "300000001234003",
      items: [["حفر", "م³", "500", "١٠٠", "١٨٠", "25", "999999"]],
      retention_rate: "10",
      advance_recovery: "100",
      other_deductions: "0",
      invoice_vat_amount: "150",
      tax_invoice_ref: "INV-2026-001",
    }));
    const details = parts.get("xl/worksheets/sheet1.xml")!;
    const lines = parts.get("xl/worksheets/sheet2.xml")!;
    const summary = parts.get("xl/worksheets/sheet3.xml")!;
    expect(details).toContain("FIN-SC-2026-000010");
    expect(details).toContain('t="inlineStr"><is><t xml:space="preserve">000123');
    expect(lines).toContain('<c r="E3" s="2" t="n"><v>100</v></c>');
    expect(lines).toContain('<c r="F3" s="2" t="n"><v>180</v></c>');
    expect(lines).toContain('<c r="H3" s="2" t="n"><v>2000</v></c>');
    expect(lines).not.toContain("999999");
    expect(summary).toContain("period");
    expect(summary).toContain(">2000</v>");
    expect(summary).toContain(">1750</v>");
    expect(summary).toContain(">1900</v>");
    xmlPartsAreValid(parts);
  });

  it("escapes XML, preserves malicious formula-like values as inert strings and omits blank rows", () => {
    const form = getForm("subcontractor-certificate")!;
    const xml = readZip(buildFormXlsxBytes(form, {
      subcontractor_name: '=HYPERLINK("https://bad.example","click")',
      subcontract_reference: "<SITE & #23>",
      items: [
        ["+CMD|' /C calc'!", "م³", "10", "0", "3", "5", ""],
        ["", "", "", "", "", "", ""],
      ],
    }));
    const details = xml.get("xl/worksheets/sheet1.xml")!;
    const lines = xml.get("xl/worksheets/sheet2.xml")!;
    expect(details).toContain("=HYPERLINK(&quot;https://bad.example&quot;,&quot;click&quot;)");
    expect(details).toContain("&lt;SITE &amp; #23&gt;");
    expect(lines).toContain("+CMD|&apos; /C calc&apos;!");
    expect(lines).not.toContain("<f>");
    expect(lines).not.toContain('r="A4"');
    const any = [...xml.values()].join("");
    expect(any).not.toContain("<f>");
    xmlPartsAreValid(xml);
  });

  it("exports budget variance data without stale computed values or approval signatures", () => {
    const form = getForm("project-cost-variance")!;
    const parts = readZip(buildFormXlsxBytes(form, {
      project_name: "PR-101",
      items: [
        ["حفارات", "10000", "4000", "2000", "1500", "999", "999"],
        ["ترحيل", "5000", "3000", "1000", "1000", "999", "999"],
      ],
    }));
    const lines = parts.get("xl/worksheets/sheet2.xml")!;
    expect(lines).toContain('<c r="G3" s="2" t="n"><v>7500</v></c>');
    expect(lines).toContain('<c r="H3" s="2" t="n"><v>2500</v></c>');
    expect(lines).not.toContain(">999<");
    const summary = parts.get("xl/worksheets/sheet3.xml")!;
    expect(summary).toContain(">12500</v>");
    expect(summary).toContain(">2500</v>");
    expect([...parts.values()].join("")).not.toContain("توثيق تقرير مراقبة التكاليف — توقيع اختياري");
    xmlPartsAreValid(parts);
  });

  it("only shows Excel export for tabular forms, and covers the construction and purchasing sheets", () => {
    expect(forms.length).toBe(75);
    for (const id of [
      "subcontractor-certificate", "boq-quantity-survey", "project-cost-variance",
      "excavation-daily-measurement", "hauling-daily-log", "purchase-order", "budget-request",
    ]) {
      const form = getForm(id)!;
      expect(hasExportableTable(form)).toBe(true);
      expect(buildFormXlsxBytes(form, {}).length).toBeGreaterThan(2000);
    }
    expect(hasExportableTable(getForm("salary-certificate")!)).toBe(false);
  });
});
