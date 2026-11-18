import { describe,expect,it } from "vitest";
import { comparePayrollMonths,previousPayrollMonth,buildComparisonReport,comparisonCsv } from "@/lib/payroll-comparison";
import type { PayrollInput } from "@/lib/payroll-costs";
import type { PayrollMonth } from "@/lib/payroll-register";
const employee=(changes:Partial<PayrollInput>={}):PayrollInput=>({id:"E1",name:"موظف مقارنة",jobTitle:"فني",department:"D",project:"P",nationality:"non-saudi",basic:"3000",housing:"1000",transport:"0",otherAllowance:"0",overtime:"0",employeeInsurance:"0",employerInsurance:"0",absenceDays:"1",advances:"0",penalties:"0",otherDeduction:"0",eosAccrual:"0",leaveAccrual:"0",medical:"0",airfare:"0",...changes});
const month=(period:string,employees:PayrollInput[],changes:Partial<PayrollMonth>={}):PayrollMonth=>({month:period,daysInPeriod:"30",residencyPolicy:"nationality-monthly",employees,residencyExpenses:[],allocations:[],...changes});
const fixture=()=>({before:month("2028-01",[employee(),employee({id:"OLD",name:"صف سابق",basic:"2000",housing:"0",absenceDays:"0",nationality:"saudi",department:"OLD"})]),after:month("2028-02",[employee({basic:"3300",overtime:"100",employeeInsurance:"100",employerInsurance:"80",absenceDays:"2",advances:"50",penalties:"10",otherDeduction:"5",medical:"50",airfare:"30",eosAccrual:"20",leaveAccrual:"10"}),employee({id:"NEW",name:"صف حالي",basic:"1000",housing:"0",absenceDays:"0",nationality:"saudi",department:"NEW"})],{advanceDeductions:[{advanceId:"L",employeeId:"E1",amount:"100"}]})});
const cents=(value:number)=>Math.round(value*100);
describe("read-only monthly payroll comparison",()=>{
  it("separates membership from continuing-employee changes and reconciles every bridge exactly",()=>{
    const {before,after}=fixture(),result=comparePayrollMonths(after,before);expect(result.valid).toBe(true);if(!result.valid)return;
    expect(result.previous).toMatchObject({employees:2,net:5866.67,cost:6729.17});expect(result.current).toMatchObject({employees:2,net:4848.33,cost:6165.83});expect(result.delta).toMatchObject({net:-1018.34,cost:-563.34});
    expect(result.bridge.find(row=>row.key==="added")).toMatchObject({net:1000,cost:1000});expect(result.bridge.find(row=>row.key==="removed")).toMatchObject({net:-2000,cost:-2000});
    expect(result.bridge.find(row=>row.key==="manualAdvances")?.net).toBe(-50);expect(result.bridge.find(row=>row.key==="managedAdvances")?.net).toBe(-100);
    expect(result.bridge.reduce((sum,row)=>sum+cents(row.net),0)).toBe(cents(result.delta.net));expect(result.bridge.reduce((sum,row)=>sum+cents(row.cost),0)).toBe(cents(result.delta.cost));
    expect(result.centers.reduce((sum,row)=>sum+cents(row.costDelta),0)).toBe(cents(result.delta.cost));
  });
  it("never substitutes zero for a missing baseline and validates chronological selection",()=>{
    const current=month("2028-01",[employee()]);expect(comparePayrollMonths(current,undefined)).toMatchObject({valid:false});
    expect(comparePayrollMonths(current,current).valid).toBe(false);expect(comparePayrollMonths(current,month("2028-02",[])).valid).toBe(false);
    expect(previousPayrollMonth("2028-01")).toBe("2027-12");expect(previousPayrollMonth("2028-03")).toBe("2028-02");expect(previousPayrollMonth("2028-13")).toBeUndefined();expect(previousPayrollMonth("0001-01")).toBeUndefined();
  });
  it("matches by ID, flags name corrections and does not guess identity from equal names",()=>{
    const before=month("2028-01",[employee()]);const corrected=comparePayrollMonths(month("2028-02",[employee({name:"الاسم المصحح"})]),before);
    expect(corrected.valid).toBe(true);if(corrected.valid){expect(corrected.rows).toHaveLength(1);expect(corrected.rows[0]?.status).toBe("continuing");expect(corrected.rows[0]?.changed).toBe(true);expect(corrected.rows[0]?.notes.join(" ")).toContain("الهوية");}
    const rekeyed=comparePayrollMonths(month("2028-02",[employee({id:"OTHER"})]),before);expect(rekeyed.valid).toBe(true);if(rekeyed.valid)expect(rekeyed.rows.map(row=>row.status).sort()).toEqual(["added","removed"]);
  });
  it("accepts known empty months and keeps absent employee amounts distinct from a real zero",()=>{
    const before=month("2028-01",[employee()]),empty=month("2028-02",[]),result=comparePayrollMonths(empty,before);expect(result.valid).toBe(true);
    if(result.valid){expect(result.current.employees).toBe(0);expect(result.rows[0]?.status).toBe("removed");expect(result.rows[0]?.current).toBeUndefined();expect(result.delta.net).toBe(-3866.67);expect(buildComparisonReport(result).find(row=>row.id==="comparison-employees")?.rows[0]?.[4]).toBe("—");}
    expect(comparePayrollMonths(month("2028-03",[]),empty)).toMatchObject({valid:true,delta:{net:0,cost:0}});
  });
  it("shows cost-center transfers while preserving the company total",()=>{
    const before=month("2028-01",[employee({absenceDays:"0"})]);const after=month("2028-02",[employee({absenceDays:"0"})],{allocations:[{employeeId:"E1",department:"OTHER",project:"NEW-P",percent:"100"}]});
    const result=comparePayrollMonths(after,before);expect(result.valid).toBe(true);if(!result.valid)return;
    expect(result.delta.cost).toBe(0);expect(result.centers.map(row=>row.costDelta).sort((a,b)=>a-b)).toEqual([-4862.5,4862.5]);expect(result.rows[0]?.notes).toContain("تغيّر توزيع التكلفة");
  });
  it("makes net-rounding residual explicit and rejects unreconciled source cost summaries",()=>{
    const before=month("2028-01",[employee({basic:"0",housing:"0",absenceDays:"0",nationality:"saudi"})]);
    const next=employee({basic:"1.005",housing:"1.005",employeeInsurance:"0.005",penalties:"0.005",absenceDays:"0",nationality:"saudi"});
    const result=comparePayrollMonths(month("2028-02",[next]),before);expect(result.valid).toBe(true);if(result.valid){expect(result.delta).toMatchObject({net:2,cost:2.01});expect(result.bridge.find(row=>row.key==="rounding")?.net).toBe(0.01);}
    expect(comparePayrollMonths(month("2028-02",[{...next,medical:"0.005",employerInsurance:"0.005"}]),before).valid).toBe(false);
  });
  it("blocks invalid money, duplicate IDs, incomplete review and unsafe cent totals",()=>{
    const before=month("2028-01",[employee()]);
    for(const after of [month("2028-02",[employee({basic:"bad"})]),month("2028-02",[employee(),employee()]),month("2028-02",[employee()],{rosterReview:[{employeeId:"E1",effectiveMonth:"",startDate:"2028-02-15",endDate:"",assignmentChanged:false,acknowledged:false}]}),month("2028-02",[employee({basic:"100000000000000000000"})])])expect(comparePayrollMonths(after,before).valid).toBe(false);
  });
  it("does not mutate snapshots and exports all rows with safe text cells",()=>{
    const {before,after}=fixture(),saved=JSON.stringify({before,after}),result=comparePayrollMonths(after,before);expect(JSON.stringify({before,after})).toBe(saved);expect(result.valid).toBe(true);
    const sections=buildComparisonReport(result);expect(sections.map(row=>row.id)).toEqual(["comparison-overview","comparison-bridge","comparison-employees","comparison-centers"]);
    const csv=comparisonCsv(result,"employees");expect(csv.startsWith("\uFEFF")).toBe(true);expect(csv).toContain('"OLD"');expect(csv).toContain('"NEW"');
    const formula=comparePayrollMonths(month("2028-02",[employee({id:"=1+1",name:"@text"})]),month("2028-01",[]));expect(comparisonCsv(formula,"employees")).toContain('"\'=1+1"');expect(comparisonCsv(formula,"employees")).toContain('"\'@text"');
    expect(()=>comparisonCsv(comparePayrollMonths(after,undefined),"bridge")).toThrow();
  });
});
