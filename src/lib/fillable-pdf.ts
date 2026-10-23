import { toJpeg } from "html-to-image";
import { TextAlignment, PDFDocument, PDFName, PDFBool, rgb } from "pdf-lib";
import { getPdfFieldState } from "@/lib/pdf-field-state";

const A4 = { w: 595.28, h: 841.89 };
const CAPTURE = "pdf-capture";
const FONT_CSS =
  "https://fonts.googleapis.com/css2?family=Noto+Kufi+Arabic:wght@400;600;700&display=swap";
let fontCssCache: Promise<string> | null = null;

/** Inline the brand font files so the captured page keeps Noto Kufi Arabic. */
function brandFontCss() {
  fontCssCache ??= (async () => {
    const cssResponse = await fetch(FONT_CSS);
    if (!cssResponse.ok) throw new Error("Brand font stylesheet unavailable");
    const css = await cssResponse.text();
    const urls = [...new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].flatMap((m) => m[1] ? [m[1]] : []))];
    let out = css;
    await Promise.all(
      urls.map(async (u) => {
        const fontResponse = await fetch(u);
        if (!fontResponse.ok) throw new Error("Brand font file unavailable");
        const blob = await fontResponse.blob();
        const data = await new Promise<string>((res, reject) => {
          const r = new FileReader();
          r.onload = () => res(r.result as string);
          r.onerror = () => reject(new Error("Failed to read brand font"));
          r.readAsDataURL(blob);
        });
        out = out.split(u).join(data);
      }),
    );
    return out;
  })().catch((error) => {
    // Keep export available when external font CDN fails; the browser may use fallback fonts.
    console.warn("Could not embed Noto Kufi Arabic in PDF capture", error);
    fontCssCache = null;
    return "";
  });
  return fontCssCache;
}

/**
 * Renders the on-screen letterhead sheet as the PDF page artwork, then places
 * real AcroForm fields exactly over every element marked data-field / data-radio.
 * Completed entries are captured with browser-shaped Arabic; empty cells become widgets.
 */
export async function exportFillablePdf(sheet: HTMLElement, filename: string) {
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
      const img = await toJpeg(sheetPage, { fontEmbedCSS, width: box.width, height: box.height, style: { margin: "0", transform: "none", boxShadow: "none" }, quality: 0.92, pixelRatio: 2.5, backgroundColor: getComputedStyle(sheetPage).backgroundColor });
      const page = pdf.addPage([A4.w, A4.h]);
      const jpg = await pdf.embedJpg(img);
      page.drawImage(jpg, { x: 0, y: 0, width: A4.w, height: A4.h });
      for (const el of sheetPage.querySelectorAll<HTMLElement>("[data-field]")) {
        const name = el.dataset["field"];
        if (!name || completedText.has(name)) continue;
        const multiline = el.dataset["multiline"] === "1";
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
    pdf.catalog.getOrCreateAcroForm().dict.set(PDFName.of("NeedAppearances"), PDFBool.True);
    const bytes = await pdf.save();
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } finally {
    sheet.classList.remove(CAPTURE);
    hiddenControls.forEach((el) => el.classList.remove("pdf-empty-choice"));
    selectedLabels.forEach((el) => el.classList.remove("pdf-selected-radio", "pdf-selected-checkbox"));
  }
}
