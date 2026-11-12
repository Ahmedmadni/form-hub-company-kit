import { toJpeg } from "html-to-image";
import { TextAlignment, PDFDocument, PDFName, PDFBool, rgb } from "pdf-lib";
import { getPdfFieldState } from "@/lib/pdf-field-state";

const A4 = { w: 595.28, h: 841.89 };
const CAPTURE = "pdf-capture";
// A broken branded image must not abort otherwise valid A4 PDF generation.
const TRANSPARENT_IMAGE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScRr6QAAAABJRU5ErkJggg==";
const FONT_CSS =
  "https://fonts.googleapis.com/css2?family=Noto+Kufi+Arabic:wght@400;600;700&display=swap";
let fontCssCache: Promise<string> | null = null;

/** Inline the brand font files so the captured page keeps Noto Kufi Arabic. */
function brandFontCss() {
  fontCssCache ??= (async () => {
    try {
      // Never make PDF export depend indefinitely on Google's font endpoint.
      // If offline, use the font already loaded by the application or browser.
      const response = await fetch(FONT_CSS, { signal: AbortSignal.timeout(5500) });
      if (response.ok === false) return "";
      const css = await response.text();
      const urls = [...new Set([...css.matchAll(/url\\((https:[^)]+)\\)/g)].flatMap((match) =>
        match[1] ? [match[1]] : []))];
      if (!urls.length) return css;
      // Resolve font subsets concurrently: sequential requests can keep the
      // PDF button busy for minutes on a weak connection.
      const replacements = await Promise.all(urls.map(async (url) => {
        const font = await fetch(url, { signal: AbortSignal.timeout(5500) });
        if (font.ok === false) throw new Error("Unable to fetch font asset");
        const blob = await font.blob();
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(new Error("Unable to embed font"));
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
        return { url, data };
      }));
      let embedded = css;
      for (const { url, data } of replacements) embedded = embedded.split(url).join(data);
      return embedded;
    } catch {
      // A failed request must not leave PDF generation unusable forever.
      return "";
    }
  })();
  return fontCssCache;
}

/**
 * Build a real interactive AcroForm, not just a printable screenshot.
 *
 * Previously completed values remain visible in the rendered page artwork
 * (preserving Arabic shaping). Every unanswered text field, signature text
 * box, table cell, radio group and checkbox becomes an editable PDF widget.
 * The same saved PDF can be passed between reviewers without reprinting it.
 */
