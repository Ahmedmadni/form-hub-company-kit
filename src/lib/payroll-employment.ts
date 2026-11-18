import { validInsuranceEmployee } from "./payroll-insurance";
import type { PayrollInput } from "./payroll-costs";
import type { PayrollRegister, RegisteredEmployee } from "./payroll-register";
export type EmploymentDates = { startDate: string; endDate: string };
export type EmployeeRevision = { effectiveMonth: string; reason: string; employee: PayrollInput };
export type RosterSource = EmploymentDates & { employeeId: string; effectiveMonth: string };
export type RosterReview = RosterSource & { assignmentChanged: boolean; acknowledged: boolean };
const period = (value: unknown): value is string => typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const day = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + "T00:00:00Z")) && new Date(value + "T00:00:00Z").toISOString().slice(0,10) === value;
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
function dates(value: unknown): value is EmploymentDates {
  return object(value) && (value["startDate"] === "" || day(value["startDate"])) && (value["endDate"] === "" || day(value["endDate"])) &&
    (!value["startDate"] || !value["endDate"] || String(value["startDate"]) <= String(value["endDate"]));
}
export function employeeForMonth(item: RegisteredEmployee, month: string) {
  const revision = [...(item.revisions ?? [])].filter(row => row.effectiveMonth <= month).sort((a,b) => b.effectiveMonth.localeCompare(a.effectiveMonth))[0];
  return { employee: { ...(revision?.employee ?? item.employee) }, effectiveMonth: revision?.effectiveMonth ?? "" };
}
export function employeeEligible(item: RegisteredEmployee, month: string) {
  const { startDate = "", endDate = "" } = item.employment ?? {};
  return (item.active || !!endDate) && (!startDate || startDate.slice(0,7) <= month) && (!endDate || endDate.slice(0,7) >= month);
}
export function partialEmployment(source: RosterSource, month: string) {
  const last = new Date(Date.UTC(Number(month.slice(0,4)), Number(month.slice(5,7)), 0)).toISOString().slice(0,10);
  return !!(source.startDate && source.startDate > month + "-01" || source.endDate && source.endDate < last);
}
export function scheduleEmployeeRevision(item: RegisteredEmployee, employee: PayrollInput, effectiveMonth: string, reason: string, employment = item.employment): RegisteredEmployee {
  if (!validInsuranceEmployee(employee) || !period(effectiveMonth) || reason.trim().length < 3 || reason.trim().length > 200 || /[\r\n\t]/.test(reason) || employee.id.trim() !== item.employee.id.trim() || employment !== undefined && !dates(employment))
    throw new Error("راجع شهر السريان والسبب وتواريخ العمل وهوية الموظف وإعداد احتساب التأمينات.");
  const revision = { effectiveMonth, reason: reason.trim(), employee: { ...employee, id: item.employee.id } };
  return { ...item, ...(employment ? { employment: { ...employment } } : {}), revisions: [...(item.revisions ?? []).filter(row => row.effectiveMonth !== effectiveMonth), revision].sort((a,b) => a.effectiveMonth.localeCompare(b.effectiveMonth)) };
}
export function validatePayrollEmployment(register: PayrollRegister, validEmployee: (value: unknown) => boolean) {
  for (const row of register.roster) {
    if (row.employment !== undefined && !dates(row.employment)) throw new Error("تواريخ عمل الموظف غير صالحة");
    if (row.revisions !== undefined && (!Array.isArray(row.revisions) || row.revisions.length > 240)) throw new Error("سجل التغييرات المؤرخة غير صالح");
    const seen = new Set<string>();
    for (const revision of row.revisions ?? []) {
      if (!revision || !period(revision.effectiveMonth) || typeof revision.reason !== "string" || revision.reason.trim().length < 3 || revision.reason.length > 200 || /[\r\n\t]/.test(revision.reason) ||
        !validEmployee(revision.employee) || revision.employee.id.trim() !== row.employee.id.trim() || seen.has(revision.effectiveMonth)) throw new Error("راجع تاريخ سريان بيانات الموظف وسبب التغيير ومنع تكرار الشهر");
      seen.add(revision.effectiveMonth);
    }
  }
  for (const month of Object.values(register.months)) {
    for (const key of ["rosterSources", "rosterReview"] as const) {
      const rows = month[key]; if (rows === undefined) continue;
      if (!Array.isArray(rows) || rows.length > 3000) throw new Error("مراجع إعداد المسير غير صالحة");
      const ids = new Set<string>();
      for (const row of rows) {
        if (!row || !dates(row) || typeof row.employeeId !== "string" || !month.employees.some(employee => employee.id.trim() === row.employeeId) || ids.has(row.employeeId) ||
          !(row.effectiveMonth === "" || period(row.effectiveMonth) && row.effectiveMonth <= month.month) ||
          row.startDate && row.startDate.slice(0,7) > month.month || row.endDate && row.endDate.slice(0,7) < month.month)
          throw new Error("راجع مرجع الموظف وتواريخ إعداد المسير");
        if (key === "rosterReview" && (typeof (row as RosterReview).acknowledged !== "boolean" || typeof (row as RosterReview).assignmentChanged !== "boolean")) throw new Error("مراجعة إعداد المسير غير صالحة");
        ids.add(row.employeeId);
      }
    }
  }
}
