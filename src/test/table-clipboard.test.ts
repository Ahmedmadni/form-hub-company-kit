import { describe, expect, it } from "vitest";
import { nextEditableCell, parseExcelTsv, pasteExcelCells } from "@/lib/table-clipboard";

const columns = [
  "البند / وصف العمل", "الوحدة", "كمية العقد",
  "الكمية السابقة الموثقة", "الكمية التراكمية الموثقة",
  "سعر الوحدة (ر.س)", "قيمة أعمال الفترة (ر.س)",
];

describe("Excel clipboard paste into local company tables", () => {
  it("parses Excel tabs, CRLF, quoted tabs, double quotes and multi-line descriptions", () => {
    const raw = 'وصف\tالوحدة\r\n"حفر\tواسع"\tم³\r\n"نقل\n""مخلفات"""\tطن\r\n';
    expect(parseExcelTsv(raw)).toEqual([
      ["وصف", "الوحدة"],
      ["حفر\tواسع", "م³"],
      ['نقل\n"مخلفات"', "طن"],
    ]);
  });

  it("appends over empty placeholders and recalculates pasted totals", () => {
    const result = pasteExcelCells({
      rows: [columns.map(() => ""), columns.map(() => "")], columns,
      text: "حفر\tم³\t200\t20\t60\t50\t999999\r\nترحيل\tم³\t100\t0\t10\t30\t888888\r\n",
      mode: "append",
    });
    expect(result.ok).toBe(true);
    expect(result.written).toBe(2);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]?.[6]).toBe("2000");
    expect(result.rows[1]?.[6]).toBe("300");
  });

  it("accepts editable-only Excel data without a computed total column", () => {
    const result = pasteExcelCells({
      rows: [], columns,
      text: "حفر\tم³\t٢٠٠\t٢٠\t٦٠\t٥٠\nترحيل\tم³\t100\t0\t25\t5",
      mode: "append",
    });
    expect(result.ok).toBe(true);
    expect(result.rows[0]?.slice(2, 7)).toEqual(["200", "20", "60", "50", "2000"]);
    expect(result.rows[1]?.[6]).toBe("125");
  });

  it("maps reordered Excel headers instead of misassigning columns", () => {
    const result = pasteExcelCells({
      rows: [], columns,
      text: [
        ["الوحدة", "البند / وصف العمل", "سعر الوحدة (ر.س)", "الكمية التراكمية الموثقة", "الكمية السابقة الموثقة", "كمية العقد"].join("\t"),
        ["م³", "حفر", "50", "60", "20", "200"].join("\t"),
      ].join("\n"),
      mode: "append",
    });
    expect(result.ok).toBe(true);
    expect(result.headersSkipped).toBe(true);
    expect(result.rows[0]).toEqual(["حفر", "م³", "200", "20", "60", "50", "2000"]);
  });

  it("replaces cells starting at a selected column, preserving unrelated fields", () => {
    const input = [["حفر", "م³", "", "", "", "", "999999"]];
    const result = pasteExcelCells({
      rows: input, columns, text: "٢٠٠\t٢٠\t٦٠\t٥٠", mode: "replace",
      startRow: 0, startColumn: 2,
    });
    expect(result.ok).toBe(true);
    expect(result.rows[0]).toEqual(["حفر", "م³", "200", "20", "60", "50", "2000"]);
    expect(input[0]?.[6]).toBe("999999"); // no mutation
  });

  it("does not execute formula-looking text pasted in a description cell", () => {
    const result = pasteExcelCells({
      rows: [], columns, text: "=SUM(A1:A8)\tم³\t200\t20\t60\t50",
      mode: "append",
    });
    expect(result.ok).toBe(true);
    expect(result.rows[0]?.[0]).toBe("=SUM(A1:A8)");
    expect(result.rows[0]?.[6]).toBe("2000");
  });

  it("rejects overflow atomically without losing existing rows", () => {
    const previous = Array.from({ length: 29 }, (_, i) =>
      ["بند " + i, "م³", "20", "1", "3", "5", "10"]);
    const result = pasteExcelCells({
      rows: previous, columns, text: "جديد\tم³\t20\t1\t3\t5\nآخر\tم³\t20\t1\t3\t5",
      mode: "append",
    });
    expect(result.ok).toBe(false);
    expect(result.rows).toEqual(previous);
    expect(previous).toHaveLength(29);
    expect(result.message).toContain("30");
  });

  it("rejects non-empty Excel columns that cannot fit the destination", () => {
    const result = pasteExcelCells({
      rows: [], columns, text: "a\tb\tc\td\te\tf\tg\th", mode: "append",
    });
    expect(result.ok).toBe(false);
    expect(result.written).toBe(0);
  });

  it("rejects oversized data without altering the current table", () => {
    const rows = [["حفر", "م³"]];
    const result = pasteExcelCells({ rows, columns, text: "x".repeat(20001), mode: "append" });
    expect(result.ok).toBe(false);
    expect(result.rows).toEqual(rows);
  });
});

describe("keyboard-driven table movement", () => {
  it("skips calculated cells and moves forward/backward over rows", () => {
    const lastEditable = { row: 0, column: 5 };
    expect(nextEditableCell(lastEditable, 3, 7, [6], "next")).toEqual({ row: 1, column: 0 });
    expect(nextEditableCell({ row: 1, column: 0 }, 3, 7, [6], "previous")).toEqual(lastEditable);
    expect(nextEditableCell({ row: 0, column: 0 }, 3, 7, [6], "previous")).toBeNull();
    expect(nextEditableCell({ row: 2, column: 5 }, 3, 7, [6], "next")).toBeNull();
  });

  it("supports up/down in a fixed column and exits only at boundaries", () => {
    expect(nextEditableCell({ row: 1, column: 2 }, 3, 7, [6], "up")).toEqual({ row: 0, column: 2 });
    expect(nextEditableCell({ row: 1, column: 2 }, 3, 7, [6], "down")).toEqual({ row: 2, column: 2 });
    expect(nextEditableCell({ row: 2, column: 2 }, 3, 7, [6], "down")).toBeNull();
    expect(nextEditableCell({ row: 0, column: 6 }, 3, 7, [6], "next")).toBeNull();
  });
});
