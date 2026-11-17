import { describe, expect, it } from "vitest";
import { addAdvance, editAdvance, addAdvancePayment, advanceBalances, advanceMonthPlan, applyAdvanceMonth, removeAdvanceMonth, changeAdvance, advanceCents, voidAdvancePayment, advanceStatement, type EmployeeAdvance } from "@/lib/payroll-advances";
import { parseRegister, prepareMonth, type PayrollRegister } from "@/lib/payroll-register";
import { calculatePayroll, type PayrollInput } from "@/lib/payroll-costs";
const employee: PayrollInput = { id: "E1", name: "موظف تجريبي", jobTitle: "", department: "التشغيل", project: "", nationality: "saudi",
 basic: "3000", housing: "1000", transport: "0", otherAllowance: "0", overtime: "0", employeeInsurance: "0", absenceDays: "0",
 advances: "0", penalties: "0", otherDeduction: "0", eosAccrual: "0", leaveAccrual: "0", medical: "0", employerInsurance: "0", airfare: "0" };
const base = (): PayrollRegister => ({ version: 2, roster: [{ active: true, employee: { ...employee } }], lastMonth: "2027-01",
 months: { "2027-01": { month: "2027-01", daysInPeriod: "30", employees: [{ ...employee }], residencyExpenses: [], allocations: [] } } });
