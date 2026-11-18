import type { PayrollInput } from "@/lib/payroll-costs";
import { insuranceAmounts, withInsurance } from "@/lib/payroll-insurance";

export function PayrollInsuranceEditor({ employee, onChange }: { employee: PayrollInput; onChange: (employee: PayrollInput) => void }) {
  const config = employee.insurance, calculated = insuranceAmounts(config);
  return <section className="payroll-insurance-editor" aria-label={`إعداد احتساب التأمينات ${employee.id}`}>
    <h3>احتساب التأمينات الاجتماعية</h3>
    <label>طريقة الاحتساب<select aria-label={`طريقة التأمينات ${employee.id}`} value={config ? "percentage" : "manual"}
      onChange={event => onChange(withInsurance(employee, event.target.value === "manual" ? undefined : {
        mode: "percentage", wage: "", employeeRate: "", employerRate: "",
      }))}><option value="manual">مبلغ يدوي — كما في البيانات الحالية</option><option value="percentage">آلي — الأجر المسجل × النسبة</option></select></label>
    {config && <><div className="payroll-fields">{([['wage','الأجر الخاضع للاشتراك'],['employeeRate','حصة الموظف %'],['employerRate','حصة الشركة %']] as const).map(([key,label]) =>
      <label key={key}>{label}<input inputMode="decimal" aria-label={`${label} ${employee.id}`} value={config[key]}
        onChange={event => onChange(withInsurance(employee, { ...config, [key]: event.target.value }))} /></label>)}</div>
      <p role="status">{calculated ? `حصة الموظف: ${calculated.employee.toFixed(2)} ر.س — حصة الشركة: ${calculated.employer.toFixed(2)} ر.س` : "أدخل الأجر ونسبتي الاشتراك؛ اكتب 0 للحصة غير المطبقة."}</p>
    </>}
    <p>استخدم الأجر الخاضع والنسب المطابقة لسجل الموظف في التأمينات وشهر المسير. تختلف النسب حسب النظام التأميني وتاريخ الاشتراك؛ لا تُستنتج من الجنسية. لا تُخفض الحصص تلقائيًا بسبب الغياب. حصة الموظف تُخصم من الراتب، وحصة الشركة تُضاف للتكلفة فقط.</p>
    <a href="https://awareness.gosi.gov.sa/businessJourney.html" target="_blank" rel="noreferrer">مرجع التأمينات الاجتماعية</a>
  </section>;
}
