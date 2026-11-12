import { describe, expect, it } from "vitest";
import {
  DOCUMENT_PAGE_HEIGHT, DOCUMENT_PAGE_WIDTH, DOCUMENT_PAGE_GAP,
  previewFootprint, previewScale,
} from "@/lib/document-preview";

describe("A4 screen preview vs actual print/PDF dimensions", () => {
  it("fits a full A4 sheet to mobile viewport and never upscales", () => {
    const fit = previewScale(360, "fit");
    expect(fit).toBeGreaterThan(0.4);
    expect(fit).toBeLessThan(0.5);
    expect(previewFootprint(2, fit).width).toBeLessThanOrEqual(360);
    expect(previewScale(2000, "fit")).toBe(1);
    expect(previewScale(320, "actual")).toBe(1);
    expect(previewScale(0, "fit")).toBe(1);
  });
  it("reserves both height and inter-page gap while keeping original A4 measurements", () => {
    expect(DOCUMENT_PAGE_WIDTH).toBe(794);
    expect(DOCUMENT_PAGE_HEIGHT).toBe(1123);
    expect(previewFootprint(3, 1)).toEqual({
      width: 794, height: 3 * (DOCUMENT_PAGE_HEIGHT + DOCUMENT_PAGE_GAP),
    });
    expect(previewFootprint(2, 0.5)).toEqual({
      width: 397, height: DOCUMENT_PAGE_HEIGHT + DOCUMENT_PAGE_GAP,
    });
    expect(previewFootprint(0, 1).height).toBe(DOCUMENT_PAGE_HEIGHT + DOCUMENT_PAGE_GAP);
  });
  it("protects against unsupported viewport or scaling values", () => {
    expect(previewScale(Number.NaN, "fit")).toBe(1);
    expect(previewScale(12, "fit")).toBe(0.24);
    expect(previewFootprint(2, Number.NaN).width).toBe(794);
  });
});
