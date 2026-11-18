import { describe, expect, it } from "vitest";
import { employeeEligible, employeeForMonth, scheduleEmployeeRevision } from "@/lib/payroll-employment";
import { prepareMonth, mergeRoster, parseRegister, type RegisteredEmployee } from "@/lib/payroll-register";
import type { PayrollInput } from "@/lib/payroll-costs";
const employee: PayrollInput = { id:"E1",name:"موظف تجريبي",jobTitle:"",department:"المالية",project:"OLD",nationality:"saudi",basic:"3000",housing:"0",transport:"0",otherAllowance:"0",overtime:"10",employeeInsurance:"0",absenceDays:"2",advances:"100",penalties:"0",otherDeduction:"0",eosAccrual:"0",leaveAccrual:"0",medical:"80",employerInsurance:"0",airfare:"150" };
const base: RegisteredEmployee = { active:true,employee };
const previous = { month:"2027-01",daysInPeriod:"30",employees:[employee],residencyExpenses:[],allocations:[{employeeId:"E1",department:"المالية",project:"SPLIT",percent:"100"}] };
describe("dated payroll employee data", () => {
 it("selects the last effective revision and preserves baseline and saved months", () => {
  const first=scheduleEmployeeRevision(base,{...employee,basic:"3500",medical:"100"},"2027-03","تعديل راتب");
  const item=scheduleEmployeeRevision(first,{...employee,basic:"4000"},"2027-05","تعديل لاحق");
  expect(employeeForMonth(item,"2027-02").employee.basic).toBe("3000");
  expect(employeeForMonth(item,"2027-04").employee.basic).toBe("3500");
  expect(employeeForMonth(item,"2027-05").employee.basic).toBe("4000");
  expect(prepareMonth("2027-03",[item],previous).employees[0]).toMatchObject({basic:"3500",medical:"100",absenceDays:"0",advances:"0",overtime:"0"});
  expect(employee.basic).toBe("3000"); expect(previous.employees[0]!.absenceDays).toBe("2");
 });
 it("uses inclusive employment boundaries and includes ended staff in historical eligible months", () => {
  const item={...base,active:false,employment:{startDate:"2027-02-15",endDate:"2027-04-10"}};
  expect(employeeEligible(item,"2027-01")).toBe(false); expect(employeeEligible(item,"2027-02")).toBe(true);
  expect(employeeEligible(item,"2027-04")).toBe(true); expect(employeeEligible(item,"2027-05")).toBe(false);
  expect(employeeEligible({...base,active:false},"2027-03")).toBe(false);
 });
 it("requires explicit partial-period review without guessing a prorated salary", () => {
  const item={...base,employment:{startDate:"2027-02-15",endDate:"2027-04-10"}};
  const next=prepareMonth("2027-02",[item],previous);
  expect(next.employees[0]!.basic).toBe("3000"); expect(next.rosterReview![0]).toMatchObject({acknowledged:false,startDate:"2027-02-15"});
  expect(prepareMonth("2027-03",[item],previous).rosterReview).toBeUndefined();
  expect(prepareMonth("2027-04",[item],previous).rosterReview![0]!.endDate).toBe("2027-04-10");
 });
 it("drops stale cost splits after a dated assignment change and keeps unrelated expenses", () => {
  const item=scheduleEmployeeRevision(base,{...employee,department:"التشغيل",project:"NEW"},"2027-02","نقل للمشروع");
  const next=prepareMonth("2027-02",[item],previous);
  expect(next.allocations).toEqual([]); expect(next.rosterReview![0]!.assignmentChanged).toBe(true);
  expect(next.rosterSources![0]!.effectiveMonth).toBe("2027-02"); expect(previous.allocations).toHaveLength(1);
 });
 it("does not overwrite known baseline or dated metadata when adding monthly staff to the roster", () => {
  const item=scheduleEmployeeRevision(base,{...employee,basic:"3500"},"2027-03","زيادة راتب");
  expect(mergeRoster([item],[{...employee,basic:"9000"}])[0]).toEqual(item);
  expect(mergeRoster([item],[{...employee,id:"E2"}])).toHaveLength(2);
 });
 it("validates backup metadata and replacement revisions without losing unrelated effective months", () => {
  const item=scheduleEmployeeRevision(base,{...employee,basic:"3500"},"2027-03","زيادة راتب");
  const changed=scheduleEmployeeRevision(item,{...employee,basic:"3600"},"2027-03","تصحيح الزيادة");
  expect(changed.revisions).toHaveLength(1); expect(item.revisions![0]!.employee.basic).toBe("3500");
  const value={version:2,roster:[changed],months:{"2027-01":previous},lastMonth:"2027-01"};
  expect(parseRegister(JSON.stringify(value)).roster[0]!.revisions![0]!.employee.basic).toBe("3600");
  for(const bad of [{...changed,employment:{startDate:"2027-04-01",endDate:"2027-03-01"}},{...changed,revisions:[...changed.revisions!,...changed.revisions!]}])
   expect(()=>parseRegister(JSON.stringify({...value,roster:[bad]}))).toThrow();
  expect(()=>scheduleEmployeeRevision(base,employee,"bad","سبب")).toThrow();
  expect(()=>scheduleEmployeeRevision(base,{...employee,id:"OTHER"},"2027-03","سبب")).toThrow();
 });
});
