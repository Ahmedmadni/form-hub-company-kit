import { describe, expect, it } from "vitest";
import { prepareMonth, mergeRoster, parseRegister, applyNationalities } from "@/lib/payroll-register";
import type { PayrollInput } from "@/lib/payroll-costs";
const employee: PayrollInput = { id: "E1", name: "موظف تجريبي", jobTitle: "", department: "إدارة", project: "", basic: "3000",
 housing: "0", transport: "0", otherAllowance: "0", overtime: "100", employeeInsurance: "0", absenceDays: "2", advances: "200",
 penalties: "10", otherDeduction: "5", eosAccrual: "0", leaveAccrual: "0", medical: "75", employerInsurance: "0", airfare: "120" };
const previous = { month: "2026-10", daysInPeriod: "30", employees: [employee], residencyExpenses: [], allocations: [] };
describe("monthly payroll register", () => {
 it("seeds active employees and resets period deductions without changing defaults or history", () => {
  const roster = [{ active: true, employee }, { active: false, employee: { ...employee, id: "E2" } }];
  const next = prepareMonth("2026-11", roster, previous);
  expect(next.employees).toHaveLength(1);
  expect(next.employees[0]).toMatchObject({ medical: "75", airfare: "120", absenceDays: "0", advances: "0", overtime: "0" });
  next.employees[0]!.medical = "90";
  expect(employee.medical).toBe("75");
  expect(previous.employees[0]!.absenceDays).toBe("2");
 });
 it("preserves inactive employees when saving a monthly subset and prevents duplicate IDs", () => {
  const inactive = { active: false, employee: { ...employee, id: "E2" } };
  const roster = mergeRoster([inactive], [employee]);
  expect(roster.find(row => row.employee.id === "E2")!.active).toBe(false);
  expect(() => mergeRoster([], [employee, employee])).toThrow();
 });
 it("restores complete month history and rejects malformed backup values", () => {
  const value = { version: 2, roster: [{ active: true, employee }], months: { "2026-10": previous }, lastMonth: "2026-10" };
  expect(parseRegister(JSON.stringify(value)).months["2026-10"]!.employees[0]!.medical).toBe("75");
  expect(() => parseRegister(JSON.stringify({ ...value, lastMonth: "missing" }))).toThrow();
  expect(() => parseRegister(JSON.stringify({ ...value, roster: [{ active: true, employee: { ...employee, airfare: null } }] }))).toThrow();
 });
});

describe("nationality import and payroll history", () => {
 it("updates only nationality for matching ID and name, leaving salary and unmatched records intact", () => {
  const source = [{ ...employee, nationality: "non-saudi" as const, basic: "99999" }];
  const result = applyNationalities([employee, { ...employee, id: "E2" }], source);
  expect(result.matched).toBe(1);
  expect(result.missing).toBe(1);
  expect(result.employees[0]).toMatchObject({ nationality: "non-saudi", basic: "3000" });
  expect(result.employees[1]!.nationality).toBeUndefined();
  expect(applyNationalities([employee], [{ ...source[0]!, name: "اسم مختلف" }]).matched).toBe(0);
  expect(() => applyNationalities([employee], [source[0]!, source[0]!])).toThrow("مكررة");
 });
 it("carries nationality to new policy months without mutating past months", () => {
  const known = { ...employee, nationality: "saudi" as const };
  const next = prepareMonth("2026-11", [{ active: true, employee: known }], previous);
  expect(next.residencyPolicy).toBe("nationality-monthly");
  expect(next.employees[0]!.nationality).toBe("saudi");
  expect(previous).not.toHaveProperty("residencyPolicy");
  expect(previous.employees[0]!.nationality).toBeUndefined();
 });
 it("accepts legacy backups but rejects malformed nationality and policy values", () => {
  const value = { version: 2, roster: [{ active: true, employee }], months: { "2026-10": previous }, lastMonth: "2026-10" };
  expect(parseRegister(JSON.stringify(value))).toMatchObject(value);
  expect(() => parseRegister(JSON.stringify({ ...value, roster: [{ active: true, employee: { ...employee, nationality: "guessed" } }] }))).toThrow();
  expect(() => parseRegister(JSON.stringify({ ...value, months: { "2026-10": { ...previous, residencyPolicy: "guessed" } } }))).toThrow();
 });
});

describe("saved payroll department choices", () => {
 it("round-trips unused choices and still accepts backups without a catalog", () => {
  const value = { version: 2, departments: ["قسم بلا موظفين"], roster: [{ active: true, employee }], months: { "2026-10": previous }, lastMonth: "2026-10" };
  expect(parseRegister(JSON.stringify(value)).departments).toEqual(["قسم بلا موظفين"]);
  const { departments: omitted, ...legacy } = value;
  expect(omitted).toHaveLength(1);
  expect(parseRegister(JSON.stringify(legacy)).departments).toBeUndefined();
  expect(() => parseRegister(JSON.stringify({ ...value, departments: ["المالية", " المالية "] }))).toThrow("قائمة الإدارات");
 });
});
