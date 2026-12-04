import { describe,expect,it } from "vitest";
import { comparePayrollMonths } from "@/lib/payroll-comparison";
import type { PayrollInput } from "@/lib/payroll-costs";
import type { PayrollMonth } from "@/lib/payroll-register";
const employee=(changes:Partial<PayrollInput>={}):PayrollInput=>({id:"E1",name:"موظف",jobTitle:"فني",department:"D",project:"P",basic:"3000",housing:"0",transport:"0",otherAllowance:"0",overtime:"0",employeeInsurance:"0",employerInsurance:"0",absenceDays:"0",advances:"0",penalties:"0",otherDeduction:"0",eosAccrual:"0",leaveAccrual:"0",medical:"0",airfare:"0",...changes});
// Legacy documented-residency months allow an unspecified nationality, so this path exists in saved history.
const month=(period:string,employees:PayrollInput[]):PayrollMonth=>({month:period,daysInPeriod:"30",employees,residencyExpenses:[],allocations:[]});
const notesFor=(before:PayrollInput,after:PayrollInput)=>{const r=comparePayrollMonths(month("2028-02",[after]),month("2028-01",[before]));if(!r.valid) throw new Error(r.issues.join());return r.rows[0]!;};
describe("comparison context notes",()=>{
  it("treats a legacy snapshot without nationality as the same as an explicit unknown nationality",()=>{
    const {nationality:_omit,...legacy}=employee();
    const row=notesFor(legacy as PayrollInput,employee({nationality:"unknown"}));
    expect(row.notes).not.toContain("تغيّرت الجنسية المسجلة");expect(row.changed).toBe(false);
  });
  it("still flags a real nationality change",()=>{
    expect(notesFor(employee({nationality:"saudi"}),employee({nationality:"non-saudi"})).notes).toContain("تغيّرت الجنسية المسجلة");
  });
  it("ignores insurance key order and number formatting but flags a real rate change",()=>{
    const a={mode:"percentage" as const,wage:"3000",employeeRate:"10",employerRate:"12"};
    const reordered={employerRate:"12.0",employeeRate:"10",wage:" 3000",mode:"percentage" as const};
    expect(notesFor(employee({insurance:a,employeeInsurance:"300",employerInsurance:"360"}),employee({insurance:reordered,employeeInsurance:"300",employerInsurance:"360"})).notes).not.toContain("تغيّرت إعدادات التأمينات");
    expect(notesFor(employee({insurance:a,employeeInsurance:"300",employerInsurance:"360"}),employee({insurance:{...a,employeeRate:"9.75"},employeeInsurance:"292.5",employerInsurance:"360"})).notes).toContain("تغيّرت إعدادات التأمينات");
  });
});
