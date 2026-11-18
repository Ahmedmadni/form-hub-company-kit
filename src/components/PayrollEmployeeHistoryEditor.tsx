import { PayrollInsuranceEditor } from "./PayrollInsuranceEditor";
import { useState, type ReactNode } from "react";
import type { PayrollInput } from "@/lib/payroll-costs";
import type { RegisteredEmployee } from "@/lib/payroll-register";
import { employeeForMonth, scheduleEmployeeRevision } from "@/lib/payroll-employment";
const fields = [["basic","الراتب الأساسي"],["housing","بدل السكن"],["transport","بدل النقل"],["otherAllowance","بدلات أخرى"],["employeeInsurance","تأمينات الموظف"],["medical","التأمين الطبي"],["employerInsurance","تأمينات الشركة"],["airfare","تذاكر الطيران"],["eosAccrual","مخصص نهاية الخدمة"],["leaveAccrual","مخصص الإجازة"]] as const;
export function PayrollEmployeeHistoryEditor({ item, month, save, department }: { item: RegisteredEmployee; month: string; save: (item: RegisteredEmployee) => void;
  department: (value: string, change: (value: string) => void) => ReactNode }) {
  const [effectiveMonth, setMonth] = useState(month);
  const [employee, setEmployee] = useState(employeeForMonth(item, month).employee);
  const [employment, setEmployment] = useState(item.employment ?? { startDate: "", endDate: "" });
  const [reason, setReason] = useState(""); const [message, setMessage] = useState("");
  const change = (key: keyof PayrollInput, value: string) => setEmployee(previous => ({ ...previous, [key]: value }));
  return <details className="payroll-employee-history"><summary>بيانات مؤرخة — {item.employee.id}</summary>
    <p className="payroll-info">حدد شهر السريان واحفظ التغيير بسبب واضح. يُستخدم عند إنشاء مسير جديد؛ المسيرات الموجودة تحتفظ ببياناتها. حفظ تغيير للشهر نفسه يستبدل نقطة السريان مع الاحتفاظ بأثر التعديل في سجل الخادم. التواريخ الفارغة تعني أن تاريخ العمل لم يُحدد.</p>
    <form onSubmit={event => { event.preventDefault(); try {
      save(scheduleEmployeeRevision(item, employee, effectiveMonth, reason, employment)); setReason(""); setMessage("حُفظ التغيير المؤرخ لإنشاء الأشهر الجديدة. راجع حالة الحفظ السحابي أعلى الصفحة.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "راجع البيانات"); } }}>
      <div className="payroll-fields"><label>شهر سريان التغيير<input type="month" required aria-label={`سريان بيانات ${item.employee.id}`} value={effectiveMonth} onChange={event => { setMonth(event.target.value); setEmployee(employeeForMonth(item, event.target.value).employee); }} /></label>
        <label>سبب التغيير<input required minLength={3} maxLength={200} aria-label={`سبب تغيير ${item.employee.id}`} value={reason} onChange={event => setReason(event.target.value)} /></label>
        <label>تاريخ المباشرة<input type="date" aria-label={`مباشرة ${item.employee.id}`} value={employment.startDate} onChange={event => setEmployment(previous => ({ ...previous, startDate: event.target.value }))} /></label>
        <label>آخر يوم عمل<input type="date" aria-label={`انتهاء ${item.employee.id}`} value={employment.endDate} onChange={event => setEmployment(previous => ({ ...previous, endDate: event.target.value }))} /></label>
        <label>اسم الموظف<input required maxLength={499} aria-label={`الاسم المؤرخ ${item.employee.id}`} value={employee.name} onChange={event => change("name",event.target.value)} /></label>
        <label>المسمى الوظيفي<input aria-label={`المسمى المؤرخ ${item.employee.id}`} value={employee.jobTitle} onChange={event => change("jobTitle",event.target.value)} /></label>
        {department(employee.department, value => change("department",value))}
        <label>المشروع<input aria-label={`المشروع المؤرخ ${item.employee.id}`} value={employee.project} onChange={event => change("project",event.target.value)} /></label>
        <label>الجنسية<select aria-label={`الجنسية المؤرخة ${item.employee.id}`} value={employee.nationality ?? "unknown"} onChange={event => change("nationality",event.target.value)}><option value="unknown">غير محدد</option><option value="saudi">سعودي</option><option value="non-saudi">غير سعودي</option></select></label>
        {fields.filter(([key]) => !employee.insurance || !["employeeInsurance", "employerInsurance"].includes(key)).map(([key,label]) => <label key={key}>{label}<input inputMode="decimal" aria-label={`${label} المؤرخ ${item.employee.id}`} value={employee[key]} onChange={event => change(key,event.target.value)} /></label>)}
      </div><PayrollInsuranceEditor employee={employee} onChange={setEmployee} /><button type="submit" aria-label={`حفظ بيانات مؤرخة ${item.employee.id}`}>حفظ التغيير المؤرخ</button>
    </form>{message && <p role="status" className="payroll-info">{message}</p>}
    <div className="payroll-table-wrap"><table><thead><tr><th>السريان</th><th>السبب</th><th>الأساسي</th><th>الإدارة</th><th>المشروع</th><th>الطبي</th><th>التذاكر</th></tr></thead><tbody>
      {(item.revisions ?? []).map(row => <tr key={row.effectiveMonth}><td>{row.effectiveMonth}</td><td>{row.reason}</td><td>{row.employee.basic}</td><td>{row.employee.department}</td><td>{row.employee.project}</td><td>{row.employee.medical}</td><td>{row.employee.airfare}</td></tr>)}
    </tbody></table></div>
  </details>;
}
