import type { PayrollInput, PayrollResult, CostSummary } from "./payroll-costs";
export type ReportCell = string | number;
export type PayrollReportSection = { id: string; title: string; decimals?: Record<number,number>; labels: string[]; rows: ReportCell[][]; totals: ReportCell[]; note: string };
export type PayrollReportScope = "payroll" | "costs" | "summary" | "all" | "comparison" | "review" | "bank";
const sum = (rows: ReportCell[][], index: number) => Math.round(rows.reduce((total,row) => total + (typeof row[index] === "number" ? row[index] as number : 0),0)*100)/100;
const section = (id: string, title: string, labels: string[], rows: ReportCell[][], note: string, numericFrom = 2): PayrollReportSection => ({
  id,title,labels,rows,note,totals: labels.map((_,index) => index === 0 ? "الإجمالي العام" : index < numericFrom ? "" : sum(rows,index)),
});
export function buildPayrollReport(rows: PayrollResult[], employees: PayrollInput[], summaries: { title: string; rows: CostSummary[] }[], scope: PayrollReportScope): PayrollReportSection[] {
  const result: PayrollReportSection[] = [];
  if (scope === "payroll" || scope === "all") {
    result.push(section("earnings","تفاصيل الاستحقاقات",["الرقم","الموظف","الأساسي","السكن","النقل","بدلات أخرى","إضافي وحوافز","إجمالي الاستحقاقات"],
      rows.map(row => [row.id,row.name,row.basic,row.housing,row.transport,row.otherAllowance,row.overtime,row.gross]),"جميع المبالغ بالريال السعودي. التقرير يشمل كامل المسير بصرف النظر عن مرشح البحث."));
    result.push(section("deductions","مسير الرواتب والاستقطاعات",["الرقم","الموظف","الإدارة / المشروع","الاستحقاقات","أيام الغياب","خصم الغياب","تأمينات الموظف","سلف يدوية","أقساط سجل السلف","الجزاءات","خصومات أخرى","إجمالي الخصومات","صافي الراتب"],
      rows.map(row => [row.id,row.name,[row.department,row.project].filter(Boolean).join(" / "),row.gross,Number(employees.find(employee => employee.id.trim() === row.id)?.absenceDays ?? 0),row.absenceDeduction,row.employeeInsurance,Math.round((row.advances-row.managedAdvances)*100)/100,row.managedAdvances,row.penalties,row.otherDeduction,row.deductions,row.net]),
      "خصم الغياب = (الأساسي + السكن + النقل + البدلات الأخرى) × أيام الغياب ÷ أيام الاحتساب. أقساط سجل السلف منفصلة عن السلف اليدوية. الإقفال لا يعني صرف الرواتب بنكيًا.",3));
    const insurance = section("insurance","تفاصيل احتساب التأمينات الاجتماعية",["الرقم","الموظف","الطريقة","الأجر الخاضع","حصة الموظف %","حصة الشركة %","مبلغ الموظف","مبلغ الشركة"],
      rows.map(row => { const config=employees.find(employee => employee.id.trim()===row.id)?.insurance; return [row.id,row.name,config ? "آلي" : "يدوي",config?.wage ?? "—",config?.employeeRate ?? "—",config?.employerRate ?? "—",row.employeeInsurance,row.employerInsurance]; }),
      "الأجر الخاضع والنسب مدخلات مطابقة لسجل الموظف وشهر الاشتراك؛ لا تُستنتج من الجنسية. حصة الموظف خصم، وحصة الشركة تكلفة فقط. الغياب لا يخفض أجر الاشتراك تلقائيًا.",6);
    insurance.totals=insurance.totals.map((value,index) => index>0 && index<6 ? "" : value); result.push(insurance);
  }
  if (scope === "costs" || scope === "all") result.push(section("costs","تفاصيل تكلفة العاملين",["الرقم","الموظف","الإقامة ورخص العمل","التأمين الطبي","تأمينات الشركة","التذاكر","نهاية الخدمة","الإجازات","التكاليف الأخرى","التكلفة بعد الغياب"],
    rows.map(row => [row.id,row.name,row.residency,row.medical,row.employerInsurance,row.airfare,row.eosAccrual,row.leaveAccrual,row.employerExtras,row.companyCost]),
    "تكلفة الشركة = الاستحقاقات − خصم الغياب + تكاليف الشركة الأخرى. لا تُخصم السلف أو حصة الموظف في التأمينات مرة ثانية من تكلفة الشركة."));
  if (scope === "summary" || scope === "all") for (const [index,group] of summaries.entries()) { const summary=section("summary-"+index,"ملخص "+group.title,["الإدارة / المشروع","عمالة مكافئة","الاستحقاقات","الخصومات","الصافي","خصم الغياب","الإقامة","الطبي","تأمينات الشركة","التذاكر","نهاية الخدمة","الإجازات","التكلفة بعد الغياب"],
    group.rows.map(row => [[row.department,row.project].filter(Boolean).join(" / "),row.employees,row.gross,row.deductions,row.net,row.absenceDeduction,row.residency,row.medical,row.employerInsurance,row.airfare,row.eosAccrual,row.leaveAccrual,row.companyCost]),
    "كل ملخص تجميع مستقل لنفس المسير؛ لا تجمع إجماليات صفحات الإدارات والمشاريع معًا. العمالة المكافئة ناتج نسب توزيع التكلفة.",1);
    summary.decimals={1:3};summary.totals[1]=Math.round(group.rows.reduce((total,row)=>total+row.employees,0)*1000)/1000;result.push(summary);
  }
  return result;
}

/** Measured rows stay whole. Reserve header and totals space on every continuation. */
export function paginatePayrollRows(heights: number[], capacity: number) {
  if (!Number.isFinite(capacity) || capacity<=0 || heights.some(height => !Number.isFinite(height) || height>capacity || height<=0)) return undefined;
  const pages: number[][] = []; let current: number[]=[], used=0;
  heights.forEach((height,index) => { if(current.length && used+height>capacity) { pages.push(current);current=[];used=0; } current.push(index);used+=height; });
  if(current.length) pages.push(current); return pages.length ? pages : [[]];
}
