import { calculatePayroll } from "./payroll-costs";
import type { PayrollMonth } from "./payroll-register";
import type { PayrollReportSection } from "./payroll-report";
import { policyNumber } from "./payroll-policy";

export type ReviewTarget="payroll"|"allocation"|"residency"|"policy";
export type PayrollReviewFinding={id:string;level:"blocking"|"review";employeeId:string;name:string;title:string;detail:string;target:ReviewTarget};
export type PayrollReview={month:string;employees:number;blocking:number;advisory:number;canFinalize:boolean;findings:PayrollReviewFinding[];checks:{label:string;status:"matched"|"mismatch"|"unavailable"}[];insurance:{automatic:number;manual:number}};
const cents=(value:number)=>Math.sign(value)*Math.round((Math.abs(value)+Number.EPSILON)*100);
const targetFor=(code:string):ReviewTarget=>code.startsWith("allocation")||code.startsWith("orphan-allocation") ? "allocation" : code.startsWith("residency") ? "residency" : code.startsWith("cost-policy") ? "policy" : "payroll";
export function reviewPayrollMonth(month:PayrollMonth,calculated=calculatePayroll(month)):PayrollReview {
  const findings:PayrollReviewFinding[]=[];
  const add=(id:string,level:PayrollReviewFinding["level"],employeeId:string,title:string,detail:string,target:ReviewTarget="payroll")=>{
    findings.push({id,level,employeeId,name:month.employees.find(row=>row.id.trim()===employeeId)?.name.trim()??"",title,detail,target});
  };
  for(const [index,issue] of calculated.issues.entries())add("calculation:"+index+":"+issue.code,"blocking",issue.employeeId?.trim()??"","بيانات تمنع اكتمال الحساب",issue.message,targetFor(issue.code));
  if(!month.employees.length)add("empty","blocking","","المسير بلا موظفين","أضف موظفي الشهر أو راجع سبب خلوه. لا يُقفل كمسير رواتب مكتمل.");
  for(const row of month.rosterReview??[])if(!row.acknowledged)add("employment:"+row.employeeId,"blocking",row.employeeId,"مراجعة إعداد الشهر غير مكتملة","راجع فترة العمل وتغيير الإدارة أو المشروع ثم أكّد المراجعة من المسير.");
  const validSource=calculated.issues.length===0;
  const columns=[['gross','الاستحقاقات'],['deductions','الخصومات'],['absenceDeduction','خصم الغياب'],['net','صافي الرواتب'],['employerExtras','تكاليف الشركة الأخرى'],['companyCost','تكلفة الشركة']] as const;
  const checks:PayrollReview["checks"]=columns.map(([key,label])=>{
    if(!validSource)return {label,status:"unavailable"};
    const rowAmounts=calculated.rows.map(row=>cents(row[key])),centerAmounts=calculated.summaries.map(row=>cents(row[key]));
    const rowTotal=rowAmounts.reduce((a,b)=>a+b,0),centerTotal=centerAmounts.reduce((a,b)=>a+b,0);
    const safe=[...rowAmounts,...centerAmounts,rowTotal,centerTotal].every(Number.isSafeInteger);
    if(!safe || rowTotal!==centerTotal)add("reconcile:"+key,"blocking","","تعذر تسوية "+label,"إجمالي الموظفين لا يطابق توزيع المراكز بدقة آمنة إلى هللتين. راجع دقة المبالغ والتوزيع؛ لم تُغيّر الحسابات أو البيانات.","allocation");
    return {label,status:safe && rowTotal===centerTotal ? "matched" : "mismatch"};
  });
  const names=new Map<string,string[]>();
  for(const employee of month.employees){
    const id=employee.id.trim(),name=employee.name.trim().replace(/\s+/g," ").toLocaleLowerCase();
    if(id && name)names.set(name,[...(names.get(name)??[]),id]);
  }
  for(const [name,ids] of names)if(new Set(ids).size>1){
    const unique=[...new Set(ids)];
    for(const id of unique)add("same-name:"+JSON.stringify([name,id]),"review",id,"اسم متطابق بأرقام وظيفية مختلفة","ظهر الاسم نفسه مع الأرقام: "+unique.join("، ")+". راجع الهوية؛ لا يكفي تشابه الاسم لإثبات التكرار أو حذف موظف.");
  }
  for(const row of calculated.rows){
    const input=month.employees.find(item=>item.id.trim()===row.id)!;
    const note=(key:string,title:string,detail:string,target:ReviewTarget="payroll")=>add(key+":"+row.id,"review",row.id,title,detail,target);
    if(row.gross===0)note("zero-gross","لا توجد استحقاقات للموظف","راجع إدراج الموظف ومبالغ راتبه. قد تبقى عليه تكاليف شركة رغم عدم وجود استحقاق.");
    else if(row.basic===0)note("zero-basic","استحقاقات مع أساسي صفري","راجع مكونات الراتب ومصدرها؛ لم يُفترض أساسي بديل.");
    if(row.gross>0 && row.net===0)note("zero-net","صافي الراتب يساوي صفرًا","راجع الغياب والاستقطاعات ومؤيداتها قبل الصرف؛ الصفر لا يثبت تسوية المستحقات.");
    if(cents(row.advances)-cents(row.managedAdvances)>0 && row.managedAdvances>0)note("mixed-advances","سلف يدوية وأقساط مرتبطة للموظف نفسه","راجع أن الخصم اليدوي مستقل عن أقساط سجل السلف. الجمع قد يكون صحيحًا ولا يثبت التكرار؛ لم تُحذف خصومات.");
    if(policyNumber(input.absenceDays)===policyNumber(month.daysInPeriod) && row.overtime>0)note("full-absence-overtime","غياب كامل مع إضافي أو حوافز","راجع مصدر الإضافي وفترته وسياسة الشركة؛ لا يُلغى تلقائيًا.");
    if(input.insurance && policyNumber(input.insurance.wage)===0 && row.gross>0)note("zero-insurance-wage","أجر تأمينات خاضع يساوي صفرًا","راجع الأجر الخاضع المسجل لهذا الموظف؛ لا تُستنتج نسبة أو أهلية الاشتراك من الجنسية.");
    const allocations=month.allocations.filter(item=>item.employeeId.trim()===row.id),seen=new Set<string>();
    if(allocations.some(item=>{const key=JSON.stringify([item.department.trim(),item.project.trim()]);const duplicate=seen.has(key);seen.add(key);return duplicate;}))note("duplicate-center","مركز تكلفة مكرر في توزيع الموظف","قد تكون النسب مكتملة رغم تكرار المركز نفسه. راجع الأسطر قبل تفسير توزيع التكلفة؛ لم تُجمع أو تحذف تلقائيًا.","allocation");
  }
  if(month.residencyPolicy==="nationality-monthly" && month.residencyExpenses.length)add("ignored-residency","review","","مستندات إقامة محفوظة خارج طريقة الاحتساب الحالية","طريقة الجنسية الشهرية تستخدم تكلفة الشهر ولا تضيف المستندات المحفوظة مرة ثانية. راجع المصدر قبل تغيير طريقة الاحتساب.","residency");
  const blocking=findings.filter(row=>row.level==="blocking").length,advisory=findings.length-blocking;
  return {month:month.month,employees:month.employees.length,blocking,advisory,canFinalize:blocking===0,findings,checks,insurance:{automatic:month.employees.filter(row=>row.insurance!==undefined).length,manual:month.employees.filter(row=>row.insurance===undefined).length}};
}
export const reviewLevel=(level:PayrollReviewFinding["level"])=>level==="blocking" ? "يلزم تصحيحه" : "مراجعة استرشادية";
export function buildReviewReport(value:PayrollReview):PayrollReportSection[] {
  return [{id:"review-findings",title:"مراجعة بيانات المسير — "+value.month,labels:["النوع","الرقم","الموظف","الملاحظة","الإجراء المقترح"],rows:value.findings.length ? value.findings.map(row=>[reviewLevel(row.level),row.employeeId||"—",row.name||"—",row.title,row.detail]) : [["نتيجة الفحص","—","—","لا توجد ملاحظات آلية","تظل المراجعة المستندية ومطابقة الصرف مسؤولية المختص."]],totals:["الإجمالي",String(value.employees)+" موظفًا","",String(value.blocking)+" يلزم تصحيحه",String(value.advisory)+" استرشاديًا"],note:"تقرير تشخيصي، يمكن طباعته حتى عند وجود أخطاء. لا يُعد اعتمادًا للمسير أو إثباتًا للدفع، ولا يستبدل مراجعة العقود والحضور والسلف والتأمينات."},
    {id:"review-reconciliation",title:"فحص تسوية المراكز — "+value.month,labels:["الفحص","النتيجة"],rows:[...value.checks.map(row=>[row.label,row.status==="matched" ? "مطابق إلى هللتين" : row.status==="mismatch" ? "يلزم تصحيحه" : "غير متاح حتى تصحيح بيانات الحساب"]),["مصدر مبالغ التأمينات",`${value.insurance.automatic} باحتساب مؤتمت · ${value.insurance.manual} بمبالغ يدوية محفوظة`]],totals:["نتيجة الفحص",value.canFinalize ? "لا توجد أخطاء آلية مانعة" : "توجد أخطاء يلزم تصحيحها"],note:"مطابقة إجماليات الموظفين مع مراكز التكلفة لا تثبت صحة المستندات أو نسب التأمينات. لا تُفرض حدود خصم أو نسب قانونية بواسطة هذا الفحص."}];
}
export function reviewCsv(value:PayrollReview){
  const rows=[["الشهر","النوع","الرقم الوظيفي","الموظف","الملاحظة","الإجراء المقترح"],...value.findings.map(row=>[value.month,reviewLevel(row.level),row.employeeId,row.name,row.title,row.detail])];
  if(!value.findings.length)rows.push([value.month,"نتيجة الفحص","","","لا توجد ملاحظات آلية","تظل المراجعة المستندية ومطابقة الصرف مسؤولية المختص."]);
  return "\uFEFF"+rows.map(row=>row.map(value=>'"'+(/^\s*[=+@-]/.test(value) ? "'"+value : value).replaceAll('"','""')+'"').join(",")).join("\r\n");
}
