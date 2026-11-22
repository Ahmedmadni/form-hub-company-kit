import type { FormInputValues } from "@/lib/form-calculations";

const rows = (value: unknown): string[][] => Array.isArray(value)
  ? value.filter((row): row is string[] => Array.isArray(row) && row.some((cell) => String(cell ?? "").trim() !== ""))
  : [];
const number = (value: unknown): number | undefined => {
  const text = String(value ?? "").trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, ".").replace(/[٬,]/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(text)) return undefined;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : undefined;
};
const money = (value: number) => String(Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100);
const quantity = (value: number) => String(Math.round((value + Number.EPSILON) * 1000) / 1000);
const validNonnegative = (values: unknown[]): values is string[] => values.every((value) => (number(value) ?? -1) >= 0);
const sumMoney = (values: number[]) => money(values.reduce((sum, value) => sum + Number(money(value)), 0));

/** Contract quantities and unit prices are entered to three places; issued monetary deductions to two. */
export function controlScaled(value: unknown, places: 2 | 3): bigint | undefined {
  const localized = String(value ?? "").trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, ".");
  if (/[٬,]/.test(localized) && !/^\d{1,3}(?:[٬,]\d{3})+(?:\.\d+)?$/.test(localized)) return undefined;
  const raw = localized.replace(/[٬,]/g, "");
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return undefined;
  const [units = "", fraction = ""] = raw.split(".");
  if (fraction.length > places || units.length > 16) return undefined;
  return BigInt(units) * 10n ** BigInt(places) + BigInt(fraction.padEnd(places, "0") || "0");
}
const safeCents = (value: bigint) => value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= -BigInt(Number.MAX_SAFE_INTEGER);
const formattedCents = (cents: bigint) => {
  const negative = cents < 0n, absolute = negative ? -cents : cents;
  const fraction = String(absolute % 100n).padStart(2, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${absolute / 100n}${fraction ? "." + fraction : ""}`;
};
export function clientItemCents(row: readonly string[]): { period: bigint; cumulative: bigint } | undefined {
  if (![0, 1, 2].every((index) => String(row[index] ?? "").trim())) return undefined;
  const contract = controlScaled(row[3], 3), previous = controlScaled(row[4], 3), cumulative = controlScaled(row[5], 3), price = controlScaled(row[6], 3);
  if (contract === undefined || previous === undefined || cumulative === undefined || price === undefined || cumulative < previous) return undefined;
  const period = ((cumulative - previous) * price + 5000n) / 10000n;
  const cumulativeValue = (cumulative * price + 5000n) / 10000n;
  return safeCents(period) && safeCents(cumulativeValue) ? { period, cumulative: cumulativeValue } : undefined;
}
/** Supplier amounts round each source line to halalas before aggregating the document. */
export function supplierItemCents(row: readonly string[]): { quantityDifference: bigint; priceDifference: bigint; invoice: bigint; matched: bigint; held: bigint } | undefined {
  if (![0, 1].every((index) => String(row[index] ?? "").trim())) return undefined;
  const fields = [2, 3, 4, 5, 6].map((index) => controlScaled(row[index], 3));
  if (fields.some((value) => value === undefined)) return undefined;
  const [ordered, orderPrice, received, invoiced, invoicePrice] = fields as [bigint, bigint, bigint, bigint, bigint];
  const quantityDifference = invoiced - received, priceDifference = invoicePrice - orderPrice;
  const invoice = (invoiced * invoicePrice + 5000n) / 10000n;
  const matchedQuantity = [ordered, received, invoiced].reduce((a, b) => a < b ? a : b);
  const matchedPrice = orderPrice < invoicePrice ? orderPrice : invoicePrice;
  const matched = (matchedQuantity * matchedPrice + 5000n) / 10000n;
  const held = invoice - matched;
  return [quantityDifference, priceDifference, invoice, matched, held].every(safeCents)
    ? { quantityDifference, priceDifference, invoice, matched, held } : undefined;
}
const formattedThousandths = (value: bigint) => {
  const negative = value < 0n, absolute = negative ? -value : value;
  const fraction = String(absolute % 1000n).padStart(3, "0").replace(/0+$/, "");
  return `${negative ? "-" : ""}${absolute / 1000n}${fraction ? "." + fraction : ""}`;
};

const derivedFields: Record<string, string[]> = {
  "client-interim-certificate": ["period_gross", "cumulative_gross", "net_period_claim"],
  "change-order-evaluation": ["proposed_value_impact", "approved_value_impact", "proposed_duration_impact_days", "approved_duration_impact_days"],
  "supplier-three-way-match": ["invoice_subtotal", "matched_subtotal", "held_subtotal", "invoice_total_with_vat"],
  "stock-count-adjustment": ["surplus_value_total", "shortage_value_total", "net_count_value_difference"],
};

const dayNumber = (value: unknown): number | undefined => {
  const text = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
  const date = new Date(text + "T00:00:00.000Z");
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== text) return undefined;
  return date.getTime() / 86_400_000;
};
const dateImpact = (result: Record<string, string>, input: FormInputValues, output: string, target: string) => {
  const before = dayNumber(input["current_completion_date"]);
  const after = dayNumber(input[target]);
  if (before !== undefined && after !== undefined) result[output] = String(after - before);
};

/** Isolated arithmetic for the four newer documents; existing form rules never enter this module. */
export function deriveOperationalControlValues(formId: string, input: FormInputValues): Record<string, string> {
  const result: Record<string, string> = {};
  if (formId === "client-interim-certificate") {
    const items = rows(input["items"]);
    const lineValues = items.map(clientItemCents);
    if (items.length && lineValues.every((value) => value !== undefined)) {
      const period = lineValues.reduce((sum, value) => sum + value!.period, 0n);
      const cumulative = lineValues.reduce((sum, value) => sum + value!.cumulative, 0n);
      if (safeCents(period) && safeCents(cumulative)) {
        result["period_gross"] = formattedCents(period);
        result["cumulative_gross"] = formattedCents(cumulative);
        const deductions = [input["current_deductions"], input["advance_recovery"], input["retention_amount"], input["invoice_vat_amount"]].map((value) => controlScaled(value, 2));
        if (deductions.every((value) => value !== undefined && safeCents(value))) {
          const [current = 0n, advance = 0n, retention = 0n, vat = 0n] = deductions;
          const net = period - current! - advance! - retention! + vat!;
          if (safeCents(net)) result["net_period_claim"] = formattedCents(net);
        }
      }
    }
  }
  if (formId === "change-order-evaluation") {
    const proposed = rows(input["proposed_items"]);
    if (proposed.length && proposed.every((row) => String(row[0] ?? "").trim() && String(row[2] ?? "").trim() &&
      validNonnegative([row[3], row[4], row[5], row[6]]))) {
      result["proposed_value_impact"] = sumMoney(proposed.map((row) =>
        (number(row[5]) ?? 0) * (number(row[6]) ?? 0) - (number(row[3]) ?? 0) * (number(row[4]) ?? 0)));
    }
    const approved = rows(input["approved_items"]);
    if (approved.length && approved.every((row) => String(row[0] ?? "").trim() && String(row[1] ?? "").trim() &&
      validNonnegative([row[2], row[3], row[4], row[5]]))) {
      result["approved_value_impact"] = sumMoney(approved.map((row) =>
        (number(row[4]) ?? 0) * (number(row[5]) ?? 0) - (number(row[2]) ?? 0) * (number(row[3]) ?? 0)));
    }
    dateImpact(result, input, "proposed_duration_impact_days", "proposed_completion_date");
    dateImpact(result, input, "approved_duration_impact_days", "approved_completion_date");
  }
  if (formId === "supplier-three-way-match") {
    const items = rows(input["items"]);
    const lineValues = items.map(supplierItemCents);
    if (items.length && lineValues.every((value) => value !== undefined)) {
      const invoice = lineValues.reduce((sum, value) => sum + value!.invoice, 0n);
      const matched = lineValues.reduce((sum, value) => sum + value!.matched, 0n);
      const held = lineValues.reduce((sum, value) => sum + value!.held, 0n);
      if (safeCents(invoice) && safeCents(matched) && safeCents(held)) {
        result["invoice_subtotal"] = formattedCents(invoice);
        result["matched_subtotal"] = formattedCents(matched);
        result["held_subtotal"] = formattedCents(held);
        const vat = controlScaled(input["invoice_vat_amount"], 2);
        if (vat !== undefined && safeCents(vat) && safeCents(invoice + vat)) result["invoice_total_with_vat"] = formattedCents(invoice + vat);
      }
    }
  }
  if (formId === "stock-count-adjustment") {
    const items = rows(input["items"]);
    if (items.length && items.every((row) => String(row[0] ?? "").trim() && String(row[1] ?? "").trim() &&
      String(row[2] ?? "").trim() && (number(row[3]) ?? -1) >= 0 && (number(row[4]) ?? -1) >= 0 && (number(row[6]) ?? -1) >= 0)) {
      const surplusValues: number[] = [], shortageValues: number[] = [];
      for (const row of items) {
        const variance = (number(row[4]) ?? 0) - (number(row[3]) ?? 0), cost = number(row[6]) ?? 0;
        surplusValues.push(Number(money(Math.max(variance, 0) * cost)));
        shortageValues.push(Number(money(Math.max(-variance, 0) * cost)));
      }
      result["surplus_value_total"] = sumMoney(surplusValues);
      result["shortage_value_total"] = sumMoney(shortageValues);
      result["net_count_value_difference"] = money(Number(result["surplus_value_total"]) - Number(result["shortage_value_total"]));
    }
  }
  return result;
}

export function operationalControlDerivedFields(formId: string): string[] {
  return derivedFields[formId] ?? [];
}

export function operationalControlCalculatedColumns(columns: readonly string[]): number[] {
  if (columns[0] === "رقم بند BOQ" && columns.includes("قيمة الفترة (ر.س)")) return [7, 8];
  if (columns.includes("أثر القيمة المقترح (ر.س)")) return [7];
  if (columns.includes("أثر القيمة المعتمد (ر.س)")) return [6];
  if (columns.includes("قيمة الفروق المعلقة قبل الضريبة (ر.س)")) return [7, 8, 9, 10, 11];
  if (columns.includes("قيمة الفائض (ر.س)") && columns.includes("قيمة العجز (ر.س)")) return [5, 7, 8];
  return [];
}

/** Return undefined for all legacy tables so their established formulas remain untouched. */
export function completeOperationalControlRow(columns: readonly string[], row: readonly string[]): string[] | undefined {
  const derived = operationalControlCalculatedColumns(columns);
  if (!derived.length) return undefined;
  const next = [...row];
  for (const index of derived) next[index] = "";
  if (columns.includes("قيمة الفترة (ر.س)")) {
    const values = clientItemCents(row);
    if (values) { next[7] = formattedCents(values.period); next[8] = formattedCents(values.cumulative); }
  } else if (columns.includes("أثر القيمة المقترح (ر.س)")) {
    if (String(row[0] ?? "").trim() && String(row[2] ?? "").trim() && validNonnegative([row[3], row[4], row[5], row[6]])) {
      next[7] = money((number(row[5]) ?? 0) * (number(row[6]) ?? 0) - (number(row[3]) ?? 0) * (number(row[4]) ?? 0));
    }
  } else if (columns.includes("أثر القيمة المعتمد (ر.س)")) {
    if (String(row[0] ?? "").trim() && String(row[1] ?? "").trim() && validNonnegative([row[2], row[3], row[4], row[5]])) {
      next[6] = money((number(row[4]) ?? 0) * (number(row[5]) ?? 0) - (number(row[2]) ?? 0) * (number(row[3]) ?? 0));
    }
  } else if (columns.includes("قيمة الفروق المعلقة قبل الضريبة (ر.س)")) {
    const values = supplierItemCents(row);
    if (values) {
      next[7] = formattedThousandths(values.quantityDifference);
      next[8] = formattedThousandths(values.priceDifference);
      next[9] = formattedCents(values.invoice);
      next[10] = formattedCents(values.matched);
      next[11] = formattedCents(values.held);
    }
  } else if (columns.includes("قيمة الفائض (ر.س)")) {
    if (String(row[0] ?? "").trim() && String(row[1] ?? "").trim() && String(row[2] ?? "").trim() &&
      (number(row[3]) ?? -1) >= 0 && (number(row[4]) ?? -1) >= 0 && (number(row[6]) ?? -1) >= 0) {
      const variance = (number(row[4]) ?? 0) - (number(row[3]) ?? 0), cost = number(row[6]) ?? 0;
      next[5] = quantity(variance);
      next[7] = money(Math.max(variance, 0) * cost);
      next[8] = money(Math.max(-variance, 0) * cost);
    }
  }
  return next;
}
