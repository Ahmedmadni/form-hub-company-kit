export type PrintLayoutIssue =
  | { page: number; type: "page-overflow" }
  | { page: number; type: "field-overflow"; field: string };

/**
 * Report content that may be clipped in the fixed-size A4 print/PDF design.
 * This is a warning, not an automatic pagination or a substitute for visual QA.
 */
export function inspectPrintLayout(root: HTMLElement): PrintLayoutIssue[] {
  const pages = root.matches("[data-pdf-page]")
    ? [root]
    : Array.from(root.querySelectorAll<HTMLElement>("[data-pdf-page]"));
  const issues: PrintLayoutIssue[] = [];
  pages.forEach((page, index) => {
    const pageNumber = index + 1;
    const body = page.querySelector<HTMLElement>(".document-body");
    const footer = page.querySelector<HTMLElement>(".document-footer");
    const bodyEnd = body?.lastElementChild?.getBoundingClientRect().bottom;
    const footerTop = footer?.getBoundingClientRect().top;
    const bodyOverflows = !!body && (
      body.scrollHeight > body.clientHeight + 3 ||
      (bodyEnd !== undefined && footerTop !== undefined && bodyEnd > footerTop + 2)
    );
    if (bodyOverflows) issues.push({ page: pageNumber, type: "page-overflow" });

    page.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[data-field]").forEach((field) => {
      if (!field.value.trim()) return;
      if (field instanceof HTMLInputElement && field.type === "date") return;
      if (field.scrollHeight > field.clientHeight + 3 ||
          field.scrollWidth > field.clientWidth + 3) {
        issues.push({
          page: pageNumber,
          type: "field-overflow",
          field: field.dataset.field || "unknown",
        });
      }
    });
  });
  return issues;
}

export function describePrintLayoutIssues(issues: PrintLayoutIssue[]): string {
  const pageNumbers = [...new Set(issues.filter((issue) => issue.type === "page-overflow").map((issue) => issue.page))];
  const clippedFields = issues.filter((issue) => issue.type === "field-overflow").length;
  const details: string[] = [];
  if (pageNumbers.length) details.push(`قد يتجاوز محتوى الصفحات ${pageNumbers.join("، ")} حدود ورقة A4`);
  if (clippedFields) details.push(`توجد ${clippedFields} خانات قد لا تظهر نصوصها كاملة`);
  return details.join("؛ ") + ". راجع البيانات ومعاينة الطباعة قبل الاعتماد.";
}
