import { describe, expect, it } from "vitest";
import { bankPayrollSignature, bankReconciliationCsv, buildBankReport, parseBankCsv, reconcileBankLines } from "@/lib/payroll-bank-reconciliation";
import type { PayrollResult } from "@/lib/payroll-costs";

const month = "2028-02";
const people = [{ id: "A1", name: "أحمد", net: 1200.25 }, { id: "B2", name: "باسم", net: 800 }, { id: "C3", name: "توقف", net: 0 }] as PayrollResult[];
const read = (body: string) => parseBankCsv(`\uFEFFmonth,employee_id,amount,reference\r\n${body}`, month);

describe("supplied bank-file reconciliation", () => {
  it("reconciles each employee in safe integer halalas, including zero net without a transfer", () => {
    const lines = read('2028-02,A1,1200.25,TR-1\r\n2028-02,B2,800.00,"TR,2"\r\n');
    const before = JSON.stringify(lines);
    const value = reconcileBankLines(month, people, lines);
    expect(value).toMatchObject({ expected: 2000.25, supplied: 2000.25, difference: 0, matched: 3, exceptions: 0 });
    expect(value.rows.map(row => row.status)).toEqual(["matched", "matched", "matched"]);
    expect(JSON.stringify(lines)).toBe(before);
    expect(buildBankReport(value)[0]?.note).toContain("لا يثبت تنفيذ التحويل");
  });
  it("does not hide individual discrepancies behind a balanced grand total", () => {
    const value = reconcileBankLines(month, people, read("2028-02,A1,1300.25,T1\n2028-02,B2,700,T2\n"));
    expect(value.difference).toBe(0);
    expect(value.rows.map(row => row.status)).toEqual(["difference", "difference", "matched"]);
    expect(value.exceptions).toBe(2);
  });
  it("marks duplicate, missing and unexpected lines even when duplicates sum to the due amount", () => {
    const value = reconcileBankLines(month, people, read("2028-02,A1,600.25,T1\n2028-02,A1,600,T2\n2028-02,X9,800,T3\n"));
    expect(value.rows.map(row => row.status)).toEqual(["duplicate", "missing", "matched", "unexpected"]);
    expect(value.rows[0]?.lines).toEqual([2, 3]);
    expect(value.exceptions).toBe(3);
    const sameReference = reconcileBankLines(month, people, read("2028-02,A1,1200.25,T1\n2028-02,B2,800,T1"));
    expect(sameReference.rows.map(row => row.status)).toEqual(["duplicate", "duplicate", "matched"]);
  });
  it("rejects malformed CSV, wrong period, unsafe or fractional amounts and missing references", () => {
    expect(() => read("2028-03,A1,100,T1")).toThrow("شهر التحويل");
    expect(() => read("2028-02,A1,0.005,T1")).toThrow("منزلتين");
    expect(() => read("2028-02,A1,0,T1")).toThrow("موجبًا");
    expect(() => read("2028-02,A1,900719925474099,T1")).toThrow("نطاق آمن");
    expect(() => read("2028-02,A1,1,")).toThrow("مرجع");
    expect(() => read('2028-02,"A1,1,T1')).toThrow("اقتباس غير مغلقة");
    expect(() => parseBankCsv("id,amount\nA1,2", month)).toThrow("ترتيب أعمدة");
    expect(() => reconcileBankLines(month, [people[0]!, people[0]!], [])).toThrow("غير فريدة");
  });
  it("invalidates a session import after month, employee ID or net salary changes and escapes spreadsheet formulas", () => {
    const previous = bankPayrollSignature(month, people);
    expect(bankPayrollSignature("2028-03", people)).not.toBe(previous);
    expect(bankPayrollSignature(month, [{ ...people[0]!, net: 1200.26 }, ...people.slice(1)])).not.toBe(previous);
    const value = reconcileBankLines(month, [{ ...people[0]!, id: "=1+1", name: "@danger" }], read("2028-02,A1,1200.25,T1"));
    const csv = bankReconciliationCsv(value);
    expect(csv).toContain('"\'=1+1"');
    expect(csv).toContain('"\'@danger"');
  });
});
