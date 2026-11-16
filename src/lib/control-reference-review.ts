import { getForm } from "@/lib/forms";
import { calculatedTableColumns, deriveFormValues, normalizeNumericText } from "@/lib/form-calculations";
import { entryFields, normalizeFormValues } from "@/lib/form-entry";
import type { ReferenceFinding } from "@/lib/project-reference-review";

export const controlReferenceFormIds = ["client-interim-certificate", "supplier-three-way-match"] as const;
export type ControlReferenceFormId = typeof controlReferenceFormIds[number];
type Values = Record<string, unknown>;
export type ControlLocalReference = { schema: "alostool-control-reference"; version: 1; formId: ControlReferenceFormId; values: Values; checksum: string };
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const rows = (value: unknown): string[][] => Array.isArray(value) ? value.filter((row): row is string[] => Array.isArray(row) && row.some((cell) => text(cell))) : [];
const num = (value: unknown): number | undefined => {
  const input = normalizeNumericText(text(value)).replace(/,/g, "");
  return /^-?\d+(\.\d+)?$/.test(input) && Number.isFinite(Number(input)) ? Number(input) : undefined;
};
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, item]) => JSON.stringify(key) + ":" + canonical(item)).join(",") + "}";
  return JSON.stringify(value);
};
async function digest(value: unknown) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(value)));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
export async function exportControlReference(formId: ControlReferenceFormId, input: Values): Promise<ControlLocalReference> {
  const form = getForm(formId);
  if (!form) throw new Error("نموذج غير معروف");
  const payload = { schema: "alostool-control-reference" as const, version: 1 as const, formId, values: normalizeFormValues(form, input) };
  return { ...payload, checksum: await digest(payload) };
}
export async function parseControlReference(source: string): Promise<ControlLocalReference> {
  if (source.length > 1_000_000) throw new Error("الملف أكبر من الحد المسموح (1 MB)");
  const raw: unknown = JSON.parse(source);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("صيغة المرجع غير صحيحة");
  const record = raw as Record<string, unknown>;
  if (record["schema"] !== "alostool-control-reference" || record["version"] !== 1 ||
    !controlReferenceFormIds.some((id) => id === record["formId"]) || typeof record["checksum"] !== "string") throw new Error("صيغة أو إصدار المرجع غير مدعوم");
  const formId = record["formId"] as ControlReferenceFormId;
  const values = record["values"];
  if (!values || typeof values !== "object" || Array.isArray(values)) throw new Error("بيانات المرجع مفقودة");
  const form = getForm(formId);
  if (!form) throw new Error("النموذج غير معروف");
  const fields = new Map(entryFields(form.sections.flatMap((section) => section.fields)).map((field) => [field.name, field]));
  for (const [key, value] of Object.entries(values)) {
    const field = fields.get(key);
    if (!field && !["request_number", "request_date"].includes(key)) throw new Error("حقل غير معروف: " + key);
    if (field?.type === "table") {
      if (!Array.isArray(value) || value.length > 30 || value.some((row) => !Array.isArray(row) || row.length !== field.columns?.length || row.some((cell) => typeof cell !== "string" || cell.length > 16000))) throw new Error("جدول مرجعي تالف أو يتجاوز 30 بندًا");
      for (const row of value as string[][]) for (const index of calculatedTableColumns(field.columns ?? [])) {
        const recomputed = normalizeFormValues(form, { [key]: [row] })[key] as string[][];
        if (row[index] && row[index] !== recomputed[0]?.[index]) throw new Error("قيمة مشتقة معدلة في الجدول: " + key);
      }
    } else if (field?.type === "checkboxes") {
      if (!Array.isArray(value) || value.some((item) => typeof item !== "string" || !field.options?.includes(item))) throw new Error("اختيارات مرجعية غير صحيحة");
    } else if (typeof value !== "string" || value.length > 16000) throw new Error("قيمة مرجعية غير صحيحة: " + key);
  }
  const payload = { schema: record["schema"], version: record["version"], formId, values };
  if (await digest(payload) !== record["checksum"]) throw new Error("تغير محتوى الملف أو فقدت بياناته؛ رفض الاستيراد. البصمة ليست توقيعًا موثوقًا.");
  return { schema: "alostool-control-reference", version: 1, formId, values: normalizeFormValues(form, values as Values), checksum: record["checksum"] };
}

const identity = (formId: string, values: Values) => formId === "client-interim-certificate"
  ? [text(values["project_id"]), text(values["contract_reference"])]
  : [text(values["supplier_id"]), text(values["purchase_order_ref"])];

