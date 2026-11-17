import { useState } from "react";
import type { PayrollCloud } from "./PayrollCloudGate";
import { payrollPeriodClosed, payrollAuditLabels, payrollAuditDifferences } from "@/lib/payroll-governance";
import { loadCloudPayrollCloseSnapshot, loadCloudPayrollAuditDetails } from "@/lib/payroll-cloud";

const date = (value: string) => new Date(value).toLocaleString("ar-SA-u-ca-gregory-nu-latn", { timeZone: "Asia/Riyadh" });
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function PayrollGovernancePanel({ cloud, month, canClose, transition }: {
  cloud: PayrollCloud; month: string; canClose: boolean; transition: (close: boolean, reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const closed = payrollPeriodClosed(cloud.governance, month);
  const control = cloud.governance?.controls.find(row => row.month === month);
  const work = async (action: () => Promise<void>, success: string) => {
    if (busy) return; setBusy(true); setMessage("");
    try { await action(); setMessage(success); }
    catch (error) { setMessage(error instanceof Error ? error.message : "تعذرت العملية؛ أعد تحميل البيانات."); }
    finally { setBusy(false); }
  };
  return <section className="payroll-panel no-print" aria-label="إقفال المسير وسجل التعديلات">
    <div className="payroll-summary-heading"><h2>حالة مسير {month}</h2><strong data-period-status>{closed ? "مقفل" : "مسودة"}</strong></div>
    {!cloud.governance ? <p className="payroll-info">إقفال المسير يحتاج استكمال تحديث قاعدة البيانات؛ لا يوجد تأكيد إقفال لهذا الشهر.</p> : <>
      <p className="payroll-info">الإقفال يحفظ نسخة نهائية ويمنع تعديل الشهر واستيراد بديل أو تغيير أقساطه على الخادم. إعادة الفتح للمخول تُسجل بسبب. حالة الإقفال مستقلة عن ملفات JSON المستوردة، ولا تعني صرف الرواتب بنكيًا.</p>
      {control && <p>آخر إجراء: {date(control.changed_at)} — {control.reason}. عدد إصدارات الإقفال: {control.revision}.</p>}
      <form onSubmit={event => { event.preventDefault(); void work(async () => {
        await transition(!closed, reason); setReason("");
      }, closed ? "أُعيد فتح الشهر وسُجل السبب. النسخ السابقة محفوظة." : "أُقفل الشهر وحُفظت نسخته على الخادم."); }}>
        <fieldset disabled={busy}><div className="payroll-fields"><label>سبب الإجراء<input aria-label="سبب إقفال المسير أو إعادة فتحه" required minLength={3} maxLength={200} value={reason} onChange={event => setReason(event.target.value)} placeholder={closed ? "سبب إعادة فتح الشهر" : "سبب إقفال الشهر"} /></label></div>
          <button type="submit" disabled={!closed && !canClose}>{closed ? "إعادة فتح المسير" : "إقفال مسير الشهر"}</button>
          {!closed && !canClose && <p className="payroll-info">أكمل المراجعة واحفظ بند الموظف المفتوح قبل الإقفال.</p>}
        </fieldset></form>
      <details className="payroll-governance-history"><summary>سجل التعديلات والإقفالات</summary>
        <p className="payroll-info">آخر 50 عملية مسجلة من الخادم. تفاصيل التعديل تشمل القيم السابقة واللاحقة. نسخة الإقفال تحتوي سجل الموظفين والمسيرات والسلف كاملًا وقت الإقفال؛ راجع أثرها قبل أي استعادة.</p>
        <button type="button" disabled={busy} onClick={() => void work(cloud.refreshGovernance, "حُدّث سجل التعديلات.")}>تحديث سجل التعديلات</button>
        <div className="payroll-table-wrap advances-table"><table aria-label="تاريخ تعديلات المسيرات"><thead><tr><th>التوقيت</th><th>المستخدم</th><th>الإجراء</th><th>النطاق</th><th>السبب</th><th>النسخة</th><th>المراجعة</th></tr></thead><tbody>
          {cloud.governance.events.map(event => <tr key={event.id}><td>{date(event.created_at)}</td><td>{event.actor_email ?? "حساب سابق"}</td>
            <td>{event.action === "save" ? "تعديل بيانات" : event.action === "close" ? "إقفال" : "إعادة فتح"}</td>
            <td>{[event.month, ...event.months, ...event.sections.map(section => payrollAuditLabels[section] ?? section)].filter(Boolean).join("، ")}</td><td>{event.reason || "حفظ تعديل"}</td><td>{event.version}</td>
            <td>{event.action === "close" ? <button type="button" disabled={busy} aria-label={`تنزيل نسخة الإقفال ${event.id}`} onClick={() => void work(async () => {
              const snapshot = await loadCloudPayrollCloseSnapshot(event.id); download(`payroll-closed-${event.month}-${event.id}.json`, JSON.stringify(snapshot, null, 2), "application/json;charset=utf-8");
            }, "نُزلت نسخة الإقفال للمراجعة؛ لم تُستبدل البيانات الحالية.")}>نسخة الإقفال</button> : event.action === "save" && <button type="button" disabled={busy} aria-label={`تصدير تفاصيل التعديل ${event.id}`} onClick={() => void work(async () => {
              const differences = payrollAuditDifferences(await loadCloudPayrollAuditDetails(event.id));
              const rows = [["الحقل", "القيمة السابقة", "القيمة اللاحقة"], ...differences.map(row => [row.field, row.before, row.after])];
              const csv = "\uFEFF" + rows.map(row => row.map(value => '"' + (/^[=+@\-\t\r]/.test(value.trimStart()) ? "'" + value : value).replaceAll('"', '""') + '"').join(",")).join("\r\n");
              download(`payroll-change-${event.id}.csv`, csv, "text/csv;charset=utf-8");
            }, "نُزلت تفاصيل التعديل بالقيم السابقة واللاحقة.")}>تفاصيل التعديل CSV</button>}</td></tr>)}
        </tbody></table></div>
      </details>
    </>}
    {busy && <p role="status">جارٍ تأكيد العملية على الخادم…</p>}
    {message && <p className="payroll-notice" role="status">{message}</p>}
  </section>;
}
