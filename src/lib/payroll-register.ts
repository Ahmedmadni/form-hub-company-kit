import { selectedCostPolicy, validateCostPolicies, policyMonthValid, type PayrollCostPolicy } from "./payroll-policy";
import { validInsuranceEmployee } from "./payroll-insurance";
import { employeeEligible, employeeForMonth, partialEmployment, validatePayrollEmployment, type EmploymentDates, type EmployeeRevision, type RosterSource, type RosterReview } from "./payroll-employment";
import { validateAdvanceRegister, type EmployeeAdvance, type AdvancePayment, type AdvanceDeduction } from "./payroll-advances";
import type { PayrollInput, ResidencyExpense, CostAllocation } from "./payroll-costs";
export type PayrollMonth = { costPolicy?:PayrollCostPolicy; policyChangeReason?:string; policyOverrideReason?:string; rosterSources?: RosterSource[]; rosterReview?: RosterReview[]; advanceDeductions?: AdvanceDeduction[]; residencyPolicy?: "nationality-monthly"; month: string; daysInPeriod: string; employees: PayrollInput[]; residencyExpenses: ResidencyExpense[]; allocations: CostAllocation[] };
export type RegisteredEmployee = { employee: PayrollInput; active: boolean; employment?: EmploymentDates; revisions?: EmployeeRevision[] };
export type PayrollRegister = { costPolicies?:PayrollCostPolicy[]; advances?: EmployeeAdvance[]; advancePayments?: AdvancePayment[]; departments?: string[]; version: 2; roster: RegisteredEmployee[]; months: Record<string, PayrollMonth>; lastMonth: string };
export const registerKey = "form-hub-payroll-register-v2";
const transient = ["absenceDays", "advances", "penalties", "otherDeduction", "overtime"] as const;
export function prepareMonth(month: string, roster: RegisteredEmployee[], previous: PayrollMonth, policies:PayrollCostPolicy[] = []): PayrollMonth {
  const policy=selectedCostPolicy(policies,month);
  const eligible = roster.filter(item => employeeEligible(item, month));
  const sources: RosterSource[] = [];
  const reviews: RosterReview[] = [];
  const assignmentChanged = new Set<string>();
  const employees = eligible.map(item => {
    const selected = employeeForMonth(item, month), row = selected.employee;
    const source = { employeeId: row.id.trim(), effectiveMonth: selected.effectiveMonth, startDate: item.employment?.startDate ?? "", endDate: item.employment?.endDate ?? "" };
    sources.push(source);
    const old = previous.employees.find(employee => employee.id.trim() === row.id.trim());
    const changed = !!old && (old.department.trim() !== row.department.trim() || old.project.trim() !== row.project.trim());
    if (changed) assignmentChanged.add(row.id.trim());
    if (partialEmployment(source, month) || changed) reviews.push({ ...source, assignmentChanged: changed, acknowledged: false });
    for (const key of transient) row[key] = "0";
    return row;
  });
  const ids = new Set(employees.map(row => row.id.trim()));
  return { month, residencyPolicy: "nationality-monthly", daysInPeriod: policy?.daysInPeriod ?? previous.daysInPeriod, ...(policy ? {costPolicy:{...policy}} : {}), employees, ...(sources.length ? { rosterSources: sources } : {}), ...(reviews.length ? { rosterReview: reviews } : {}),
    residencyExpenses: previous.residencyExpenses.filter(row => ids.has(row.employeeId.trim())).map(row => ({ ...row })),
    allocations: previous.allocations.filter(row => ids.has(row.employeeId.trim()) && !assignmentChanged.has(row.employeeId.trim())).map(row => ({ ...row })) };
}
export function mergeRoster(roster: RegisteredEmployee[], employees: PayrollInput[]): RegisteredEmployee[] {
  const ids = employees.map(row => row.id.trim());
  if (ids.some(id => !id) || new Set(ids).size !== ids.length || employees.some(row => !row.name.trim()))
    throw new Error("الرقم الوظيفي والاسم مطلوبان دون تكرار قبل حفظ قائمة الموظفين");
  const map = new Map(roster.map(item => [item.employee.id.trim(), item]));
  for (const employee of employees) {
    const id = employee.id.trim();
    if (!map.has(id)) map.set(id, { active: true, employee: { ...employee, id } });
  }
  return [...map.values()];
}
const employeeKeys = ["id", "name", "jobTitle", "department", "project", "basic", "housing", "transport",
  "otherAllowance", "overtime", "employeeInsurance", "absenceDays", "advances", "penalties", "otherDeduction",
  "eosAccrual", "leaveAccrual", "medical", "employerInsurance", "airfare"];
