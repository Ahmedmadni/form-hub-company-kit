import type { FormField } from "@/lib/forms";

/** Saudi Riyal Sign (Unicode U+20C1) — never the old U+FDFC Iranian Rial ligature. */
export const SAR_SYMBOL = "\u20C1";
const monetaryNames = new Set([
  "amount", "salary", "outstanding", "installment_amount", "estimated_total", "travel_cost",
  "housing_cost", "allowance", "total", "subtotal", "discount", "vat_amount", "original_cost",
  "accumulated_depreciation", "impairment", "book_value", "appraised_value", "offer_value",
  "sale_price", "net_sale_proceeds", "gain_loss", "estimated_market_value", "estimated_salvage",
  "total_estimate", "capitalized_cost", "purchase_price", "payment_amount", "balance_due",
  "basic_salary", "housing_allowance", "transport_allowance", "other_allowances", "total_wage",
  "budgeted_salary", "recruitment_budget", "approved_price", "collected", "approved_amount",
  "refund", "reimbursement", "limit", "requested", "previous_balance", "loans", "custody_due",
  "lawful_deductions", "net_settlement", "unpaid_wages", "leave_due", "eosb", "other_entitlements",
  "estimated_damage", "parts", "labor", "total_estimate", "purchase_price", "transport",
  "installation", "other_direct", "capitalized_cost", "net_proceeds", "expected_gain_loss",
  "sale_price", "vat", "completion_percent",
]);
export function isMoneyField(field: FormField): boolean {
  if (field.type !== "number") return false;
  if (field.monetary !== undefined) return field.monetary;
  if (["vat_rate", "useful_life", "employee_id", "days", "installments", "hours", "quantity", "count", "headcount", "total_experience", "relevant_experience", "graduation_year", "odometer", "meter", "cargo_weight", "distance", "fuel", "requested_quantity", "reference_consumption", "completion_percent"].includes(field.name)) return false;
  if (/عدد|كمية|الكمية|ساعة|ساعات|أيام|مدة|نسبة|%|كيلومتر|المسافة|الوزن|الوحدات|years|days|hours|quantity|count|percentage|headcount/i.test(field.label)) return false;
  return /\(ر\.س\)|\(SAR\)|أجر |أجرة|راتب|مبلغ|تكلفة|قيمة (?!مئوية)|حصيلة|تعويضات|حسميات/.test(field.label) || monetaryNames.has(field.name);
}

/** Normalize Arabic and Persian digits without treating ordinary text as numbers. */
export function normalizeNumericText(value: string): string {
  return value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, ".")
    .replace(/٬/g, "");
}

const n = (value: unknown): number | undefined => {
  const text = typeof value === "string" || typeof value === "number"
    ? normalizeNumericText(String(value).trim()).replace(/,/g, "") : "";
  if (!text || !/^-?\d+(\.\d+)?$/.test(text)) return undefined;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : undefined;
};
const roundMoney = (value: number) => String(Math.round((value + Number.EPSILON) * 100) / 100);
export type FormInputValues = Readonly<Record<string, unknown>>;

