import { describe,expect,it } from "vitest";
import { paginatePayrollRows,buildPayrollReport } from "@/lib/payroll-report";
import { calculatePayroll,type PayrollInput } from "@/lib/payroll-costs";
describe("official payroll reports",()=>{
  it("keeps measured rows intact, reserves totals and blocks oversized rows",()=>{
    expect(paginatePayrollRows([30,40,35,20],80)).toEqual([[0,1],[2,3]]);
    expect(paginatePayrollRows([81],80)).toBeUndefined();expect(paginatePayrollRows([NaN],80)).toBeUndefined();
    expect(paginatePayrollRows([1],0)).toBeUndefined();expect(paginatePayrollRows([],80)).toEqual([[]]);
  });
  it("prints separate advance sources and reconciles per-report totals",()=>{
    const employee:PayrollInput={id:"TEST",name:"موظف تجريبي",jobTitle:"",department:"D",project:"P",basic:"3000",housing:"0",transport:"0",otherAllowance:"0",overtime:"0",absenceDays:"1",advances:"50",penalties:"10",otherDeduction:"0",employeeInsurance:"0",employerInsurance:"60",medical:"20",airfare:"0",eosAccrual:"0",leaveAccrual:"0"};
    const result=calculatePayroll({month:"2027-01",daysInPeriod:"30",employees:[employee],allocations:[],residencyExpenses:[],advanceDeductions:[{advanceId:"A",employeeId:"TEST",amount:"100"}]});
    const reports=buildPayrollReport(result.rows,[employee],[{title:"المراكز",rows:result.summaries}],"all");
    const deductions=reports.find(row=>row.id==="deductions")!;
    expect(deductions.rows[0]?.slice(7,13)).toEqual([50,100,10,0,260,2740]);
    expect(deductions.totals.slice(11)).toEqual([260,2740]);
    expect(reports.find(row=>row.id==="costs")?.totals.at(-1)).toBe(2980);
    expect(buildPayrollReport(result.rows,[employee],[],"payroll").map(row=>row.id)).toEqual(["earnings","deductions","insurance"]);
  });
});
