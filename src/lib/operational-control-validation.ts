import type { FormInputValues } from "@/lib/form-calculations";
import type { ReviewIssue } from "@/lib/form-validation";
import { clientItemCents, controlScaled, deriveOperationalControlValues, supplierItemCents } from "@/lib/operational-control-calculations";

const text = (values: FormInputValues, key: string) => String(values[key] ?? "").trim();
const numeric = (value: unknown): number | undefined => {
  const input = String(value ?? "").trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, ".").replace(/[٬,]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(input)) return undefined;
  const result = Number(input);
  return Number.isFinite(result) ? result : undefined;
};
const rows = (values: FormInputValues, key: string): string[][] => {
  const value = values[key];
  return Array.isArray(value) ? value.filter((row): row is string[] => Array.isArray(row) && row.some((cell) => String(cell ?? "").trim())) : [];
};
const iso = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/** Advisory checks for the four newer documents only; exports remain available with findings. */
export function reviewOperationalControlForm(formId: string, values: FormInputValues): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  const add = (code: string, message: string, field?: string, severity: ReviewIssue["severity"] = "error") =>
    issues.push({ code, message, ...(field ? { field } : {}), severity });
  const required = (key: string, label: string) => { if (!text(values, key)) add("required:" + key, "أدخل " + label, key); };
  const nonnegative = (value: unknown) => (numeric(value) ?? -1) >= 0;
  const duplicates = (items: string[][], codeColumn: number, unitColumn: number, field: string, prefix: string) => {
    const seen = new Set<string>();
    items.forEach((row, index) => {
      const code = String(row[codeColumn] ?? "").trim(), unit = String(row[unitColumn] ?? "").trim();
      const key = code + "|" + unit;
      if (code && seen.has(key)) add(prefix + ":" + index, "رمز البند «" + code + "» ووحدته مكرران في السطر " + (index + 1) + "؛ راجع التجميع أو التكرار", field, "warning");
      if (code) seen.add(key);
    });
  };

  if (formId === "client-interim-certificate") {
    for (const [key, label] of [["project_name", "اسم المشروع"], ["project_id", "معرف المشروع"], ["client_name", "اسم العميل"], ["contract_reference", "رقم العقد"], ["certificate_number", "رقم المستخلص"], ["period_start", "بداية الفترة"], ["period_end", "نهاية الفترة"], ["measurement_references", "مراجع القياس"]] as const) required(key, label);
    const start = text(values, "period_start"), end = text(values, "period_end");
    if (iso(start) && iso(end) && start > end) add("client-period-order", "بداية فترة المطالبة بعد نهايتها", "period_end");
    const items = rows(values, "items");
    if (!items.length) add("client-items", "أدخل بند BOQ واحدًا على الأقل", "items");
    duplicates(items, 0, 2, "items", "client-duplicate");
    items.forEach((row, index) => {
      if (![0, 1, 2].every((column) => String(row[column] ?? "").trim())) add("client-identity:" + index, "أكمل رقم BOQ والوصف والوحدة في السطر " + (index + 1), "items");
      const contract = numeric(row[3]), previous = numeric(row[4]), cumulative = numeric(row[5]), rate = numeric(row[6]);
      if ([contract, previous, cumulative, rate].some((value) => value === undefined)) {
        add("client-missing:" + index, "أكمل كمية العقد والسابق والتراكمي والسعر في السطر " + (index + 1), "items");
        return;
      }
      if ([3, 4, 5, 6].some((column) => controlScaled(row[column], 3) === undefined)) {
        add("client-precision:" + index, "كميات وسعر السطر " + (index + 1) + " لا تتجاوز ثلاث منازل عشرية، ويجب أن تكون غير سالبة", "items");
        return;
      }
      if ([contract, previous, cumulative, rate].some((value) => (value ?? -1) < 0)) add("client-negative:" + index, "الكميات والأسعار لا تدخل بقيم سالبة في السطر " + (index + 1) + "؛ استخدم مستند تسوية مناسبًا", "items");
      if (previous! >= 0 && cumulative! >= previous! && rate! >= 0 && !clientItemCents(row)) add("client-range:" + index, "قيمة السطر " + (index + 1) + " تتجاوز نطاق الحساب الآمن بالهللات", "items");
      if ((cumulative ?? 0) < (previous ?? 0)) add("client-regression:" + index, "التراكمي أقل من السابق في السطر " + (index + 1) + " بمقدار " + ((cumulative ?? 0) - (previous ?? 0)) + "؛ راجع التصحيح المستندي", "items");
      if ((cumulative ?? 0) > (contract ?? 0)) add("client-over-contract:" + index, "التراكمي يتجاوز كمية العقد في السطر " + (index + 1) + " بمقدار " + ((cumulative ?? 0) - (contract ?? 0)) + "؛ أثبت أمر التغيير", "items", "warning");
    });
    for (const [key, label] of [["current_deductions", "الحسميات الحالية"], ["advance_recovery", "استرداد الدفعة"], ["retention_amount", "الاحتجاز"], ["invoice_vat_amount", "ضريبة الفاتورة"]] as const) {
      required(key, label + "، ويمكن إدخال 0");
      const cents = controlScaled(values[key], 2);
      if (text(values, key) && (cents === undefined || cents > BigInt(Number.MAX_SAFE_INTEGER))) add("client-money:" + key, label + " يجب أن تكون غير سالبة وبمنزلتين عشريتين ضمن نطاق الحساب الآمن", key);
    }
    if (!text(values, "prior_certificate_ref")) add("client-prior", "أدخل مرجع المستخلص السابق أو وضح أن هذه أول مطالبة", "prior_certificate_ref", "warning");
    if (numeric(values["invoice_vat_amount"]) && !text(values, "tax_invoice_ref")) add("client-vat-ref", "أدخل مرجع الفاتورة المثبتة للضريبة", "tax_invoice_ref", "warning");
    if (text(values, "document_status") === "معتمدة بمستند مرفق" && !text(values, "client_response_ref")) add("client-approval-ref", "لا يثبت اعتماد العميل دون مرجع رد أو اعتماد مستقل", "client_response_ref");
  }

  if (formId === "change-order-evaluation") {
    for (const [key, label] of [["project_name", "اسم المشروع"], ["contract_reference", "رقم العقد"], ["change_request_number", "رقم طلب التغيير"], ["change_basis", "أساس الطلب"], ["change_reason", "سبب التغيير"]] as const) required(key, label);
    if (!text(values, "instruction_reference")) add("change-instruction", "لا يوجد مرجع توجيه أو تعليمات مستندية؛ التقييم غير مسند", "instruction_reference");
    const proposed = rows(values, "proposed_items"), approved = rows(values, "approved_items");
    if (!proposed.length) add("change-proposed", "أدخل بندًا مقترحًا واحدًا على الأقل", "proposed_items");
    duplicates(proposed, 0, 2, "proposed_items", "change-proposed-duplicate");
    duplicates(approved, 0, 1, "approved_items", "change-approved-duplicate");
    proposed.forEach((row, index) => {
      if (!String(row[0] ?? "").trim() || !String(row[2] ?? "").trim() || ![3, 4, 5, 6].every((column) => nonnegative(row[column]))) add("change-proposed-values:" + index, "أكمل هوية البند والكميات والأسعار المقترحة بقيم غير سالبة في السطر " + (index + 1), "proposed_items");
    });
    approved.forEach((row, index) => {
      if (!String(row[0] ?? "").trim() || !String(row[1] ?? "").trim() || ![2, 3, 4, 5].every((column) => nonnegative(row[column]))) add("change-approved-values:" + index, "أكمل هوية البند والكميات والأسعار المعتمدة بقيم غير سالبة في السطر " + (index + 1), "approved_items");
      if (!String(row[7] ?? "").trim()) add("change-line-approval:" + index, "البند المعتمد في السطر " + (index + 1) + " بلا مرجع اعتماد", "approved_items");
      const match = proposed.filter((item) => String(item[0] ?? "").trim() === String(row[0] ?? "").trim() && String(item[2] ?? "").trim() === String(row[1] ?? "").trim());
      if (!match.length) add("change-approved-not-proposed:" + index, "البند المعتمد «" + String(row[0] ?? "") + "» ليس له سطر مقترح بنفس الرمز والوحدة؛ راجع نطاق المقارنة", "approved_items", "warning");
    });
    for (const [key, label] of [["current_completion_date", "تاريخ الإكمال الحالي"], ["proposed_completion_date", "تاريخ الإكمال المقترح"], ["approved_completion_date", "تاريخ الإكمال المعتمد"]] as const) {
      if (text(values, key) && !iso(text(values, key))) add("change-date:" + key, label + " غير صالح", key);
    }
    const approvedStatus = text(values, "document_status") === "معتمد بمستند";
    if (approvedStatus && (!approved.length || !text(values, "approval_reference"))) add("change-approval-missing", "حالة الاعتماد تتطلب بنودًا معتمدة ومرجع أمر تغيير مستقلًا", "approval_reference");
    if (!approvedStatus && approved.length) add("change-mixed-status", "توجد قيم معتمدة بينما الحالة ليست «معتمد بمستند»؛ لا تخلط المقترح بالمعتمد", "document_status", "warning");
  }

  if (formId === "supplier-three-way-match") {
    for (const [key, label] of [["supplier_name", "اسم المورد"], ["supplier_id", "معرف المورد"], ["invoice_number", "رقم الفاتورة"], ["purchase_order_ref", "رقم أمر الشراء"], ["goods_receipt_ref", "رقم محضر الاستلام"]] as const) required(key, label);
    const items = rows(values, "items");
    if (!items.length) add("match-items", "أدخل بند مطابقة واحدًا على الأقل", "items");
    duplicates(items, 0, 1, "items", "match-duplicate");
    items.forEach((row, index) => {
      if (!String(row[0] ?? "").trim() || !String(row[1] ?? "").trim() || [2, 3, 4, 5, 6].some((column) => controlScaled(row[column], 3) === undefined)) {
        add("match-values:" + index, "أكمل كود الصنف والوحدة والكميات والأسعار غير السالبة بما لا يزيد عن ثلاث منازل عشرية في السطر " + (index + 1), "items");
        return;
      }
      if (!supplierItemCents(row)) {
        add("match-range:" + index, "قيمة السطر " + (index + 1) + " تتجاوز نطاق الحساب الآمن بالهللات", "items");
        return;
      }
      const ordered = controlScaled(row[2], 3)!, received = controlScaled(row[4], 3)!, invoiced = controlScaled(row[5], 3)!;
      const orderPrice = controlScaled(row[3], 3)!, invoicePrice = controlScaled(row[6], 3)!;
      if (invoiced > received) add("match-over-receipt:" + index, "الكمية المفوترة تتجاوز المستلم في السطر " + (index + 1) + " بمقدار " + Number(invoiced - received) / 1000, "items", "warning");
      if (invoiced > ordered) add("match-over-order:" + index, "الكمية المفوترة تتجاوز المتاح من أمر الشراء في السطر " + (index + 1) + " بمقدار " + Number(invoiced - ordered) / 1000 + "؛ راجع الفواتير السابقة", "items", "warning");
      if (invoicePrice !== orderPrice) add("match-price:" + index, "فرق سعر السطر " + (index + 1) + " = " + Number(invoicePrice - orderPrice) / 1000 + " ر.س؛ الموجب زيادة والسالب انخفاض", "items", "warning");
    });
    required("invoice_vat_amount", "ضريبة الفاتورة من المستند، ويمكن إدخال 0");
    const vatCents = controlScaled(values["invoice_vat_amount"], 2);
    if (text(values, "invoice_vat_amount") && (vatCents === undefined || vatCents > BigInt(Number.MAX_SAFE_INTEGER))) add("match-vat", "ضريبة الفاتورة يجب أن تكون غير سالبة وبمنزلتين عشريتين ضمن نطاق الحساب الآمن", "invoice_vat_amount");
    if (text(values, "receipt_coverage") === "استلام مجمع من عدة محاضر" && !text(values, "additional_grn_refs")) add("match-grns", "أدخل مراجع محاضر الاستلام المجمعة", "additional_grn_refs");
    if (numeric(values["invoice_vat_amount"]) && !text(values, "tax_invoice_evidence")) add("match-tax-ref", "أدخل مرجع الفاتورة الضريبية المثبتة للمبلغ", "tax_invoice_evidence", "warning");
    if ((numeric(values["invoice_sequence"]) ?? 0) > 1 && !text(values, "prior_invoice_refs")) add("match-prior-refs", "أدخل مراجع الفواتير السابقة للتحقق من الكمية المتاحة في أمر الشراء", "prior_invoice_refs", "warning");
    const derived = deriveOperationalControlValues(formId, values);
    if (items.length && items.every((row) => supplierItemCents(row)) && !derived["invoice_subtotal"]) add("match-total-range", "مجموع الفاتورة يتجاوز نطاق الحساب الآمن بالهللات", "items");
    if (derived["invoice_subtotal"] && vatCents !== undefined && !derived["invoice_total_with_vat"]) add("match-total-vat-range", "إجمالي الفاتورة مع الضريبة يتجاوز نطاق الحساب الآمن بالهللات", "invoice_vat_amount");
    if (text(values, "match_status") === "مطابقة حسابية مكتملة" && (
      !derived["held_subtotal"] || (controlScaled(derived["held_subtotal"], 2) ?? 0n) > 0n ||
      items.some((row) => {
        const received = controlScaled(row[4], 3), invoiced = controlScaled(row[5], 3);
        const orderPrice = controlScaled(row[3], 3), invoicePrice = controlScaled(row[6], 3);
        return received !== undefined && invoiced !== undefined && received !== invoiced ||
          orderPrice !== undefined && invoicePrice !== undefined && orderPrice !== invoicePrice;
      })
    )) add("match-status-conflict", "الحالة «مطابقة مكتملة» مع وجود فروق أو مبالغ معلقة؛ راجع الحالة", "match_status", "warning");
  }

  if (formId === "stock-count-adjustment") {
    for (const [key, label] of [["warehouse_location", "الموقع / المستودع"], ["cutoff_date", "تاريخ القطع"], ["committee_lead", "رئيس اللجنة"], ["book_balance_source", "مصدر الرصيد الدفتري"], ["book_balance_reference", "مرجع الرصيد الدفتري"]] as const) required(key, label);
    const items = rows(values, "items");
    if (!items.length) add("stock-items", "أدخل صنف جرد واحدًا على الأقل", "items");
    duplicates(items, 0, 2, "items", "stock-duplicate");
    items.forEach((row, index) => {
      if (![0, 1, 2].every((column) => String(row[column] ?? "").trim()) || !nonnegative(row[3]) || !nonnegative(row[4]) || !nonnegative(row[6])) {
        add("stock-values:" + index, "أكمل الرمز والوصف والوحدة والكميتين والتكلفة في السطر " + (index + 1) + "؛ الكميات والتكلفة غير سالبة", "items");
        return;
      }
      
      const variance = (numeric(row[4]) ?? 0) - (numeric(row[3]) ?? 0);
      if (Math.abs(variance) > 0.000001 && !String(row[9] ?? "").trim()) add("stock-reason:" + index, "سبب الفرق مطلوب للسطر " + (index + 1) + "؛ فرق الكمية " + variance, "items", "warning");
      if (Math.abs(variance) > 0.000001 && !String(row[10] ?? "").trim()) add("stock-recount:" + index, "لا يوجد مرجع إعادة عد للفرق في السطر " + (index + 1), "items", "warning");
    });
    if (text(values, "recount_status") === "مطلوب" && !text(values, "recount_reference")) add("stock-recount-ref", "أدخل مرجع طلب أو محضر إعادة العد", "recount_reference", "warning");
    if (text(values, "adjustment_decision") === "تسوية معتمدة بمستند" && !text(values, "adjustment_reference")) add("stock-adjustment-ref", "قرار التسوية المعتمد يحتاج مرجع مستند مستقلًا", "adjustment_reference");
  }
  return issues;
}
