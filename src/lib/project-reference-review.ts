import { getForm } from "@/lib/forms";
import { entryFields, normalizeFormValues } from "@/lib/form-entry";
import { deriveFormValues, normalizeNumericText, calculatedTableColumns } from "@/lib/form-calculations";

export const referenceFormIds = ["boq-quantity-survey", "subcontractor-certificate", "project-cost-variance"] as const;
export type ReferenceFormId = typeof referenceFormIds[number];
type Values = Record<string, unknown>;
export type LocalReference = { schema: "alostool-project-reference"; version: 1; formId: ReferenceFormId; values: Values; checksum: string };
export type ReferenceFinding = { code: string; message: string; status: "difference" | "unknown" | "match" };
const text = (v: unknown) => typeof v === "string" ? v.trim() : "";
const num = (v: unknown): number | undefined => {
  const s = normalizeNumericText(text(v)).replace(/,/g, "");
  return /^\d+(\.\d+)?$/.test(s) && Number.isFinite(Number(s)) ? Number(s) : undefined;
};
const rows = (v: unknown): string[][] => Array.isArray(v) ? v.filter((r): r is string[] => Array.isArray(r) && r.some(c => text(c))) : [];
const round = (v: number) => Math.round((v + Number.EPSILON) * 1000) / 1000;
const canonical = (value: unknown): string => {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => JSON.stringify(k) + ":" + canonical(v)).join(",") + "}";
  return JSON.stringify(value);
};
async function digest(value: unknown) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical(value)));
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("");
}
export async function exportLocalReference(formId: ReferenceFormId, input: Values): Promise<LocalReference> {
  const form = getForm(formId);
  if (!form) throw new Error("نموذج غير معروف");
  const payload = { schema: "alostool-project-reference" as const, version: 1 as const, formId, values: normalizeFormValues(form, input) };
  return { ...payload, checksum: await digest(payload) };
}
/** Reject rather than silently truncate, repair or trust derived imported values. */
export async function parseLocalReference(source: string): Promise<LocalReference> {
  if (source.length > 1_000_000) throw new Error("الملف أكبر من الحد المسموح (1 MB)");
  const raw: unknown = JSON.parse(source);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("صيغة المرجع غير صحيحة");
  const record = raw as Record<string, unknown>;
  if (record["schema"] !== "alostool-project-reference" || record["version"] !== 1 ||
    !referenceFormIds.some(id => id === record["formId"]) || typeof record["checksum"] !== "string") throw new Error("صيغة أو إصدار المرجع غير مدعوم");
  const formId = record["formId"] as ReferenceFormId;
  const values = record["values"];
  if (!values || typeof values !== "object" || Array.isArray(values)) throw new Error("بيانات المرجع مفقودة");
  const form = getForm(formId);
  if (!form) throw new Error("النموذج غير معروف");
  const fields = new Map(entryFields(form.sections.flatMap(s => s.fields)).map(f => [f.name, f]));
  for (const [key, value] of Object.entries(values)) {
    const field = fields.get(key);
    if (!field && !["request_number", "request_date"].includes(key)) throw new Error("حقل غير معروف: " + key);
    if (field?.type === "table") {
      if (!Array.isArray(value) || value.length > 30 || value.some(row => !Array.isArray(row) || row.length !== field.columns?.length || row.some(cell => typeof cell !== "string" || cell.length > 16000))) throw new Error("جدول مرجعي تالف أو يتجاوز 30 بندًا");
      for (const row of value as string[][]) for (const i of calculatedTableColumns(field.columns ?? [])) {
        const recomputed = normalizeFormValues(form, { [key]: [row] })[key] as string[][];
        if (row[i] && row[i] !== recomputed[0]?.[i]) throw new Error("قيمة مشتقة معدلة في الجدول: " + key);
      }
    } else if (field?.type === "checkboxes") {
      if (!Array.isArray(value) || value.some(v => typeof v !== "string" || !field.options?.includes(v))) throw new Error("اختيارات مرجعية غير صحيحة");
    } else if (typeof value !== "string" || value.length > 16000) throw new Error("قيمة مرجعية غير صحيحة: " + key);
  }
  const payload = { schema: record["schema"], version: record["version"], formId, values };
  if (await digest(payload) !== record["checksum"]) throw new Error("تغير محتوى الملف أو فُقدت بياناته؛ رفض الاستيراد. بصمة الملف ليست توقيعًا لإثبات أصالته.");
  return { schema: "alostool-project-reference", version: 1, formId, values: normalizeFormValues(form, values as Values), checksum: record["checksum"] };
}
const identity = (v: Values) => [text(v["project_id"]), text(v["subcontract_reference"] || v["contract_reference"])];
export function compatibleIdentity(current: Values, source: Values): boolean {
  const a = identity(current), b = identity(source);
  return a.every((value, index) => !!value && value === b[index]);
}
export function reviewProjectReferences(formId: string, current: Values, sources: LocalReference[]): ReferenceFinding[] {
  const findings: ReferenceFinding[] = [];
  const add = (code: string, message: string, status: ReferenceFinding["status"] = "difference") => findings.push({ code, message, status });
  const equalText = (code: string, label: string, a: unknown, b: unknown) => {
    if (!text(a) || !text(b)) add(code, label + ": تعذر التحقق من المطابقة — مرجع صريح مفقود", "unknown");
    else if (text(a) !== text(b)) add(code, label + ": الحالي «" + text(a) + "» مقابل المرجع «" + text(b) + "»");
    else add(code, label + ": مطابق للمرجع المدخل فقط", "match");
  };
  const equalNumber = (code: string, label: string, a: unknown, b: unknown) => {
    const x = num(a), y = num(b);
    if (x === undefined || y === undefined) add(code, label + ": تعذر التحقق من المطابقة — قيمة مقارنة مفقودة", "unknown");
    else if (Math.abs(x - y) > 0.00001) add(code, label + ": فرق " + round(x - y) + " (الحالي " + x + "، المرجع " + y + ")");
    else add(code, label + ": مطابق للمرجع المدخل فقط", "match");
  };
  if (!sources.length) add("no-source", "تعذر التحقق من المطابقة بين المستندات — لم يُستورد مصدر مقارنة صريح", "unknown");
  for (const [i, source] of sources.entries()) {
    equalText("project:" + i, "المشروع", current["project_id"], source.values["project_id"]);
    equalText("contract:" + i, "العقد / الإسناد", identity(current)[1], identity(source.values)[1]);
  }
  const compatible = sources.filter(s => compatibleIdentity(current, s.values));
  const start = text(current["period_start"]), end = text(current["period_end"]);
  if (start && end && start > end) add("period-order", "بداية الفترة بعد نهايتها: " + start + " > " + end);
  if (formId === "subcontractor-certificate") {
    const importedCertificates = compatible.filter(s => s.formId === "subcontractor-certificate");
    importedCertificates.forEach((certificate, sourceIndex) => {
      const documentNumber = text(current["request_number"]);
      if (documentNumber && documentNumber === text(certificate.values["request_number"])) {
        add("certificate-number-reused:" + sourceIndex,
          "رقم المستخلص " + documentNumber + " موجود في مرجع مستورد للعقد والمشروع نفسيهما؛ راجع الأصل قبل استخدام الرقم مجددًا.");
      }
    });
    rows(current["items"]).forEach((row, index) => {
      const item = text(row[7]), prefix = "البند " + (item || String(index + 1));
      if (item) importedCertificates.forEach((certificate, sourceIndex) => {
        const previousItems = rows(certificate.values["items"]).filter(previous => text(previous[7]) === item);
        if (previousItems.length > 1) {
          add("certificate-item-ambiguous:" + index + ":" + sourceIndex,
            prefix + ": رقم BOQ مكرر في مستخلص مستورد؛ تعذر مقارنة نطاق الكميات", "unknown");
          return;
        }
        const previous = previousItems[0];
        if (!previous) return;
        if (!text(row[1]) || !text(previous[1])) {
          add("certificate-unit-unknown:" + index + ":" + sourceIndex,
            prefix + ": تعذر مقارنة نطاق الكميات مع المستخلص المستورد — وحدة القياس مفقودة", "unknown");
          return;
        }
        if (text(row[1]) !== text(previous[1])) {
          add("certificate-unit-mismatch:" + index + ":" + sourceIndex,
            prefix + ": وحدة القياس تختلف بين المستخلصين؛ راجع البند قبل مقارنة نطاق الكميات");
          return;
        }
        const from = text(certificate.values["period_start"]), to = text(certificate.values["period_end"]);
        const currentPrior = num(row[3]), currentTotal = num(row[4]);
        const sourcePrior = num(previous[3]), sourceTotal = num(previous[4]);
        if ([currentPrior, currentTotal, sourcePrior, sourceTotal].some(value => value === undefined)) {
          add("certificate-quantity-unknown:" + index + ":" + sourceIndex,
            prefix + ": تعذر التحقق من تداخل الكميات مع المستخلص المستورد — حد كمي مفقود", "unknown");
          return;
        }
        const overlap = Math.min(currentTotal!, sourceTotal!) - Math.max(currentPrior!, sourcePrior!);
        if (overlap <= 0.000001) return;
        if (!start || !end || !from || !to) {
          add("certificate-period-unknown:" + index + ":" + sourceIndex,
            prefix + ": تتقاطع الكميات مع مستخلص مستورد، لكن الفترة مفقودة؛ تعذر تحديد تداخل الأعمال", "unknown");
        } else if (start <= to && from <= end) {
          add("certificate-quantity-overlap:" + index + ":" + sourceIndex,
            prefix + ": تداخل محتمل في فترة الأعمال ونطاق كمية قدرها " + round(overlap) +
            " مع المستخلص " + (text(certificate.values["request_number"]) || "المستورد") +
            ". تحقق من محاضر القياس؛ لا يثبت هذا وحده تكرار الصرف.");
        } else {
          add("certificate-quantity-reused:" + index + ":" + sourceIndex,
            prefix + ": نطاق كمية قدره " + round(overlap) +
            " يظهر مجددًا رغم اختلاف فترة الأعمال عن المستخلص " +
            (text(certificate.values["request_number"]) || "المستورد") +
            ". راجع التسلسل التراكمي ومحاضر القياس؛ قد يكون تصحيحًا موثقًا.");
        }
      });
      const localRefs = rows(current["item_references"]).filter(r => text(r[0]) === item && item);
      if (localRefs.length > 1) add("ambiguous-item:" + index, prefix + ": أكثر من مرجع قياس/تغيير للبند؛ تعذر تحديد المرجع", "unknown");
      const local = localRefs.length === 1 ? localRefs[0] : undefined;
      if (text(local?.[2])) {
        equalNumber("local-change-qty:" + index, prefix + " كمية العقد مقابل أمر التغيير", row[2], local?.[3]);
        equalNumber("local-change-price:" + index, prefix + " سعر الوحدة مقابل أمر التغيير", row[5], local?.[4]);
      }
      const surveys = compatible.filter(s => s.formId === "boq-quantity-survey" && text(s.values["boq_item_ref"]) === item && item);
      if (surveys.length !== 1) add("survey-missing:" + index, prefix + ": تعذر التحقق من المطابقة — يلزم حصر واحد محدد لهذا البند", "unknown");
      else {
        const survey = surveys[0];
        if (survey) {
          const v = survey.values, totals = deriveFormValues(survey.formId, v);
          equalText("unit:" + index, prefix + " الوحدة", row[1], v["measurement_unit"]);
          equalText("start:" + index, prefix + " بداية الفترة", current["period_start"], v["period_start"]);
          equalText("end:" + index, prefix + " نهاية الفترة", current["period_end"], v["period_end"]);
          equalText("measurement:" + index, prefix + " محضر القياس", local?.[1], v["approved_quantity_ref"]);
          equalNumber("prior:" + index, prefix + " الكمية السابقة مقابل الحصر", row[3], totals["prior_quantity_total"]);
          equalNumber("cumulative:" + index, prefix + " التراكمي مقابل القياس", row[4], totals["cumulative_quantity_total"]);
          equalNumber("quantity:" + index, prefix + " كمية العقد النافذة", row[2], text(v["change_order_ref"]) ? v["amended_contract_quantity"] : v["contract_quantity"]);
          equalNumber("price:" + index, prefix + " سعر الوحدة النافذ", row[5], text(v["change_order_ref"]) ? v["change_unit_rate"] : v["unit_rate"]);
          if (text(v["change_order_ref"]) || text(local?.[2])) equalText("change:" + index, prefix + " أمر التغيير", local?.[2], v["change_order_ref"]);
        }
      }
      const priorRefs = compatible.filter(s => s.formId === "subcontractor-certificate" && text(s.values["request_number"]) === text(current["prior_certificate_ref"]) && text(current["prior_certificate_ref"]));
      const prior = priorRefs.length === 1 ? priorRefs[0] : undefined;
      const priorItems = prior ? rows(prior.values["items"]).filter(r => text(r[7]) === item && item) : [];
      if (prior && priorItems.length === 1) {
        const p = priorItems[0];
        equalNumber("previous-certificate:" + index, prefix + " السابق مقابل تراكمي المستخلص السابق", row[3], p?.[4]);
        equalText("previous-unit:" + index, prefix + " وحدة المستخلص السابق", row[1], p?.[1]);
        equalText("previous-start:" + index, "بداية فترة المستخلص السابق", current["prior_period_start"], prior.values["period_start"]);
        equalText("previous-end:" + index, "نهاية فترة المستخلص السابق", current["prior_period_end"], prior.values["period_end"]);
        if (start && text(prior.values["period_end"]) >= start) add("period-overlap:" + index, prefix + ": تداخل فترة المستخلص السابق مع الحالي عند " + start);
      } else add("previous-unavailable:" + index, prefix + ": تعذر التحقق من الكميات السابقة — المستخلص السابق أو بند مطابق غير متاح", "unknown");
    });
    const deductions = rows(current["deduction_references"]), seen = new Set<string>();
    for (const [i, d] of deductions.entries()) {
      const id = text(d[0]), amount = num(d[3]);
      if (!id || !text(d[1]) || amount === undefined) add("deduction-unknown:" + i, "الحسم " + (i + 1) + ": تعذر التحقق من المطابقة — معرف/مستند/مبلغ مفقود", "unknown");
      else {
        if (seen.has(id)) add("deduction-duplicate:" + i, "معرف الحسم " + id + " مكرر داخل المستند؛ مبلغ السطر " + amount + " ر.س (احتمال خصم مرتين)");
        seen.add(id);
        for (const s of compatible.filter(s => s.formId === "subcontractor-certificate")) {
          if (rows(s.values["deduction_references"]).some(r => text(r[0]) === id)) add("deduction-prior:" + i + ":" + s.checksum, "الحسم " + id + " موجود في مستخلص مستورد " + text(s.values["request_number"]) + "; المبلغ الحالي " + amount + " ر.س — احتمال تكرار خصم سابق");
        }
      }
    }
    if (!deductions.length) add("deduction-source", "تعذر التحقق من تكرار الحسميات — لا توجد معرفات حسميات صريحة", "unknown");
  }
  if (formId === "boq-quantity-survey") {
    const matches = compatible.filter(s => s.formId === "boq-quantity-survey" && text(s.values["boq_item_ref"]) === text(current["boq_item_ref"]));
    for (const [i, s] of matches.entries()) {
      equalText("boq-unit:" + i, "وحدة بند الحصر", current["measurement_unit"], s.values["measurement_unit"]);
      equalText("boq-end:" + i, "نهاية فترة الحصر", current["period_end"], s.values["period_end"]);
      for (const key of ["prior_quantity_total", "cumulative_quantity_total"]) equalNumber(key + i, key === "prior_quantity_total" ? "الكمية السابقة" : "الكمية التراكمية", deriveFormValues(formId, current)[key], deriveFormValues(s.formId, s.values)[key]);
    }
    if (!matches.length) add("boq-source", "تعذر التحقق من مطابقة قياس بند الحصر — لا يوجد حصر مقارن للبند نفسه", "unknown");
  }
  if (formId === "project-cost-variance") {
    const entries = rows(current["cost_references"]);
    if (!entries.length) add("cost-no-ids", "تعذر التحقق من المطابقة أو التكرار — يلزم تفصيل بمعرف المستند وبنده ونطاق الأعمال", "unknown");
    const categories = ["فعلي", "التزام", "متبقي"];
    entries.forEach((r, i) => {
      if (!text(r[2]) || !text(r[3]) || !categories.includes(text(r[1])) || num(r[5]) === undefined) add("cost-id:" + i, "مصدر التكلفة " + (i + 1) + ": تعذر التحقق من المطابقة — معرفات أو تصنيف أو مبلغ مفقود", "unknown");
      if (!text(r[6]) || !text(current["cutoff_date"])) add("cost-date-unknown:" + i, "مصدر التكلفة " + (i + 1) + ": تعذر التحقق من تاريخ القطع", "unknown");
      else if (text(r[6]) > text(current["cutoff_date"])) add("cost-cutoff:" + i, "مصدر التكلفة " + text(r[2]) + ": تاريخ " + text(r[6]) + " بعد القطع " + text(current["cutoff_date"]));
      entries.slice(0, i).forEach((p, j) => {
        const sameDocument = text(r[2]) && text(r[3]) && text(r[2]) === text(p[2]) && text(r[3]) === text(p[3]);
        const sameScope = text(r[4]) && text(r[4]) === text(p[4]) && text(r[1]) !== text(p[1]);
        if (sameDocument || sameScope) add("cost-overlap:" + i + ":" + j, "احتمال تداخل " + text(p[1]) + " / " + text(r[1]) + " بناء على " + (sameDocument ? "المستند والبند " + text(r[2]) + "/" + text(r[3]) : "نطاق الأعمال " + text(r[4])) + "; مبلغ مشترك محتمل حتى " + Math.min(num(r[5]) ?? 0, num(p[5]) ?? 0) + " ر.س؛ فرق المبلغ " + round((num(r[5]) ?? 0) - (num(p[5]) ?? 0)) + " ر.س. قد تكون أجزاء منفصلة؛ ليس إثبات ازدواج محاسبي.");
      });
    });
    rows(current["items"]).forEach((item, i) => categories.forEach((category, c) => {
      const detail = entries.filter(r => text(r[0]) === text(item[0]) && text(r[1]) === category);
      if (!detail.length) add("cost-sum-unknown:" + i + c, "بند " + text(item[0]) + " / " + category + ": تعذر التحقق من المطابقة — تفصيل المصدر مفقود", "unknown");
      else if (detail.every(r => num(r[5]) !== undefined)) equalNumber("cost-sum:" + i + c, "بند " + text(item[0]) + " / " + category + " مقابل تفصيل المصدر", item[c + 2], String(detail.reduce((sum, r) => sum + (num(r[5]) ?? 0), 0)));
    }));
    for (const [i, certificate] of compatible.filter(s => s.formId === "subcontractor-certificate").entries()) {
      const ids = [certificate.values["request_number"], certificate.values["tax_invoice_ref"]].map(text).filter(Boolean);
      if (!ids.length) {
        add("certificate-id-unknown:" + i, "المستخلص المستورد بلا رقم مستند أو فاتورة؛ تعذر ربطه بمصادر التكلفة", "unknown");
        continue;
      }
      const linked = entries.filter(r => ids.includes(text(r[2])));
      if (!linked.length) {
        add("certificate-cost-unlinked:" + i, "المستخلص " + ids[0] + ": تعذر التحقق من إدراجه ضمن التكلفة — لا يوجد معرف مستند مطابق في التفصيل", "unknown");
        continue;
      }
      const actual = linked.filter(r => text(r[1]) === "فعلي"), commitments = linked.filter(r => text(r[1]) === "التزام");
      if (actual.length && commitments.length) add("certificate-cost-overlap:" + i,
        "المستخلص " + ids[0] + " مرتبط بمصدر فعلي ومصدر التزام: راجع إقفال الالتزام عند إثبات المصروف؛ قد تكون البنود مختلفة، ولا يثبت هذا ازدواجًا محاسبيًا.");
      else add("certificate-cost-linked:" + i, "المستخلص " + ids[0] + " له " + linked.length + " مصدر تكلفة مطابق للمعرف المدخل فقط؛ راجع المبالغ والبنود مع المستند الأصلي", "match");
    }
    for (const [i, s] of compatible.filter(s => s.formId === "project-cost-variance").entries()) {
      equalText("cost-date:" + i, "تاريخ القطع", current["cutoff_date"], s.values["cutoff_date"]);
      for (const key of ["actual_source", "commitment_source", "remaining_source"]) equalText(key + i, "مصدر " + key, current[key], s.values[key]);
    }
  }
  return findings;
}
export type SurveyTransfer = { rows: string[][]; itemReferences: string[][]; differences: string[] };
/** Never create an unidentifiable row, mix contracts/units, or overwrite silently. */
export function prepareSurveyTransfer(current: Values, source: LocalReference, rowIndex: number): SurveyTransfer {
  if (source.formId !== "boq-quantity-survey" || !compatibleIdentity(current, source.values)) throw new Error("يُمنع نقل الحصر: المشروع أو العقد مختلف أو معرفاته مفقودة");
  // Row indices in the editor refer to the original table, including blank rows.
  const allRows = Array.isArray(current["items"]) ? current["items"] as string[][] : [];
  const row = allRows[rowIndex], v = source.values;
  if (!row || !text(row[7]) || text(row[7]) !== text(v["boq_item_ref"]) || !text(row[1]) || text(row[1]) !== text(v["measurement_unit"])) throw new Error("يُمنع نقل الحصر: رقم البند أو الوحدة مختلف أو مفقود");
  if (allRows.filter(r => text(r[7]) === text(row[7])).length !== 1) throw new Error("رقم البند مكرر؛ حدد بندًا غير ملتبس");
  if (!text(current["period_start"]) || text(current["period_start"]) !== text(v["period_start"]) || !text(current["period_end"]) || text(current["period_end"]) !== text(v["period_end"])) throw new Error("فترة الحصر لا تطابق فترة المستخلص أو مفقودة");
  const totals = deriveFormValues(source.formId, v), changed = !!text(v["change_order_ref"]);
  const quantity = changed ? text(v["amended_contract_quantity"]) : text(v["contract_quantity"]);
  const price = changed ? text(v["change_unit_rate"]) : text(v["unit_rate"]);
  if (!text(v["approved_quantity_ref"]) || [quantity, price, totals["prior_quantity_total"], totals["cumulative_quantity_total"]].some(n => num(n) === undefined)) throw new Error("الحصر ناقص: يلزم محضر قياس وكميات وسعر نافذ؛ لا تُنقل قيم مفقودة");
  const differences: string[] = [];
  const next = allRows.map(r => [...r]);
  const target = next[rowIndex];
  if (!target) throw new Error("السطر غير موجود");
  for (const [column, value, label] of [[2, quantity, "كمية العقد"], [3, totals["prior_quantity_total"], "الكمية السابقة"], [4, totals["cumulative_quantity_total"], "التراكمي"], [5, price, "سعر الوحدة"]] as const) {
    differences.push(label + ": «" + text(target[column]) + "» ← «" + value + "»");
    target[column] = value ?? "";
  }
  const refs = rows(current["item_references"]);
  if (refs.filter(r => text(r[0]) === text(row[7])).length > 1) throw new Error("مراجع البند متعددة؛ راجعها قبل النقل");
  const itemReferences = refs.filter(r => text(r[0]) !== text(row[7]));
  const replacement = [text(row[7]), text(v["approved_quantity_ref"]), text(v["change_order_ref"]), changed ? quantity : "", changed ? price : ""];
  differences.push("مرجع القياس/التغيير السابق: " + JSON.stringify(refs.find(r => text(r[0]) === text(row[7])) ?? []) + " ← " + JSON.stringify(replacement));
  if (itemReferences.length >= 30) throw new Error("مراجع البنود تتجاوز 30 سطرًا");
  itemReferences.push(replacement);
  return { rows: next, itemReferences, differences };
}

