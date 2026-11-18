import { describe,expect,it } from "vitest";
import { applyCostPolicy,assertCostPolicyHistory,isCostPolicy,scheduleCostPolicy,selectedCostPolicy,validateCostPolicies } from "@/lib/payroll-policy";
import { calculatePayroll,type PayrollInput } from "@/lib/payroll-costs";
import { parseRegister,prepareMonth,type PayrollMonth,type PayrollRegister } from "@/lib/payroll-register";
const employee:PayrollInput={id:"E1",name:"موظف تجريبي",jobTitle:"",department:"D",project:"P",nationality:"non-saudi",basic:"3000",housing:"1000",transport:"0",otherAllowance:"0",overtime:"0",absenceDays:"2",advances:"0",penalties:"0",otherDeduction:"0",employeeInsurance:"0",employerInsurance:"0",eosAccrual:"0",leaveAccrual:"0",medical:"0",airfare:"0"};
const month:PayrollMonth={month:"2027-07",daysInPeriod:"30",residencyPolicy:"nationality-monthly",employees:[employee],allocations:[],residencyExpenses:[]};
const policy={effectiveMonth:"2027-05",reason:"سياسة تكلفة الشركة",daysInPeriod:"26",nonSaudiResidencyCost:"900.00"};
const register:PayrollRegister={version:2,lastMonth:month.month,roster:[{active:true,employee}],months:{[month.month]:month}};
describe("dated payroll cost policies",()=>{
  it("selects the latest applicable policy and freezes it when creating a new month",()=>{
    const policies=scheduleCostPolicy(scheduleCostPolicy([],policy),{...policy,effectiveMonth:"2027-08",nonSaudiResidencyCost:"950"});
    expect(selectedCostPolicy(policies,"2027-04")).toBeUndefined();expect(selectedCostPolicy(policies,"2027-07")?.nonSaudiResidencyCost).toBe("900.00");
    const next=prepareMonth("2027-07",register.roster,month,policies);
    expect(next).toMatchObject({daysInPeriod:"26",costPolicy:policy});
    policies[0]!.nonSaudiResidencyCost="999";expect(next.costPolicy?.nonSaudiResidencyCost).toBe("900.00");expect(month).not.toHaveProperty("costPolicy");
  });
  it("preserves the legacy 862.50 calculation and saved months after policy correction",()=>{
    const applied=applyCostPolicy(month,policy,"تطبيق سياسة الشهر");
    expect(calculatePayroll(month).rows[0]?.companyCost).toBe(4595.83);
    expect(calculatePayroll(applied).rows[0]).toMatchObject({absenceDeduction:307.69,net:3692.31,residency:900,companyCost:4592.31});
    const corrected=scheduleCostPolicy([policy],{...policy,reason:"تصحيح النقطة المرجعية",daysInPeriod:"30",nonSaudiResidencyCost:"1000"});
    expect(applied.costPolicy?.nonSaudiResidencyCost).toBe("900.00");
    const replacement=applyCostPolicy(applied,corrected[0]!,"تطبيق التصحيح بعد المعاينة");expect(calculatePayroll(replacement).rows[0]?.companyCost).toBe(4733.33);
  });
  it("keeps Saudi residency zero and reconciles allocated policy costs exactly",()=>{
    const applied=applyCostPolicy({...month,allocations:[{employeeId:"E1",department:"A",project:"P",percent:"33.33"},{employeeId:"E1",department:"B",project:"P",percent:"66.67"}]},policy,"معاينة توزيع التكلفة");
    const result=calculatePayroll(applied);expect(result.issues).toEqual([]);expect(Math.round(result.summaries.reduce((sum,row)=>sum+row.companyCost,0)*100)/100).toBe(result.rows[0]?.companyCost);
    expect(calculatePayroll({...applied,employees:[{...employee,nationality:"saudi"}]}).rows[0]?.residency).toBe(0);
  });
  it("requires a reason for a deviation in month days but can retain an incomplete draft",()=>{
    const applied=applyCostPolicy(month,policy,"تطبيق السياسة");const changed={...applied,daysInPeriod:"30",policyOverrideReason:""};
    expect(calculatePayroll(changed).issues.some(row=>row.code==="cost-policy-days")).toBe(true);
    expect(calculatePayroll({...changed,policyOverrideReason:"فترة احتساب استثنائية"}).issues).toEqual([]);
    expect(()=>applyCostPolicy(month,{...policy,effectiveMonth:"2027-08"},"تغيير")).toThrow();expect(()=>applyCostPolicy(month,policy," ")).toThrow();
  });
  it("rejects bad dates, reasons, precision and duplicate periods in backups",()=>{
    expect(isCostPolicy({...policy,daysInPeriod:"٣٠",nonSaudiResidencyCost:"٩٠٠٫٠٠"})).toBe(true);
    for(const patch of [{effectiveMonth:"2027-13"},{reason:"x"},{daysInPeriod:"0"},{daysInPeriod:"1.5"},{nonSaudiResidencyCost:"900.001"},{nonSaudiResidencyCost:"-1"}])expect(isCostPolicy({...policy,...patch})).toBe(false);
    expect(()=>validateCostPolicies({...register,costPolicies:[policy,policy]})).toThrow();
    expect(()=>parseRegister(JSON.stringify({...register,months:{[month.month]:{...month,costPolicy:{...policy,effectiveMonth:"2027-08"}}}}))).toThrow();
  });
  it("rejects imports that remove policy history, a month snapshot or the entire month",()=>{
    const prior={...register,costPolicies:[policy],months:{[month.month]:applyCostPolicy(month,policy,"تطبيق موثق")}};
    expect(()=>assertCostPolicyHistory(prior,{...prior,costPolicies:[]})).toThrow();
    expect(()=>assertCostPolicyHistory(prior,{...prior,months:{[month.month]:month}})).toThrow();
    expect(()=>assertCostPolicyHistory(prior,{...prior,months:{}})).toThrow();
    expect(()=>assertCostPolicyHistory(prior,JSON.parse(JSON.stringify(prior)))).not.toThrow();
  });
  it("round-trips saved policy snapshots and reasons without losing employee revisions or ledgers",()=>{
    const value={...register,costPolicies:[policy],months:{[month.month]:applyCostPolicy(month,policy,"سبب التطبيق")}};
    expect(parseRegister(JSON.stringify(value))).toEqual(value);
    const cloned=parseRegister(JSON.stringify(value));const scheduled=scheduleCostPolicy(cloned.costPolicies!,{...policy,nonSaudiResidencyCost:"950",reason:"تصحيح قيمة السياسة"});
    expect(scheduled).toHaveLength(1);expect(cloned.months[month.month]?.costPolicy?.nonSaudiResidencyCost).toBe("900.00");
  });
});