function fields(value: unknown, keys: string[]): boolean {
  return !!value && typeof value === "object" && !Array.isArray(value) &&
    keys.every(key => typeof (value as Record<string, unknown>)[key] === "string" && String((value as Record<string, unknown>)[key]).length < 500);
}

export function isPayrollEmployee(value: unknown): value is PayrollInput {
  if (!fields(value, employeeKeys)) return false;
  const nationality = (value as Record<string, unknown>)["nationality"];
  return (nationality === undefined || ["unknown", "saudi", "non-saudi"].includes(String(nationality)) && typeof nationality === "string") && validInsuranceEmployee(value as PayrollInput);
}
/** Only nationality is copied, after an explicit employee ID AND name match. */
export function applyNationalities(employees: PayrollInput[], source: PayrollInput[]) {
  const candidates = source.filter((row): row is PayrollInput & { nationality: "saudi" | "non-saudi" } => row.id.trim() !== "" && row.name.trim() !== "" && (row.nationality === "saudi" || row.nationality === "non-saudi"));
  const byId = new Map(candidates.map(row => [row.id.trim(), row]));
  if (byId.size !== candidates.length) throw new Error("ملف الجنسيات يحتوي أرقامًا وظيفية مكررة؛ لم تُطبّق بيانات");
  if (!candidates.length) throw new Error("لا توجد جنسيات صريحة صالحة في عمود الجنسية؛ لم تُطبّق بيانات");
  const nameKey = (name: string) => name.trim().replace(/\s+/g, " ");
  let matched = 0;
  const updated = employees.map(row => {
    const match = byId.get(row.id.trim());
    if (!match || nameKey(match.name) !== nameKey(row.name)) return row;
    matched++;
    return { ...row, nationality: match.nationality };
  });
  return { employees: updated, matched, missing: employees.length - matched };
}

export function isPayrollMonth(value: unknown): value is PayrollMonth {
  if (!value || typeof value !== "object") return false;
  const row = value as PayrollMonth;
  return typeof row.month === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(row.month) &&
    typeof row.daysInPeriod === "string" && Array.isArray(row.employees) && row.employees.length <= 3000 &&
    (row.residencyPolicy === undefined || row.residencyPolicy === "nationality-monthly") &&
    (row.advanceDeductions === undefined || Array.isArray(row.advanceDeductions) && row.advanceDeductions.length <= 10000 &&
      row.advanceDeductions.every(item => fields(item, ["advanceId", "employeeId", "amount"]))) &&
    row.employees.every(isPayrollEmployee) && Array.isArray(row.residencyExpenses) && row.residencyExpenses.length <= 10000 &&
    row.residencyExpenses.every(item => fields(item, ["employeeId", "reference", "amount", "coverageStart", "coverageEnd"])) &&
    Array.isArray(row.allocations) && row.allocations.length <= 10000 &&
    row.allocations.every(item => fields(item, ["employeeId", "department", "project", "percent"])) && policyMonthValid(row);
}
export function parseRegister(text: string): PayrollRegister {
  if (text.length > 30_000_000) throw new Error("نسخة السجل كبيرة جدًا");
  const value = JSON.parse(text) as PayrollRegister;
  if (!value || value.version !== 2 || !Array.isArray(value.roster) || value.roster.length > 3000 ||
    !value.roster.every(item => item && typeof item.active === "boolean" && isPayrollEmployee(item.employee)) ||
    !value.months || typeof value.months !== "object" || Array.isArray(value.months) ||
    Object.keys(value.months).length > 240 || !Object.entries(value.months).every(([key, month]) => isPayrollMonth(month) && key === month.month) ||
    typeof value.lastMonth !== "string" || !isPayrollMonth(value.months[value.lastMonth]))
    throw new Error("نسخة سجل الموظفين والمسيرات غير صالحة");
  if (value.departments !== undefined && (!Array.isArray(value.departments) || value.departments.length > 3000 ||
    !value.departments.every(name => typeof name === "string" && name.trim().length > 0 && name.length <= 150) ||
    new Set(value.departments.map(name => name.trim())).size !== value.departments.length))
    throw new Error("قائمة الإدارات والأقسام في النسخة غير صالحة");
  const ids = value.roster.map(item => item.employee.id.trim());
  if (ids.some(id => !id) || new Set(ids).size !== ids.length) throw new Error("قائمة الموظفين تحتوي أرقامًا مكررة أو فارغة");
  validateCostPolicies(value);
  validatePayrollEmployment(value, isPayrollEmployee);
  validateAdvanceRegister(value);
  return value;
}
