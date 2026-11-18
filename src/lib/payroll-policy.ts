import type { PayrollMonth, PayrollRegister } from "./payroll-register";
/** Company settings supplied by the company, not statutory rates. */
export type PayrollCostPolicy = { effectiveMonth:string; reason:string; daysInPeriod:string; nonSaudiResidencyCost:string };
export const legacyResidencyCost = 862.5;
const policyText=(value:string)=>value.trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x6f0)).replace(/٫/g,".").replace(/[٬,]/g,"");
export function policyNumber(value: unknown):number|undefined {
  if(typeof value!=="string" || value.length>60) return undefined;
  const normalized=policyText(value);
  if(!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(normalized)) return undefined;
  const number=Number(normalized);return Number.isFinite(number) && number<=1_000_000_000 ? number : undefined;
}
const control=(value:string)=>Array.from(value).some(char=>char.charCodeAt(0)<32 || char.charCodeAt(0)>=127 && char.charCodeAt(0)<=159);
export const policyReason = (value:unknown):value is string => typeof value==="string" && value.trim().length>=3 && value.length<=200 && !control(value);
export function isCostPolicy(value:unknown):value is PayrollCostPolicy {
  if(!value || typeof value!=="object" || Array.isArray(value)) return false;
  const row=value as PayrollCostPolicy, days=policyNumber(row.daysInPeriod), fee=policyNumber(row.nonSaudiResidencyCost);
  const normalized=typeof row.nonSaudiResidencyCost==="string" ? policyText(row.nonSaudiResidencyCost) : "";
  return typeof row.effectiveMonth==="string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(row.effectiveMonth) && policyReason(row.reason) &&
    days!==undefined && Number.isInteger(days) && days>=1 && days<=31 && fee!==undefined && (normalized.split(".")[1]?.replace(/0+$/,"").length??0)<=2;
}
export function selectedCostPolicy(policies:PayrollCostPolicy[],month:string) {
  const point=[...policies].filter(row=>row.effectiveMonth<=month).sort((a,b)=>b.effectiveMonth.localeCompare(a.effectiveMonth))[0];
  return point ? {...point} : undefined;
}
export function scheduleCostPolicy(policies:PayrollCostPolicy[],point:PayrollCostPolicy) {
  if(!isCostPolicy(point)) throw new Error("راجع شهر السريان والسبب وأيام الاحتساب من 1 إلى 31 ومبلغ الإقامة بمنزلتين عشريتين.");
  if (policies.length>=240 && !policies.some(row=>row.effectiveMonth===point.effectiveMonth)) throw new Error("بلغ سجل السياسات الحد الأقصى المسموح");
  const normalized={...point,reason:point.reason.trim(),daysInPeriod:String(policyNumber(point.daysInPeriod)),nonSaudiResidencyCost:policyNumber(point.nonSaudiResidencyCost)!.toFixed(2)};
  return [...policies.filter(row=>row.effectiveMonth!==point.effectiveMonth),normalized].sort((a,b)=>a.effectiveMonth.localeCompare(b.effectiveMonth));
}
export function applyCostPolicy(month:PayrollMonth,policy:PayrollCostPolicy,reason:string):PayrollMonth {
  if(!isCostPolicy(policy) || policy.effectiveMonth>month.month || !policyReason(reason)) throw new Error("حدد سياسة سارية وسببًا واضحًا لتطبيقها على الشهر الموجود.");
  const updated={...month,costPolicy:{...policy},daysInPeriod:policy.daysInPeriod,residencyPolicy:"nationality-monthly" as const,policyChangeReason:reason.trim()};
  delete updated.policyOverrideReason;return updated;
}
export function monthlyResidencyCost(month:Pick<PayrollMonth,"costPolicy">) { return month.costPolicy ? policyNumber(month.costPolicy.nonSaudiResidencyCost) : legacyResidencyCost; }
export function policyMonthValid(month:PayrollMonth) {
  return (month.costPolicy!==undefined || month.policyChangeReason===undefined && month.policyOverrideReason===undefined) && (month.costPolicy===undefined || isCostPolicy(month.costPolicy) && month.costPolicy.effectiveMonth<=month.month && month.residencyPolicy==="nationality-monthly") &&
    (month.policyChangeReason===undefined || policyReason(month.policyChangeReason)) &&
    (month.policyOverrideReason===undefined || typeof month.policyOverrideReason==="string" && month.policyOverrideReason.length<=200 && !control(month.policyOverrideReason));
}
export function validateCostPolicies(register:PayrollRegister) {
  if(register.costPolicies!==undefined && (!Array.isArray(register.costPolicies) || register.costPolicies.length>240 || !register.costPolicies.every(isCostPolicy) || new Set(register.costPolicies.map(row=>row.effectiveMonth)).size!==register.costPolicies.length)) throw new Error("سجل سياسات التكلفة المؤرخة غير صالح أو يحتوي شهرًا مكررًا");
  if(Object.values(register.months).some(month=>!policyMonthValid(month))) throw new Error("راجع مصدر سياسة الشهر وأسباب تغييرها");
}

/** Compare imports against the current register before replacing any local state. */
export function assertCostPolicyHistory(previous:PayrollRegister,next:PayrollRegister) {
  if ((previous.costPolicies??[]).some(point=>!(next.costPolicies??[]).some(row=>row.effectiveMonth===point.effectiveMonth)) ||
    Object.entries(previous.months).some(([key,month])=>month.costPolicy && !next.months[key]?.costPolicy))
    throw new Error("لا تحذف تاريخ السياسات أو نسخة سياسة شهر محفوظ باستيراد نسخة قديمة؛ استخدم تطبيق السياسة بسبب ومعاينة.");
}
