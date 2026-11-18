import { useState } from "react";
import { reviewLevel,type PayrollReview,type ReviewTarget } from "@/lib/payroll-review";
export function PayrollReviewPanel({value,editing,open,preview,exportCsv}:{value:PayrollReview;editing:boolean;open:(target:ReviewTarget,id:string)=>void;preview:()=>void;exportCsv:()=>void}){
  const [level,setLevel]=useState("all"),[search,setSearch]=useState("");
  const shown=value.findings.filter(row=>(level==="all" || row.level===level) && [row.employeeId,row.name,row.title,row.detail].join(" ").toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  return <section className="payroll-panel payroll-review-panel no-print" aria-label="مراجعة بيانات المسير">
    <h2>مراجعة بيانات المسير</h2><p>فحص آلي للشهر المعروض. الأخطاء المانعة تحتاج تصحيحًا؛ التنبيهات الاسترشادية تحتاج مراجعة مستندات وقد تكون لها أسباب صحيحة. لا يفرض الفحص نسب تأمينات أو حدود خصم جديدة.</p>
    <div className="payroll-review-stats"><div>يلزم تصحيحه<strong data-review-count="blocking">{value.blocking}</strong></div><div>مراجعة استرشادية<strong data-review-count="advisory">{value.advisory}</strong></div><div>موظفو الشهر<strong>{value.employees}</strong></div></div>
    <p className="payroll-info">مصدر التأمينات: {value.insurance.automatic} باحتساب مؤتمت و{value.insurance.manual} بمبالغ يدوية محفوظة. وجود مبلغ يدوي أو صفر لا يثبت صحة الاشتراك أو خطأه.</p>
    {editing && <p role="alert">احفظ بند الموظف المفتوح أو ألغِ تعديله قبل تصدير المراجعة.</p>}
    <div className="payroll-toolbar"><button type="button" disabled={editing} onClick={preview}>معاينة تقرير المراجعة على أوراق الشركة</button><button type="button" disabled={editing} onClick={exportCsv}>تصدير ملاحظات المسير CSV</button></div>
    <p>تقرير المراجعة تشخيصي ويمكن طباعته لعرض الأخطاء. طباعته لا تعني اكتمال المسير أو إقفاله. البحث والتصفية يخصان العرض؛ التقرير والتصدير يشملان جميع الملاحظات.</p>
    <div className="payroll-toolbar"><label>نوع ملاحظات المسير<select aria-label="نوع ملاحظات المسير" value={level} onChange={event=>setLevel(event.target.value)}><option value="all">جميع الملاحظات</option><option value="blocking">يلزم تصحيحه</option><option value="review">مراجعة استرشادية</option></select></label><label>بحث في الملاحظات<input aria-label="بحث في ملاحظات المسير" type="search" value={search} onChange={event=>setSearch(event.target.value)}/></label></div>
    {!value.findings.length && <p className="payroll-notice">لا توجد ملاحظات آلية. راجع المستندات ومطابقة الصرف قبل الاعتماد.</p>}
    {value.findings.length>0 && shown.length===0 && <p role="status">لا توجد ملاحظات مطابقة للبحث والتصفية.</p>}
    <div className="payroll-review-findings">{shown.map(row=><article key={row.id} data-review-finding={row.id} data-review-level={row.level}><div><strong>{reviewLevel(row.level)}</strong><h3>{row.title}</h3><p>{row.employeeId && <bdi dir="ltr">{row.employeeId}</bdi>}{row.name && " — "+row.name}</p><p>{row.detail}</p></div><button type="button" onClick={()=>open(row.target,row.employeeId)}>فتح موضع المراجعة</button></article>)}</div>
    <h3>تسوية إجماليات الموظفين والمراكز</h3><div className="payroll-review-checks">{value.checks.map(row=><div key={row.label}><span>{row.label}</span><strong>{row.status==="matched" ? "مطابق" : row.status==="mismatch" ? "يلزم تصحيحه" : "غير متاح حتى تصحيح الحساب"}</strong></div>)}</div>
    <p>هذه المراجعة لا تتحقق من المستندات الأصلية أو إثبات الدفع البنكي. وجود الاسم نفسه بأرقام مختلفة لا يثبت تكرار الموظف.</p>
  </section>;
}
