/** Helpers shared by the phone-first line-item editor. */
export function clampRowIndex(index: number, count: number): number {
  if (!Number.isFinite(index) || !Number.isFinite(count) || count < 1) return 0;
  return Math.min(Math.max(Math.floor(index), 0), Math.floor(count) - 1);
}

/** Duplicate a line without carrying old computed subtotal cells forward. */
export function duplicateItemRow(
  rows: readonly (readonly string[])[], index: number, columns: readonly string[],
  derive: (columns: readonly string[], row: readonly string[]) => string[],
  maxRows = 30,
): string[][] {
  const copy = rows.map((row) => [...row]);
  if (copy.length >= maxRows || index < 0 || index >= copy.length) return copy;
  const source = copy[index] ?? [];
  const recalculated = derive(columns, columns.map((_, column) => source[column] ?? ""));
  copy.splice(index + 1, 0, recalculated);
  return copy;
}

/** Summary shown in compact row navigator; never substitutes a certified total. */
export function describeItemRow(row: readonly string[], columns: readonly string[], number: number, english = false): string {
  const label = columns.findIndex((column) =>
    /البند|وصف|الصنف|البيان|العمل|نوع|اسم|description|item/i.test(column));
  const first = label >= 0 ? row[label] : row.find((value) => String(value ?? "").trim());
  return String(first ?? "").trim().slice(0, 65) || (english ? "Item " : "بند ") + number;
}
