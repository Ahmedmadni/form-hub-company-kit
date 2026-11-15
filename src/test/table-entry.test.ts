import { describe, expect, it } from "vitest";
import { clampRowIndex, describeItemRow, duplicateItemRow } from "@/lib/table-entry";
import { completeItemRow } from "@/lib/form-calculations";

describe("phone-focused table entry", () => {
  it("clamps selection after deleting rows and handles empty/invalid counts", () => {
    expect(clampRowIndex(3, 2)).toBe(1);
    expect(clampRowIndex(-2, 30)).toBe(0);
    expect(clampRowIndex(13, 30)).toBe(13);
    expect(clampRowIndex(30, 30)).toBe(29);
    expect(clampRowIndex(Number.NaN, 3)).toBe(0);
    expect(clampRowIndex(5, 0)).toBe(0);
  });
  it("duplicates a subcontractor line while recalculating the period subtotal", () => {
    const cols = ["البند / وصف العمل", "الوحدة", "كمية العقد", "الكمية السابقة الموثقة",
      "الكمية التراكمية الموثقة", "سعر الوحدة (ر.س)", "قيمة أعمال الفترة (ر.س)"];
    const original = [["حفر", "م³", "200", "20", "60", "50", "999999"]];
    const duplicated = duplicateItemRow(original, 0, cols, completeItemRow);
    expect(duplicated).toHaveLength(2);
    expect(duplicated[1]?.[6]).toBe("2000");
    expect(duplicated[0]?.[6]).toBe("999999"); // never mutate original
    expect(original).toHaveLength(1);
  });
  it("does not exceed the 30-row maximum or duplicate an invalid index", () => {
    const cols = ["البند", "الكمية"];
    const lines = Array.from({ length: 30 }, (_, i) => ["بند " + i, "1"]);
    expect(duplicateItemRow(lines, 0, cols, completeItemRow)).toHaveLength(30);
    expect(duplicateItemRow([["واحد", "1"]], -1, cols, completeItemRow)).toHaveLength(1);
    expect(duplicateItemRow([["واحد", "1"]], 15, cols, completeItemRow)).toHaveLength(1);
  });
  it("uses human-readable description for compact row selection", () => {
    expect(describeItemRow(["حفر شبكات", "م³", "10"], ["البند", "الوحدة", "الكمية"], 1)).toBe("حفر شبكات");
    expect(describeItemRow(["", "م³", ""], ["البند", "الوحدة", "الكمية"], 4)).toBe("بند 4");
    expect(describeItemRow(["قطع غيار"], ["البيان"], 2)).toBe("قطع غيار");
  });
});