/** Arithmetic only: never determine legal entitlement, VAT tax treatment or final payment authorization. */
export function deriveFormValues(formId: string, input: FormInputValues): Record<string, string> {
  const result: Record<string, string> = {};
  const get = (key: string) => n(result[key] ?? input[key]);
  const calculate = (key: string, dependencies: string[], op: (...values: number[]) => number) => {
    const values = dependencies.map(get);
    if (values.every((v) => v !== undefined)) {
      const value = op(...values as number[]);
      if (Number.isFinite(value)) result[key] = roundMoney(value);
    }
  };

  if (formId === "expense-settlement") {
    calculate("difference", ["advanced_amount", "approved_amount"], (advanced, approved) => advanced - approved);
    calculate("refund", ["advanced_amount", "approved_amount"], (advanced, approved) => Math.max(advanced - approved, 0));
    calculate("reimbursement", ["advanced_amount", "approved_amount"], (advanced, approved) => Math.max(approved - advanced, 0));
  }
  if (formId === "business-trip") calculate("total", ["travel_cost", "housing_cost", "allowance"], (a, b, c) => a + b + c);
  if (formId === "training-request") calculate("training_total", ["course_fee", "travel_cost"], (a, b) => a + b);
  if (formId === "cash-advance") calculate("installment_amount", ["amount", "installments"], (amount, installments) => installments > 0 ? amount / installments : NaN);

  if (["asset-financial-assessment", "asset-sale-close"].includes(formId)) {
    calculate("book_value", ["original_cost", "accumulated_depreciation", "impairment"], (a, b, c) => a - b - c);
  }
  if (formId === "asset-financial-assessment") {
    const estimate = get("estimated_market_value") ?? get("estimated_value");
    const book = get("book_value");
    if (estimate !== undefined && book !== undefined) result["expected_gain_loss"] = roundMoney(estimate - book);
  }
  if (formId === "asset-sale-close") {
    const proceeds = get("net_sale_proceeds") ?? get("net_proceeds");
    const book = get("book_value");
    if (proceeds !== undefined && book !== undefined) result["gain_loss"] = roundMoney(proceeds - book);
  }
  if (formId === "asset-maintenance") calculate("total", ["parts", "labor"], (a, b) => a + b);
  if (formId === "asset-acquisition") calculate("capitalized_cost", ["purchase_price", "transport", "installation", "other_direct"], (a, b, c, d) => a + b + c + d);

  if (["purchase-order", "price-quotation"].includes(formId)) {
    const rows = input["items"];
    if (Array.isArray(rows)) {
      const valid = rows.filter((row): row is string[] => Array.isArray(row) && row.some((v) => String(v).trim() !== ""));
      if (valid.length && valid.every((row) => n(row[2]) !== undefined && n(row[3]) !== undefined)) {
        result["subtotal"] = roundMoney(valid.reduce((sum, row) => sum + (n(row[2]) ?? 0) * (n(row[3]) ?? 0), 0));
      }
    }
    const subtotal = get("subtotal");
    const discount = get("discount") ?? 0;
    const vatRate = get("vat_rate");
    if (subtotal !== undefined && vatRate !== undefined && subtotal >= discount) {
      result["vat_amount"] = roundMoney((subtotal - discount) * vatRate / 100);
      result["total"] = roundMoney(subtotal - discount + Number(result["vat_amount"]));
    }
  }

  if (formId === "purchase-request") {
    const rows = input["items"];
    if (Array.isArray(rows)) {
      const valid = rows.filter((row): row is string[] => Array.isArray(row) && row.some((v) => String(v).trim() !== ""));
      if (valid.length && valid.every((row) => n(row[2]) !== undefined && n(row[3]) !== undefined)) {
        result["estimated_total"] = roundMoney(valid.reduce((sum, row) => sum + (n(row[2]) ?? 0) * (n(row[3]) ?? 0), 0));
      }
    }
  }

  if (formId === "budget-request") {
    const rows = input["budget_lines"];
    if (Array.isArray(rows)) {
      const nonempty = rows.filter((row): row is string[] =>
        Array.isArray(row) && row.some((cell) => String(cell ?? "").trim() !== ""));
      if (nonempty.length && nonempty.every((row) => String(row[0] ?? "").trim() && n(row[3]) !== undefined)) {
        result["budget_total"] = roundMoney(nonempty.reduce((sum, row) => sum + (n(row[3]) ?? 0), 0));
      }
    }
  }

  if (formId === "debit-credit-note") {
    const rows = input["note_lines"];
    if (Array.isArray(rows)) {
      const nonempty = rows.filter((row): row is string[] =>
        Array.isArray(row) && row.some((cell) => String(cell ?? "").trim() !== ""));
      if (nonempty.length && nonempty.every((row) => String(row[0] ?? "").trim() && n(row[3]) !== undefined)) {
        result["note_net"] = roundMoney(nonempty.reduce((sum, row) => sum + (n(row[3]) ?? 0), 0));
      }
    }
    const net = get("note_net");
    const vatRate = get("note_vat_rate");
    if (net !== undefined && vatRate !== undefined) {
      result["note_vat"] = roundMoney(net * vatRate / 100);
      result["note_total"] = roundMoney(net + net * vatRate / 100);
    }
  }

  if (formId === "job-offer") calculate("total_wage", ["basic_salary", "housing_allowance", "transport_allowance", "other_allowances"], (a, b, c, d) => a + b + c + d);
  if (formId === "final-settlement") {
    calculate("total_wage", ["basic_salary", "housing_allowance", "transport_allowance", "other_allowances"], (a, b, c, d) => a + b + c + d);
    calculate("total_entitlements", ["unpaid_wages", "leave_due", "eosb", "other_entitlements"], (a, b, c, d) => a + b + c + d);
    calculate("total_deductions", ["loans", "custody_due", "lawful_deductions", "other_deductions"], (a, b, c, d) => a + b + c + d);
    calculate("net_settlement", ["total_entitlements", "total_deductions"], (a, b) => a - b);
  }

  return result;
}