const loan = (patch: Partial<EmployeeAdvance> = {}): EmployeeAdvance => ({ id: "L1", employeeId: "E1", reference: "LOAN-01", amount: "1000", installment: "300", issueDate: "2026-12-01", startMonth: "2027-01", kind: "advance", status: "active", ...patch });
describe("payroll advance ledger", () => {
 it("posts once per month and changes net pay without treating an advance as an expense", () => {
  const registered = addAdvance(base(), loan());
  const posted = applyAdvanceMonth(registered, "2027-01");
  expect(applyAdvanceMonth(posted, "2027-01")).toBe(posted);
  expect(advanceBalances(posted)[0]).toMatchObject({ payroll: 300, remaining: 700 });
  expect(calculatePayroll(posted.months["2027-01"]!).rows[0]).toMatchObject({ advances: 300, managedAdvances: 300, net: 3700, companyCost: 4000 });
  expect(registered.months["2027-01"]!.advanceDeductions).toBeUndefined();
 });
 it("caps the last installment and keeps older deductions when installment terms change", () => {
  let registered = applyAdvanceMonth(addAdvance(base(), loan()), "2027-01");
  registered = changeAdvance(registered, "L1", { installment: "1000" });
  registered = { ...registered, months: { ...registered.months, "2027-02": prepareMonth("2027-02", registered.roster, registered.months["2027-01"]!) } };
  const posted = applyAdvanceMonth(registered, "2027-02");
  expect(posted.months["2027-01"]!.advanceDeductions![0]!.amount).toBe("300.00");
  expect(posted.months["2027-02"]!.advanceDeductions![0]!.amount).toBe("700.00");
  expect(advanceBalances(posted)[0]!.remaining).toBe(0);
 });
 it("separates manual deductions and restores them when links are removed", () => {
  const original = base(); original.months["2027-01"]!.employees[0]!.advances = "100";
  const registered = addAdvance(original, loan());
  expect(() => applyAdvanceMonth(registered, "2027-01")).toThrow("يدوية");
  const posted = applyAdvanceMonth(registered, "2027-01", true);
  expect(calculatePayroll(posted.months["2027-01"]!).rows[0]).toMatchObject({ advances: 400, managedAdvances: 300, net: 3600 });
  const restored = removeAdvanceMonth(posted, "2027-01");
  expect(restored.months["2027-01"]!.employees[0]!.advances).toBe("100");
  expect(calculatePayroll(restored.months["2027-01"]!).rows[0]!.net).toBe(3900);
  expect(advanceBalances(restored)[0]!.remaining).toBe(1000);
 });
 it("records cash repayments once and rejects overpayment and duplicate references", () => {
  const registered = addAdvance(base(), loan());
  const payment = { id: "P1", advanceId: "L1", date: "2026-12-15", reference: "RCPT-1", amount: "900" };
  const recovered = addAdvancePayment(registered, payment);
  expect(advanceMonthPlan(recovered, "2027-01")[0]!.amount).toBe(100);
  expect(() => addAdvancePayment(recovered, { ...payment, id: "P2", amount: "1" })).toThrow("مكرر");
  expect(() => addAdvancePayment(recovered, { ...payment, id: "P2", reference: "RCPT-2", amount: "101" })).toThrow("يتجاوز");
 });
 it("skips paused, future and missing employees while retaining outstanding balances", () => {
  const paused = addAdvance(base(), loan({ status: "paused" }));
  expect(advanceMonthPlan(paused, "2027-01")[0]!.amount).toBe(0);
  const future = addAdvance(base(), loan({ startMonth: "2027-02" }));
  expect(advanceMonthPlan(future, "2027-01")[0]!.reason).toContain("لم يبدأ");
  const absent = { ...addAdvance(base(), loan()), months: { "2027-01": { ...base().months["2027-01"]!, employees: [] } } };
  expect(advanceMonthPlan(absent, "2027-01")[0]!.reason).toContain("غير مدرج");
  expect(advanceBalances(absent)[0]!.remaining).toBe(1000);
 });
 it("blocks negative net and duplicated or mismatched deduction links", () => {
  const registered = addAdvance(base(), loan({ amount: "5000", installment: "5000" }));
  expect(() => applyAdvanceMonth(registered, "2027-01")).toThrow("صافي");
  const posted = applyAdvanceMonth(addAdvance(base(), loan()), "2027-01");
  const month = posted.months["2027-01"]!;
  expect(() => parseRegister(JSON.stringify({ ...posted, months: { "2027-01": { ...month, advanceDeductions: [...month.advanceDeductions!, ...month.advanceDeductions!] } } }))).toThrow("مكررة");
  expect(() => parseRegister(JSON.stringify({ ...posted, months: { "2027-01": { ...month, advanceDeductions: [{ advanceId: "L1", employeeId: "OTHER", amount: "300" }] } } }))).toThrow("غير صحيح");
 });
 it("safely round-trips ledger backups and locks principal after recovery", () => {
  const registered = addAdvance(base(), loan());
  expect(() => addAdvance(registered, loan({ id: "L2" }))).toThrow("مكرر");
  expect(editAdvance(registered, loan({ amount: "900" })).advances![0]!.amount).toBe("900");
  const posted = applyAdvanceMonth(registered, "2027-01");
  expect(parseRegister(JSON.stringify(posted))).toEqual(posted);
  expect(() => editAdvance(posted, loan({ amount: "900" }))).toThrow("توجد حركات");
  expect(parseRegister(JSON.stringify(base())).advances).toBeUndefined();
 });
 it("keeps fractional final balances to cents and reads Arabic input safely", () => {
  expect(advanceCents("٨٦٢٫٥٠")).toBe(86250);
  expect(advanceCents("1,2")).toBeUndefined();
  expect(advanceCents("100.001")).toBeUndefined();
  const registered = addAdvance(base(), loan({ amount: "100.01", installment: "100" }));
  const posted = applyAdvanceMonth(registered, "2027-01");
  const next = { ...posted, months: { ...posted.months, "2027-02": prepareMonth("2027-02", posted.roster, posted.months["2027-01"]!) } };
  expect(advanceMonthPlan(next, "2027-02")[0]!.amount).toBe(0.01);
 });
 it("recalculates absence days alongside linked advances and flags out-of-range days", () => {
  const posted = applyAdvanceMonth(addAdvance(base(), loan()), "2027-01");
  const month = posted.months["2027-01"]!;
  const result = calculatePayroll({ ...month, employees: [{ ...employee, absenceDays: "2" }] });
  expect(result.rows[0]).toMatchObject({ absenceDeduction: 266.67, managedAdvances: 300, net: 3433.33, companyCost: 3733.33 });
  expect(calculatePayroll({ ...month, employees: [{ ...employee, absenceDays: "31" }] }).issues.map(issue => issue.code)).toContain("absence:E1");
 });
});

