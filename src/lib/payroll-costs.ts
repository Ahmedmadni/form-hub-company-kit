import { legacyResidencyCost, monthlyResidencyCost, policyMonthValid, policyNumber, policyReason, type PayrollCostPolicy } from "./payroll-policy";
import { insuranceAmounts, validInsuranceEmployee, type PayrollInsurance } from "./payroll-insurance";
import type { AdvanceDeduction } from "./payroll-advances";
/** Browser-only payroll and cost allocation calculations. No employee data is stored here. */
export type PayrollNationality = "unknown" | "saudi" | "non-saudi";
// Frozen legacy value: scheduled changes belong to a monthly policy snapshot.
export const monthlyNonSaudiResidencyCost = legacyResidencyCost;
export const nationalityLabel = (value?: PayrollNationality) => value === "saudi" ? "سعودي" : value === "non-saudi" ? "غير سعودي" : "غير محدد";
export function normalizePayrollNationality(value: string): PayrollNationality {
  const text = value.trim().replace(/\s+/g, " ").toLowerCase();
  if (["سعودي", "سعودية", "سعودي - خاضع", "saudi"].includes(text)) return "saudi";
  if (["غير سعودي", "غير سعودية", "مقيم", "مقيم - غير خاضع", "non-saudi", "non saudi"].includes(text)) return "non-saudi";
  return "unknown";
}
export type PayrollInput = {
  nationality?: PayrollNationality;
  insurance?: PayrollInsurance;
  id: string; name: string; jobTitle: string; department: string; project: string;
  basic: string; housing: string; transport: string; otherAllowance: string; overtime: string;
  employeeInsurance: string; absenceDays: string; advances: string; penalties: string; otherDeduction: string;
  eosAccrual: string; leaveAccrual: string; medical: string; employerInsurance: string; airfare: string;
};
export type ResidencyExpense = {
  employeeId: string; reference: string; amount: string; coverageStart: string; coverageEnd: string;
};
export type CostAllocation = { employeeId: string; department: string; project: string; percent: string };
export type PayrollIssue = { code: string; message: string; employeeId?: string };
export type PayrollResult = {
  id: string; name: string; jobTitle: string; department: string; project: string;
  basic: number; housing: number; transport: number; otherAllowance: number; overtime: number;
  gross: number; employeeInsurance: number; absenceDeduction: number; advances: number; managedAdvances: number;
  penalties: number; otherDeduction: number; deductions: number; net: number;
  residency: number; eosAccrual: number; leaveAccrual: number; medical: number;
  employerInsurance: number; airfare: number; employerExtras: number; nominalCompanyCost: number; companyCost: number;
};
export type CostSummary = {
  department: string; project: string; employees: number; gross: number; deductions: number; absenceDeduction: number;
  net: number; residency: number; eosAccrual: number; leaveAccrual: number;
  medical: number; employerInsurance: number; airfare: number; employerExtras: number; nominalCompanyCost: number; companyCost: number;
};

const amount = (value: string): number | undefined => {
  const normalized = value.trim().replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, ".").replace(/[٬,]/g, "");
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(normalized)) return undefined;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
};
const cents = (value: number): number => Math.round((value + Number.EPSILON) * 100);
const money = (value: number): number => Math.sign(value) * Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100;
const date = (value: string): number | undefined => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const timestamp = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value ? timestamp : undefined;
};
const monthBounds = (month: string): [number, number] | undefined => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return undefined;
  const [year, part] = month.split("-").map(Number);
  return [Date.UTC(year!, part! - 1, 1), Date.UTC(year!, part!, 1) - 86400000];
};
const monthsFrom = (start: number, end: number): string[] => {
  const months: string[] = [];
  const first = new Date(start), last = new Date(end);
  for (let year = first.getUTCFullYear(), month = first.getUTCMonth();
    year < last.getUTCFullYear() || year === last.getUTCFullYear() && month <= last.getUTCMonth();
    month++) {
    if (month === 12) { year++; month = 0; }
    months.push(`${year}-${String(month + 1).padStart(2, "0")}`);
  }
  return months;
};

