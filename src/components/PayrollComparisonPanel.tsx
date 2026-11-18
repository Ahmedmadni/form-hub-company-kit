import { useState } from "react";
import { comparisonStatus, type PayrollComparison } from "@/lib/payroll-comparison";
const amount=(value:number)=>value.toLocaleString("ar-SA-u-nu-latn",{minimumFractionDigits:2,maximumFractionDigits:2});
export function PayrollComparisonPanel({value,baseline,choices,choose,editing,preview,exportCsv,currentClosed,baselineClosed}:{
  value:PayrollComparison;baseline:string;choices:string[];choose:(month:string)=>void;editing:boolean;preview:()=>void;exportCsv:(scope:"employees"|"centers"|"bridge")=>void;currentClosed:boolean;baselineClosed:boolean;
}) {
  const [search,setSearch]=useState(""),[changedOnly,setChangedOnly]=useState(true),[selected,setSelected]=useState("");
  const ready=value.valid && !editing;
  const person=value.valid ? value.rows.find(row=>row.id===selected) : undefined;
  return <section className="payroll-panel payroll-comparison-panel no-print" aria-label="مقارنة المسيرات الشهرية">
    <h2>مقارنة المسيرات الشهرية</h2>
    <div className="payroll-toolbar"><label>شهر المقارنة<select aria-label="شهر المقارنة" value={baseline} onChange={event=>choose(event.target.value)}>
      {!choices.includes(baseline) && <option value={baseline}>{baseline || "غير محدد"} — لا يوجد مسير محفوظ</option>}
      {choices.map(month=><option key={month} value={month}>{month}</option>)}</select></label>
      <button type="button" disabled={!ready} onClick={preview}>معاينة المقارنة على أوراق الشركة</button>
      <button type="button" disabled={!ready} onClick={()=>exportCsv("employees")}>تصدير فروق الموظفين CSV</button>
    </div>
    <p className="payroll-info">الحالي: <bdi dir="ltr">{value.currentMonth}</bdi> ({currentClosed ? "مقفل" : "مسودة"}) مقابل <bdi dir="ltr">{baseline}</bdi> ({baselineClosed ? "مقفل" : "مسودة"}). المقارنة تقرأ بيانات الشهرين ولا تنقل أو تعدّل صفوفًا. راجع حالة الحفظ السحابي قبل التصدير.</p>
    <p>المطابقة بالرقم الوظيفي. إضافة صف أو غيابه عن المسير لا يثبت تعيين الموظف أو انتهاء خدمته؛ تغيير الرقم قد يظهر إضافة واستبعادًا. تغير المسميات قد يظهر إدارة أو مشروعًا كسطرين.</p>
    {editing && <p role="alert" className="payroll-info">احفظ بند الموظف المفتوح أو ألغِ تعديله قبل تصدير المقارنة أو طباعتها.</p>}
    {!value.valid ? <div className="payroll-issues" role="status"><strong>المقارنة غير جاهزة</strong><ul>{value.issues.map((issue,index)=><li key={index}>{issue}</li>)}</ul></div> : <>
      <div className="payroll-comparison-stats"><div>الموجودون في الشهرين<strong>{value.rows.filter(row=>row.status==="continuing").length}</strong></div><div>صفوف أضيفت<strong>{value.rows.filter(row=>row.status==="added").length}</strong></div><div>صفوف غير مدرجة حاليًا<strong>{value.rows.filter(row=>row.status==="removed").length}</strong></div></div>
      {value.contextChanges.length>0 && <ul className="payroll-info">{value.contextChanges.map((text,index)=><li key={index}>{text}</li>)}</ul>}
      <div className="payroll-table-wrap payroll-comparison-overview"><table><thead><tr><th>البند</th><th>المرجعي</th><th>الحالي</th><th>الفرق</th></tr></thead><tbody>
        {([['gross','الاستحقاقات'],['absence','خصم الغياب'],['deductions','الخصومات'],['net','صافي الرواتب'],['extras','تكاليف الشركة الأخرى'],['cost','التكلفة بعد الغياب']] as const).map(([key,label])=><tr key={key} data-comparison-total={key}><th>{label}</th><td>{amount(value.previous[key])}</td><td>{amount(value.current[key])}</td><td>{amount(value.delta[key])}</td></tr>)}
      </tbody></table></div>
      <h3>تفسير الفرق وتسويته</h3><p>الأثر الموجب زيادة والسالب انخفاض. الصفوف المضافة والمستبعدة مستقلة؛ بقية البنود تخص الموظفين الموجودين في الشهرين. مجموع كل عمود يطابق الفرق الإجمالي.</p>
      <div className="payroll-table-wrap payroll-comparison-bridge"><table><thead><tr><th>البند</th><th>أثر الصافي</th><th>أثر التكلفة</th></tr></thead><tbody>
        {value.bridge.filter(row=>row.net!==0 || row.cost!==0).map(row=><tr key={row.key} data-comparison-bridge={row.key}><th>{row.label}</th><td>{amount(row.net)}</td><td>{amount(row.cost)}</td></tr>)}
      </tbody><tfoot><tr><th>فرق الشهرين — مطابق</th><td>{amount(value.delta.net)}</td><td>{amount(value.delta.cost)}</td></tr></tfoot></table></div>
      <button type="button" disabled={!ready} onClick={()=>exportCsv("bridge")}>تصدير تفسير الفروق CSV</button>
      <h3>تفاصيل الموظفين</h3><div className="payroll-toolbar"><label>بحث في المقارنة<input aria-label="بحث في المقارنة" type="search" value={search} onChange={event=>setSearch(event.target.value)}/></label><label className="payroll-comparison-check"><input type="checkbox" aria-label="إظهار الصفوف المتغيرة فقط" checked={changedOnly} onChange={event=>setChangedOnly(event.target.checked)}/>الصفوف المتغيرة فقط</label></div>
      <p>البحث يرشح العرض فقط؛ التصدير والطباعة يشملان المقارنة كاملة. الشرطة تعني أن الموظف غير مدرج في ذلك المسير.</p>
      <div className="payroll-table-wrap"><table className="payroll-comparison-people"><thead><tr><th>الرقم</th><th>الاسم المرجعي</th><th>الاسم الحالي</th><th>وضع الصف</th><th>الصافي المرجعي</th><th>الصافي الحالي</th><th>فرق الصافي</th><th>التكلفة المرجعية</th><th>التكلفة الحالية</th><th>فرق التكلفة</th><th>ملاحظات</th><th>التفصيل</th></tr></thead><tbody>
        {value.rows.filter(row=>(!changedOnly || row.changed) && [row.id,row.previous?.name,row.current?.name,row.previous?.department,row.current?.department,row.previous?.project,row.current?.project].join(" ").toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).map(row=><tr key={row.id} data-comparison-employee={row.id}><td>{row.id}</td><td>{row.previous?.name??"—"}</td><td>{row.current?.name??"—"}</td><td>{comparisonStatus(row.status)}</td><td>{row.previous ? amount(row.previous.net) : "—"}</td><td>{row.current ? amount(row.current.net) : "—"}</td><td>{amount(row.netDelta)}</td><td>{row.previous ? amount(row.previous.companyCost) : "—"}</td><td>{row.current ? amount(row.current.companyCost) : "—"}</td><td>{amount(row.costDelta)}</td><td>{row.notes.join("؛ ")||"—"}</td><td><button type="button" aria-label={`تفصيل فروق ${row.id}`} onClick={()=>setSelected(row.id)}>عرض البنود</button></td></tr>)}
      </tbody></table></div>
      {person && <section className="payroll-comparison-details" aria-label={`تفصيل فروق ${person.id}`}><h3>تفصيل فروق {person.id} — {person.current?.name??person.previous?.name}</h3><p>هذه مقارنة بنود تتضمن إجماليات وأجزاء منها؛ جدول تفسير الفرق أعلاه هو جدول التسوية القابل للجمع.</p><div className="payroll-table-wrap"><table><thead><tr><th>البند</th><th>المرجعي</th><th>الحالي</th><th>الفرق</th></tr></thead><tbody>{person.details.map(row=><tr key={row.label}><th>{row.label}</th><td>{person.previous ? amount(row.previous) : "—"}</td><td>{person.current ? amount(row.current) : "—"}</td><td>{amount(row.delta)}</td></tr>)}</tbody></table></div><button type="button" onClick={()=>setSelected("")}>إغلاق التفصيل</button></section>}
      <h3>الإدارات والمشاريع</h3><p>انتقال التكلفة بين مركزين قد ينتج فرقًا موجبًا وسالبًا مع بقاء إجمالي الشركة ثابتًا. المقارنة بحسب المسميات المحفوظة؛ راجع توحيدها قبل تفسير الفروق.</p>
      <div className="payroll-table-wrap"><table><thead><tr><th>الإدارة</th><th>المشروع</th><th>الصافي المرجعي</th><th>الصافي الحالي</th><th>فرق الصافي</th><th>التكلفة المرجعية</th><th>التكلفة الحالية</th><th>فرق التكلفة</th></tr></thead><tbody>{value.centers.map((row,index)=><tr key={index}><td>{row.department||"—"}</td><td>{row.project||"—"}</td><td>{amount(row.previousNet)}</td><td>{amount(row.currentNet)}</td><td>{amount(row.netDelta)}</td><td>{amount(row.previousCost)}</td><td>{amount(row.currentCost)}</td><td>{amount(row.costDelta)}</td></tr>)}</tbody><tfoot><tr><th colSpan={4}>الإجمالي — مطابق</th><td>{amount(value.delta.net)}</td><td colSpan={2}/><td>{amount(value.delta.cost)}</td></tr></tfoot></table></div>
      <button type="button" disabled={!ready} onClick={()=>exportCsv("centers")}>تصدير فروق المراكز CSV</button>
    </>}
  </section>;
}
