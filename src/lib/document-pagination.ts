/** Keep document blocks whole and consume free space before continuing on A4. */
export function paginateDocumentBlocks(heights: readonly number[], capacity: number): number[][] {
  const pages: number[][] = [[]];
  let used = 0;
  heights.forEach((height, index) => {
    if (used > 0 && used + height > capacity) {
      pages.push([]);
      used = 0;
    }
    pages.at(-1)?.push(index);
    used += height;
  });
  return pages;
}