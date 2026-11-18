import type { PayrollInput } from "./payroll-costs";

/** Explicit employee-specific GOSI inputs, not a rate inferred from nationality. */
export type PayrollInsurance = { mode: "percentage"; wage: string; employeeRate: string; employerRate: string };
const normalizedNumber = (value: unknown): string | undefined => {
  if (typeof value !== "string" || value.length > 60) return undefined;
  const normalized = value.trim().replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x6f0)).replace(/٫/g, ".").replace(/[٬,]/g, "");
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(normalized)) return undefined;
  return Number.isFinite(Number(normalized)) ? normalized : undefined;
};
const number = (value: unknown) => { const text = normalizedNumber(value); return text === undefined ? undefined : Number(text); };
const precision = (value: unknown, places: number) => (normalizedNumber(value)?.split(".")[1]?.replace(/0+$/, "").length ?? 0) <= places;
export function insuranceAmounts(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const config = value as Record<string, unknown>;
  const wage = number(config["wage"]), employeeRate = number(config["employeeRate"]), employerRate = number(config["employerRate"]);
  if (config["mode"] !== "percentage" || wage === undefined || wage > 1_000_000_000 ||
    employeeRate === undefined || employeeRate > 100 || employerRate === undefined || employerRate > 100) return undefined;
  if (!precision(config["wage"], 2) || !precision(config["employeeRate"], 4) || !precision(config["employerRate"], 4)) return undefined;
  // Integer halalas and rate units avoid binary rounding at an exact half-halala.
  const wageCents = BigInt(Math.round(wage * 100));
  const contribution = (rate: number) => Number((wageCents * BigInt(Math.round(rate * 10000)) + 500000n) / 1000000n) / 100;
  return { employee: contribution(employeeRate), employer: contribution(employerRate) };
}
export function validInsuranceEmployee(employee: PayrollInput) {
  if (employee.insurance === undefined) return true;
  const amounts = insuranceAmounts(employee.insurance);
  return !!amounts && number(employee.employeeInsurance) === amounts.employee && number(employee.employerInsurance) === amounts.employer;
}
export function withInsurance(employee: PayrollInput, insurance: PayrollInsurance | undefined): PayrollInput {
  const updated = { ...employee };
  if (!insurance) { delete updated.insurance; return updated; }
  const amounts = insuranceAmounts(insurance);
  return { ...updated, insurance: { ...insurance }, ...(amounts ? {
    employeeInsurance: amounts.employee.toFixed(2), employerInsurance: amounts.employer.toFixed(2),
  } : {}) };
}