export function isDerivedField(formId: string, name: string): boolean {
  const map: Record<string, string[]> = {
    "business-trip": ["total"],
    "cash-advance": ["installment_amount"],
    "expense-settlement": ["difference", "refund", "reimbursement"],
    "asset-financial-assessment": ["book_value", "expected_gain_loss"],
    "asset-sale-close": ["book_value", "gain_loss"],
    "asset-acquisition": ["capitalized_cost"],
    "asset-maintenance": ["total"],
    "purchase-request": ["estimated_total"],
    "purchase-order": ["subtotal", "vat_amount", "total"],
    "price-quotation": ["subtotal", "vat_amount", "total"],
    "job-offer": ["total_wage"],
    "training-request": ["training_total"],
    "budget-request": ["budget_total"],
    "debit-credit-note": ["note_net", "note_vat", "note_total"],
    "final-settlement": ["total_wage", "total_entitlements", "total_deductions", "net_settlement"],
  };
  return map[formId]?.includes(name) ?? false;
}
export function tableMoneyColumn(label: string): boolean {
  return /سعر|الإجمالي|قيمة|المبلغ|price|amount|total/i.test(label) && !/نسبة|%|rate/i.test(label);
}
/** A total is calculated only after both quantity and price are entered. */
export function calculatedTableColumn(columns: readonly string[]): number {
  const qtyIndex = columns.findIndex((c) => /الكمية|quantity|qty/i.test(c));
  const unitIndex = columns.findIndex((c) => /سعر الوحدة|السعر التقديري|unit price|estimated price/i.test(c));
  const totalIndex = columns.findIndex((c) => /الإجمالي|^القيمة$|^amount$|^total$/i.test(c));
  return qtyIndex >= 0 && unitIndex >= 0 ? totalIndex : -1;
}

export function completeItemRow(columns: readonly string[], row: readonly string[]): string[] {
  const qtyIndex = columns.findIndex((c) => /الكمية|quantity|qty/i.test(c));
  const unitIndex = columns.findIndex((c) => /سعر الوحدة|السعر التقديري|unit price|estimated price/i.test(c));
  const totalIndex = calculatedTableColumn(columns);
  const next = [...row];
  if (qtyIndex >= 0 && unitIndex >= 0 && totalIndex >= 0) {
    const qty = n(row[qtyIndex]);
    const unit = n(row[unitIndex]);
    next[totalIndex] = qty !== undefined && unit !== undefined ? roundMoney(qty * unit) : "";
  }
  const balanceIndex = columns.findIndex((c) => /الرصيد بعد الطلب|Balance after/i.test(c));
  if (balanceIndex >= 0) {
    const currentIdx = columns.findIndex((c) => /المعتمد الحالي|Current approved/i.test(c));
    const spentIdx = columns.findIndex((c) => /المصروف حتى تاريخه|Spent to date/i.test(c));
    const requestedIdx = columns.findIndex((c) => /المطلوب|Requested/i.test(c));
    const current = n(row[currentIdx]);
    const spent = n(row[spentIdx]);
    const requested = n(row[requestedIdx]);
    next[balanceIndex] = current !== undefined && spent !== undefined && requested !== undefined
      ? roundMoney(current - spent - requested)
      : "";
  }
  return next;
}