/** Actual residency fee is spread over its documented coverage days. Final month gets rounding residual. */
export function residencyForMonth(expense: ResidencyExpense, month: string): number | undefined {
  const start = date(expense.coverageStart), end = date(expense.coverageEnd);
  const fee = amount(expense.amount), bounds = monthBounds(month);
  if (start === undefined || end === undefined || start > end || fee === undefined || !bounds) return undefined;
  const months = monthsFrom(start, end);
  if (!months.includes(month)) return 0;
  const totalDays = (end - start) / 86400000 + 1;
  let coveredDays = 0, priorCents = 0;
  for (const period of months) {
    const [first, last] = monthBounds(period)!;
    coveredDays += (Math.min(last, end) - Math.max(first, start)) / 86400000 + 1;
    const cumulativeCents = Math.round(cents(fee) * coveredDays / totalDays);
    if (period === month) return (cumulativeCents - priorCents) / 100;
    priorCents = cumulativeCents;
  }
  return 0;
}

const numericKeys = ["basic", "housing", "transport", "otherAllowance", "overtime", "employeeInsurance",
  "absenceDays", "advances", "penalties", "otherDeduction", "eosAccrual", "leaveAccrual",
  "medical", "employerInsurance", "airfare"] as const;
type NumericKey = typeof numericKeys[number];
const summaryKeys = ["gross", "deductions", "residency", "eosAccrual", "leaveAccrual", "medical",
  "employerInsurance", "airfare", "absenceDeduction"] as const;

function distribute(value: number, percentages: number[]): number[] {
  const total = cents(Math.abs(value)) * Math.sign(value);
  let used = 0;
  return percentages.map((percent, index) => {
    const part = index === percentages.length - 1 ? total - used : Math.round(total * percent / 100);
    used += part;
    return part / 100;
  });
}

