import { deriveFormValues, normalizeNumericText, type FormInputValues } from "@/lib/form-calculations";

export interface ReviewIssue {
  code: string;
  message: string;
  field?: string;
  severity: "error" | "warning";
}

const read = (values: FormInputValues, name: string): string => String(values[name] ?? "").trim();
const parse = (value: string): number | undefined => {
  const normalized = normalizeNumericText(value).replace(/,/g, "");
  if (!/^-?\\d+(\\.\\d+)?$/.test(normalized)) return undefined;
  const result = Number(normalized);
  return Number.isFinite(result) ? result : undefined;
};

export function isValidSaudiIban(value: string): boolean {
  const iban = value.toUpperCase().replace(/\\s+/g, "");
  if (!/^SA\\d{2}[A-Z0-9]{20}$/.test(iban)) return false;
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
    issues.push({ code, message, field, severity });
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
    if (rate !== undefined && (rate < 0 || rate > 100)) {
      add("vat-range", "نسبة الضريبة خارج النطاق من 0% إلى 100%", "vat_rate");
    }
    positive("discount", "الخصم", true);
    const discount = parse(read(values, "discount")) ?? 0;
    const subtotal = parse(purchaseTotal["subtotal"] ?? "");
    if (subtotal !== undefined && discount > subtotal) add("discount-over", "الخصم يتجاوز إجمالي البنود قبل الضريبة", "discount");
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
      if (approved !== undefined && spent !== undefined && requested !== undefined && approved - spent - requested < 0) {
        add("budget-negative:" + index, "الرصيد المتبقي للبند " + (index + 1) + " سيكون سالبًا؛ تحقق من طلب الزيادة أو المناقلة", "budget_lines", "warning");
      }
    });
  }
  if (formId === "debit-credit-note") {
    required("note_type", "نوع الإشعار");
    required("original_invoice", "رقم الفاتورة الأصلية");
    if (!rows("note_lines").length) add("note-lines", "أضف بندًا للإشعار", "note_lines");
    if (read(values, "note_vat_rate") === "") add("note-vat", "أدخل المعالجة الضريبية الصحيحة للإشعار", "note_vat_rate");
  }
  return issues;
}
