import type { FormDef, FormField } from "@/lib/forms";
import { completeItemRow, deriveFormValues, isDerivedField, normalizeNumericText } from "@/lib/form-calculations";

/** Create genuine .xlsx OOXML entirely offline, without a spreadsheet dependency.
 * ZIP uses STORED entries; user input is always a literal string or number,
 * never an Excel formula (including input beginning with "=").
 */
type Cell = { value: string; number?: boolean; heading?: boolean };
type Sheet = { name: string; rows: Cell[][]; widths: number[] };
const cell = (value: unknown, number = false, heading = false): Cell => ({
  value: value == null ? "" : String(value), number, heading,
});
const headings = (...values: string[]): Cell[] => values.map((value) => cell(value, false, true));
const escapeXml = (s: string): string => [...s].filter((char) => {
  const code = char.charCodeAt(0);
  return !((code <= 8) || (code >= 11 && code <= 12) || (code >= 14 && code <= 31) || code === 65534 || code === 65535);
}).join("")
  .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const colName = (index: number): string => {
  let value = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    value = String.fromCharCode(65 + (n - 1) % 26) + value;
  }
  return value;
};
const sanitizeName = (s: string, used: Set<string>): string => {
  let clean = s;
  for (const forbidden of ["[", "]", ":", "*", "?", "/", "\\"]) clean = clean.split(forbidden).join(" ");
  const base = clean.replace(/^'+|'+$/g, "").trim().slice(0, 31) || "Sheet";
  let name = base;
  for (let i = 2; used.has(name.toLowerCase()); i++) {
    const suffix = " " + i;
    name = base.slice(0, 31 - suffix.length) + suffix;
  }
  used.add(name.toLowerCase());
  return name;
};
const numericColumn = (s: string) =>
  /الكمية|^كمية|الحجم|الإجمالي|التراكمي|الطول|العرض|العمق|الوزن|سعر|تكلفة|قيمة|الموازنة|الفعلي|التزامات|المتبقية|المتبقي|المصروف|رصيد|الحسم|نسبة|عدد الرحلات|حمولة|الأعمال المتبقية|[\s(]م[³²]?[)]|\b(price|cost|qty|quantity|amount|total|rate|hours|trips|volume)\b/i.test(s);
const numericLiteral = (s: string): string | undefined => {
  const normalized = normalizeNumericText(s).replace(/,/g, "");
  return /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(normalized) && Number.isFinite(Number(normalized))
    ? normalized : undefined;
};
const sheetXml = (s: Sheet): string => {
  const columnCount = Math.max(1, ...s.rows.map((r) => r.length));
  const cols = Array.from({ length: columnCount }, (_, index) => {
    const width = s.widths[index] ?? 22;
    return '<col min="' + (index + 1) + '" max="' + (index + 1) + '" width="' + width + '" customWidth="1"/>';
  }).join("");
  const rows = s.rows.map((fields, ri) => '<row r="' + (ri + 1) + '">' + fields.map((field, ci) => {
    const id = colName(ci) + (ri + 1);
    const num = field.number ? numericLiteral(field.value) : undefined;
    return num === undefined
      ? '<c r="' + id + '" s="' + (field.heading ? 1 : 2) + '" t="inlineStr"><is><t xml:space="preserve">' + escapeXml(field.value) + '</t></is></c>'
      : '<c r="' + id + '" s="' + (field.heading ? 1 : 2) + '" t="n"><v>' + num + '</v></c>';
  }).join("") + '</row>').join("");
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<dimension ref="A1:' + colName(columnCount - 1) + Math.max(s.rows.length, 1) + '"/>' +
    '<sheetViews><sheetView workbookViewId="0" rightToLeft="1"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="21"/><cols>' + cols + '</cols><sheetData>' + rows + '</sheetData>' +
    '<pageMargins left="0.25" right="0.25" top="0.6" bottom="0.6" header="0.2" footer="0.2"/></worksheet>';
};
const stylesXml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
  '<fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts>' +
  '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF234157"/><bgColor indexed="64"/></patternFill></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf>' +
  '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right" vertical="center" wrapText="1"/></xf></cellXfs>' +
  '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
const encode = new TextEncoder();
const little16 = (a: Uint8Array, i: number, v: number) =>
  new DataView(a.buffer, a.byteOffset).setUint16(i, v, true);
const little32 = (a: Uint8Array, i: number, v: number) =>
  new DataView(a.buffer, a.byteOffset).setUint32(i, v >>> 0, true);
