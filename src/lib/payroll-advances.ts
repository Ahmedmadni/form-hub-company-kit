import { calculatePayroll } from "./payroll-costs";
import type { PayrollRegister, PayrollMonth } from "./payroll-register";

export type EmployeeAdvance = {
  id: string; employeeId: string; reference: string; issueDate: string; startMonth: string;
  amount: string; installment: string; status: "active" | "paused"; kind: "advance" | "opening";
};
export type AdvancePayment = { id: string; advanceId: string; date: string; reference: string; amount: string; voided?: { date: string; reason: string } };
export type AdvanceDeduction = { advanceId: string; employeeId: string; amount: string };
const text = (value: unknown) => typeof value === "string" && value.trim().length > 0 && value.length <= 200 && Array.from(value).every(character => character.charCodeAt(0) >= 32);
export function advanceCents(value: string): number | undefined {
  const normalized = value.trim().replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x6f0)).replace(/٫/g, ".").replace(/٬/g, ",");
  if (!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(normalized)) return undefined;
  const cents = Math.round(Number(normalized.replaceAll(",", "")) * 100);
  return Number.isSafeInteger(cents) && cents >= 0 ? cents : undefined;
}
const positive = (value: unknown) => typeof value === "string" && (advanceCents(value) ?? 0) > 0;
const period = (value: unknown): value is string => typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
const day = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const stamp = Date.parse(value + "T00:00:00Z");
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value;
};
export function validateAdvanceRegister(register: PayrollRegister): void {
  const advances = register.advances ?? [], payments = register.advancePayments ?? [];
  if (!Array.isArray(advances) || advances.length > 10000 || !Array.isArray(payments) || payments.length > 30000)
    throw new Error("سجل السلف أو السداد غير صالح");
  const employeeIds = new Set([...register.roster.map(row => row.employee.id.trim()),
    ...Object.values(register.months).flatMap(month => month.employees.map(row => row.id.trim()))]);
  const ids = new Set<string>(), references = new Set<string>();
  for (const advance of advances) {
    if (!advance || !text(advance.id) || !text(advance.employeeId) || !text(advance.reference) ||
      !day(advance.issueDate) || !period(advance.startMonth) || advance.startMonth < advance.issueDate.slice(0, 7) ||
      !positive(advance.amount) || !positive(advance.installment) ||
      !["active", "paused"].includes(advance.status) || !["advance", "opening"].includes(advance.kind) ||
      !employeeIds.has(advance.employeeId.trim())) throw new Error("راجع بيانات السلفة والموظف والمبلغ وتاريخ بداية الخصم");
    if (advanceCents(advance.installment)! > advanceCents(advance.amount)!) throw new Error("قيمة القسط أكبر من المبلغ المسجل للسلفة");
    const key = advance.employeeId.trim() + "\u0000" + advance.reference.trim();
    if (ids.has(advance.id) || references.has(key)) throw new Error("رقم السلفة أو مرجعها للموظف مكرر");
    ids.add(advance.id); references.add(key);
  }
  const byId = new Map(advances.map(row => [row.id, row]));
  const recovered = new Map(advances.map(row => [row.id, 0]));
  const paymentIds = new Set<string>(), paymentRefs = new Set<string>();
  for (const payment of payments) {
    const advance = payment && byId.get(payment.advanceId);
    if (!payment || !advance || !text(payment.id) || !text(payment.reference) ||
      !day(payment.date) || payment.date < advance.issueDate || !positive(payment.amount))
      throw new Error("سند سداد السلفة غير صالح أو يسبق تاريخ تسجيلها");
    if (payment.voided !== undefined && (!payment.voided || typeof payment.voided !== "object" ||
      !day(payment.voided.date) || payment.voided.date < payment.date || !text(payment.voided.reason)))
      throw new Error("أدخل تاريخ إلغاء صحيحًا لا يسبق السداد وسببًا من 1 إلى 200 حرف");
    const key = payment.advanceId + "\u0000" + payment.reference.trim();
    if (paymentIds.has(payment.id) || paymentRefs.has(key)) throw new Error("سند السداد مكرر للسلفة نفسها");
    paymentIds.add(payment.id); paymentRefs.add(key);
    if (!payment.voided) recovered.set(advance.id, recovered.get(advance.id)! + advanceCents(payment.amount)!);
  }
  for (const month of Object.values(register.months)) {
    const lines = month.advanceDeductions ?? [];
    if (!Array.isArray(lines) || lines.length > 10000) throw new Error("ربط أقساط السلف بالمسير غير صالح");
    const seen = new Set<string>();
    for (const line of lines) {
      const advance = line && byId.get(line.advanceId);
      if (!line || !advance || !text(line.employeeId) || !positive(line.amount) ||
        line.employeeId.trim() !== advance.employeeId.trim() || advance.startMonth > month.month ||
        !month.employees.some(row => row.id.trim() === line.employeeId.trim()))
        throw new Error("قسط مرتبط بسلفة أو موظف أو شهر غير صحيح");
      if (seen.has(line.advanceId)) throw new Error("السلفة مكررة في مسير الشهر نفسه");
      seen.add(line.advanceId);
      recovered.set(advance.id, recovered.get(advance.id)! + advanceCents(line.amount)!);
    }
  }
  for (const advance of advances) if (recovered.get(advance.id)! > advanceCents(advance.amount)!)
    throw new Error("إجمالي السداد والخصومات المسجلة يتجاوز رصيد السلفة");
}
export function advanceBalances(register: PayrollRegister) {
  return (register.advances ?? []).map(advance => {
    const payroll = Object.values(register.months).flatMap(month => month.advanceDeductions ?? [])
      .filter(line => line.advanceId === advance.id).reduce((sum, line) => sum + (advanceCents(line.amount) ?? 0), 0);
    const cash = (register.advancePayments ?? []).filter(payment => payment.advanceId === advance.id && !payment.voided)
      .reduce((sum, payment) => sum + (advanceCents(payment.amount) ?? 0), 0);
    const principal = advanceCents(advance.amount) ?? 0;
    return { advance, principal: principal / 100, payroll: payroll / 100, cash: cash / 100, remaining: (principal - payroll - cash) / 100 };
  });
}
export function advanceMonthPlan(register: PayrollRegister, month: string) {
  const periodData = register.months[month];
  return advanceBalances(register).map(balance => {
    const { advance } = balance;
    const applied = (periodData?.advanceDeductions ?? []).find(row => row.advanceId === advance.id);
    const reason = applied ? "مطبّق بالفعل" : !periodData ? "الشهر غير موجود" : advance.status === "paused" ? "الاستقطاع موقوف" :
      advance.startMonth > month ? "لم يبدأ الاستقطاع" : balance.remaining <= 0 ? "مسددة" :
      !periodData.employees.some(row => row.id.trim() === advance.employeeId.trim()) ? "الموظف غير مدرج في هذا الشهر" : "";
    const amount = reason ? 0 : Math.min(advanceCents(advance.installment)!, Math.round(balance.remaining * 100)) / 100;
    return { ...balance, amount, applied: applied ? (advanceCents(applied.amount) ?? 0) / 100 : 0, reason };
  });
}
export function applyAdvanceMonth(register: PayrollRegister, month: string, manualReviewed = false): PayrollRegister {
  validateAdvanceRegister(register);
  const current = register.months[month];
  if (!current) throw new Error("أنشئ مسير الشهر أولًا من صفحة الرواتب");
  const pending = advanceMonthPlan(register, month).filter(row => row.amount > 0);
  if (!pending.length) return register;
  if (pending.some(row => advanceCents(current.employees.find(employee => employee.id.trim() === row.advance.employeeId.trim())!.advances) === undefined))
    throw new Error("راجع قيمة السلف اليدوية واستخدم مبلغًا صحيحًا بدقة منزلتين قبل الربط");
  if (!manualReviewed && pending.some(row => (advanceCents(current.employees.find(employee =>
    employee.id.trim() === row.advance.employeeId.trim())!.advances) ?? 0) > 0))
    throw new Error("توجد خصومات سلف يدوية؛ راجع أنها مستقلة عن الأقساط المعروضة قبل التطبيق");
  const lines: AdvanceDeduction[] = pending.map(row => ({
    advanceId: row.advance.id, employeeId: row.advance.employeeId.trim(), amount: row.amount.toFixed(2),
  }));
  const updated: PayrollMonth = { ...current, advanceDeductions: [...(current.advanceDeductions ?? []), ...lines] };
  const result = calculatePayroll(updated);
  for (const id of new Set(lines.map(row => row.employeeId))) {
    const row = result.rows.find(employee => employee.id === id);
    if (!row || row.net < 0) throw new Error("لا يمكن تطبيق الأقساط: راجع بيانات راتب الموظف " + id + " وصافي الراتب بعد الخصم");
  }
  const next = { ...register, lastMonth: month, months: { ...register.months, [month]: updated } };
  validateAdvanceRegister(next);
  return next;
}
export function removeAdvanceMonth(register: PayrollRegister, month: string): PayrollRegister {
  const current = register.months[month];
  if (!current) throw new Error("الشهر غير موجود");
  const updated = { ...current }; delete updated.advanceDeductions;
  const next = { ...register, lastMonth: month, months: { ...register.months, [month]: updated } };
  validateAdvanceRegister(next);
  return next;
}
export function addAdvance(register: PayrollRegister, advance: EmployeeAdvance): PayrollRegister {
  const next = { ...register, advances: [...(register.advances ?? []), advance] };
  validateAdvanceRegister(next); return next;
}
export function addAdvancePayment(register: PayrollRegister, payment: AdvancePayment): PayrollRegister {
  if (payment.voided !== undefined) throw new Error("سجّل السداد أولًا؛ الإلغاء له إجراء مستقل");
  const next = { ...register, advancePayments: [...(register.advancePayments ?? []), payment] };
  validateAdvanceRegister(next); return next;
}
export function changeAdvance(register: PayrollRegister, id: string, patch: Pick<Partial<EmployeeAdvance>, "installment" | "status">): PayrollRegister {
  if (!(register.advances ?? []).some(row => row.id === id)) throw new Error("السلفة غير موجودة");
  const next = { ...register, advances: register.advances!.map(row => row.id === id ? { ...row, ...patch } : row) };
  validateAdvanceRegister(next); return next;
}

