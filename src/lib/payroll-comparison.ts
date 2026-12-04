import { policyNumber } from "./payroll-policy";
import { calculatePayroll, type PayrollInput, type PayrollResult, type CostSummary } from "./payroll-costs";
import type { PayrollMonth } from "./payroll-register";
import type { PayrollReportSection, ReportCell } from "./payroll-report";

export const comparisonLabels = {
  added:"صفوف أضيفت إلى المسير",removed:"صفوف غير مدرجة في المسير الحالي",gross:"الاستحقاقات للموظفين المشتركين",
  absence:"خصم الغياب",employeeInsurance:"تأمينات الموظف",manualAdvances:"السلف اليدوية",managedAdvances:"أقساط سجل السلف",penalties:"الجزاءات",otherDeduction:"الخصومات الأخرى",
  residency:"الإقامة ورخص العمل",medical:"التأمين الطبي",employerInsurance:"تأمينات الشركة",airfare:"التذاكر",eosAccrual:"مخصص نهاية الخدمة",leaveAccrual:"مخصص الإجازة",rounding:"فروق التقريب",
} as const;
type BridgeKey=keyof typeof comparisonLabels;
export type ComparisonBridge={key:BridgeKey;label:string;net:number;cost:number};
export type ComparisonEmployee={id:string;previous?:PayrollResult;current?:PayrollResult;status:"added"|"removed"|"continuing";changed:boolean;notes:string[];netDelta:number;costDelta:number;details:{label:string;previous:number;current:number;delta:number}[]};
export type ComparisonCenter={department:string;project:string;previousNet:number;currentNet:number;netDelta:number;previousCost:number;currentCost:number;costDelta:number};
type Totals={employees:number;gross:number;absence:number;deductions:number;net:number;extras:number;cost:number};
type Base={currentMonth:string;baselineMonth?:string;issues:string[]};
export type PayrollComparison=Base & ({valid:false}|{valid:true;rows:ComparisonEmployee[];centers:ComparisonCenter[];bridge:ComparisonBridge[];previous:Totals;current:Totals;delta:Totals;contextChanges:string[]});
const cents=(value:number)=>Math.sign(value)*Math.round((Math.abs(value)+Number.EPSILON)*100);
const money=(value:number)=>value/100;
const period=(value:string)=>/^\d{4}-(0[1-9]|1[0-2])$/.test(value) && Number(value.slice(0,4))>=1;
export function previousPayrollMonth(month:string) {
  if(!period(month)) return undefined;
  const year=Number(month.slice(0,4)),part=Number(month.slice(5));
  if(part>1) return `${String(year).padStart(4,"0")}-${String(part-1).padStart(2,"0")}`;
  return year>1 ? `${String(year-1).padStart(4,"0")}-12` : undefined;
}
const detailColumns=[['gross','الاستحقاقات'],['absenceDeduction','خصم الغياب'],['employeeInsurance','تأمينات الموظف'],['advances','السلف بجميع مصادرها'],['managedAdvances','منها أقساط سجل السلف'],['penalties','الجزاءات'],['otherDeduction','خصومات أخرى'],['net','الصافي'],['residency','الإقامة ورخص العمل'],['medical','التأمين الطبي'],['employerInsurance','تأمينات الشركة'],['airfare','التذاكر'],['eosAccrual','نهاية الخدمة'],['leaveAccrual','الإجازات'],['companyCost','تكلفة الشركة بعد الغياب']] as const;
const grossColumns=[['basic','الأساسي'],['housing','السكن'],['transport','النقل'],['otherAllowance','بدلات أخرى'],['overtime','الإضافي والحوافز']] as const;
const simpleName=(value:string)=>value.trim().replace(/\s+/g," ");
const allocationKey=(month:PayrollMonth,row:PayrollResult)=>{
  const recorded=month.allocations.filter(item=>item.employeeId.trim()===row.id);
  return JSON.stringify((recorded.length ? recorded : [{department:row.department,project:row.project,percent:"100"}]).map(item=>[item.department.trim(),item.project.trim(),String(policyNumber(item.percent)??item.percent.trim())]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
};
/** Compare insurance settings by meaning, not key order or number formatting. */
const insuranceKey=(value:PayrollInput["insurance"])=>value ? JSON.stringify([value.mode,...[value.wage,value.employeeRate,value.employerRate].map(item=>policyNumber(item)??item.trim())]) : "";
function parts(row:PayrollResult) {
  const net:Partial<Record<BridgeKey,number>>={gross:cents(row.gross),absence:-cents(row.absenceDeduction),employeeInsurance:-cents(row.employeeInsurance),manualAdvances:-(cents(row.advances)-cents(row.managedAdvances)),managedAdvances:-cents(row.managedAdvances),penalties:-cents(row.penalties),otherDeduction:-cents(row.otherDeduction)};
  const cost:Partial<Record<BridgeKey,number>>={gross:cents(row.gross),absence:-cents(row.absenceDeduction),residency:cents(row.residency),medical:cents(row.medical),employerInsurance:cents(row.employerInsurance),airfare:cents(row.airfare),eosAccrual:cents(row.eosAccrual),leaveAccrual:cents(row.leaveAccrual)};
  net.rounding=cents(row.net)-Object.values(net).reduce<number>((sum,value)=>sum+(value??0),0);
  cost.rounding=cents(row.companyCost)-Object.values(cost).reduce<number>((sum,value)=>sum+(value??0),0);
  return {net,cost};
}
const totalCents=(rows:PayrollResult[])=>{
  const sum=(key:keyof PayrollResult)=>rows.reduce((value,row)=>value+cents(Number(row[key])),0);
  return {employees:rows.length,gross:sum("gross"),absence:sum("absenceDeduction"),deductions:sum("deductions"),net:sum("net"),extras:sum("employerExtras"),cost:sum("companyCost")};
};
const fromCents=(value:Totals):Totals=>Object.fromEntries(Object.entries(value).map(([key,number])=>[key,key==="employees" ? number : money(number)])) as Totals;
export function comparePayrollMonths(currentMonth:PayrollMonth,baseline:PayrollMonth|undefined):PayrollComparison {
  const base:Base={currentMonth:currentMonth.month,...(baseline ? {baselineMonth:baseline.month} : {}),issues:[]};
  if(!baseline) return {...base,valid:false,issues:["لا يوجد مسير محفوظ للشهر المرجعي. اختر شهرًا موجودًا؛ لن تُفترض قيم صفرية لبيانات مفقودة."]};
  if(!period(currentMonth.month) || !period(baseline.month) || baseline.month>=currentMonth.month) return {...base,valid:false,issues:["اختر شهر مقارنة أسبق من شهر المسير الحالي."]};
  const current=calculatePayroll(currentMonth),previous=calculatePayroll(baseline);
  for(const [month,result] of [[baseline,previous],[currentMonth,current]] as const) {
    base.issues.push(...result.issues.map(issue=>`${month.month}: ${issue.employeeId ? issue.employeeId+" — " : ""}${issue.message}`));
    if((month.rosterReview??[]).some(row=>!row.acknowledged)) base.issues.push(`${month.month}: أكمل مراجعة إعداد الشهر قبل اعتماد المقارنة.`);
  }
  if(base.issues.length) return {...base,valid:false};
  const oldMap=new Map(previous.rows.map(row=>[row.id,row])),newMap=new Map(current.rows.map(row=>[row.id,row]));
  const rows:ComparisonEmployee[]=[];
  const bridge=(Object.keys(comparisonLabels) as BridgeKey[]).map(key=>({key,label:comparisonLabels[key],net:0,cost:0}));
  const byKey=new Map(bridge.map(row=>[row.key,row]));
  for(const id of new Set([...oldMap.keys(),...newMap.keys()])) {
    const old=oldMap.get(id),next=newMap.get(id),notes:string[]=[];
    const status=!old ? "added" : !next ? "removed" : "continuing";
    if(status!=="continuing") {const contribution=byKey.get(status)!;contribution.net+=cents(next?.net??0)-cents(old?.net??0);contribution.cost+=cents(next?.companyCost??0)-cents(old?.companyCost??0);}
    else if(old && next) {
      const before=parts(old),after=parts(next);
      for(const row of bridge) {row.net+=(after.net[row.key]??0)-(before.net[row.key]??0);row.cost+=(after.cost[row.key]??0)-(before.cost[row.key]??0);}
      if(simpleName(old.name)!==simpleName(next.name)) notes.push("تغيّر الاسم مع بقاء الرقم الوظيفي؛ راجع الهوية");
      if(old.department!==next.department || old.project!==next.project) notes.push("تغيّرت الإدارة أو المشروع");
      if(old.jobTitle!==next.jobTitle) notes.push("تغيّر المسمى الوظيفي");
      if(allocationKey(baseline,old)!==allocationKey(currentMonth,next)) notes.push("تغيّر توزيع التكلفة");
      for(const [key,label] of grossColumns) if(cents(old[key])!==cents(next[key])) notes.push(`تغيّر ${label}`);
      const oldInput=baseline.employees.find(row=>row.id.trim()===id)!,newInput=currentMonth.employees.find(row=>row.id.trim()===id)!;
      if(insuranceKey(oldInput.insurance)!==insuranceKey(newInput.insurance)) notes.push("تغيّرت إعدادات التأمينات");
      if((oldInput.nationality??"unknown")!==(newInput.nationality??"unknown")) notes.push("تغيّرت الجنسية المسجلة");
    }
    const details=detailColumns.map(([key,label])=>({label,previous:money(cents(old?.[key]??0)),current:money(cents(next?.[key]??0)),delta:money(cents(next?.[key]??0)-cents(old?.[key]??0))}));
    const changed=status!=="continuing" || notes.length>0 || details.some(row=>row.delta!==0);
    rows.push({id,...(old ? {previous:old} : {}),...(next ? {current:next} : {}),status,notes,changed,details,netDelta:money(cents(next?.net??0)-cents(old?.net??0)),costDelta:money(cents(next?.companyCost??0)-cents(old?.companyCost??0))});
  }
  const before=totalCents(previous.rows),after=totalCents(current.rows),delta=Object.fromEntries(Object.keys(before).map(key=>[key,after[key as keyof Totals]-before[key as keyof Totals]])) as Totals;
  const centers=new Map<string,ComparisonCenter>();
  const collect=(summaries:CostSummary[],side:"previous"|"current")=>summaries.forEach(row=>{
    const key=JSON.stringify([row.department,row.project]);
    const center=centers.get(key)??{department:row.department,project:row.project,previousNet:0,currentNet:0,netDelta:0,previousCost:0,currentCost:0,costDelta:0};
    if(side==="previous") {center.previousNet+=cents(row.net);center.previousCost+=cents(row.companyCost);}else{center.currentNet+=cents(row.net);center.currentCost+=cents(row.companyCost);}
    centers.set(key,center);
  });
  collect(previous.summaries,"previous");collect(current.summaries,"current");
  const centerRows=[...centers.values()];for(const row of centerRows){row.netDelta=row.currentNet-row.previousNet;row.costDelta=row.currentCost-row.previousCost;}
  const safe=[...Object.values(before),...Object.values(after),...Object.values(delta),...bridge.flatMap(row=>[row.net,row.cost]),...centerRows.flatMap(row=>[row.previousNet,row.currentNet,row.netDelta,row.previousCost,row.currentCost,row.costDelta])].every(Number.isSafeInteger);
  const matches=centerRows.reduce((sum,row)=>sum+row.previousNet,0)===before.net && centerRows.reduce((sum,row)=>sum+row.currentNet,0)===after.net && centerRows.reduce((sum,row)=>sum+row.previousCost,0)===before.cost && centerRows.reduce((sum,row)=>sum+row.currentCost,0)===after.cost && bridge.reduce((sum,row)=>sum+row.net,0)===delta.net && bridge.reduce((sum,row)=>sum+row.cost,0)===delta.cost && centerRows.reduce((sum,row)=>sum+row.netDelta,0)===delta.net && centerRows.reduce((sum,row)=>sum+row.costDelta,0)===delta.cost;
  if(!safe || !matches) return {...base,valid:false,issues:["تعذر تسوية فروق المقارنة إلى هللتين بدقة. راجع مبالغ الشهرين وتوزيعات التكلفة قبل التصدير."]};
  const contextChanges:string[]=[];
  if(policyNumber(currentMonth.daysInPeriod)!==policyNumber(baseline.daysInPeriod)) contextChanges.push(`أيام احتساب الغياب: ${baseline.daysInPeriod} إلى ${currentMonth.daysInPeriod}`);
  if(JSON.stringify(currentMonth.costPolicy)!==JSON.stringify(baseline.costPolicy) || currentMonth.residencyPolicy!==baseline.residencyPolicy) contextChanges.push("تغيّر مصدر سياسة التكلفة أو طريقة الإقامة؛ راجع نسختي الشهرين.");
  if(!before.employees || !after.employees) contextChanges.push("أحد المسيرين موجود بلا صفوف موظفين؛ هذا يختلف عن غياب بيانات الشهر بالكامل.");
  return {...base,valid:true,rows:rows.sort((a,b)=>a.id.localeCompare(b.id,"ar")),centers:centerRows.map(row=>({...row,previousNet:money(row.previousNet),currentNet:money(row.currentNet),netDelta:money(row.netDelta),previousCost:money(row.previousCost),currentCost:money(row.currentCost),costDelta:money(row.costDelta)})).sort((a,b)=>(a.department+a.project).localeCompare(b.department+b.project,"ar")),bridge:bridge.map(row=>({...row,net:money(row.net),cost:money(row.cost)})),previous:fromCents(before),current:fromCents(after),delta:fromCents(delta),contextChanges};
}

export const comparisonStatus=(status:ComparisonEmployee["status"])=>status==="added" ? "أضيف إلى المسير" : status==="removed" ? "غير مدرج حاليًا" : "موجود في الشهرين";
const comparisonNote="المطابقة بالرقم الوظيفي. الإضافة أو الاستبعاد وصف لصفوف المسير ولا يثبت تعيينًا أو انتهاء خدمة. مساهمة الصفوف المضافة والمستبعدة منفصلة عن تغير بنود الموظفين المشتركين منعًا للتكرار. لا تثبت المقارنة دفعًا بنكيًا.";
export function buildComparisonReport(value:PayrollComparison):PayrollReportSection[] {
  if(!value.valid) return [];
  const subtitle=`${value.currentMonth} مقابل ${value.baselineMonth}`;
  const overview:PayrollReportSection={id:"comparison-overview",title:"ملخص مقارنة المسير — "+subtitle,labels:["البند","الشهر المرجعي","الشهر الحالي","الفرق"],rows:[],totals:["حالة التسوية","مطابقة","مطابقة","إلى هللتين"],note:comparisonNote};
  overview.rows.push(["عدد الصفوف",String(value.previous.employees),String(value.current.employees),String(value.delta.employees)]);
  for(const [key,label] of [['gross','الاستحقاقات'],['absence','خصم الغياب'],['deductions','الخصومات'],['net','صافي الرواتب'],['extras','تكاليف الشركة الأخرى'],['cost','التكلفة بعد الغياب']] as const) overview.rows.push([label,value.previous[key],value.current[key],value.delta[key]]);
  const bridge=value.bridge.filter(row=>row.net!==0 || row.cost!==0);
  return [overview,{id:"comparison-bridge",title:"تفسير الفروق — "+subtitle,labels:["البند","أثره على الصافي","أثره على تكلفة الشركة"],rows:bridge.length ? bridge.map(row=>[row.label,row.net,row.cost]) : [["لا يوجد فرق مالي إجمالي",0,0]],totals:["فرق الشهرين",value.delta.net,value.delta.cost],note:"الأثر الموجب زيادة والسالب انخفاض. فروق التقريب تُعرض منفصلة عند الحاجة؛ البنود تخص الموظفين المشتركين عدا سطري الإضافة والاستبعاد."},
    {id:"comparison-employees",title:"فروق الموظفين — "+subtitle,labels:["الرقم","الموظف","وضع الصف","الصافي المرجعي","الصافي الحالي","فرق الصافي","التكلفة المرجعية","التكلفة الحالية","فرق التكلفة"],rows:value.rows.map(row=>[row.id,row.current?.name && row.previous?.name && row.current.name!==row.previous.name ? row.current.name+" / سابقًا: "+row.previous.name : row.current?.name??row.previous!.name,comparisonStatus(row.status),row.previous?.net??"—",row.current?.net??"—",row.netDelta,row.previous?.companyCost??"—",row.current?.companyCost??"—",row.costDelta]),totals:["الإجمالي","","",value.previous.net,value.current.net,value.delta.net,value.previous.cost,value.current.cost,value.delta.cost],note:comparisonNote},
    {id:"comparison-centers",title:"فروق الإدارات والمشاريع — "+subtitle,labels:["الإدارة","المشروع","الصافي المرجعي","الصافي الحالي","فرق الصافي","التكلفة المرجعية","التكلفة الحالية","فرق التكلفة"],rows:value.centers.map(row=>[row.department||"—",row.project||"—",row.previousNet,row.currentNet,row.netDelta,row.previousCost,row.currentCost,row.costDelta]),totals:["الإجمالي","",value.previous.net,value.current.net,value.delta.net,value.previous.cost,value.current.cost,value.delta.cost],note:"المقارنة بحسب المسميات المحفوظة. تغيير اسم إدارة أو مشروع قد يظهره كسطرين؛ راجع توحيد المسميات قبل تفسير الفروق. انتقال تكلفة بين مركزين لا يزيد إجمالي الشركة بمفرده."}];
}
export function comparisonCsv(value:PayrollComparison,scope:"employees"|"centers"|"bridge") {
  if(!value.valid) throw new Error("المقارنة غير جاهزة للتصدير");
  let rows:ReportCell[][];
  if(scope==="employees") rows=[["الشهر الحالي","شهر المقارنة","الرقم الوظيفي","الاسم المرجعي","الاسم الحالي","وضع الصف","الصافي المرجعي","الصافي الحالي","فرق الصافي","التكلفة المرجعية","التكلفة الحالية","فرق التكلفة","ملاحظات"],...value.rows.map(row=>[value.currentMonth,value.baselineMonth!,row.id,row.previous?.name??"",row.current?.name??"",comparisonStatus(row.status),row.previous?.net??"",row.current?.net??"",row.netDelta,row.previous?.companyCost??"",row.current?.companyCost??"",row.costDelta,row.notes.join("؛ ")])];
  else if(scope==="centers") rows=[["الشهر الحالي","شهر المقارنة","الإدارة","المشروع","الصافي المرجعي","الصافي الحالي","فرق الصافي","التكلفة المرجعية","التكلفة الحالية","فرق التكلفة"],...value.centers.map(row=>[value.currentMonth,value.baselineMonth!,row.department,row.project,row.previousNet,row.currentNet,row.netDelta,row.previousCost,row.currentCost,row.costDelta])];
  else rows=[["الشهر الحالي","شهر المقارنة","البند","أثر الصافي","أثر التكلفة"],...value.bridge.map(row=>[value.currentMonth,value.baselineMonth!,row.label,row.net,row.cost])];
  return "\uFEFF"+rows.map(row=>row.map(value=>{const text=typeof value==="string" && /^\s*[=+@-]/.test(value) ? "'"+value : String(value);return '"'+text.replace(/"/g,'""')+'"';}).join(",")).join("\r\n");
}
