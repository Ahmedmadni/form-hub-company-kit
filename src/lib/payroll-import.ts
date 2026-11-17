import { normalizePayrollNationality, type PayrollInput } from "./payroll-costs";

/** Reads the value cells of the supplied FIN-PY-01 layout in memory. Identity and bank cells are ignored. */
async function unzipEntry(bytes: Uint8Array, path: string): Promise<string> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let central = -1;
  for (let offset = bytes.length - 22; offset >= Math.max(0, bytes.length - 65557); offset--) {
    if (view.getUint32(offset, true) === 0x06054b50) { central = offset; break; }
  }
  if (central < 0) throw new Error("الملف ليس مصنف Excel صالحًا");
  const count = view.getUint16(central + 10, true);
  let offset = view.getUint32(central + 16, true);
  const decoder = new TextDecoder();
  for (let index = 0; index < count; index++) {
    if (view.getUint32(offset, true) !== 0x02014b50) throw new Error("فهرس Excel غير صالح");
    const method = view.getUint16(offset + 10, true);
    const size = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true), extra = view.getUint16(offset + 30, true);
    const comment = view.getUint16(offset + 32, true), local = view.getUint32(offset + 42, true);
    const name = decoder.decode(bytes.slice(offset + 46, offset + 46 + nameLength));
    if (name === path) {
      if (view.getUint32(local, true) !== 0x04034b50) throw new Error("مدخل Excel غير صالح");
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const content = bytes.slice(start, start + size);
      if (method === 0) return decoder.decode(content);
      if (method !== 8) throw new Error("ضغط Excel غير مدعوم");
      const stream = new Blob([content as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return await new Response(stream).text();
    }
    offset += 46 + nameLength + extra + comment;
  }
  throw new Error("ورقة مسير الرواتب غير موجودة في Excel");
}

const xml = (text: string): Document => {
  const parsed = new DOMParser().parseFromString(text, "application/xml");
  if (parsed.querySelector("parsererror")) throw new Error("تعذر قراءة ورقة Excel");
  return parsed;
};
const letters = (cell: string): number => {
  const column = cell.match(/^[A-Z]+/)?.[0] ?? "";
  return [...column].reduce((value, char) => value * 26 + char.charCodeAt(0) - 64, 0) - 1;
};
const valueOf = (cell: Element, shared: string[]): string => {
  const inline = cell.getElementsByTagName("is")[0];
  if (inline) return Array.from(inline.getElementsByTagName("t")).map(node => node.textContent ?? "").join("");
  const value = cell.getElementsByTagName("v")[0]?.textContent ?? "";
  return cell.getAttribute("t") === "s" ? shared[Number(value)] ?? "" : value;
};
export async function importPayrollXlsx(file: File): Promise<PayrollInput[]> {
  if (file.size > 15_000_000) throw new Error("ملف Excel كبير جدًا؛ الحد 15 ميجابايت");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sharedText = await unzipEntry(bytes, "xl/sharedStrings.xml").catch(() => "<sst/>");
  const shared = Array.from(xml(sharedText).getElementsByTagName("si"))
    .map(item => Array.from(item.getElementsByTagName("t")).map(node => node.textContent ?? "").join(""));
  const workbook = xml(await unzipEntry(bytes, "xl/workbook.xml"));
  const sheet = Array.from(workbook.getElementsByTagName("sheet"))
    .find(item => item.getAttribute("name") === "مسير الرواتب");
  if (!sheet) throw new Error("ورقة «مسير الرواتب» غير موجودة");
  const relationshipId = sheet.getAttribute("r:id") ?? sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
  const relationships = xml(await unzipEntry(bytes, "xl/_rels/workbook.xml.rels"));
  const target = Array.from(relationships.getElementsByTagName("Relationship"))
    .find(item => item.getAttribute("Id") === relationshipId)?.getAttribute("Target");
  if (!target || target.includes("..") || /:\/\//.test(target)) throw new Error("مرجع ورقة Excel غير صالح");
  const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`;
  const rows = xml(await unzipEntry(bytes, path)).getElementsByTagName("row");
  const header = Array.from(rows).find(row => row.getAttribute("r") === "10");
  if (!header || !Array.from(header.getElementsByTagName("c")).some(cell => cell.getAttribute("r") === "B10" && valueOf(cell, shared).includes("الرقم الوظيفي")))
    throw new Error("تنسيق مسير الرواتب لا يطابق FIN-PY-01؛ لم تُستورد بيانات");
  const hasNationalityHeader = Array.from(header.getElementsByTagName("c")).some(cell => cell.getAttribute("r") === "G10" && valueOf(cell, shared).includes("الجنسية"));
  const output: PayrollInput[] = [];
  for (const row of Array.from(rows)) {
    if (Number(row.getAttribute("r")) <= 10) continue;
    const cells: string[] = [];
    for (const cell of Array.from(row.getElementsByTagName("c"))) cells[letters(cell.getAttribute("r") ?? "")] = valueOf(cell, shared).trim();
    if (!cells[1] && !cells[2]) continue;
    if (!cells[1] || !cells[2]) continue;
    const get = (column: number) => cells[column] || "0";
    output.push({ id: cells[1], name: cells[2], nationality: hasNationalityHeader ? normalizePayrollNationality(cells[6] ?? "") : "unknown", jobTitle: cells[3] ?? "", department: cells[4] ?? "", project: "",
      absenceDays: get(7), basic: get(8), housing: get(9), transport: get(10), otherAllowance: get(11), overtime: get(12),
      employeeInsurance: get(14), advances: get(16), penalties: get(17), otherDeduction: get(18),
      eosAccrual: get(27), leaveAccrual: get(28), medical: get(29), employerInsurance: get(30), airfare: get(31) });
  }
  if (!output.length) throw new Error("لا توجد صفوف موظفين في ورقة المسير");
  return output;
}