export function editAdvance(register: PayrollRegister, advance: EmployeeAdvance): PayrollRegister {
  const existing = advanceBalances(register).find(row => row.advance.id === advance.id);
  if (!existing) throw new Error("السلفة غير موجودة");
  if (existing.payroll || (register.advancePayments ?? []).some(row => row.advanceId === advance.id)) throw new Error("توجد حركات على السلفة؛ يمكن تعديل القسط أو إيقاف الاستقطاع مع الاحتفاظ بأصل السلفة");
  const next = { ...register, advances: register.advances!.map(row => row.id === advance.id ? advance : row) };
  validateAdvanceRegister(next); return next;
}

/** Cancel a mistaken receipt while keeping its amount, reference and cancellation details. */
export function voidAdvancePayment(register: PayrollRegister, id: string, date: string, reason: string): PayrollRegister {
  validateAdvanceRegister(register);
  const payment = (register.advancePayments ?? []).find(row => row.id === id);
  if (!payment) throw new Error("سند السداد غير موجود");
  if (payment.voided) throw new Error("سند السداد ملغى بالفعل");
  const next = { ...register, advancePayments: register.advancePayments!.map(row =>
    row.id === id ? { ...row, voided: { date, reason: reason.trim() } } : row) };
  validateAdvanceRegister(next); return next;
}
export function advanceStatement(register: PayrollRegister, id: string) {
  const advance = register.advances?.find(row => row.id === id);
  if (!advance) return [];
  const rows = [{ key: "principal:" + id, date: advance.issueDate, reference: advance.reference,
    type: advance.kind === "opening" ? "رصيد افتتاحي" : "سلفة", amount: (advanceCents(advance.amount) ?? 0) / 100, note: "المبلغ المسجل" }];
  for (const month of Object.values(register.months)) for (const line of month.advanceDeductions ?? []) {
    if (line.advanceId === id) rows.push({ key: "payroll:" + month.month, date: month.month, reference: month.month,
      type: "خصم بالمسير", amount: (advanceCents(line.amount) ?? 0) / 100, note: "خصم مثبت دفتريًا" });
  }
  for (const payment of register.advancePayments ?? []) if (payment.advanceId === id) rows.push({
    key: "receipt:" + payment.id, date: payment.date, reference: payment.reference, type: "سداد خارج المسير",
    amount: (advanceCents(payment.amount) ?? 0) / 100,
    note: payment.voided ? "ملغى بتاريخ " + payment.voided.date + " — " + payment.voided.reason : "سداد مسجل",
  });
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}
