import { describe,expect,it } from "vitest";
import { insuranceAmounts,withInsurance,validInsuranceEmployee } from "@/lib/payroll-insurance";
import { calculatePayroll,type PayrollInput } from "@/lib/payroll-costs";
import { isPayrollEmployee,prepareMonth } from "@/lib/payroll-register";
import { scheduleEmployeeRevision } from "@/lib/payroll-employment";
const employee:PayrollInput={id:"E1",name:"موظف تجريبي",jobTitle:"",department:"المالية",project:"P",nationality:"saudi",basic:"3000",housing:"1000",transport:"0",otherAllowance:"0",overtime:"100",employeeInsurance:"0",employerInsurance:"0",absenceDays:"2",advances:"50",penalties:"25",otherDeduction:"10",eosAccrual:"0",leaveAccrual:"0",medical:"0",airfare:"0"};
const config={mode:"percentage" as const,wage:"4000",employeeRate:"9.75",employerRate:"11.75"};
describe("explicit payroll insurance and automatic deductions",()=>{
  it("subtracts employee share once, includes manual and linked advances once, and keeps employer share in cost",()=>{
    const row=withInsurance(employee,config);
    const result=calculatePayroll({month:"2027-01",daysInPeriod:"30",employees:[row],allocations:[],residencyExpenses:[],advanceDeductions:[{employeeId:"E1",advanceId:"A",amount:"100"}]});
    expect(result.issues).toEqual([]);
    expect(result.rows[0]).toMatchObject({gross:4100,absenceDeduction:266.67,employeeInsurance:390,employerInsurance:470,advances:150,managedAdvances:100,deductions:831.67,net:3268.33,companyCost:4303.33});
  });
  it("rounds a half-halala exactly and accepts Arabic numbers",()=>{
    expect(insuranceAmounts({...config,wage:"١٫٠٠",employeeRate:"٠٫٥",employerRate:"٠"})).toEqual({employee:0.01,employer:0});
    expect(insuranceAmounts({...config,wage:"1234.50",employeeRate:"10.75",employerRate:"12.75"})).toEqual({employee:132.71,employer:157.40});
  });
  it("rejects missing, malformed, out-of-range and excessive precision settings",()=>{
    for(const value of [null,[],{...config,mode:"auto"},{...config,wage:""},{...config,wage:"-1"},{...config,wage:"1.001"},{...config,employeeRate:"100.1"},{...config,employerRate:"0.00001"}]) expect(insuranceAmounts(value)).toBeUndefined();
    expect(insuranceAmounts({...config,wage:"1.0000"})).toBeDefined();
  });
  it("blocks stale auto contribution fields in backup validation and calculation",()=>{
    const bad={...withInsurance(employee,config),employeeInsurance:"389.99"};
    expect(validInsuranceEmployee(bad)).toBe(false);expect(isPayrollEmployee(bad)).toBe(false);
    expect(calculatePayroll({month:"2027-01",daysInPeriod:"30",employees:[bad],allocations:[],residencyExpenses:[]}).issues.some(row=>row.code==="insurance:E1")).toBe(true);
  });
  it("retains legacy manual amounts and removes only the percentage configuration",()=>{
    const manual={...employee,employeeInsurance:"123",employerInsurance:"456"};expect(validInsuranceEmployee(manual)).toBe(true);
    expect(withInsurance(withInsurance(employee,config),undefined)).toMatchObject({employeeInsurance:"390.00",employerInsurance:"470.00"});
    expect(withInsurance(withInsurance(employee,config),undefined)).not.toHaveProperty("insurance");
  });
  it("uses dated insurance settings for new months without changing saved months or prorating for absence",()=>{
    const prior={month:"2027-01",daysInPeriod:"30",employees:[employee],allocations:[],residencyExpenses:[]};
    const roster=scheduleEmployeeRevision({employee,active:true},withInsurance(employee,config),"2027-02","تحديث سجل الاشتراك");
    const next=prepareMonth("2027-02",[roster],prior);
    expect(next.employees[0]).toMatchObject({insurance:config,employeeInsurance:"390.00",employerInsurance:"470.00",absenceDays:"0"});
    expect(prior.employees[0]?.employeeInsurance).toBe("0");expect(roster.employee).not.toHaveProperty("insurance");
  });
});
