import { deriveFormValues, normalizeNumericText, type FormInputValues } from "@/lib/form-calculations";
import { reviewOperationalControlForm } from "@/lib/operational-control-validation";

export interface ReviewIssue {
  code: string;
  message: string;
  field?: string;
  severity: "error" | "warning";
}

const read = (values: FormInputValues, name: string): string => String(values[name] ?? "").trim();
const parse = (value: string): number | undefined => {
  const normalized = normalizeNumericText(value).replace(/,/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return undefined;
  const result = Number(normalized);
  return Number.isFinite(result) ? result : undefined;
};

export function isValidSaudiIban(value: string): boolean {
  const iban = value.toUpperCase().replace(/\s+/g, "");
  if (!/^SA\d{2}[A-Z0-9]{20}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const char of rearranged) {
    const num = /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of num) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1;
}

/** Advisory checks: no approval-routing or remote storage. Blank PDFs remain exportable. */
export function reviewStandaloneForm(formId: string, values: FormInputValues): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  const add = (code: string, message: string, field?: string, severity: ReviewIssue["severity"] = "error") => {
    issues.push({ code, message, ...(field ? { field } : {}), severity });
  };
  const required = (key: string, label: string) => {
    if (!read(values, key)) add("required:" + key, "أدخل " + label, key);
  };
  const positive = (key: string, label: string, allowZero = false) => {
    const value = parse(read(values, key));
    if (read(values, key) && (value === undefined || (allowZero ? value < 0 : value <= 0))) {
      add("invalid:" + key, "قيمة " + label + " غير صحيحة", key);
    }
  };
  const rows = (key: string): string[][] => {
    const input = values[key];
    if (!Array.isArray(input)) return [];
    return input.filter((row): row is string[] =>
      Array.isArray(row) && row.some((cell) => String(cell ?? "").trim()));
  };
  const checkItems = (key: string, description: string, qtyColumn: number, priceColumn: number, priceRequired: boolean) => {
    const items = rows(key);
    if (!items.length) {
      add("items:" + key, "أضف بندًا واحدًا على الأقل في " + description, key);
      return;
    }
    items.forEach((item, index) => {
      if (!String(item[0] ?? "").trim()) add("description:" + index, "البند " + (index + 1) + ": الوصف مطلوب", key);
      const qty = parse(String(item[qtyColumn] ?? ""));
      if (qty === undefined || qty <= 0) add("quantity:" + index, "البند " + (index + 1) + ": أدخل كمية موجبة", key);
      const priceText = String(item[priceColumn] ?? "").trim();
      const price = parse(priceText);
      if (priceRequired && (price === undefined || price < 0)) {
        add("price:" + index, "البند " + (index + 1) + ": أدخل سعر وحدة صحيحًا", key);
      } else if (!priceRequired && !priceText) {
        add("estimated-price:" + index, "البند " + (index + 1) + ": السعر التقديري غير محدد", key, "warning");
      } else if (priceText && (price === undefined || price < 0)) {
        add("estimated-price:" + index, "البند " + (index + 1) + ": السعر التقديري غير صحيح", key);
      }
    });
  };
  const purchaseTotal = deriveFormValues(formId, values);

  if (formId === "payment-request") {
    required("request_type", "نوع الصرف");
    required("payment_method", "طريقة الصرف");
    required("beneficiary", "المستفيد");
    required("amount", "المبلغ المطلوب");
    positive("amount", "المبلغ");
    required("purpose", "الغرض من الصرف");
    if (read(values, "payment_method") === "تحويل بنكي") {
      required("iban", "رقم الآيبان");
      if (read(values, "iban") && !isValidSaudiIban(read(values, "iban"))) {
        add("iban", "صيغة الآيبان السعودي أو رقم التحقق غير صحيح", "iban");
      }
    }
    if (["سداد مورد / مقاول", "مستخلص مقاول من الباطن"].includes(read(values, "request_type")) && !read(values, "invoice_reference")) {
      add("invoice-reference", "يرجى إضافة مرجع الفاتورة/المستخلص للتحقق من تكرار الصرف خارج هذا النموذج", "invoice_reference", "warning");
    }
  }
  if (formId === "purchase-request") {
    required("purchase_type", "نوع الاحتياج");
    required("needed_by", "تاريخ الاحتياج");
    required("justification", "مبرر الاحتياج");
    checkItems("items", "طلب الشراء", 2, 3, false);
  }
  if (formId === "purchase-order" || formId === "price-quotation") {
    required(formId === "purchase-order" ? "supplier" : "client", formId === "purchase-order" ? "اسم المورد" : "اسم العميل");
    checkItems("items", "البنود والأسعار", 2, 3, true);
    if (read(values, "vat_rate") === "") {
      add("vat-rate", "حدد نسبة الضريبة بعد التحقق من المعالجة الضريبية للمعاملة (يمكن إدخال 0)", "vat_rate");
    }
    const rate = parse(read(values, "vat_rate"));
    if (read(values, "vat_rate") && (rate === undefined || rate < 0 || rate > 100)) {
      add("vat-range", "نسبة الضريبة يجب أن تكون رقمًا بين 0% و100% بعد التحقق من المعالجة الضريبية", "vat_rate");
    }
    positive("discount", "الخصم", true);
    const discount = parse(read(values, "discount")) ?? 0;
    const subtotal = parse(purchaseTotal["subtotal"] ?? "");
    if (subtotal !== undefined && discount > subtotal) {
      add("discount-over", "الخصم يتجاوز إجمالي البنود المكتملة قبل الضريبة", "discount");
    } else if (subtotal === undefined && discount > 0) {
      // A partial document has no reliable subtotal. Flag an implausible
      // discount as provisional without claiming the final amount is known.
      const knownLines = rows("items").filter((line) => {
        const qty = parse(String(line[2] ?? ""));
        const price = parse(String(line[3] ?? ""));
        return String(line[0] ?? "").trim() && qty !== undefined && qty > 0 &&
          price !== undefined && price >= 0;
      });
      const knownTotal = knownLines.reduce((sum, line) =>
        sum + (parse(String(line[2] ?? "")) ?? 0) * (parse(String(line[3] ?? "")) ?? 0), 0);
      if (knownLines.length && discount > knownTotal) {
        add("discount-over", "الخصم يتجاوز قيمة البنود المكتملة حاليًا؛ صحح البنود الناقصة قبل تحديد الإجمالي النهائي", "discount", "warning");
      }
    }
    if (formId === "purchase-order" && !read(values, "pr_ref")) {
      add("purchase-reference", "يُنصح بإدراج مرجع طلب الشراء أو سبب إصدار أمر مباشر", "pr_ref", "warning");
    }
  }
  if (formId === "budget-request") {
    const nonempty = rows("budget_lines");
    if (!nonempty.length) add("budget-lines", "أدخل بند ميزانية واحدًا على الأقل", "budget_lines");
    nonempty.forEach((row, index) => {
      const approved = parse(String(row[1] ?? ""));
      const spent = parse(String(row[2] ?? ""));
      const requested = parse(String(row[3] ?? ""));
      if (!String(row[0] ?? "").trim() || requested === undefined || requested < 0) {
        add("budget-item:" + index, "أكمل البند والمبلغ المطلوب في سطر الميزانية " + (index + 1), "budget_lines");
      }
      if ([approved, spent].some((value) => value !== undefined && value < 0)) {
        add("budget-negative-input:" + index, "الموازنة والمصروف الفعلي لا يُدخلان هنا كقيم سالبة؛ تحقق من السطر " + (index + 1), "budget_lines");
      }
      if (approved !== undefined && spent !== undefined && spent > approved) {
        add("budget-overspent:" + index, "المصروف يتجاوز الاعتماد قبل الطلب في السطر " + (index + 1) + "؛ راجع المناقلات أو تعديل الموازنة", "budget_lines", "warning");
      }
      if (approved !== undefined && spent !== undefined && requested !== undefined && approved - spent - requested < 0) {
        add("budget-negative:" + index, "الرصيد المتبقي للبند " + (index + 1) + " سيكون سالبًا؛ تحقق من طلب الزيادة أو المناقلة", "budget_lines", "warning");
      }
    });
  }
  if (formId === "debit-credit-note") {
    required("note_type", "نوع الإشعار");
    required("original_invoice", "رقم الفاتورة الأصلية");
    const noteLines = rows("note_lines");
    if (!noteLines.length) add("note-lines", "أضف بندًا للإشعار", "note_lines");
    noteLines.forEach((line, index) => {
      if (!String(line[0] ?? "").trim()) {
        add("note-description:" + index, "وصف سبب التسوية مطلوب في البند " + (index + 1), "note_lines");
      }
      const amount = parse(String(line[3] ?? ""));
      if (amount === undefined || amount < 0) {
        add("note-amount:" + index, "مبلغ البند " + (index + 1) + " يجب أن يكون رقمًا غير سالب", "note_lines");
      }
      const qtyText = String(line[1] ?? "").trim();
      const priceText = String(line[2] ?? "").trim();
      if ((qtyText && !priceText) || (priceText && !qtyText)) {
        add("note-partial-line:" + index, "أكمل الكمية وسعر الوحدة معًا أو أدخل قيمة التسوية مباشرة", "note_lines");
      }
    });
    if (read(values, "note_vat_rate") === "") {
      add("note-vat", "أدخل المعالجة الضريبية الصحيحة للإشعار؛ لا يفترض النظام نسبة ثابتة", "note_vat_rate");
    } else {
      const noteRate = parse(read(values, "note_vat_rate"));
      if (noteRate === undefined || noteRate < 0 || noteRate > 100) {
        add("note-vat-range", "نسبة ضريبة الإشعار يجب أن تكون رقمًا بين 0% و100% بعد مراجعة الفاتورة الأصلية", "note_vat_rate");
      }
    }
  }

  if (formId === "equipment-daily-log") {
    required("project_name", "المشروع");
    required("work_date", "تاريخ التشغيل");
    required("equipment_id", "رقم المعدة");
    required("hour_meter_start", "قراءة العداد الابتدائية");
    required("hour_meter_end", "قراءة العداد النهائية");
    const start = parse(read(values, "hour_meter_start"));
    const end = parse(read(values, "hour_meter_end"));
    if ((start !== undefined && start < 0) || (end !== undefined && end < 0)) {
      add("meter-negative", "قراءات عداد الساعات لا يمكن أن تكون سالبة", "hour_meter_start");
    } else if (start !== undefined && end !== undefined && end < start) {
      add("meter-backwards", "قراءة عداد الساعات النهائية أقل من الابتدائية؛ تحقق من العداد أو تبديل المعدة", "hour_meter_end");
    }
    for (const [key, label] of [
      ["idle_hours", "الخمول"], ["scheduled_hours", "الساعات المجدولة"],
      ["downtime_hours", "التوقف"], ["fuel_liters", "الوقود"],
      ["fuel_price_per_liter", "سعر الوقود"], ["hourly_rate_ex_fuel", "تكلفة الساعة باستثناء الوقود"],
      ["output_quantity_m3", "الإنتاج"],
    ]) positive(key ?? "", label ?? "", true);
    const engine = start !== undefined && end !== undefined ? end - start : undefined;
    const idle = parse(read(values, "idle_hours"));
    if (engine !== undefined && engine >= 0 && idle !== undefined && idle > engine) {
      add("idle-hours", "ساعات الخمول أكبر من تشغيل المحرك؛ تحقق من القراءات", "idle_hours");
    }
    const scheduled = parse(read(values, "scheduled_hours"));
    const downtime = parse(read(values, "downtime_hours"));
    if (scheduled !== undefined && downtime !== undefined && downtime > scheduled) {
      add("downtime-hours", "التوقف يتجاوز ساعات الوردية المجدولة", "downtime_hours");
    }
    if (!!read(values, "fuel_liters") !== !!read(values, "fuel_price_per_liter")) {
      add("fuel-price", "أكمل كمية الوقود وسعر اللتر معًا لحساب تكلفة الوقود", "fuel_liters", "warning");
    }
    if (read(values, "hourly_rate_ex_fuel") && !read(values, "fuel_liters")) {
      add("cost-partial", "تكلفة المعدة لن تكتمل دون كمية الوقود وسعره؛ تأكد أن تكلفة الساعة تستبعد الوقود", "fuel_liters", "warning");
    }
    if (read(values, "output_quantity_m3") && !read(values, "measurement_reference")) {
      add("output-evidence", "كمية الإنتاج ليست كمية مستخلص معتمدة دون مرجع قياس", "measurement_reference", "warning");
    }
  }

  if (formId === "excavation-daily-measurement") {
    required("project_name", "المشروع");
    required("work_date", "تاريخ القياس");
    const parts = rows("items");
    if (!parts.length) add("excavation-lines", "أدخل قطاع حفر واحدًا على الأقل", "items");
    parts.forEach((part, index) => {
      if (!String(part[0] ?? "").trim()) {
        add("excavation-location:" + index, "أدخل وصف القطاع للسطر " + (index + 1), "items");
      }
      for (const i of [1, 2, 3]) {
        const dimension = parse(String(part[i] ?? ""));
        if (dimension === undefined || dimension <= 0) {
          add("excavation-size:" + index + ":" + i,
            "أدخل طولًا وعرضًا وعمقًا موجبة في قطاع " + (index + 1), "items");
          break;
        }
      }
    });
    positive("contract_unit_rate", "سعر بند العقد", true);
    positive("survey_verified_m3", "الكمية المساحية المثبتة", true);
    if (read(values, "survey_verified_m3") && !read(values, "survey_verified_ref")) {
      add("survey-evidence", "أدخل مرجع محضر الرفع المساحي للكمية المثبتة", "survey_verified_ref", "warning");
    }
    if (!read(values, "survey_verified_ref")) {
      add("uncertified", "الحجم الهندسي ليس كمية معتمدة للمستخلص قبل الرفع المساحي والتحقق من العقد", "survey_verified_ref", "warning");
    }
  }

  if (formId === "hauling-daily-log") {
    required("project_name", "المشروع");
    required("work_date", "تاريخ النقل");
    required("source_location", "موقع التحميل");
    required("destination_location", "موقع التفريغ");
    const parts = rows("items");
    if (!parts.length) add("hauling-lines", "أدخل شاحنة واحدة على الأقل", "items");
    parts.forEach((part, index) => {
      if (!String(part[0] ?? "").trim()) add("hauling-truck:" + index, "رقم القلاب مطلوب للسطر " + (index + 1), "items");
      const trips = parse(String(part[1] ?? ""));
      const capacity = parse(String(part[2] ?? ""));
      if (trips === undefined || trips <= 0 || !Number.isInteger(trips)) {
        add("hauling-trips:" + index, "عدد الرحلات يجب أن يكون عددًا صحيحًا موجبًا للسطر " + (index + 1), "items");
      }
      if (capacity === undefined || capacity <= 0) {
        add("hauling-capacity:" + index, "حمولة الرحلة التقديرية يجب أن تكون موجبة للسطر " + (index + 1), "items");
      }
      if (!String(part[4] ?? "").trim()) {
        add("hauling-ticket:" + index, "لا يوجد مرجع تذاكر لهذا القلاب؛ راجع سجل الرحلات", "items", "warning");
      }
    });
    positive("haul_rate_per_m3", "تكلفة المتر المنقول", true);
    positive("ticket_verified_m3", "كمية التذاكر المثبتة", true);
    if (read(values, "ticket_verified_m3") && !read(values, "ticket_summary_ref")) {
      add("hauling-evidence", "لا توجد إشارة إلى كشف تذاكر إثبات الحمولة", "ticket_summary_ref", "warning");
    }
  }

  if (formId === "project-daily-progress") {
    required("project_name", "المشروع");
    required("work_date", "تاريخ التقرير");
    required("boq_item_ref", "بند جدول الكميات");
    required("unit", "وحدة القياس");
    required("contract_quantity", "كمية العقد");
    required("completed_before", "المنجز قبل اليوم");
    required("actual_today", "المنجز اليوم");
    positive("contract_quantity", "كمية العقد");
    for (const [key, label] of [
      ["completed_before", "المنجز السابق"], ["planned_today", "المخطط اليوم"],
      ["actual_today", "المنجز اليوم"], ["unit_rate", "السعر التعاقدي"],
      ["daily_direct_cost", "التكلفة المباشرة"],
    ]) positive(key ?? "", label ?? "", true);
    const contract = parse(read(values, "contract_quantity"));
    const previous = parse(read(values, "completed_before"));
    const today = parse(read(values, "actual_today"));
    if (contract !== undefined && previous !== undefined && today !== undefined &&
      contract > 0 && previous >= 0 && today >= 0 && previous + today > contract) {
      add("over-contract", "المنجز التراكمي يتجاوز الكمية التعاقدية؛ تحقق من أوامر التغيير والقياس", "contract_quantity", "warning");
    }
    if (read(values, "unit_rate") && !read(values, "daily_measurement_ref")) {
      add("progress-evidence", "قيمة المنجز تقديرية فقط حتى تثبت الكميات بالمستندات والقياس", "daily_measurement_ref", "warning");
    }
  }

  if (formId === "subcontractor-certificate") {
    required("project_name", "اسم المشروع");
    required("subcontractor_name", "اسم مقاول الباطن");
    required("subcontract_reference", "رقم عقد المقاول");
    required("period_end", "نهاية فترة الأعمال");
    required("boq_measurement_ref", "مرجع قياس الكميات");
    const detail = rows("items");
    if (!detail.length) add("subcontract-lines", "أدخل بند أعمال واحدًا على الأقل", "items");
    // A repeated BOQ item is a stronger signal; description-only matches remain advisory.
    const repeatedSubcontract = new Set<string>();
    detail.forEach((line, index) => {
      const boqItem = String(line[7] ?? "").trim();
      const description = String(line[0] ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("ar");
      const unit = String(line[1] ?? "").trim();
      const signature = (boqItem ? "boq:" + boqItem : "description:" + description) + "|" + unit;
      if ((boqItem || description) && repeatedSubcontract.has(signature)) {
        add("subcontract-duplicate:" + index, (boqItem ? "رقم BOQ" : "وصف البند") + " ووحدته في السطر " + (index + 1) +
          " مكرران؛ راجع احتمال تكرار أعمال العقد", "items", "warning");
      }
      if (boqItem || description) repeatedSubcontract.add(signature);
      if (!String(line[0] ?? "").trim()) add("subcontract-item:" + index, "اسم بند الأعمال مطلوب في السطر " + (index + 1), "items");
      if (!String(line[1] ?? "").trim()) add("subcontract-unit:" + index, "وحدة القياس مطلوبة في السطر " + (index + 1), "items");
      const contract = parse(String(line[2] ?? ""));
      const previous = parse(String(line[3] ?? ""));
      const current = parse(String(line[4] ?? ""));
      const rate = parse(String(line[5] ?? ""));
      if (contract === undefined || contract < 0 || previous === undefined || previous < 0 ||
        current === undefined || current < 0 || rate === undefined || rate < 0) {
        add("subcontract-values:" + index, "أكمل الكميات وسعر الوحدة بقيم غير سالبة للسطر " + (index + 1), "items");
      } else {
        if (current < previous) add("subcontract-regression:" + index,
          "الكمية التراكمية أقل من الكمية السابقة في السطر " + (index + 1), "items");
        if (current > contract) add("subcontract-over-contract:" + index,
          "الكمية التراكمية تتجاوز كمية العقد في السطر " + (index + 1) + "؛ تحقق من أمر التغيير", "items", "warning");
      }
    });
    required("retention_rate", "نسبة حجز الضمان، ويمكن كتابة 0");
    required("advance_recovery", "استرداد الدفعة المقدمة للفترة، ويمكن كتابة 0");
    required("other_deductions", "الحسميات الإضافية للفترة، ويمكن كتابة 0");
    for (const [key, label] of [
      ["retention_rate", "نسبة حجز الضمان"],
      ["advance_recovery", "استرداد الدفعة المقدمة"],
      ["other_deductions", "الحسميات الأخرى"],
      ["invoice_vat_amount", "ضريبة الفاتورة"],
    ]) positive(key ?? "", label ?? "", true);
    const retention = parse(read(values, "retention_rate"));
    if (retention !== undefined && retention > 100) add("retention-range", "نسبة الحجز تتجاوز 100%", "retention_rate");
    const gross = parse(purchaseTotal["period_gross"] ?? "");
    const retained = parse(purchaseTotal["retention_amount"] ?? "");
    const advance = parse(read(values, "advance_recovery"));
    const deductions = parse(read(values, "other_deductions"));
    if (gross !== undefined && retained !== undefined && advance !== undefined && deductions !== undefined &&
      retained + advance + deductions > gross) {
      add("deductions-exceed", "الحسميات والاسترداد تتجاوز قيمة أعمال الفترة؛ راجع البند والمبلغ", "advance_recovery");
    }
    if (read(values, "invoice_vat_amount") === "") {
      add("vat-document", "أدخل مبلغ ضريبة الفاتورة الفعلي بعد التحقق (حتى إذا كان 0)، ولا تفترض نسبة تلقائية", "invoice_vat_amount");
    }
    const invoiceVat = parse(read(values, "invoice_vat_amount"));
    if (invoiceVat !== undefined && invoiceVat > 0 && !read(values, "tax_invoice_ref")) {
      add("tax-invoice-ref", "إدخال مبلغ ضريبي يستلزم مرجعًا للفاتورة الموثقة", "tax_invoice_ref", "warning");
    }
    if (!read(values, "prior_certificate_ref")) {
      add("prior-certificate", "تحقق من مستخلص الفترة السابقة قبل اعتماد الكمية السابقة، إن وجد", "prior_certificate_ref", "warning");
    }
  }

  if (formId === "boq-quantity-survey") {
    required("project_name", "اسم المشروع");
    required("measurement_date", "تاريخ الحصر");
    required("boq_item_ref", "رقم بند جدول الكميات");
    required("measurement_unit", "وحدة القياس الموحدة");
    required("contract_quantity", "كمية العقد");
    positive("contract_quantity", "كمية العقد");
    const detail = rows("items");
    if (!detail.length) add("boq-lines", "أضف قطاع قياس واحدًا على الأقل", "items");
    const repeatedSectors = new Set<string>();
    detail.forEach((line, index) => {
      const sector = String(line[0] ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("ar");
      if (sector && repeatedSectors.has(sector)) {
        add("boq-duplicate-sector:" + index,
          "القطاع في السطر " + (index + 1) + " مكرر؛ تحقق من عدم تكرار القياس لنفس الموضع",
          "items", "warning");
      }
      if (sector) repeatedSectors.add(sector);
      if (!String(line[0] ?? "").trim()) add("boq-sector:" + index, "أدخل القطاع للسطر " + (index + 1), "items");
      for (const column of [1, 2]) {
        const quantity = parse(String(line[column] ?? ""));
        if (quantity === undefined || quantity < 0) {
          add("boq-quantity:" + index + ":" + column,
            "أدخل كمية سابقة وكمية فترة غير سالبة للسطر " + (index + 1), "items");
          break;
        }
      }
      if (!String(line[4] ?? "").trim()) {
        add("boq-evidence:" + index, "السطر " + (index + 1) + " بلا مرجع رفع مساحي", "items", "warning");
      }
    });
    const remaining = parse(purchaseTotal["quantity_remaining"] ?? "");
    if (remaining !== undefined && remaining < 0) {
      add("over-boq", "الحصر التراكمي يتجاوز كمية بند العقد؛ افحص أمر التغيير والقياس", "contract_quantity", "warning");
    }
    if (!read(values, "approved_quantity_ref")) {
      add("boq-uncertified", "كشف الكميات حساب توثيقي وليس كمية مستخلص معتمدة دون مستند قياس موقع", "approved_quantity_ref", "warning");
    }
  }

  if (formId === "project-cost-variance") {
    required("project_name", "المشروع");
    required("report_date", "تاريخ التقرير");
    required("cutoff_date", "تاريخ قطع التكلفة");
    required("budget_version", "نسخة الموازنة");
    // Dates are ISO YYYY-MM-DD from the standalone local date controls.
    const reportDate = read(values, "report_date");
    const cutoffDate = read(values, "cutoff_date");
    if (/^\d{4}-\d{2}-\d{2}$/.test(reportDate) &&
      /^\d{4}-\d{2}-\d{2}$/.test(cutoffDate) && cutoffDate > reportDate) {
      add("cost-cutoff-after-report", "تاريخ قطع التكاليف بعد تاريخ إعداد التقرير؛ راجع فترة التقرير ومصادر البيانات",
        "cutoff_date", "warning");
    }
    const detail = rows("items");
    if (!detail.length) add("cost-lines", "أدخل بند تكلفة واحدًا على الأقل", "items");
    const repeatedCostLines = new Set<string>();
    detail.forEach((line, index) => {
      const label = String(line[0] ?? "").trim().replace(/\s+/g, " ").toLocaleLowerCase("ar");
      if (label && repeatedCostLines.has(label)) {
        add("cost-duplicate:" + index,
          "اسم بند التكلفة في السطر " + (index + 1) +
          " مكرر؛ تحقق من أن التقرير لا يحتسب نفس مركز التكلفة مرتين", "items", "warning");
      }
      if (label) repeatedCostLines.add(label);
      if (!String(line[0] ?? "").trim()) add("cost-label:" + index, "بند التكلفة غير معروف في السطر " + (index + 1), "items");
      for (const column of [1, 2, 3, 4]) {
        const amount = parse(String(line[column] ?? ""));
        if (amount === undefined || amount < 0) {
          add("cost-amount:" + index + ":" + column,
            "املأ الموازنة والفعلي والالتزامات والمتبقي (0 عند عدم وجوده) للسطر " + (index + 1), "items");
          break;
        }
      }
    });
    const variance = parse(purchaseTotal["budget_variance"] ?? "");
    if (variance !== undefined && variance < 0) {
      add("forecast-over-budget", "التكلفة المتوقعة عند الإقفال تتجاوز الموازنة؛ راجع مصادر التكلفة وخطة المعالجة", "items", "warning");
    }
    if (!read(values, "actual_source") || !read(values, "commitment_source")) {
      add("cost-sources", "اكتب مصادر بيانات الفعلي والالتزامات للحد من تكرار احتساب التكلفة", "actual_source", "warning");
    }
    if (detail.length) {
      add("cost-overlap", "تحقق أن الالتزامات لم تُدرج ضمن المصروف الفعلي، وأن الأعمال المتبقية لا تشمل الالتزامات مجددًا", "items", "warning");
    }
  }

  return [...issues, ...reviewOperationalControlForm(formId, values)];
}

