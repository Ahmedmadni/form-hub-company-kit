/** Physical A4 DOM measurements. Preview zoom is presentation-only. */
export const DOCUMENT_PAGE_WIDTH = 794;
export const DOCUMENT_PAGE_HEIGHT = 1123;
export const DOCUMENT_PAGE_GAP = 28;

export type PreviewMode = "fit" | "actual";

/** Never enlarge A4 beyond 100%; limit miniature unreadable previews. */
export function previewScale(width: number, mode: PreviewMode): number {
  if (mode === "actual") return 1;
  if (!Number.isFinite(width) || width <= 0) return 1;
  return Math.min(1, Math.max(0.24, Math.floor((width / DOCUMENT_PAGE_WIDTH) * 1000) / 1000));
}

export function previewFootprint(pageCount: number, scale: number): { width: number; height: number } {
  const count = Number.isInteger(pageCount) ? Math.max(1, pageCount) : 1;
  const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
  return {
    width: Math.ceil(DOCUMENT_PAGE_WIDTH * safeScale),
    height: Math.ceil(count * (DOCUMENT_PAGE_HEIGHT + DOCUMENT_PAGE_GAP) * safeScale),
  };
}
