import { describe, expect, it } from "vitest";
import { calculatePayroll, residencyForMonth, type PayrollInput } from "@/lib/payroll-costs";

const employee = (change: Partial<PayrollInput> = {}): PayrollInput => ({ id: "E1", name: "موظف تجريبي", jobTitle: "فني", department: "التشغيل", project: "أ", basic: "3000",
  housing: "1000", transport: "500", otherAllowance: "0", overtime: "100", employeeInsurance: "200", absenceDays: "1", advances: "100",
  penalties: "0", otherDeduction: "0", eosAccrual: "200", leaveAccrual: "100", medical: "50", employerInsurance: "300", airfare: "50", ...change });
const input = (change = {}) => ({ month: "2026-11", daysInPeriod: "30", employees: [employee()], residencyExpenses: [], allocations: [], ...change });

describe("payroll and project costs", () => {
  it("separates net pay from gross employer cost", () => {
    const result = calculatePayroll(input());
    expect(result.issues).toEqual([]);
    expect(result.rows[0]).toMatchObject({ gross: 4600, absenceDeduction: 150, deductions: 450, net: 4150,
      employerExtras: 700, nominalCompanyCost: 5300, companyCost: 5150 });
  });
  it("amortizes a paid residency fee across covered days and balances rounding", () => {
    const expense = { employeeId: "E1", reference: "R1", amount: "100", coverageStart: "2026-11-16", coverageEnd: "2027-01-15" };
    const amounts = ["2026-11", "2026-12", "2027-01"].map(month => residencyForMonth(expense, month));
    expect(amounts.reduce<number>((total, value) => total + (value ?? 0), 0)).toBe(100);
    const result = calculatePayroll(input({ residencyExpenses: [expense] }));
    expect(result.rows[0]!.residency).toBe(amounts[0]);
    expect(result.rows[0]!.companyCost).toBe(5150 + amounts[0]!);
  });
  it("never creates a negative final residency month for a very small fee", () => {
    const expense = { employeeId: "E1", reference: "R2", amount: "0.06", coverageStart: "2026-01-01", coverageEnd: "2026-12-31" };
    const periods = Array.from({ length: 12 }, (_, index) => `2026-${String(index + 1).padStart(2, "0")}`);
    const allocations = periods.map(month => residencyForMonth(expense, month) ?? -1);
    expect(allocations.every(value => value >= 0)).toBe(true);
    expect(allocations.reduce((sum, value) => sum + value, 0)).toBeCloseTo(0.06, 2);
  });
  it("splits center amounts to cents without losing total", () => {
    const allocations = [
      { employeeId: "E1", department: "التشغيل", project: "أ", percent: "33.33" },
      { employeeId: "E1", department: "التشغيل", project: "ب", percent: "66.67" },
    ];
    const result = calculatePayroll(input({ allocations }));
    expect(result.issues).toEqual([]);
    expect(result.summaries).toHaveLength(2);
    expect(result.summaries.reduce((total, row) => total + row.companyCost, 0)).toBe(result.rows[0]!.companyCost);
    for (const row of result.summaries) {
      expect(row.net).toBeCloseTo(row.gross - row.deductions, 2);
      expect(row.companyCost).toBeCloseTo(row.gross + row.employerExtras - row.absenceDeduction, 2);
    }
  });
  it("flags incomplete allocation, duplicate fee and negative net", () => {
    const expense = { employeeId: "E1", reference: "R1", amount: "120", coverageStart: "2026-01-01", coverageEnd: "2026-12-31" };
    const result = calculatePayroll(input({ employees: [employee({ advances: "6000" })], residencyExpenses: [expense, expense],
      allocations: [{ employeeId: "E1", department: "مشروع", project: "ب", percent: "70" }] }));
    expect(result.issues.map(issue => issue.code)).toEqual(expect.arrayContaining(["negative-net:E1", "residency-duplicate:1", "allocation:E1"]));
  });
  it("rejects invalid dates and nonnumeric amounts", () => {
    const result = calculatePayroll(input({ employees: [employee({ basic: "3,000x" })],
      residencyExpenses: [{ employeeId: "E1", reference: "R1", amount: "100", coverageStart: "2026-02-30", coverageEnd: "2026-12-31" }] }));
    expect(result.issues.map(issue => issue.code)).toContain("amount:E1:basic");
    expect(result.issues.map(issue => issue.code)).toContain("residency-date:0");
  });
});

describe("user-defined monthly residency and work permit policy", () => {
 const expense = { employeeId: "E1", reference: "DOC-1", amount: "300", coverageStart: "2026-11-01", coverageEnd: "2026-11-30" };
 it("charges a non-Saudi 862.50 once, including when a documented payment exists", () => {
  const result = calculatePayroll(input({ residencyPolicy: "nationality-monthly", employees: [employee({ nationality: "non-saudi" })], residencyExpenses: [expense] }));
  expect(result.issues).toEqual([]);
  expect(result.rows[0]).toMatchObject({ residency: 862.5, employerExtras: 1562.5, net: 4150, companyCost: 6012.5 });
 });
 it("charges a Saudi zero even when payment references are retained", () => {
  const result = calculatePayroll(input({ residencyPolicy: "nationality-monthly", employees: [employee({ nationality: "saudi" })], residencyExpenses: [expense] }));
  expect(result.rows[0]).toMatchObject({ residency: 0, employerExtras: 700, companyCost: 5150 });
 });
 it("requires explicit nationality for policy months", () => {
  const result = calculatePayroll(input({ residencyPolicy: "nationality-monthly" }));
  expect(result.issues.map(issue => issue.code)).toContain("nationality:E1");
 });
 it("keeps archived documented calculations until that month's policy is explicitly changed", () => {
  const result = calculatePayroll(input({ employees: [employee({ nationality: "non-saudi" })], residencyExpenses: [expense] }));
  expect(result.rows[0]!.residency).toBe(300);
 });
 it("preserves 862.50 across split cost centers at cent precision", () => {
  const result = calculatePayroll(input({ residencyPolicy: "nationality-monthly", employees: [employee({ nationality: "non-saudi" })],
   allocations: [{ employeeId: "E1", department: "التشغيل", project: "أ", percent: "33.33" }, { employeeId: "E1", department: "التشغيل", project: "ب", percent: "66.67" }] }));
  expect(result.summaries.reduce((sum, row) => sum + row.residency, 0)).toBe(862.5);
  expect(result.summaries.reduce((sum, row) => sum + row.companyCost, 0)).toBe(result.rows[0]!.companyCost);
 });
});