export function reviewControlReferences(formId: ControlReferenceFormId, current: Values, sources: ControlLocalReference[]): ReferenceFinding[] {
  const findings: ReferenceFinding[] = [];
  const add = (code: string, message: string, status: ReferenceFinding["status"] = "difference") => findings.push({ code, message, status });
  if (!sources.length) add("no-control-source", "تعذر التحقق من المطابقة بين المستندات — لم يستورد مرجع JSON صريح", "unknown");
  let comparable = 0;
  sources.forEach((source, sourceIndex) => {
    if (source.formId !== formId) {
      add("control-source-type:" + sourceIndex, "المرجع المستورد لنوع مستند مختلف؛ لا تتم مقارنة قيمه", "unknown");
      return;
    }
    const currentIdentity = identity(formId, current), sourceIdentity = identity(formId, source.values);
    if (currentIdentity.some((value, index) => !value || value !== sourceIdentity[index])) {
      add("control-identity:" + sourceIndex, (formId === "client-interim-certificate" ? "المشروع أو العقد" : "المورد أو أمر الشراء") + " مختلف أو مفقود؛ يمنع اعتبار المرجع مطابقًا");
      return;
    }
    comparable += 1;
    if (formId === "client-interim-certificate") {
      const number = text(current["certificate_number"]), previousNumber = text(source.values["certificate_number"]);
      if (number && number === previousNumber) add("client-number-reused:" + sourceIndex, "رقم المستخلص «" + number + "» مكرر في مرجع لنفس المشروع والعقد؛ راجع الأصل");
      const start = text(current["period_start"]), end = text(current["period_end"]), sourceStart = text(source.values["period_start"]), sourceEnd = text(source.values["period_end"]);
      if (!start || !end || !sourceStart || !sourceEnd) add("client-period-unknown:" + sourceIndex, "تعذر التحقق من تعارض الفترة — تاريخ مرجعي مفقود", "unknown");
      else if (start <= sourceEnd && sourceStart <= end && number !== previousNumber) add("client-period-overlap:" + sourceIndex, "فترة المطالبة تتداخل مع المستخلص «" + (previousNumber || "المستورد") + "» من " + (start > sourceStart ? start : sourceStart) + " إلى " + (end < sourceEnd ? end : sourceEnd) + "؛ راجع نطاق الأعمال");
      const linkedPrevious = text(current["prior_certificate_ref"]) && text(current["prior_certificate_ref"]) === previousNumber;
      rows(current["items"]).forEach((row, itemIndex) => {
        const item = text(row[0]);
        const matches = rows(source.values["items"]).filter((previous) => text(previous[0]) === item && item);
        if (matches.length > 1) add("client-item-ambiguous:" + sourceIndex + ":" + itemIndex, "بند BOQ «" + item + "» مكرر في المرجع؛ تعذر تحديد سطر المقارنة", "unknown");
        if (matches.length !== 1) return;
        const previous = matches[0]!;
        if (text(row[2]) !== text(previous[2])) add("client-unit:" + sourceIndex + ":" + itemIndex, "وحدة البند «" + item + "» مختلفة: الحالي «" + text(row[2]) + "» والمرجع «" + text(previous[2]) + "»");
        if (linkedPrevious) {
          const currentPrior = num(row[4]), sourceCumulative = num(previous[5]);
          if (currentPrior === undefined || sourceCumulative === undefined) add("client-prior-qty-unknown:" + sourceIndex + ":" + itemIndex, "تعذر التحقق من كمية البند «" + item + "» السابقة — قيمة مفقودة", "unknown");
          else if (Math.abs(currentPrior - sourceCumulative) > 0.000001) add("client-prior-qty:" + sourceIndex + ":" + itemIndex, "كمية البند «" + item + "» السابقة تختلف عن تراكمي المستخلص السابق بمقدار " + (currentPrior - sourceCumulative));
          else add("client-prior-qty-match:" + sourceIndex + ":" + itemIndex, "كمية البند «" + item + "» السابقة تطابق تراكمي المرجع المدخل فقط", "match");
          const currentRate = num(row[6]), sourceRate = num(previous[6]);
          if (currentRate !== undefined && sourceRate !== undefined && Math.abs(currentRate - sourceRate) > 0.000001) add("client-rate:" + sourceIndex + ":" + itemIndex, "سعر البند «" + item + "» يختلف عن المرجع بمقدار " + (currentRate - sourceRate) + " ر.س؛ راجع أمر التغيير");
        }
      });
    } else {
      const invoice = text(current["invoice_number"]), sourceInvoice = text(source.values["invoice_number"]);
      if (invoice && invoice === sourceInvoice) add("supplier-invoice-reused:" + sourceIndex, "فاتورة المورد «" + invoice + "» مكررة في مرجع لنفس المورد وأمر الشراء؛ المبلغ الحالي " + (deriveFormValues(formId, current)["invoice_subtotal"] ?? "غير محسوب") + " ر.س — راجع قبل أي معالجة");
      if (invoice && text(current["prior_invoice_refs"]).split(/[\n,،;]+/).map((item) => item.trim()).includes(invoice)) add("supplier-invoice-self-listed:" + sourceIndex, "رقم الفاتورة الحالي مدرج أيضًا ضمن الفواتير السابقة؛ احتمال تكرار إدخال");
      const sourceDate = text(source.values["invoice_date"]), currentDate = text(current["invoice_date"]);
      if (invoice === sourceInvoice && sourceDate && currentDate && sourceDate !== currentDate) add("supplier-invoice-date:" + sourceIndex, "رقم الفاتورة نفسه بتاريخين مختلفين: الحالي " + currentDate + " والمرجع " + sourceDate);
    }
  });
  if (sources.length && !comparable && !findings.some((finding) => finding.status === "difference")) add("control-no-comparable", "تعذر التحقق من المطابقة — لا يوجد مرجع متوافق الهوية", "unknown");
  return findings;
}
