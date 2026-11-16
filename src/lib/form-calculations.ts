import type { FormField } from "@/lib/forms";
import { completeOperationalControlRow, deriveOperationalControlValues, operationalControlCalculatedColumns, operationalControlDerivedFields } from "@/lib/operational-control-calculations";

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
const roundQuantity = (value: number) => String(Math.round((value + Number.EPSILON) * 1000) / 1000);
const nonemptyTableRows = (value: unknown): string[][] =>
  Array.isArray(value) ? value.filter((row): row is string[] =>
    Array.isArray(row) && row.some((cell) => String(cell ?? "").trim() !== "")) : [];
export type FormInputValues = Readonly<Record<string, unknown>>;

/** Arithmetic only: never determine legal entitlement, VAT tax treatment or final payment authorization. */
export function deriveFormValues(formId: string, input: FormInputValues): Record<string, string> {
  const result: Record<string, string> = deriveOperationalControlValues(formId, input);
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

  if (["purchase-order", "price-quotation", "purchase-request"].includes(formId)) {
    const lines = nonemptyTableRows(input["items"]);
    // Never show a certified-looking total from missing descriptions, negative
    // quantities or rates, or a mixture of complete and incomplete lines.
    // Sum the displayed two-decimal line amounts, rather than rounding a hidden
    // high-precision aggregate that could differ by halalas.
    if (lines.length && lines.every((row) => String(row[0] ?? "").trim() &&
      (n(row[2]) ?? 0) > 0 && (n(row[3]) ?? -1) >= 0)) {
      const subtotal = roundMoney(lines.reduce((sum, row) =>
        sum + Number(roundMoney((n(row[2]) ?? 0) * (n(row[3]) ?? 0))), 0));
      if (formId === "purchase-request") {
        result["estimated_total"] = subtotal;
      } else {
        result["subtotal"] = subtotal;
        const discountText = input["discount"];
        const discount = discountText === undefined || String(discountText).trim() === ""
          ? 0 : n(discountText);
        const vatRate = get("vat_rate");
        if (discount !== undefined && discount >= 0 && Number(subtotal) >= discount &&
          vatRate !== undefined && vatRate >= 0 && vatRate <= 100) {
          const base = Number(roundMoney(Number(subtotal) - discount));
          result["vat_amount"] = roundMoney(base * vatRate / 100);
          result["total"] = roundMoney(base + Number(result["vat_amount"]));
        }
      }
    }
  }

  if (formId === "budget-request") {
    const rows = input["budget_lines"];
    if (Array.isArray(rows)) {
      const nonempty = rows.filter((row): row is string[] =>
        Array.isArray(row) && row.some((cell) => String(cell ?? "").trim() !== ""));
      if (nonempty.length && nonempty.every((row) => String(row[0] ?? "").trim() && (n(row[3]) ?? -1) >= 0)) {
        result["budget_total"] = roundMoney(nonempty.reduce((sum, row) => sum + (n(row[3]) ?? 0), 0));
      }
    }
  }

  if (formId === "debit-credit-note") {
    const rows = input["note_lines"];
    if (Array.isArray(rows)) {
      const nonempty = rows.filter((row): row is string[] =>
        Array.isArray(row) && row.some((cell) => String(cell ?? "").trim() !== ""));
      // Value-only adjustments are allowed (for example an agreed price
      // correction). When quantity AND unit price exist, the amount must be
      // recalculated from them, never trusted from a stale pasted total.
      const amounts = nonempty.map((row) => {
        const hasQty = String(row[1] ?? "").trim() !== "";
        const hasPrice = String(row[2] ?? "").trim() !== "";
        if (!hasQty && !hasPrice) return n(row[3]);
        if (!hasQty || !hasPrice) return undefined;
        const qty = n(row[1]);
        const price = n(row[2]);
        return qty !== undefined && qty > 0 && price !== undefined && price >= 0
          ? Number(roundMoney(qty * price)) : undefined;
      });
      if (nonempty.length && nonempty.every((row) => String(row[0] ?? "").trim()) &&
        amounts.every((amount) => amount !== undefined && amount >= 0)) {
        result["note_net"] = roundMoney(amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0));
      }
    }
    // No VAT or final note amount is derived from a stale manual note_net
    // value when the detailed lines are incomplete or have been removed.
    const net = n(result["note_net"]);
    const vatRate = get("note_vat_rate");
    if (net !== undefined && net >= 0 && vatRate !== undefined && vatRate >= 0 && vatRate <= 100) {
      result["note_vat"] = roundMoney(net * vatRate / 100);
      result["note_total"] = roundMoney(net + Number(result["note_vat"]));
    }
  }


  // Jobsite data is only operational evidence, not a contractor's certified
  // payable quantity or a recognized accounting revenue entry.
  if (formId === "equipment-daily-log") {
    const start = get("hour_meter_start");
    const end = get("hour_meter_end");
    if (start !== undefined && end !== undefined && start >= 0 && end >= start) {
      const hours = end - start;
      result["engine_hours"] = roundQuantity(hours);
      const idle = get("idle_hours");
      if (idle !== undefined && idle >= 0 && idle <= hours) {
        result["productive_hours"] = roundQuantity(hours - idle);
      }
    }
    const scheduled = get("scheduled_hours");
    const downtime = get("downtime_hours");
    if (scheduled !== undefined && downtime !== undefined &&
      scheduled >= 0 && downtime >= 0 && downtime <= scheduled) {
      result["available_hours"] = roundQuantity(scheduled - downtime);
    }
    const litres = get("fuel_liters");
    const litrePrice = get("fuel_price_per_liter");
    if (litres !== undefined && litrePrice !== undefined && litres >= 0 && litrePrice >= 0) {
      result["fuel_cost"] = roundMoney(litres * litrePrice);
    }
    const engineHours = get("engine_hours");
    const hourlyRate = get("hourly_rate_ex_fuel");
    const fuelCost = get("fuel_cost");
    if (engineHours !== undefined && hourlyRate !== undefined && fuelCost !== undefined &&
      engineHours >= 0 && hourlyRate >= 0 && fuelCost >= 0) {
      result["operating_cost"] = roundMoney(engineHours * hourlyRate + fuelCost);
    }
    const output = get("output_quantity_m3");
    const productive = get("productive_hours");
    if (output !== undefined && output >= 0 && productive !== undefined && productive > 0) {
      result["productivity_m3_per_hour"] = roundQuantity(output / productive);
    }
    const operatingCost = get("operating_cost");
    if (output !== undefined && output > 0 && operatingCost !== undefined) {
      result["unit_cost"] = roundMoney(operatingCost / output);
    }
  }

  if (formId === "excavation-daily-measurement") {
    const rows = nonemptyTableRows(input["items"]);
    if (rows.length && rows.every((row) =>
      String(row[0] ?? "").trim() !== "" &&
      [1, 2, 3].every((index) => (n(row[index]) ?? 0) > 0))) {
      const volume = rows.reduce((sum, row) =>
        sum + (n(row[1]) ?? 0) * (n(row[2]) ?? 0) * (n(row[3]) ?? 0), 0);
      result["geometric_volume_m3"] = roundQuantity(volume);
      const unitRate = get("contract_unit_rate");
      if (unitRate !== undefined && unitRate >= 0) {
        result["estimated_work_value"] = roundMoney(volume * unitRate);
      }
    }
  }

  if (formId === "hauling-daily-log") {
    const rows = nonemptyTableRows(input["items"]);
    if (rows.length && rows.every((row) =>
      String(row[0] ?? "").trim() !== "" &&
      Number.isInteger(n(row[1])) && (n(row[1]) ?? 0) > 0 && (n(row[2]) ?? 0) > 0)) {
      const trips = rows.reduce((sum, row) => sum + (n(row[1]) ?? 0), 0);
      const estimatedVolume = rows.reduce((sum, row) => sum + (n(row[1]) ?? 0) * (n(row[2]) ?? 0), 0);
      result["total_trips"] = String(trips);
      result["estimated_haul_volume_m3"] = roundQuantity(estimatedVolume);
      const rate = get("haul_rate_per_m3");
      if (rate !== undefined && rate >= 0) {
        result["estimated_haul_cost"] = roundMoney(estimatedVolume * rate);
      }
    }
  }

  if (formId === "project-daily-progress") {
    const previous = get("completed_before");
    const today = get("actual_today");
    const contract = get("contract_quantity");
    const planned = get("planned_today");
    if (previous !== undefined && today !== undefined && previous >= 0 && today >= 0) {
      const completed = previous + today;
      result["cumulative_completed"] = roundQuantity(completed);
      if (contract !== undefined && contract > 0) {
        result["remaining_quantity"] = roundQuantity(contract - completed);
        result["completion_percent"] = roundMoney(100 * completed / contract);
      }
      const unitRate = get("unit_rate");
      if (unitRate !== undefined && unitRate >= 0) {
        result["estimated_completed_value"] = roundMoney(completed * unitRate);
      }
    }
    if (planned !== undefined && today !== undefined && planned >= 0 && today >= 0) {
      result["daily_variance_quantity"] = roundQuantity(today - planned);
    }
    const cost = get("daily_direct_cost");
    if (cost !== undefined && cost >= 0 && today !== undefined && today > 0) {
      result["daily_cost_per_unit"] = roundMoney(cost / today);
    }
  }


  // A subcontractor period statement values ONLY the incremental documented
  // quantities. It must not subtract prior certificates twice.
  if (formId === "subcontractor-certificate") {
    const rows = nonemptyTableRows(input["items"]);
    if (rows.length && rows.every((row) => String(row[0] ?? "").trim() &&
      String(row[1] ?? "").trim() &&
      (n(row[2]) ?? -1) >= 0 && (n(row[3]) ?? -1) >= 0 &&
      (n(row[4]) ?? -1) >= (n(row[3]) ?? 0) && (n(row[5]) ?? -1) >= 0)) {
      // Reconcile gross to the two-decimal line amounts on the printable
      // certificate. Prior certificates are represented by quantity only:
      // their monetary value must never be subtracted a second time.
      const gross = rows.reduce((sum, row) =>
        sum + Number(roundMoney(((n(row[4]) ?? 0) - (n(row[3]) ?? 0)) * (n(row[5]) ?? 0))), 0);
      result["period_gross"] = roundMoney(gross);
      const retention = get("retention_rate");
      if (retention !== undefined && retention >= 0 && retention <= 100) {
        const retained = Number(roundMoney(Number(result["period_gross"]) * retention / 100));
        result["retention_amount"] = roundMoney(retained);
        const advance = get("advance_recovery");
        const deductions = get("other_deductions");
        if (advance !== undefined && advance >= 0 && deductions !== undefined && deductions >= 0) {
          const net = Number(roundMoney(Number(result["period_gross"]) - retained - advance - deductions));
          if (net >= 0) {
            result["net_before_vat"] = roundMoney(net);
            // The VAT is a MANUAL verified tax-invoice amount, not a hard-coded tax rate.
            const invoiceVat = get("invoice_vat_amount");
            if (invoiceVat !== undefined && invoiceVat >= 0) {
              result["period_payable"] = roundMoney(net + invoiceVat);
            }
          }
        }
      }
    }
  }

  if (formId === "boq-quantity-survey") {
    const rows = nonemptyTableRows(input["items"]);
    if (rows.length && rows.every((row) => String(row[0] ?? "").trim() &&
      (n(row[1]) ?? -1) >= 0 && (n(row[2]) ?? -1) >= 0)) {
      // BOQ quantities are displayed to three decimals. Aggregate the same
      // precision used by each sector and its calculated cumulative quantity.
      const prior = rows.reduce((sum, row) => sum + Number(roundQuantity(n(row[1]) ?? 0)), 0);
      const period = rows.reduce((sum, row) => sum + Number(roundQuantity(n(row[2]) ?? 0)), 0);
      const total = Number(roundQuantity(prior + period));
      result["prior_quantity_total"] = roundQuantity(prior);
      result["period_quantity_total"] = roundQuantity(period);
      result["cumulative_quantity_total"] = roundQuantity(total);
      const contract = get("contract_quantity");
      if (contract !== undefined && contract >= 0) {
        result["quantity_remaining"] = roundQuantity(contract - total);
      }
    }
  }

  if (formId === "project-cost-variance") {
    const rows = nonemptyTableRows(input["items"]);
    if (rows.length && rows.every((row) => String(row[0] ?? "").trim() &&
      [1, 2, 3, 4].every((i) => (n(row[i]) ?? -1) >= 0))) {
      // Monetary input columns reconcile at halala precision. This keeps
      // component totals, per-line forecasts and grand totals consistent even
      // when copied sources carry excess decimal precision.
      const sums = [1, 2, 3, 4].map((col) =>
        rows.reduce((sum, row) => sum + Number(roundMoney(n(row[col]) ?? 0)), 0));
      const [budget = 0, actual = 0, commitments = 0, remaining = 0] = sums;
      const forecast = Number(roundMoney(actual + commitments + remaining));
      const variance = Number(roundMoney(budget - forecast));
      result["budget_total"] = roundMoney(budget);
      result["actual_total"] = roundMoney(actual);
      result["open_commitments_total"] = roundMoney(commitments);
      result["uncommitted_remaining_total"] = roundMoney(remaining);
      result["forecast_total"] = roundMoney(forecast);
      result["budget_variance"] = roundMoney(variance);
      if (budget > 0) result["budget_variance_pct"] = roundMoney(variance / budget * 100);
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
  if (operationalControlDerivedFields(formId).includes(name)) return true;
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
    "equipment-daily-log": ["engine_hours", "productive_hours", "available_hours", "fuel_cost", "operating_cost", "productivity_m3_per_hour", "unit_cost"],
    "excavation-daily-measurement": ["geometric_volume_m3", "estimated_work_value"],
    "hauling-daily-log": ["total_trips", "estimated_haul_volume_m3", "estimated_haul_cost"],
    "project-daily-progress": ["cumulative_completed", "remaining_quantity", "daily_variance_quantity", "completion_percent", "estimated_completed_value", "daily_cost_per_unit"],
    "subcontractor-certificate": ["period_gross", "retention_amount", "net_before_vat", "period_payable"],
    "boq-quantity-survey": ["prior_quantity_total", "period_quantity_total", "cumulative_quantity_total", "quantity_remaining"],
    "project-cost-variance": ["budget_total", "actual_total", "open_commitments_total", "uncommitted_remaining_total", "forecast_total", "budget_variance", "budget_variance_pct"],
  };
  return map[formId]?.includes(name) ?? false;
}
export function tableMoneyColumn(label: string): boolean {
  return /سعر|الإجمالي|قيمة|المبلغ|\(ر\.س\)|price|amount|total/i.test(label) && !/نسبة|%|rate/i.test(label);
}
/** Identify computed tabular quantity, haul volume or purchase line total. */
export function calculatedTableColumn(columns: readonly string[]): number {
  const contains = (re: RegExp) => columns.findIndex((column) => re.test(column));
  // Subcontractor incremental value = (cumulative - previously certified) × rate.
  const prior = contains(/الكمية السابقة الموثقة|prior certified quantity/i);
  const cumulative = contains(/الكمية التراكمية الموثقة|current cumulative certified/i);
  const unitRate = contains(/سعر الوحدة|unit price/i);
  const periodValue = contains(/قيمة أعمال الفترة|period works value/i);
  if ([prior, cumulative, unitRate, periodValue].every((v) => v >= 0)) return periodValue;

  // Project cost forecast and favourable variance: two computed columns.
  const forecast = contains(/التكلفة المتوقعة عند الإقفال|forecast at completion/i);
  const variance = contains(/انحراف الموازنة|budget variance/i);
  if (forecast >= 0 && variance >= 0) return forecast;

  // Survey cumulative quantity for one BOQ item and one measurement unit.
  const qtyPrior = contains(/الكمية السابقة المثبتة|الكمية السابقة الموثقة|previous measured quantity/i);
  const qtyPeriod = contains(/كمية الفترة المقاسة|period measured quantity/i);
  const qtyTotal = contains(/التراكمي المحسوب|calculated cumulative/i);
  if ([qtyPrior, qtyPeriod, qtyTotal].every((v) => v >= 0)) return qtyTotal;

  const length = contains(/الطول|length/i);
  const width = contains(/العرض|width/i);
  const depth = contains(/العمق|depth/i);
  const geometric = contains(/الحجم الهندسي|geometric volume/i);
  if ([length, width, depth, geometric].every((v) => v >= 0)) return geometric;

  const trip = contains(/عدد الرحلات|trips count/i);
  const truckLoad = contains(/حمولة الرحلة|load per trip/i);
  const estimated = contains(/الكمية التقديرية|estimated hauled volume/i);
  if ([trip, truckLoad, estimated].every((v) => v >= 0)) return estimated;

  const quantity = contains(/الكمية|quantity|qty/i);
  const price = contains(/سعر الوحدة|السعر التقديري|unit price|estimated price/i);
  const total = contains(/الإجمالي|^القيمة$|^amount$|^total$/i);
  return quantity >= 0 && price >= 0 ? total : -1;
}

