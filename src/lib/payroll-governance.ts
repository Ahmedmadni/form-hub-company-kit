export type PayrollPeriodControl = { month: string; status: "draft" | "closed"; revision: number; changed_at: string; reason: string };
export type PayrollAuditEvent = { id: number; created_at: string; actor_email: string | null; action: "save" | "close" | "reopen";
  month: string | null; version: number; reason: string; months: string[]; sections: string[] };
export type PayrollGovernance = { version: number; controls: PayrollPeriodControl[]; events: PayrollAuditEvent[] };
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const period = (value: unknown): value is string => typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const timestamp = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));
const integer = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
export function parsePayrollGovernance(value: unknown): PayrollGovernance {
  if (!object(value) || !integer(value["version"]) || value["version"] < 1 || !Array.isArray(value["controls"]) || value["controls"].length > 240 ||
    !Array.isArray(value["events"]) || value["events"].length > 50) throw new Error("تعذر التحقق من حالة إقفال المسيرات؛ أعد تحميل البيانات.");
  for (const row of value["controls"]) if (!object(row) || !period(row["month"]) || typeof row["status"] !== "string" || !["draft", "closed"].includes(row["status"]) ||
    !integer(row["revision"]) || !timestamp(row["changed_at"]) || typeof row["reason"] !== "string") throw new Error("بيانات إقفال المسيرات غير صالحة؛ أعد تحميل البيانات.");
  for (const row of value["events"]) if (!object(row) || !integer(row["id"]) || !integer(row["version"]) || !timestamp(row["created_at"]) ||
    typeof row["action"] !== "string" || !["save", "close", "reopen"].includes(row["action"]) || !(row["month"] === null || period(row["month"])) ||
    !(row["actor_email"] === null || typeof row["actor_email"] === "string") || typeof row["reason"] !== "string" ||
    !Array.isArray(row["months"]) || !row["months"].every(period) || !Array.isArray(row["sections"]) || !row["sections"].every(item => typeof item === "string"))
    throw new Error("سجل التعديلات غير صالح؛ أعد تحميل البيانات.");
  if (new Set(value["controls"].map(row => row.month)).size !== value["controls"].length) throw new Error("تكررت حالة شهر في سجل الإقفال.");
  return value as unknown as PayrollGovernance;
}
export const payrollPeriodClosed = (value: PayrollGovernance | null, month: string) => value?.controls.some(row => row.month === month && row.status === "closed") ?? false;
export const payrollAuditLabels: Record<string, string> = { costPolicies: "سياسات التكلفة", costPolicy: "نسخة سياسة الشهر", nonSaudiResidencyCost: "إقامة ورخص غير السعودي", policyChangeReason: "سبب تطبيق السياسة", policyOverrideReason: "سبب استثناء الأيام", insurance: "إعداد التأمينات", wage: "الأجر الخاضع للاشتراك", employeeRate: "نسبة الموظف", employerRate: "نسبة الشركة", mode: "طريقة الاحتساب", employment: "فترة العمل", revisions: "التغييرات المؤرخة", effectiveMonth: "شهر السريان", startDate: "المباشرة", endDate: "آخر يوم عمل", rosterReview: "مراجعة إعداد الشهر", rosterSources: "مصادر إعداد الشهر", acknowledged: "تمت المراجعة", assignmentChanged: "تغيير جهة العمل", months: "المسيرات", roster: "سجل الموظفين", departments: "الإدارات", advances: "السلف", advancePayments: "سندات السداد",
  employees: "الموظفون", id: "الرقم", name: "الاسم", active: "نشط", employee: "بيانات الموظف", jobTitle: "المسمى", department: "الإدارة", project: "المشروع",
  basic: "الراتب الأساسي", housing: "السكن", transport: "النقل", otherAllowance: "بدلات أخرى", overtime: "الإضافي", employeeInsurance: "تأمينات الموظف", absenceDays: "أيام الغياب",
  penalties: "الجزاءات", otherDeduction: "خصومات أخرى", eosAccrual: "مخصص نهاية الخدمة", leaveAccrual: "مخصص الإجازة", medical: "التأمين الطبي", employerInsurance: "تأمينات الشركة",
  airfare: "التذاكر", nationality: "الجنسية", month: "الشهر", daysInPeriod: "أيام الاحتساب", residencyPolicy: "سياسة الإقامة", residencyExpenses: "مصاريف الإقامة", allocations: "التوزيع",
  advanceDeductions: "أقساط المسير", employeeId: "الموظف", advanceId: "السلفة", reference: "المرجع", amount: "المبلغ", installment: "القسط", status: "الحالة", kind: "نوع الرصيد",
  issueDate: "تاريخ السلفة", startMonth: "أول شهر للخصم", date: "التاريخ", voided: "الإلغاء", reason: "السبب", percent: "النسبة", coverageStart: "بداية التغطية", coverageEnd: "نهاية التغطية" };
export function payrollAuditDifferences(changes: Record<string, unknown>) {
  const rows: { field: string; before: string; after: string }[] = [];
  const show = (value: unknown) => value === undefined ? "غير موجود" : value === null ? "فارغ" : typeof value === "boolean" ? value ? "نعم" : "لا" : String(value);
  const walk = (before: unknown, after: unknown, path: string[]) => {
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    if (rows.length > 100000) throw new Error("تفاصيل التعديل كبيرة جدًا للتصدير دفعة واحدة.");
    if (Array.isArray(before) || Array.isArray(after)) {
      const oldRows: unknown[] = Array.isArray(before) ? before : [], newRows: unknown[] = Array.isArray(after) ? after : [];
      const identity = (row: unknown) => object(row) ? typeof row["id"] === "string" ? row["id"] : object(row["employee"]) && typeof row["employee"]["id"] === "string" ? row["employee"]["id"] : undefined : undefined;
      const oldKeys = oldRows.map(identity), newKeys = newRows.map(identity);
      if ([...oldKeys, ...newKeys].every(key => key !== undefined) && new Set(oldKeys).size === oldKeys.length && new Set(newKeys).size === newKeys.length) {
        const oldMap = new Map(oldRows.map((row, index) => [oldKeys[index], row])), newMap = new Map(newRows.map((row, index) => [newKeys[index], row]));
        for (const key of new Set([...oldKeys, ...newKeys])) walk(oldMap.get(key), newMap.get(key), [...path, String(key)]);
      } else for (let i = 0; i < Math.max(oldRows.length, newRows.length); i++) walk(oldRows[i], newRows[i], [...path, "سطر " + (i + 1)]);
    } else if (object(before) || object(after)) {
      const oldValue = object(before) ? before : {}, newValue = object(after) ? after : {};
      for (const key of new Set([...Object.keys(oldValue), ...Object.keys(newValue)])) walk(oldValue[key], newValue[key], [...path, payrollAuditLabels[key] ?? key]);
    } else rows.push({ field: path.join(" / "), before: show(before), after: show(after) });
  };
  for (const [section, value] of Object.entries(changes)) {
    if (section === "months" && object(value)) for (const [month, pair] of Object.entries(value)) {
      if (object(pair)) walk(pair["before"], pair["after"], ["المسير", month]);
    } else if (object(value)) walk(value["before"], value["after"], [payrollAuditLabels[section] ?? section]);
  }
  return rows;
}
