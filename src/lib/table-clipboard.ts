import { calculatedTableColumns, completeItemRow, normalizeNumericText } from "@/lib/form-calculations";

export const TABLE_MAX_ROWS = 30;
export const EXCEL_PASTE_MAX_CHARS = 20000;

export type GridPosition = { row: number; column: number };
type PasteMode = "append" | "replace";
export type ExcelPasteResult = {
  ok: boolean;
  rows: string[][];
  written: number;
  headersSkipped: boolean;
  message: string;
};

/** Read Excel/Sheets tab-separated clipboard text, including quoted tabs/newlines. */
export function parseExcelTsv(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, "");
  const result: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else if (quoted) quoted = false;
      else if (cell === "") quoted = true;
      else cell += char;
    } else if (char === "\t" && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\r" || char === "\n") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      result.push(row);
      row = [];
      cell = "";
    } else if (char === "\r" && quoted && text[i + 1] === "\n") {
      cell += "\n";
      i++;
    } else {
      cell += char;
    }
  }
  row.push(cell);
  result.push(row);
  while (result.length && result[result.length - 1]!.every((value) => !value.trim())) result.pop();
  return result;
}

const normalizeHeader = (value: string) => value
  .replace(/[\u200e\u200f\uFEFF]/g, "")
  .replace(/\s+/g, " ").replace(/[أإآ]/g, "ا").trim().toLowerCase();

function isEmptyRow(row: readonly string[]) {
  return row.every((value) => !String(value ?? "").trim());
}

/**
 * Paste is a local-only edit. Existing data is unchanged on failure.
 * Read-only formulas are always recomputed from underlying inputs.
 * Full-width TSV may include the computed columns; editable-only TSV may omit them.
 */
export function pasteExcelCells(args: {
  rows: readonly (readonly string[])[];
  columns: readonly string[];
  text: string;
  mode: PasteMode;
  startRow?: number;
  startColumn?: number;
  maxRows?: number;
}): ExcelPasteResult {
  const { rows, columns, text, mode } = args;
  const maxRows = args.maxRows ?? TABLE_MAX_ROWS;
  const unchanged = rows.map((row) => [...row]);
  const fail = (message: string): ExcelPasteResult =>
    ({ ok: false, rows: unchanged, written: 0, headersSkipped: false, message });
  if (!text.trim()) return fail("لا توجد بيانات للصق.");
  if (text.length > EXCEL_PASTE_MAX_CHARS) return fail("النطاق كبير جدًا؛ قسّم النسخ إلى مجموعات أصغر.");
  if (!columns.length || maxRows < 1) return fail("الجدول غير متاح للصق.");
  const parsed = parseExcelTsv(text);
  const initial = parsed[0] ?? [];
  const normalizedColumns = columns.map(normalizeHeader);
  const mappedHeader = initial.map((heading) => {
    const normalized = normalizeHeader(heading);
    if (["#", "م", "رقم", "رقم البند", "no.", "number"].includes(normalized)) return -1;
    return normalizedColumns.indexOf(normalized);
  });
  const knownHeadings = mappedHeader.filter((value) => value >= 0);
  const headersSkipped = knownHeadings.length >= 2 &&
    new Set(knownHeadings).size === knownHeadings.length &&
    initial.every((value, index) => !value.trim() || mappedHeader[index] !== -1 ||
      ["#", "م", "رقم", "رقم البند", "no.", "number"].includes(normalizeHeader(value)));
  const source = (headersSkipped ? parsed.slice(1) : parsed).filter((line) => !isEmptyRow(line));
  if (!source.length) return fail("لم يتم العثور على صفوف بيانات صالحة بعد العناوين.");
  const derived = new Set(calculatedTableColumns(columns));
  const editable = columns.map((_, index) => index).filter((index) => !derived.has(index));
  const startColumn = Math.floor(args.startColumn ?? 0);
  const startRow = Math.floor(args.startRow ?? 0);
  if (startColumn < 0 || startColumn >= columns.length || startRow < 0)
    return fail("موضع اللصق خارج الجدول.");
  const width = Math.max(...source.map((line) => line.length));
  // When a whole row including formula columns is copied, preserve its
  // original column positions, but discard any pasted computed totals.
  const fullWidth = mode === "append"
    ? width === columns.length
    : startColumn === 0 && width === columns.length;
  const targetColumns = headersSkipped
    ? mappedHeader
    : fullWidth
      ? columns.map((_, index) => index)
      : editable.filter((index) => index >= (mode === "append" ? 0 : startColumn));
  if (source.some((line) => line.some((cell, index) =>
    cell.trim() && (index >= targetColumns.length || targetColumns[index] === undefined))))
    return fail("عدد أعمدة Excel أكبر من الأعمدة المتاحة. راجع ترتيب الأعمدة.");
  const base = mode === "append" ? unchanged.filter((line) => !isEmptyRow(line)) : unchanged;
  const offset = mode === "append" ? base.length : startRow;
  if (offset + source.length > maxRows)
    return fail("لن يتم اللصق: الحد الأقصى " + maxRows + " بندًا. البيانات الحالية لم تتغير.");
  if (mode === "replace" && startRow >= maxRows) return fail("موضع اللصق خارج الحد المسموح.");
  const output = base.map((line) => columns.map((_, index) => line[index] ?? ""));
  for (let n = 0; n < source.length; n++) {
    const rowIndex = offset + n;
    while (output.length <= rowIndex) output.push(columns.map(() => ""));
    const target = [...output[rowIndex]!];
    for (let index = 0; index < source[n]!.length; index++) {
      const dest = targetColumns[index];
      if (dest === undefined || dest < 0 || derived.has(dest)) continue;
      // Never evaluate a pasted string as a formula; it remains plain text.
      target[dest] = normalizeNumericText(source[n]![index]!).slice(0, 2000);
    }
    output[rowIndex] = completeItemRow(columns, target);
  }
  return {
    ok: true, rows: output, written: source.length, headersSkipped,
    message: "تم " + (mode === "append" ? "إضافة" : "تحديث") + " " + source.length +
      " بندًا. أُعيد حساب الخانات المشتقة؛ راجع المدخلات قبل اعتماد المستند.",
  };
}

/** Tab/Enter are row-major; Alt+Up/Down preserve the column across rows. */
export function nextEditableCell(
  current: GridPosition,
  totalRows: number,
  columns: number,
  computed: readonly number[],
  direction: "next" | "previous" | "down" | "up",
): GridPosition | null {
  if (totalRows < 1 || columns < 1) return null;
  const editable = Array.from({ length: columns }, (_, index) => index)
    .filter((index) => !computed.includes(index));
  if (!editable.length || !editable.includes(current.column)) return null;
  if (direction === "down" || direction === "up") {
    const targetRow = current.row + (direction === "down" ? 1 : -1);
    return targetRow >= 0 && targetRow < totalRows
      ? { row: targetRow, column: current.column } : null;
  }
  const index = editable.indexOf(current.column);
  const total = totalRows * editable.length;
  const linear = current.row * editable.length + index + (direction === "next" ? 1 : -1);
  return linear >= 0 && linear < total
    ? { row: Math.floor(linear / editable.length), column: editable[linear % editable.length]! }
    : null;
}
