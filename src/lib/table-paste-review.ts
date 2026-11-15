import { normalizeNumericText, calculatedTableColumns } from "@/lib/form-calculations";
import { pasteExcelCells, type ExcelPasteResult } from "@/lib/table-clipboard";

type PasteMode = "append" | "replace";

export type PasteReviewIssue = {
  row: number;
  column: string;
  message: string;
};

export type PasteReviewRow = {
  number: number;
  values: string[];
  changed: boolean[];
};

export type TablePasteReview = {
  result: ExcelPasteResult;
  previewRows: PasteReviewRow[];
  issues: PasteReviewIssue[];
  overwriteCount: number;
  remainder: number;
  computedColumns: number[];
};

function numberFromInput(input: string): number | undefined {
  const normalized = normalizeNumericText(input.trim()).replace(/,/g, "");
  if (!/^-?\d+(?:\.\d+)?$/.test(normalized)) return undefined;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : undefined;
}

const likelyNumeric = (column: string) =>
  /كمية|الكمية|سعر|القيمة|قيمة|مبلغ|تكلفة|الموازنة|فرق|انحراف|رصيد|quantity|qty|price|amount|cost|variance|budget|total/i.test(column);

/**
 * Non-blocking preflight of the EXACT output produced by pasteExcelCells.
 * Nothing is committed until the user explicitly confirms the reviewed result.
 */
export function reviewTablePaste(args: {
  rows: readonly (readonly string[])[];
  columns: readonly string[];
  text: string;
  mode: PasteMode;
  startRow?: number;
  startColumn?: number;
  maxRows?: number;
  previewLimit?: number;
}): TablePasteReview {
  const result = pasteExcelCells(args);
  const derived = calculatedTableColumns(args.columns);
  const review: TablePasteReview = {
    result, previewRows: [], issues: [], overwriteCount: 0, remainder: 0, computedColumns: derived,
  };
  if (!result.ok) return review;

  const begin = args.mode === "append"
    ? result.rows.length - result.written : (args.startRow ?? 0);
  const limit = Math.max(1, Math.min(10, args.previewLimit ?? 5));
  for (let offset = 0; offset < result.written; offset++) {
    const index = begin + offset;
    const after = result.rows[index] ?? [];
    const before = args.mode === "replace" ? (args.rows[index] ?? []) : [];
    const changed = args.columns.map((_, col) => (after[col] ?? "") !== (before[col] ?? ""));
    for (let col = 0; col < args.columns.length; col++) {
      if (args.mode === "replace" && changed[col] && String(before[col] ?? "").trim()) {
        review.overwriteCount++;
      }
      if (derived.includes(col)) continue;
      const value = (after[col] ?? "").trim();
      if (!value || !likelyNumeric(args.columns[col]!)) continue;
      const number = numberFromInput(value);
      if (number === undefined) {
        review.issues.push({
          row: index + 1, column: args.columns[col]!,
          message: "القيمة ليست رقمًا صالحًا للحساب؛ راجعها قبل استخدام المستند.",
        });
      } else if (number < 0) {
        review.issues.push({
          row: index + 1, column: args.columns[col]!,
          message: "توجد قيمة سالبة؛ تأكد أنها مقصودة ومسموح بها لهذا البند.",
        });
      }
    }

    const previousIndex = args.columns.findIndex((col) =>
      /الكمية السابقة الموثقة|الكمية السابقة المثبتة|prior certified|previous measured/i.test(col));
    const currentIndex = args.columns.findIndex((col) =>
      /الكمية التراكمية الموثقة|current cumulative certified/i.test(col));
    if (previousIndex >= 0 && currentIndex >= 0) {
      const previous = numberFromInput(after[previousIndex] ?? "");
      const current = numberFromInput(after[currentIndex] ?? "");
      if (previous !== undefined && current !== undefined && current < previous) {
        review.issues.push({
          row: index + 1, column: args.columns[currentIndex]!,
          message: "الكمية التراكمية أقل من الكمية السابقة؛ قد ينتج عن ذلك مستخلص غير صحيح.",
        });
      }
    }
    if (offset < limit) review.previewRows.push({
      number: index + 1, values: args.columns.map((_, col) => after[col] ?? ""), changed,
    });
  }
  review.remainder = result.written - review.previewRows.length;
  return review;
}
