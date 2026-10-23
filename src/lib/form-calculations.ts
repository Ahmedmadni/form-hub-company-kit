import type { FormField } from "@/lib/forms";

/** Saudi Riyal Sign (Unicode U+20C1) — never the old U+FDFC Iranian Rial ligature. */
export const SAR_SYMBOL = "\u20C1";
const monetaryNames = new Set([
  "amount", "salary", "outstanding", "installment_amount", "estimated_total", "travel_cost",
  "housing_cost", "allowance", "total", "subtotal", "discount", "vat_amount", "original_cost",
  "accumulated_depreciation", "impairment", "book_value", "appraised_value", "offer_value",
  "sale_price", "net_sale_proceeds", "gain_loss", "estimated_market_value", "estimated_salvage",
  "total_estimate", "capitalized_cost", "purchase_price", "payment_amount", "balance_due",
]);
export function isMoneyField(field: FormField): boolean {
  if (field.type !== "number") return false;
  if (field.monetary !== undefined) return field.monetary;
  if (["vat_rate", "useful_life", "employee_id", "days", "installments", "hours", "quantity", "count"].includes(field.name)) return false;
  if (/عدد|كمية|الكمية|ساعة|ساعات|أيام|مدة|نسبة|%|كيلومتر|المسافة|الوزن|الوحدات|years|days|hours|quantity|count|percentage/i.test(field.label)) return false;
  return /\(ر\.س\)|\(SAR\)|أجر |أجرة|راتب|مبلغ|تكلفة|قيمة (?!مئوية)|حصيلة|تعويضات|حسميات/.test(field.label) || monetaryNames.has(field.name);
}

const n = (value: unknown): number | undefined => {
  const text = typeof value === "string" || typeof value === "number" ? String(value).trim().replace(/,/g,"") : "";
  if (!text || !/^-?\d+(\.\d+)?$/.test(text)) return undefined;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : undefined;
};
const roundMoney = (value: number) => String(Math.round((value + Number.EPSILON) * 100) / 100);
export type FormInputValues = Readonly<Record<string,unknown>>;

/** Arithmetic only: never determine legal entitlement, VAT tax treatment or final payment authorization. */
export function deriveFormValues(formId: string, input: FormInputValues): Record<string,string> {
  const result: Record<string,string> = {};
  const get = (key: string) => n(result[key] ?? input[key]);
  const calculate = (key: string, dependencies: string[], op: (...values: number[]) => number) => {
    const values = dependencies.map(get);
    if (values.every((v) => v !== undefined)) {
      const value = op(...values as number[]);
      if (Number.isFinite(value)) result[key] = roundMoney(value);
    }
  };
  if (formId === "expense-settlement") calculate("detail_22", ["detail_1","detail_2"], (spent,approved) => spent-approved);
  if (formId === "business-trip") calculate("total", ["travel_cost","housing_cost","allowance"], (a,b,c) => a+b+c);
  if (formId === "cash-advance") calculate("installment_amount", ["amount","installments"], (amount, installments) => installments > 0 ? amount/installments : NaN);
  if (["asset-financial-assessment","asset-sale-close","asset-sale"].includes(formId)) {
    calculate("book_value", ["original_cost","accumulated_depreciation","impairment"], (a,b,c) => a-b-c);
  }
  if (formId === "asset-sale-close") calculate("gain_loss", ["net_sale_proceeds","book_value"], (a,b) => a-b);
  if (formId === "purchase-order" || formId === "price-quotation") {
    const rows = input.items;
    if (Array.isArray(rows)) {
      const valid = rows.filter((row): row is string[] => Array.isArray(row) && row.some((v) => String(v).trim() !== ""));
      if (valid.length && valid.every((row) => n(row[2]) !== undefined && n(row[3]) !== undefined)) {
        result.subtotal = roundMoney(valid.reduce((sum,row) => sum + n(row[2])! * n(row[3])!, 0));
      }
    }
    const subtotal = get("subtotal");
    const discount = get("discount") ?? 0;
    const vat = get("vat_rate");
    if (subtotal !== undefined && vat !== undefined && subtotal >= discount) {
      result.vat_amount = roundMoney((subtotal-discount)*vat/100);
      result.total=roundMoney(subtotal-discount+Number(result.vat_amount));
    }
  }
  if (formId === "job-offer") calculate("hr_3_8", ["hr_3_5","hr_3_6","hr_3_7"], (a,b,c) => a+b+c);
  if (formId === "final-settlement") calculate("hr_11_8", ["hr_11_3","hr_11_4","hr_11_5","hr_11_6","hr_11_7"], (a,b,c,d,e) => a+b+c+d-e);
  return result;
}

export function isDerivedField(formId: string, name: string): boolean {
  const map: Record<string,string[]> = {
    "business-trip":["total"], "cash-advance":["installment_amount"], "expense-settlement":["detail_22"],
    "asset-financial-assessment":["book_value"], "asset-sale":["book_value"],
    "asset-sale-close":["book_value","gain_loss"],
    "purchase-order":["subtotal","vat_amount","total"],
    "price-quotation":["subtotal","vat_amount","total"],
    "job-offer":["hr_3_8"], "final-settlement":["hr_11_8"],
  };
  return map[formId]?.includes(name) ?? false;
}
export function tableMoneyColumn(label: string): boolean {
  return /سعر|الإجمالي|قيمة|المبلغ|price|amount|total/i.test(label) && !/نسبة|%|rate/i.test(label);
}
/** Recalculate row total only when quantity and unit price are present. */
export function completeItemRow(columns: readonly string[], row: readonly string[]): string[] {
  const qtyIndex = columns.findIndex((c) => /الكمية|quantity|qty/i.test(c));
  const unitIndex = columns.findIndex((c) => /سعر الوحدة|unit price/i.test(c));
  const totalIndex = columns.findIndex((c) => /الإجمالي|total/i.test(c));
  const next = [...row];
  if (qtyIndex >= 0 && unitIndex >= 0 && totalIndex >= 0) {
    const qty = n(row[qtyIndex]);
    const unit = n(row[unitIndex]);
    next[totalIndex] = qty !== undefined && unit !== undefined ? roundMoney(qty*unit) : "";
  }
  return next;
}
