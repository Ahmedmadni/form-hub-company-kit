import { useRef, useState } from "react";
import { bankStatusLabel, type BankReconciliation, type BankSource } from "@/lib/payroll-bank-reconciliation";

const money = (value: number) => value.toLocaleString("ar-SA-u-nu-latn", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export function PayrollBankPanel({ month, value, source, stale, ready, importFile, clear, template, exportCsv, preview }: {
  month: string; value: BankReconciliation | undefined; source: BankSource | undefined; stale: boolean; ready: boolean;
  importFile: (file?: File) => Promise<void>; clear: () => void; template: () => void; exportCsv: () => void; preview: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  return <section className="payroll-panel payroll-bank-panel no-print" aria-label="مطابقة ملف تحويل الرواتب">
    <h2>مطابقة ملف تحويل الرواتب</h2>
    <p className="payroll-info">ارفع CSV لشهر <bdi dir="ltr">{month}</bdi> بأعمدة <bdi dir="ltr">month,employee_id,amount,reference</bdi>. المطابقة بالرقم الوظيفي والمبلغ، دون الاعتماد على الاسم أو الآيبان. حوّل كشف البنك إلى هذا التنسيق محليًا بعد ربط كل حركة برقم وظيفي موثوق.</p>
    <p>الملف يُفحص في هذه الجلسة فقط ولا يُحفظ في قاعدة البيانات. تطابق الأرقام مع ملف مقدم لا يثبت أن البنك نفذ التحويل أو أن الراتب وصل؛ راجع تأكيد البنك وكشف الحساب خارج النظام.</p>
    <div className="payroll-toolbar">
      <input ref={input} className="sr-only" type="file" accept=".csv,text/csv" aria-label="اختيار ملف مطابقة التحويل CSV" onChange={event => { setError(""); void importFile(event.target.files?.[0]).catch(cause => setError(cause instanceof Error ? cause.message : "تعذر قراءة الملف")).finally(() => { if (input.current) input.current.value = ""; }); }} />
      <button type="button" onClick={() => input.current?.click()}>اختيار ملف تحويل CSV</button>
      <button type="button" onClick={template}>تنزيل قالب الأعمدة</button>
      {source && <button type="button" onClick={() => { clear(); setError(""); }}>مسح ملف الجلسة</button>}
      <button type="button" disabled={!value || !ready} onClick={exportCsv}>تصدير نتائج المطابقة CSV</button>
      <button type="button" disabled={!value || !ready} onClick={preview}>معاينة على أوراق الشركة</button>
    </div>
    {error && <p className="payroll-info" role="alert">{error}</p>}
    {stale && <p role="alert" className="payroll-info">تغير الشهر أو صافي المسير بعد اختيار الملف. أعد رفع الملف لإجراء مطابقة جديدة؛ النتائج السابقة معطلة.</p>}
    {!ready && <p className="payroll-info">راجع أخطاء المسير واحفظ تعديل الموظف المفتوح قبل الاعتماد على نتيجة المطابقة أو طباعتها.</p>}
    {source && !stale && <p role="status">الملف المختار: {source.filename} · الأسطر: {source.lineCount}. نتيجة الفحص تشمل كل موظفي الشهر وكل أسطر الملف. <span className="payroll-bank-fingerprint" dir="ltr">SHA-256: {source.sha256}</span> البصمة تعين نسخة الملف، ولا تؤكد أنه صادر من البنك.</p>}
    {value && ready && <>
      <div className="payroll-comparison-stats"><div>صافي المسير<strong>{money(value.expected)}</strong></div><div>مبلغ الملف المقدم<strong>{money(value.supplied)}</strong></div><div>الفرق (الملف − المسير)<strong>{money(value.difference)}</strong></div><div>استثناءات تحتاج مراجعة<strong>{value.exceptions}</strong></div></div>
      <p>فرق الإجمالي صفر لا يعني تطابق الموظفين. الأسطر المكررة لا تُعد مطابقة حتى لو ساوى مجموعها صافي الموظف.</p>
      <div className="payroll-table-wrap"><table><thead><tr><th>الرقم الوظيفي</th><th>الموظف</th><th>صافي المسير</th><th>مبلغ الملف</th><th>الفرق</th><th>النتيجة</th><th>أسطر الملف</th></tr></thead><tbody>
        {value.rows.map(row => <tr key={row.employeeId} data-bank-status={row.status}><td>{row.employeeId}</td><td>{row.name}</td><td>{money(row.expected)}</td><td>{money(row.supplied)}</td><td>{money(row.difference)}</td><td>{bankStatusLabel(row.status)}</td><td>{row.lines.join("، ") || "—"}</td></tr>)}
      </tbody><tfoot><tr><th colSpan={2}>الإجمالي</th><td>{money(value.expected)}</td><td>{money(value.supplied)}</td><td>{money(value.difference)}</td><td>{value.exceptions} استثناء</td><td /></tr></tfoot></table></div>
    </>}
  </section>;
}