export function calculatePayroll(input: { month: string; daysInPeriod: string; employees: PayrollInput[];
  costPolicy?:PayrollCostPolicy; policyChangeReason?:string; policyOverrideReason?:string;
  residencyExpenses: ResidencyExpense[]; allocations: CostAllocation[]; residencyPolicy?: "nationality-monthly"; advanceDeductions?: AdvanceDeduction[] }) {
  const issues: PayrollIssue[] = [];
  const rows: PayrollResult[] = [];
  const summaries = new Map<string, CostSummary>();
  const bounds = monthBounds(input.month);
  const daysInPeriod = amount(input.daysInPeriod);
  if (!bounds) issues.push({ code: "period", message: "اختر شهر المسير بصيغة صحيحة" });
  if (daysInPeriod === undefined || !Number.isInteger(daysInPeriod) || daysInPeriod < 1 || daysInPeriod > 31)
    issues.push({ code: "period-days", message: "حدد عدد أيام احتساب الغياب من 1 إلى 31 وفق سياسة الشركة" });
  if (!policyMonthValid(input)) { issues.push({code:"cost-policy",message:"راجع نسخة سياسة التكلفة وشهر سريانها وأسباب تغييرها"});return {rows,summaries:[] as CostSummary[],issues}; }
  if (input.costPolicy && policyNumber(input.daysInPeriod)!==policyNumber(input.costPolicy.daysInPeriod) && !policyReason(input.policyOverrideReason))
    issues.push({code:"cost-policy-days",message:"اكتب سبب استثناء أيام الاحتساب من سياسة هذا الشهر قبل الطباعة أو الإقفال"});
  const monthlyFee=monthlyResidencyCost(input)!;
  const seenEmployees = new Set<string>();
  const seenExpenses = new Set<string>();
  input.residencyExpenses.forEach((expense, index) => {
    const key = expense.employeeId.trim() + "|" + expense.reference.trim();
    if (!expense.employeeId.trim() || !expense.reference.trim() ||
      !input.employees.some(employee => employee.id.trim() === expense.employeeId.trim()))
      issues.push({ code: `residency-reference:${index}`, message: "مصاريف الإقامة تحتاج رقمًا وظيفيًا ومرجعًا يطابق موظفًا بالمسير" });
    if (key && seenExpenses.has(key)) issues.push({ code: `residency-duplicate:${index}`, message: "تكرر مرجع مصروف إقامة للموظف نفسه؛ استبعد السطر المكرر", employeeId: expense.employeeId });
    seenExpenses.add(key);
    if (!bounds || residencyForMonth(expense, input.month) === undefined)
      issues.push({ code: `residency-date:${index}`, message: "مبلغ الإقامة أو فترة تغطيته غير صالح", employeeId: expense.employeeId });
  });
  const managedByEmployee = new Map<string, number>();
  const managedIds = new Set<string>();
  for (const [index, deduction] of (input.advanceDeductions ?? []).entries()) {
    const value = amount(deduction.amount);
    if (!deduction.advanceId.trim() || value === undefined || value <= 0 ||
      !input.employees.some(row => row.id.trim() === deduction.employeeId.trim())) {
      issues.push({ code: "advance-link:" + index, message: "راجع ربط قسط السلفة ومبلغه والموظف" }); continue;
    }
    if (managedIds.has(deduction.advanceId)) {
      issues.push({ code: "advance-duplicate:" + index, message: "تكرر قسط السلفة في هذا الشهر" }); continue;
    }
    managedIds.add(deduction.advanceId);
    managedByEmployee.set(deduction.employeeId.trim(), money((managedByEmployee.get(deduction.employeeId.trim()) ?? 0) + value));
  }
  input.employees.forEach((employee, index) => {
    const id = employee.id.trim();
    if (!id || !employee.name.trim()) { issues.push({ code: `employee:${index}`, message: "الرقم الوظيفي والاسم مطلوبان" }); return; }
    if (seenEmployees.has(id)) { issues.push({ code: `employee-duplicate:${index}`, message: "الرقم الوظيفي مكرر في المسير", employeeId: id }); return; }
    seenEmployees.add(id);
    const values = {} as Record<NumericKey, number>;
    for (const key of numericKeys) {
      const parsed = amount(employee[key]);
      if (parsed === undefined) issues.push({ code: `amount:${id}:${key}`, message: "أدخل قيمة غير سالبة، واكتب 0 عند عدم وجود المبلغ: " + key, employeeId: id });
      values[key] = parsed ?? NaN;
    }
    if (numericKeys.some(key => !Number.isFinite(values[key])) || !bounds || !daysInPeriod || daysInPeriod > 31) return;
    if (!Number.isInteger(values.absenceDays) || values.absenceDays > daysInPeriod) {
      issues.push({ code: `absence:${id}`, message: "أيام الغياب يجب أن تكون عددًا صحيحًا ضمن أيام الاحتساب", employeeId: id }); return;
    }
    if (employee.insurance !== undefined) {
      const insurance = insuranceAmounts(employee.insurance);
      if (!insurance || !validInsuranceEmployee(employee)) {
        issues.push({ code: `insurance:${id}`, message: "راجع الأجر الخاضع ونسب التأمينات ومطابقة المبالغ الآلية قبل الحفظ", employeeId: id });
        return;
      }
      values.employeeInsurance = insurance.employee; values.employerInsurance = insurance.employer;
    }
    const gross = money(values.basic + values.housing + values.transport + values.otherAllowance + values.overtime);
    const absenceDeduction = money((values.basic + values.housing + values.transport + values.otherAllowance) * values.absenceDays / daysInPeriod);
    const managedAdvances = managedByEmployee.get(id) ?? 0;
    const advances = money(values.advances + managedAdvances);
    const deductions = money(values.employeeInsurance + absenceDeduction + advances + values.penalties + values.otherDeduction);
    const net = money(gross - deductions);
    if (net < 0) issues.push({ code: `negative-net:${id}`, message: "صافي الراتب سالب؛ راجع الاستقطاعات", employeeId: id });
    if (input.residencyPolicy === "nationality-monthly" && !["saudi", "non-saudi"].includes(employee.nationality ?? ""))
      issues.push({ code: "nationality:" + id, message: "حدد سعودي أو غير سعودي لتطبيق تكلفة الإقامة ورخص العمل؛ الإجماليات مسودة حتى تحديد الجنسية", employeeId: id });
    const documentedResidency = money(input.residencyExpenses.filter((expense, expenseIndex) => expense.employeeId.trim() === id &&
      input.residencyExpenses.findIndex(other => other.employeeId.trim() === id && other.reference.trim() === expense.reference.trim()) === expenseIndex)
      .reduce((sum, expense) => sum + (residencyForMonth(expense, input.month) ?? 0), 0));
    const residency = input.residencyPolicy === "nationality-monthly" ? employee.nationality === "non-saudi" ? monthlyFee : 0 : documentedResidency;
    const employerExtras = money(residency + values.eosAccrual + values.leaveAccrual + values.medical + values.employerInsurance + values.airfare);
    const nominalCompanyCost = money(gross + employerExtras);
    const companyCost = money(nominalCompanyCost - absenceDeduction);
    const row: PayrollResult = { id, name: employee.name.trim(), jobTitle: employee.jobTitle.trim(),
      department: employee.department.trim(), project: employee.project.trim(),
      basic: values.basic, housing: values.housing, transport: values.transport, otherAllowance: values.otherAllowance,
      overtime: values.overtime, gross, employeeInsurance: values.employeeInsurance, absenceDeduction,
      advances, managedAdvances, penalties: values.penalties, otherDeduction: values.otherDeduction,
      deductions, net, residency, eosAccrual: values.eosAccrual, leaveAccrual: values.leaveAccrual,
      medical: values.medical, employerInsurance: values.employerInsurance, airfare: values.airfare,
      employerExtras, nominalCompanyCost, companyCost };
    rows.push(row);
    const shares = input.allocations.filter(item => item.employeeId.trim() === id);
    const splits = shares.length ? shares : [{ employeeId: id, department: row.department, project: row.project, percent: "100" }];
    const percentages = splits.map(split => amount(split.percent));
    if (percentages.some(value => value === undefined) || Math.abs(percentages.reduce<number>((sum, value) => sum + (value ?? 0), 0) - 100) > 0.000001 ||
      splits.some(split => !split.department.trim() && !split.project.trim())) {
      issues.push({ code: `allocation:${id}`, message: "وزع 100% على إدارات أو مشاريع محددة قبل اعتماد الملخص", employeeId: id });
      return;
    }
    const allocationsByKey = Object.fromEntries(summaryKeys.map(key => [key, distribute(row[key], percentages as number[])])) as Record<typeof summaryKeys[number], number[]>;
    splits.forEach((split, splitIndex) => {
      const department = split.department.trim(), project = split.project.trim();
      const key = department + "\u0000" + project;
      const summary = summaries.get(key) ?? { department, project, employees: 0, gross: 0, deductions: 0, absenceDeduction: 0, net: 0,
        residency: 0, eosAccrual: 0, leaveAccrual: 0, medical: 0, employerInsurance: 0, airfare: 0,
        employerExtras: 0, nominalCompanyCost: 0, companyCost: 0 };
      summary.employees += (percentages[splitIndex] ?? 0) / 100;
      for (const column of summaryKeys) summary[column] = money(summary[column] + (allocationsByKey[column][splitIndex] ?? 0));
      summaries.set(key, summary);
    });
  });
  for (const allocation of input.allocations) if (!seenEmployees.has(allocation.employeeId.trim()))
    issues.push({ code: "orphan-allocation:" + allocation.employeeId, message: "نسبة توزيع لموظف غير موجود في المسير", employeeId: allocation.employeeId });
  for (const summary of summaries.values()) {
    summary.employees = Math.round(summary.employees * 1000) / 1000;
    summary.net = money(summary.gross - summary.deductions);
    summary.employerExtras = money(summary.residency + summary.eosAccrual + summary.leaveAccrual +
      summary.medical + summary.employerInsurance + summary.airfare);
    summary.nominalCompanyCost = money(summary.gross + summary.employerExtras);
    summary.companyCost = money(summary.nominalCompanyCost - summary.absenceDeduction);
  }
  return { rows, summaries: [...summaries.values()].sort((a, b) => (a.department + a.project).localeCompare(b.department + b.project, "ar")), issues };
}