export async function buildFillablePdfBytes(sheet: HTMLElement, filename: string): Promise<Uint8Array> {
  const pages = sheet.matches("[data-pdf-page]") ? [sheet] : [...sheet.querySelectorAll<HTMLElement>("[data-pdf-page]")];
  if (!pages.length) throw new Error("No document pages found");
  const pdf = await PDFDocument.create();
  pdf.setTitle(filename.replace(/\.pdf$/, ""));
  pdf.setAuthor("Alostool Alaali Co.");
  const form = pdf.getForm();
  const { completedText, completedRadios, completedCheckboxes } = getPdfFieldState(sheet);
  const fontEmbedCSS = await brandFontCss();
  await document.fonts.ready;
  const hiddenControls: HTMLElement[] = [];
  const selectedLabels: HTMLElement[] = [];
  // Native date controls serialize browser format hints into html-to-image.
  // Capture ordinary text instead; the empty rectangle still becomes a widget.
  const dateControls = [...sheet.querySelectorAll<HTMLInputElement>('input[type="date"]')];
  dateControls.forEach((input) => { input.type = "text"; });
  sheet.querySelectorAll<HTMLInputElement>("[data-radio], [data-checkbox]").forEach((el) => {
    const completed = el.dataset["radio"] ? completedRadios.has(el.dataset["radio"]) : completedCheckboxes.has(el.dataset["checkbox"] ?? "");
    if (!completed) { el.classList.add("pdf-empty-choice"); hiddenControls.push(el); }
    else if (el.checked && el.parentElement) {
      el.parentElement.classList.add(el.dataset["radio"] ? "pdf-selected-radio" : "pdf-selected-checkbox");
      selectedLabels.push(el.parentElement);
    }
  });
  sheet.classList.add(CAPTURE);
  try {
    for (const sheetPage of pages) {
      const box = sheetPage.getBoundingClientRect();
      const sx = A4.w / box.width;
      const sy = A4.h / box.height;
      const toPdf = (el: Element) => {
        const r = el.getBoundingClientRect();
        return { x: (r.left - box.left) * sx, y: A4.h - (r.bottom - box.top) * sy, width: r.width * sx, height: r.height * sy };
      };
      const img = await toJpeg(sheetPage, { fontEmbedCSS, width: box.width, height: box.height, style: { margin: "0", transform: "none", boxShadow: "none" }, quality: 0.9, pixelRatio: pages.length > 1 ? 1.8 : 2.3, imagePlaceholder: TRANSPARENT_IMAGE, backgroundColor: getComputedStyle(sheetPage).backgroundColor });
      const page = pdf.addPage([A4.w, A4.h]);
      const jpg = await pdf.embedJpg(img);
      page.drawImage(jpg, { x: 0, y: 0, width: A4.w, height: A4.h });
      for (const el of sheetPage.querySelectorAll<HTMLElement>("[data-field]")) {
        const name = el.dataset["field"];
        if (!name || completedText.has(name)) continue;
        const multiline = el.tagName === "TEXTAREA" || el.dataset["multiline"] === "1";
        const tf = form.getFieldMaybe(name) ? form.getTextField(name) : form.createTextField(name);
        if (multiline) tf.enableMultiline();
        tf.addToPage(page, { ...toPdf(el), borderWidth: 0 });
        tf.acroField.getWidgets().at(-1)?.getAppearanceCharacteristics()?.dict.delete(PDFName.of("BG"));
        tf.setFontSize(multiline ? 8 : 9);
        tf.setAlignment(TextAlignment.Right);
      }
      const radios = new Map<string, HTMLInputElement[]>();
      sheetPage.querySelectorAll<HTMLInputElement>("[data-radio]").forEach((el) => {
        const name = el.dataset["radio"];
        if (name) radios.set(name, [...(radios.get(name) ?? []), el]);
      });
      for (const [name, options] of radios) {
        if (completedRadios.has(name)) continue;
        const group = form.createRadioGroup(name);
        options.forEach((el, index) => {
          const rect = toPdf(el);
          group.addOptionToPage(`option_${index + 1}`, page, { ...rect, borderWidth: 0.7, borderColor: rgb(0.23, 0.23, 0.23), textColor: rgb(0.23, 0.23, 0.23) });
        });
      }
      for (const el of sheetPage.querySelectorAll<HTMLElement>("[data-checkbox]")) {
        const name = el.dataset["checkbox"];
        if (!name || completedCheckboxes.has(name)) continue;
        form.createCheckBox(name).addToPage(page, { ...toPdf(el), borderWidth: 0.7, borderColor: rgb(0.23, 0.23, 0.23) });
      }
    }
    // Let a PDF viewer regenerate appearances for values typed by the next party.
    // In particular, do not flatten the AcroForm or serialize blank cells as artwork.
    if (form.getFields().length > 0) {
      pdf.catalog.getOrCreateAcroForm().dict.set(PDFName.of("NeedAppearances"), PDFBool.True);
    }
    return await pdf.save();
  } finally {
    dateControls.forEach((input) => { input.type = "date"; });
    sheet.classList.remove(CAPTURE);
    hiddenControls.forEach((el) => el.classList.remove("pdf-empty-choice"));
    selectedLabels.forEach((el) => el.classList.remove("pdf-selected-radio", "pdf-selected-checkbox"));
  }
}

/** Download the interactive document; never flatten it while sending it onward. */
export async function exportFillablePdf(sheet: HTMLElement, filename: string): Promise<void> {
  const bytes = await buildFillablePdfBytes(sheet, filename);
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}
