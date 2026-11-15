import { describe, expect, it } from "vitest";
import { reviewTablePaste } from "@/lib/table-paste-review";

const columns = [
  "البند / وصف العمل", "الوحدة", "كمية العقد",
  "الكمية السابقة الموثقة", "الكمية التراكمية الموثقة",
  "سعر الوحدة (ر.س)", "قيمة أعمال الفترة (ر.س)",
];

describe("Excel pre-import review", () => {
  it("previews exactly the derived subtotal that will be committed", () => {
    const original = [columns.map(() => ""), columns.map(() => "")];
    const data = "حفر\tم³\t200\t20\t60\t50\t999999";
    const preview = reviewTablePaste({ rows: original, columns, text: data, mode: "append" });
    expect(preview.result.ok).toBe(true);
    expect(preview.result.rows[0]?.[6]).toBe("2000");
    expect(preview.previewRows[0]?.values[6]).toBe("2000");
    expect(preview.computedColumns).toContain(6);
    expect(original[0]?.[0]).toBe(""); // no edits before confirmation
  });

  it("flags invalid numeric input but keeps review advisory", () => {
    const preview = reviewTablePaste({
      rows: [], columns,
      text: "حفر\tم³\ttext\t20\t60\t50",
      mode: "append",
    });
    expect(preview.result.ok).toBe(true);
    expect(preview.issues.some((issue) => issue.column === "كمية العقد")).toBe(true);
  });

  it("flags backward certified quantities without approving payment", () => {
    const preview = reviewTablePaste({
      rows: [], columns, text: "حفر\tم³\t200\t90\t60\t50", mode: "append",
    });
    expect(preview.result.ok).toBe(true);
    expect(preview.issues.some((issue) => issue.message.includes("التراكمية أقل"))).toBe(true);
    expect(preview.previewRows[0]?.values[6]).toBe("");
  });

  it("reports overwritten values for direct paste and leaves originals untouched", () => {
    const previous = [["قديم", "م³", "10", "1", "5", "20", "80"]];
    const review = reviewTablePaste({
      rows: previous, columns,
      text: "جديد\tم³\t200\t20\t60\t50",
      mode: "replace", startRow: 0, startColumn: 0,
    });
    expect(review.overwriteCount).toBeGreaterThan(0);
    expect(review.previewRows[0]?.number).toBe(1);
    expect(review.previewRows[0]?.changed[0]).toBe(true);
    expect(review.result.rows[0]?.[0]).toBe("جديد");
    expect(previous[0]?.[0]).toBe("قديم");
  });

  it("preserves any failed import and presents the original failure", () => {
    const input = Array.from({ length: 30 }, () => ["حفر", "م³", "1"]);
    const review = reviewTablePaste({
      rows: input, columns, text: "new\tم³\t1\t0\t1\t5", mode: "append",
    });
    expect(review.result.ok).toBe(false);
    expect(review.previewRows).toHaveLength(0);
    expect(review.result.rows).toEqual(input);
    expect(review.result.message).toContain("30");
  });

  it("limits visible preview rows but accounts for all pasted rows", () => {
    const lines = Array.from({ length: 12 }, (_, index) =>
      "بند " + index + "\tم³\t10\t0\t5\t2").join("\n");
    const review = reviewTablePaste({
      rows: [], columns, text: lines, mode: "append", previewLimit: 4,
    });
    expect(review.previewRows).toHaveLength(4);
    expect(review.remainder).toBe(8);
    expect(review.result.written).toBe(12);
    expect(review.previewRows[0]?.number).toBe(1);
  });

  it("warns of negative values but does not block a potentially valid credit note", () => {
    const review = reviewTablePaste({
      rows: [], columns, text: "خصم\tم³\t10\t0\t3\t-2", mode: "append",
    });
    expect(review.result.ok).toBe(true);
    expect(review.issues.some((issue) => issue.message.includes("سالبة"))).toBe(true);
  });
});