const join = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let start = 0;
  parts.forEach((part) => { out.set(part, start); start += part.length; });
  return out;
};
const crcs = Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let bit = 0; bit < 8; bit++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  return c >>> 0;
});
const crc32 = (bytes: Uint8Array) => {
  let c = 0xffffffff;
  for (const byte of bytes) c = crcs[(c ^ byte) & 255]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
export function zipXlsxParts(files: readonly { path: string; body: string }[]): Uint8Array {
  if (files.length < 1 || files.length > 65535) throw new Error("Invalid XLSX file count");
  const locals: Uint8Array[] = [], centers: Uint8Array[] = [];
  let offset = 0;
  files.forEach((file) => {
    const path = encode.encode(file.path), body = encode.encode(file.body);
    const checksum = crc32(body);
    const local = new Uint8Array(30 + path.length);
    little32(local, 0, 0x04034b50); little16(local, 4, 20); little16(local, 8, 0);
    little32(local, 14, checksum); little32(local, 18, body.length); little32(local, 22, body.length);
    little16(local, 26, path.length); local.set(path, 30);
    locals.push(local, body);
    const central = new Uint8Array(46 + path.length);
    little32(central, 0, 0x02014b50); little16(central, 4, 20); little16(central, 6, 20);
    little32(central, 16, checksum); little32(central, 20, body.length); little32(central, 24, body.length);
    little16(central, 28, path.length); little32(central, 42, offset); central.set(path, 46);
    centers.push(central);
    offset += local.length + body.length;
  });
  const central = join(centers), end = new Uint8Array(22);
  little32(end, 0, 0x06054b50); little16(end, 8, files.length); little16(end, 10, files.length);
  little32(end, 12, central.length); little32(end, 16, offset);
  return join([...locals, central, end]);
}
export const hasExportableTable = (form: FormDef): boolean =>
  form.sections.some((section) => section.fields.some((field) => field.type === "table"));

export function buildFormXlsxBytes(form: FormDef, input: Readonly<Record<string, unknown>>): Uint8Array {
  const calculated = deriveFormValues(form.id, input);
  const sections = form.sections.filter((section) => !section.approval);
  const names = new Set<string>(), sheets: Sheet[] = [];
  const details: Cell[][] = [
    headings("الحقل", "القيمة"),
    [cell("اسم النموذج"), cell(form.title)],
    [cell("رمز النموذج"), cell(form.code)],
    [cell("رقم المستند المحلي"), cell(input["request_number"])],
    [cell("تاريخ الإعداد"), cell(input["request_date"])],
  ];
  const summary: Cell[][] = [
    headings("المؤشر", "القيمة"),
    [cell("النموذج"), cell(form.title)],
    [cell("ملاحظة"), cell("مخرجات حسابية وليست شهادة مستخلص أو اعتماد دفع أو قيد محاسبي")],
  ];
  const tables: { field: FormField; section: string }[] = [];
  for (const section of sections) for (const field of section.fields) {
    if (field.type === "table") {
      tables.push({ field, section: section.title });
    } else if (!["structured-table", "panels", "checkboxes"].includes(field.type)) {
      const value = isDerivedField(form.id, field.name) ? calculated[field.name] : (input[field.name] ?? field.defaultValue);
      const display = Array.isArray(value) ? value.join("، ") : String(value ?? "");
      if (display.trim()) {
        (isDerivedField(form.id, field.name) ? summary : details).push([cell(field.label), cell(display, field.type === "number")]);
      }
    }
  }
  const known = new Set(sections.flatMap((section) => section.fields.map((field) => field.name)));
  for (const [key, value] of Object.entries(calculated)) {
    if (!known.has(key)) summary.push([cell(key), cell(value, true)]);
  }
  sheets.push({ name: sanitizeName("بيانات النموذج", names), rows: details, widths: [47, 59] });
  // Keep the accounting table and summary in their established positions;
  // documentary reference tables follow as separate sheets.
  const orderedTables = [...tables].sort((a, b) => Number(b.field.name === "items") - Number(a.field.name === "items"));
  orderedTables.forEach(({ field, section }, index) => {
    const columns = field.columns ?? [], raw = input[field.name];
    const lines = (Array.isArray(raw) ? raw : [])
      .filter((values): values is string[] => Array.isArray(values) && values.some((value) => String(value ?? "").trim()))
      .map((values) => completeItemRow(columns, values));
    const rows: Cell[][] = [headings("بيان البنود", section + " — " + field.label), headings("م", ...columns)];
    lines.forEach((values, ri) => rows.push([
      cell(ri + 1, true),
      ...columns.map((column, ci) => cell(values[ci], numericColumn(column))),
    ]));
    if (!lines.length) rows.push([cell("لا توجد بنود مدخلة")]);
    sheets.push({
      name: sanitizeName(field.name === "items" ? "البنود" : field.label, names),
      rows, widths: [7, ...columns.map((column, ci) =>
        ci === 0 && columns.length < 6 ? 37 : Math.max(18, Math.min(column.length * 0.7, 35)))],
    });
  });
  if (summary.length > 3) {
    const summarySheet = { name: sanitizeName("الملخص الحسابي", names), rows: summary, widths: [53, 50] };
    sheets.splice(orderedTables.some(({ field }) => field.name === "items") ? 2 : sheets.length, 0, summarySheet);
  }

  const prefix = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const contentTypes = prefix + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("") +
    '</Types>';
  const workbook = prefix + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<bookViews><workbookView/></bookViews><sheets>' +
    sheets.map((s, i) => '<sheet name="' + escapeXml(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join("") +
    '</sheets></workbook>';
  const workbookRels = prefix + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join("") +
    '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>';
  const rootRels = prefix + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>';
  return zipXlsxParts([
    { path: "[Content_Types].xml", body: contentTypes },
    { path: "_rels/.rels", body: rootRels },
    { path: "xl/workbook.xml", body: workbook },
    { path: "xl/_rels/workbook.xml.rels", body: workbookRels },
    { path: "xl/styles.xml", body: stylesXml },
    ...sheets.map((s, i) => ({ path: "xl/worksheets/sheet" + (i + 1) + ".xml", body: sheetXml(s) })),
  ]);
}

/** Export without a server, account, database, or externally hosted converter. */
export function downloadFormXlsx(form: FormDef, values: Readonly<Record<string, unknown>>, filename: string): void {
  const data = buildFormXlsxBytes(form, values);
  const url = URL.createObjectURL(new Blob([data as BlobPart], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  }));
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename.endsWith(".xlsx") ? filename : filename + ".xlsx";
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