describe("advance receipt correction and statement", () => {
 const receipt = { id: "P1", advanceId: "L1", date: "2027-01-10", reference: "RCPT-1", amount: "100.01" };
 const paid = () => addAdvancePayment(applyAdvanceMonth(addAdvance(base(), loan()), "2027-01"), receipt);
 it("keeps the canceled receipt and restores its exact balance without changing payroll", () => {
  const before = paid(), after = voidAdvancePayment(before, "P1", "2027-01-11", "  سجل بالخطأ  ");
  expect(advanceBalances(before)[0]).toMatchObject({ cash: 100.01, payroll: 300, remaining: 599.99 });
  expect(advanceBalances(after)[0]).toMatchObject({ cash: 0, payroll: 300, remaining: 700 });
  expect(after.months).toBe(before.months);
  expect(after.advancePayments![0]).toEqual({ ...receipt, voided: { date: "2027-01-11", reason: "سجل بالخطأ" } });
  expect(before.advancePayments![0]!.voided).toBeUndefined();
  expect(parseRegister(JSON.stringify(after))).toEqual(after);
  expect(applyAdvanceMonth(after, "2027-01")).toBe(after);
  expect(calculatePayroll(after.months["2027-01"]!).rows[0]!.net).toBe(3700);
 });
 it("requires a valid cancellation date and reason and rejects repeated or missing receipts", () => {
  expect(() => voidAdvancePayment(paid(), "missing", "2027-01-11", "خطأ")).toThrow("غير موجود");
  for (const date of ["2027-01-09", "2027-02-30", ""]) expect(() => voidAdvancePayment(paid(), "P1", date, "خطأ")).toThrow("تاريخ");
  for (const reason of [" ", "x".repeat(201), "خطأ\nآخر"]) expect(() => voidAdvancePayment(paid(), "P1", "2027-01-11", reason)).toThrow("سبب");
  const canceled = voidAdvancePayment(paid(), "P1", "2027-01-11", "خطأ");
  expect(() => voidAdvancePayment(canceled, "P1", "2027-01-12", "مرة أخرى")).toThrow("بالفعل");
  const malformed = { ...paid(), advancePayments: [{ ...receipt, voided: null }] };
  expect(() => parseRegister(JSON.stringify(malformed))).toThrow("تاريخ");
 });
 it("reserves canceled references and keeps the original loan terms locked", () => {
  const canceled = voidAdvancePayment(paid(), "P1", "2027-01-11", "خطأ");
  expect(() => addAdvancePayment(canceled, { ...receipt, id: "P2" })).toThrow("مكرر");
  const restored = removeAdvanceMonth(canceled, "2027-01");
  expect(() => editAdvance(restored, loan({ amount: "900" }))).toThrow("توجد حركات");
  expect(() => addAdvancePayment(base(), { ...receipt, voided: { date: "2027-01-11", reason: "خطأ" } })).toThrow("إجراء مستقل");
 });
 it("lists only the selected loan with payroll month and receipt cancellation details", () => {
  const canceled = voidAdvancePayment(paid(), "P1", "2027-01-11", "سند مكرر");
  const more = addAdvance(canceled, loan({ id: "L2", reference: "OTHER" }));
  const replacement = addAdvancePayment(more, { ...receipt, id: "P2", reference: "RCPT-2", amount: "100" });
  const statement = advanceStatement(replacement, "L1");
  expect(statement).toHaveLength(4);
  expect(statement.find(row => row.reference === "RCPT-1")).toMatchObject({ amount: 100.01, note: "ملغى بتاريخ 2027-01-11 — سند مكرر" });
  expect(statement.find(row => row.reference === "2027-01")).toMatchObject({ type: "خصم بالمسير", date: "2027-01", amount: 300 });
  expect(statement.find(row => row.reference === "RCPT-2")!.note).toBe("سداد مسجل");
  expect(statement.some(row => row.reference === "OTHER")).toBe(false);
  expect(advanceStatement(replacement, "missing")).toEqual([]);
  expect(advanceBalances(replacement)[0]!.remaining).toBe(600);
 });
});
