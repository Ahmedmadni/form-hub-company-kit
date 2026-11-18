import {describe,it,expect} from "vitest";
import {reviewPayrollMonth,reviewCsv,buildReviewReport} from "@/lib/payroll-review";
import type {PayrollMonth} from "@/lib/payroll-register";
import type {PayrollInput} from "@/lib/payroll-costs";
import {withInsurance} from "@/lib/payroll-insurance";
const employee=(patch:Partial<PayrollInput>={}):PayrollInput=>({id:"R1",name:"موظف مراجعة",jobTitle:"فني",department:"D",project:"P",nationality:"non-saudi",basic:"3000",housing:"1000",transport:"0",otherAllowance:"0",overtime:"0",employeeInsurance:"0",employerInsurance:"0",absenceDays:"0",advances:"0",penalties:"0",otherDeduction:"0",medical:"0",airfare:"0",eosAccrual:"0",leaveAccrual:"0",...patch});
const month=(employees=[employee()],patch:Partial<PayrollMonth>={}):PayrollMonth=>({month:"2028-02",daysInPeriod:"30",residencyPolicy:"nationality-monthly",employees,allocations:[],residencyExpenses:[],...patch});
describe("payroll preflight review",()=>{
  it("reconciles a complete payroll without inferring mandatory insurance from nationality",()=>{
    const value=reviewPayrollMonth(month());expect(value.canFinalize).toBe(true);expect(value.findings).toEqual([]);expect(value.checks.every(row=>row.status==="matched")).toBe(true);expect(value.insurance).toEqual({automatic:0,manual:1});
    expect(reviewPayrollMonth(month([employee({nationality:"saudi"})])).findings).toEqual([]);
  });
  it("retains existing calculation, empty and partial-employment blockers",()=>{
    expect(reviewPayrollMonth(month([]))).toMatchObject({canFinalize:false,blocking:1});
    const invalid=reviewPayrollMonth(month([employee({basic:"bad",nationality:"unknown"})]));expect(invalid.canFinalize).toBe(false);expect(invalid.checks.every(row=>row.status==="unavailable")).toBe(true);
    const partial=reviewPayrollMonth(month([employee()],{rosterReview:[{employeeId:"R1",startDate:"2028-02-10",endDate:"",effectiveMonth:"",assignmentChanged:false,acknowledged:false}]}));expect(partial.findings.some(row=>row.id==="employment:R1" && row.level==="blocking")).toBe(true);
  });
  it("flags manual plus linked advances without changing either deduction or blocking a valid payroll",()=>{
    const data=month([employee({advances:"50"})],{advanceDeductions:[{employeeId:"R1",advanceId:"L",amount:"100"}]});const before=JSON.stringify(data),value=reviewPayrollMonth(data);
    expect(value.canFinalize).toBe(true);expect(value.findings).toMatchObject([{id:"mixed-advances:R1",level:"review"}]);expect(JSON.stringify(data)).toBe(before);
  });
  it("distinguishes equal names from duplicate IDs without merging people",()=>{
    const value=reviewPayrollMonth(month([employee(),employee({id:"R2",name:"  موظف   مراجعة "})]));expect(value.findings.filter(row=>row.id.startsWith("same-name:"))).toHaveLength(2);expect(value.canFinalize).toBe(true);
    expect(reviewPayrollMonth(month([employee(),employee()])).canFinalize).toBe(false);
  });
  it("explains zero gross, zero basic, zero net and full absence with overtime",()=>{
    expect(reviewPayrollMonth(month([employee({basic:"0",housing:"0"})])).findings.some(row=>row.id==="zero-gross:R1")).toBe(true);
    expect(reviewPayrollMonth(month([employee({basic:"0"})])).findings.some(row=>row.id==="zero-basic:R1")).toBe(true);
    expect(reviewPayrollMonth(month([employee({absenceDays:"30"})])).findings.some(row=>row.id==="zero-net:R1")).toBe(true);
    const value=reviewPayrollMonth(month([employee({absenceDays:"30",overtime:"100"})]));expect(value.findings.some(row=>row.id==="full-absence-overtime:R1")).toBe(true);expect(value.canFinalize).toBe(true);
  });
  it("flags zero explicit insurance wage, duplicate allocation centers and ignored residency documents",()=>{
    const insured=withInsurance(employee(),{mode:"percentage",wage:"0",employeeRate:"1",employerRate:"2"});
    const data=month([insured],{allocations:[{employeeId:"R1",department:"D",project:"P",percent:"40"},{employeeId:"R1",department:"D",project:"P",percent:"60"}],residencyExpenses:[{employeeId:"R1",reference:"R",amount:"100",coverageStart:"2028-02-01",coverageEnd:"2028-02-28"}]});
    const value=reviewPayrollMonth(data);expect(value.canFinalize).toBe(true);expect(value.findings.map(row=>row.id)).toEqual(["zero-insurance-wage:R1","duplicate-center:R1","ignored-residency"]);expect(value.insurance).toEqual({automatic:1,manual:0});
  });
  it("blocks unreconciled legacy subcent totals and unsafe cent arithmetic without repairing history",()=>{
    const data=month([employee({nationality:"saudi",medical:"0.005",employerInsurance:"0.005"})]),saved=JSON.stringify(data),value=reviewPayrollMonth(data);
    expect(value.canFinalize).toBe(false);expect(value.checks.find(row=>row.label==="تكلفة الشركة")?.status).toBe("mismatch");expect(JSON.stringify(data)).toBe(saved);
    expect(reviewPayrollMonth(month([employee({basic:"100000000000000000000"})])).canFinalize).toBe(false);
  });
  it("exports all diagnostic findings including blockers with safe text and an explicit clean result",()=>{
    const data=month([employee({id:"=1+1",name:"@name",basic:"0",housing:"0"})]),value=reviewPayrollMonth(data),csv=reviewCsv(value);
    expect(csv.startsWith("\uFEFF")).toBe(true);expect(csv).toContain('"\'=1+1"');expect(csv).toContain('"\'@name"');
    const blocked=reviewPayrollMonth(month([]));expect(buildReviewReport(blocked).map(row=>row.id)).toEqual(["review-findings","review-reconciliation"]);expect(buildReviewReport(blocked)[0]?.rows).toHaveLength(1);
    expect(reviewCsv(reviewPayrollMonth(month()))).toContain("لا توجد ملاحظات آلية");
  });
});