/** Extra derived cells are read-only in the editor, not just in the PDF. */
export function calculatedTableColumns(columns: readonly string[]): number[] {
  const operational = operationalControlCalculatedColumns(columns);
  if (operational.length) return operational;
  const primary = calculatedTableColumn(columns);
  if (primary < 0) return [];
  const variance = columns.findIndex((column) => /انحراف الموازنة|budget variance/i.test(column));
  return variance >= 0 ? [primary, variance] : [primary];
}

export function completeItemRow(columns: readonly string[], row: readonly string[]): string[] {
  const operational = completeOperationalControlRow(columns, row);
  if (operational) return operational;
  const qtyIndex = columns.findIndex((c) => /الكمية|quantity|qty/i.test(c));
  const unitIndex = columns.findIndex((c) => /سعر الوحدة|السعر التقديري|unit price|estimated price/i.test(c));
  const totalIndex = calculatedTableColumn(columns);
  const next = [...row];
  const priorCertified = columns.findIndex((c) => /الكمية السابقة الموثقة|prior certified quantity/i.test(c));
  const cumulativeCertified = columns.findIndex((c) => /الكمية التراكمية الموثقة|current cumulative certified/i.test(c));
  const periodValueIndex = columns.findIndex((c) => /قيمة أعمال الفترة|period works value/i.test(c));
  const surveyPrior = columns.findIndex((c) => /الكمية السابقة المثبتة|الكمية السابقة الموثقة|previous measured quantity/i.test(c));
  const surveyPeriod = columns.findIndex((c) => /كمية الفترة المقاسة|period measured quantity/i.test(c));
  const surveyTotal = columns.findIndex((c) => /التراكمي المحسوب|calculated cumulative/i.test(c));
  const forecastIndex = columns.findIndex((c) => /التكلفة المتوقعة عند الإقفال|forecast at completion/i.test(c));
  const varianceIndex = columns.findIndex((c) => /انحراف الموازنة|budget variance/i.test(c));
  if (periodValueIndex >= 0 && [priorCertified, cumulativeCertified, unitIndex].every((v) => v >= 0)) {
    const prior = n(row[priorCertified]);
    const current = n(row[cumulativeCertified]);
    const price = n(row[unitIndex]);
    next[periodValueIndex] = prior !== undefined && current !== undefined && current >= prior && price !== undefined && price >= 0
      ? roundMoney((current - prior) * price) : "";
  } else if (forecastIndex >= 0 && varianceIndex >= 0) {
    const components = [1, 2, 3, 4].map((i) => n(row[i]));
    if (components.every((v) => v !== undefined && v >= 0)) {
      const [budget, actual, commitments, remaining] = components as number[];
      const [budgetMoney, actualMoney, commitmentMoney, remainingMoney] =
        components.map((value) => Number(roundMoney(value ?? 0)));
      const forecast = Number(roundMoney(actualMoney! + commitmentMoney! + remainingMoney!));
      next[forecastIndex] = roundMoney(forecast);
      next[varianceIndex] = roundMoney(budgetMoney! - forecast);
    } else {
      next[forecastIndex] = "";
      next[varianceIndex] = "";
    }
  } else if (surveyTotal >= 0 && surveyPrior >= 0 && surveyPeriod >= 0) {
    const previous = n(row[surveyPrior]);
    const current = n(row[surveyPeriod]);
    next[surveyTotal] = previous !== undefined && previous >= 0 && current !== undefined && current >= 0
      ? roundQuantity(Number(roundQuantity(previous)) + Number(roundQuantity(current))) : "";
  }
  const lengthIndex = columns.findIndex((c) => /الطول|length/i.test(c));
  const widthIndex = columns.findIndex((c) => /العرض|width/i.test(c));
  const depthIndex = columns.findIndex((c) => /العمق|depth/i.test(c));
  const tripIndex = columns.findIndex((c) => /عدد الرحلات|trips count/i.test(c));
  const loadIndex = columns.findIndex((c) => /حمولة الرحلة|load per trip/i.test(c));
  if (periodValueIndex >= 0 || forecastIndex >= 0 || surveyTotal >= 0) {
    // Already handled by the domain-specific formula above.
  } else if (totalIndex >= 0 && [lengthIndex, widthIndex, depthIndex].every((i) => i >= 0)) {
    const dimensions = [lengthIndex, widthIndex, depthIndex].map((i) => n(row[i]));
    next[totalIndex] = dimensions.every((value) => value !== undefined && value > 0)
      ? roundQuantity((dimensions[0] ?? 0) * (dimensions[1] ?? 0) * (dimensions[2] ?? 0)) : "";
  } else if (totalIndex >= 0 && tripIndex >= 0 && loadIndex >= 0) {
    const trips = n(row[tripIndex]);
    const capacity = n(row[loadIndex]);
    next[totalIndex] = trips !== undefined && Number.isInteger(trips) && trips > 0 && capacity !== undefined && capacity > 0
      ? roundQuantity(trips * capacity) : "";
  } else if (qtyIndex >= 0 && unitIndex >= 0 && totalIndex >= 0) {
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
