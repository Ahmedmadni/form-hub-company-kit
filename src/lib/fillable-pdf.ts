import { toJpeg } from "html-to-image";
import { PDFDocument, PDFName, PDFBool, rgb } from "pdf-lib";

const A4 = { w: 595.28, h: 841.89 };
const CAPTURE = "pdf-capture";

/**
 * Renders the on-screen letterhead sheet as the PDF page artwork, then places
 * real AcroForm fields exactly over every element marked data-field / data-radio.
 * Fields are exported blank: viewers type Arabic correctly, pre-filled shaping is not reliable.
 */
export async function exportFillablePdf(sheet: HTMLElement, filename: string) {
  sheet.classList.add(CAPTURE);
  try {
    await document.fonts.ready;
    const box = sheet.getBoundingClientRect();
    const sx = A4.w / box.width;
    const sy = A4.h / box.height;
    const toPdf = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: (r.left - box.left) * sx, y: A4.h - (r.bottom - box.top) * sy, width: r.width * sx, height: r.height * sy };
    };

    const fields = [...sheet.querySelectorAll<HTMLElement>("[data-field]")].map((el) => ({
      name: el.dataset.field!,
      multiline: el.dataset.multiline === "1",
      rect: toPdf(el),
    }));
    const radios = new Map<string, { option: string; rect: ReturnType<typeof toPdf> }[]>();
    sheet.querySelectorAll<HTMLInputElement>("[data-radio]").forEach((el) => {
      const list = radios.get(el.dataset.radio!) ?? [];
      list.push({ option: el.dataset.option!, rect: toPdf(el) });
      radios.set(el.dataset.radio!, list);
    });

    const img = await toJpeg(sheet, { quality: 0.92, pixelRatio: 2.5, backgroundColor: "#ffffff" });

    const pdf = await PDFDocument.create();
    pdf.setTitle(filename.replace(/\.pdf$/, ""));
    pdf.setAuthor("Alostool Alaali Co.");
    const page = pdf.addPage([A4.w, A4.h]);
    const jpg = await pdf.embedJpg(img);
    page.drawImage(jpg, { x: 0, y: 0, width: A4.w, height: A4.h });

    const form = pdf.getForm();
    const hairline = rgb(0.84, 0.82, 0.77);
    for (const f of fields) {
      const tf = form.createTextField(f.name);
      if (f.multiline) tf.enableMultiline();
      tf.setFontSize(f.multiline ? 9 : 10);
      tf.addToPage(page, { ...f.rect, borderWidth: 0, borderColor: hairline, backgroundColor: undefined });
    }
    for (const [name, opts] of radios) {
      const rg = form.createRadioGroup(name);
      for (const o of opts) {
        const s = Math.max(o.rect.width, o.rect.height);
        rg.addOptionToPage(o.option, page, { x: o.rect.x, y: o.rect.y, width: s, height: s, borderWidth: 1, borderColor: rgb(0.48, 0.48, 0.48), textColor: rgb(0.89, 0.65, 0.1) });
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
  }
}
