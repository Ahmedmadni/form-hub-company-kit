import { useState } from "react";
import { applyCostPolicy,monthlyResidencyCost,scheduleCostPolicy,selectedCostPolicy,type PayrollCostPolicy } from "@/lib/payroll-policy";
import { calculatePayroll } from "@/lib/payroll-costs";
import type { PayrollMonth } from "@/lib/payroll-register";
const display=(value:number)=>value.toLocaleString("ar-SA-u-nu-latn",{minimumFractionDigits:2,maximumFractionDigits:2});
const totals=(month:PayrollMonth)=>{const result=calculatePayroll(month);const sum=(key:"net"|"absenceDeduction"|"companyCost")=>Math.round(result.rows.reduce((value,row)=>value+row[key],0)*100)/100;return {issues:result.issues,net:sum("net"),absence:sum("absenceDeduction"),cost:sum("companyCost")};};
export function PayrollPolicyEditor({policies,month,closed,editing,save,apply}:{policies:PayrollCostPolicy[];month:PayrollMonth;closed:boolean;editing:boolean;save:(policies:PayrollCostPolicy[])=>void;apply:(month:PayrollMonth)=>void}) {
  const [draft,setDraft]=useState<PayrollCostPolicy>({effectiveMonth:month.month,daysInPeriod:month.daysInPeriod,nonSaudiResidencyCost:String(monthlyResidencyCost(month)),reason:""});
  const [reason,setReason]=useState(""), [proposal,setProposal]=useState<{source:PayrollMonth;policies:PayrollCostPolicy[];next:PayrollMonth}|null>(null),[message,setMessage]=useState("");
  const preview=proposal?.source===month && proposal?.policies===policies ? proposal.next : null;
  const selected=selectedCostPolicy(policies,month.month),before=totals(month),after=preview ? totals(preview) : null;
  return <section className="payroll-panel payroll-policy-editor no-print" aria-label="سياسات التكلفة المؤرخة">
    <h2>سياسات التكلفة المؤرخة</h2><p className="payroll-info">تحدد السياسة أيام احتساب الغياب وتكلفة الإقامة ورخص العمل لغير السعودي. السعودي يظل صفرًا. هذه إعدادات الشركة وليست أسعارًا نظامية مفترضة. التأمين الطبي والتذاكر والمخصصات والتأمينات الاجتماعية تُحفظ لكل موظف من «بيانات مؤرخة».</p>
    <p>حفظ السياسة يخص الأشهر التي تُنشأ بعد الحفظ، ولا يغير مسيرًا موجودًا. يحتفظ كل مسير بنسخة من سياسته. تصحيح نقطة سريان موجودة لا يبدل النسخ المحفوظة في المسيرات.</p>
    <form onSubmit={event=>{event.preventDefault();try{save(scheduleCostPolicy(policies,draft));setMessage("حُفظت السياسة للأشهر الجديدة. راجع حالة الحفظ السحابي؛ المسير الحالي لم يتغير.");setProposal(null);}catch(error){setMessage(error instanceof Error ? error.message : "راجع السياسة");}}}>
      <div className="payroll-fields">{([['effectiveMonth','شهر سريان السياسة'],['daysInPeriod','أيام الغياب في السياسة'],['nonSaudiResidencyCost','إقامة ورخص غير السعودي في السياسة'],['reason','سبب حفظ السياسة']] as const).map(([key,label])=><label key={key}>{label}<input aria-label={label} type={key==="effectiveMonth" ? "month" : "text"} inputMode={key==="daysInPeriod" || key==="nonSaudiResidencyCost" ? "decimal" : undefined} required maxLength={key==="reason" ? 200 : 60} value={draft[key]} onChange={event=>setDraft(previous=>({...previous,[key]:event.target.value}))}/></label>)}</div>
      <button type="submit">حفظ السياسة المؤرخة</button>
    </form>
    {message && <p role="status" className="payroll-info">{message}</p>}
    <div className="payroll-table-wrap"><table><thead><tr><th>السريان</th><th>الأيام</th><th>إقامة ورخص غير السعودي</th><th>السبب</th><th>التعديل</th></tr></thead><tbody>{policies.map(point=><tr key={point.effectiveMonth}><td><bdi dir="ltr">{point.effectiveMonth}</bdi></td><td>{point.daysInPeriod}</td><td>{point.nonSaudiResidencyCost}</td><td>{point.reason}</td><td><button type="button" aria-label={`تحرير سياسة ${point.effectiveMonth}`} onClick={()=>{setDraft({...point,reason:""});setMessage("اكتب سبب التصحيح. لن تتغير المسيرات الموجودة.");}}>تحميل للتصحيح</button></td></tr>)}</tbody></table></div>
    <fieldset disabled={closed || editing} className="payroll-policy-apply"><legend>تطبيق سياسة على الشهر الموجود — <bdi dir="ltr">{month.month}</bdi></legend>
      <p>نسخة الشهر: <bdi dir="ltr">{month.costPolicy?.effectiveMonth ?? "الطريقة الأساسية السابقة"}</bdi> · أيام الاحتساب: {month.daysInPeriod} · إقامة ورخص غير السعودي: {month.residencyPolicy==="nationality-monthly" ? display(monthlyResidencyCost(month)??0) : "حسب المستندات الموثقة"}. {closed ? "الشهر مقفل؛ إعادة فتحه إجراء مستقل بسبب موثق." : "التطبيق يحتاج معاينة وسببًا ثم تأكيدًا."}</p>
      <label>سبب تطبيق السياسة على المسير<input aria-label="سبب تطبيق السياسة على المسير" value={reason} maxLength={200} onChange={event=>{setReason(event.target.value);setProposal(null);}} /></label>
      <button type="button" disabled={!selected} onClick={()=>{try{setProposal({source:month,policies,next:applyCostPolicy(month,selected!,reason)});setMessage("");}catch(error){setMessage(error instanceof Error ? error.message : "راجع السبب");}}}>معاينة أثر السياسة على المسير</button>
      {!selected && <p>لا توجد سياسة مؤرخة سارية لهذا الشهر. الطريقة الأساسية السابقة محفوظة.</p>}
      {preview && after && <div className="payroll-policy-preview" aria-label="معاينة أثر سياسة التكلفة"><div className="payroll-policy-preview-table"><table><thead><tr><th>البند</th><th>قبل</th><th>بعد</th><th>الفرق</th></tr></thead><tbody>
        {([['absence','خصم الغياب'],['net','صافي الرواتب'],['cost','تكلفة الشركة']] as const).map(([key,label])=><tr key={key} data-policy-total={key}><th>{label}</th><td>{display(before[key])}</td><td>{display(after[key])}</td><td>{display(Math.round((after[key]-before[key])*100)/100)}</td></tr>)}
      </tbody></table></div><p>أيام الاحتساب: {month.daysInPeriod} ← {preview.daysInPeriod} · إقامة ورخص غير السعودي: {display(monthlyResidencyCost(month)??0)} ← {preview.costPolicy?.nonSaudiResidencyCost}</p>
      {after.issues.length>0 && <p role="alert">التطبيق غير متاح حتى معالجة التنبيهات: {after.issues.map(issue=>issue.message).join("؛ ")}</p>}
      <div className="payroll-policy-actions"><button type="button" disabled={after.issues.length>0} onClick={()=>{apply(preview);setProposal(null);setReason("");setMessage("طُبقت السياسة على هذا الشهر فقط. راجع حالة الحفظ قبل الطباعة أو الإقفال.");}}>تأكيد تطبيق السياسة على هذا الشهر</button>
      <button type="button" onClick={()=>setProposal(null)}>إلغاء المعاينة</button></div></div>}
    </fieldset>
  </section>;
}
