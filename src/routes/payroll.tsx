import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { AppHeader } from "@/components/Brand";
import { calculatePayroll, type PayrollInput, type ResidencyExpense, type CostAllocation, type CostSummary } from "@/lib/payroll-costs";
import { importPayrollXlsx } from "@/lib/payroll-import";

export const Route = createFileRoute("/payroll")({
  head: () => ({ meta: [{ title: "مسير الرواتب وتوزيع التكاليف | الأسطول الآلي" }] }),
  component: PayrollWorkspace,
});

const blankEmployee = (): PayrollInput => ({ id: "", name: "", jobTitle: "", department: "", project: "",
  basic: "0", housing: "0", transport: "0", otherAllowance: "0", overtime: "0", employeeInsurance: "0",
  absenceDays: "0", advances: "0", penalties: "0", otherDeduction: "0", eosAccrual: "0",
  leaveAccrual: "0", medical: "0", employerInsurance: "0", airfare: "0" });
const blankExpense = (): ResidencyExpense => ({ employeeId: "", reference: "", amount: "0", coverageStart: "", coverageEnd: "" });
const blankAllocation = (): CostAllocation => ({ employeeId: "", department: "", project: "", percent: "100" });
type State = { month: string; daysInPeriod: string; employees: PayrollInput[]; residencyExpenses: ResidencyExpense[]; allocations: CostAllocation[] };
type Tab = "payroll" | "residency" | "allocation" | "summary";
const initial = (): State => ({ month: new Date().toISOString().slice(0, 7), daysInPeriod: "30", employees: [], residencyExpenses: [], allocations: [] });
const display = (value: number) => value.toLocaleString("ar-SA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const download = (filename: string, mime: string, content: string) => {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
};
const csv = (rows: (string | number)[][]) => "\uFEFF" + rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
const fields = [
  ["basic", "الأساسي"], ["housing", "بدل السكن"], ["transport", "بدل النقل"], ["otherAllowance", "بدلات أخرى"],
  ["overtime", "إضافي وحوافز"], ["absenceDays", "أيام الغياب"], ["employeeInsurance", "تأمينات الموظف"],
  ["advances", "قسط السلفة"], ["penalties", "جزاءات"], ["otherDeduction", "خصومات أخرى"],
  ["eosAccrual", "مخصص نهاية الخدمة"], ["leaveAccrual", "مخصص الإجازة"], ["medical", "التأمين الطبي"],
  ["employerInsurance", "تأمينات الشركة"], ["airfare", "تذاكر الطيران"],
] as const satisfies readonly (readonly [keyof PayrollInput, string])[];
const sum = (values: number[]) => Math.round(values.reduce((total, value) => total + value, 0) * 100) / 100;
const grouped = (items: CostSummary[], key: "department" | "project"): CostSummary[] => {
  const map = new Map<string, CostSummary>();
  for (const row of items) {
    const label = row[key] || "غير محدد";
    const current = map.get(label) ?? { ...row, department: key === "department" ? label : "", project: key === "project" ? label : "",
      employees: 0, gross: 0, deductions: 0, absenceDeduction: 0, net: 0, residency: 0, eosAccrual: 0, leaveAccrual: 0,
      medical: 0, employerInsurance: 0, airfare: 0, employerExtras: 0, nominalCompanyCost: 0, companyCost: 0 };
    for (const column of ["employees", "gross", "deductions", "absenceDeduction", "net", "residency", "eosAccrual", "leaveAccrual",
      "medical", "employerInsurance", "airfare", "employerExtras", "nominalCompanyCost", "companyCost"] as const) current[column] += row[column];
    map.set(label, current);
  }
  return [...map.values()];
};

function PayrollWorkspace() {
  const [data, setData] = useState<State>(initial);
  const [tab, setTab] = useState<Tab>("payroll");
  const [notice, setNotice] = useState("");
  const uploadRef = useRef<HTMLInputElement>(null);
  const result = useMemo(() => calculatePayroll(data), [data]);
  const valid = data.employees.length > 0 && result.issues.length === 0;
  const updateList = <K extends "employees" | "residencyExpenses" | "allocations">(key: K, index: number, patch: Partial<State[K][number]>) => {
    setData(previous => ({ ...previous, [key]: previous[key].map((item, at) => at === index ? { ...item, ...patch } : item) }));
  };
  const remove = (key: "employees" | "residencyExpenses" | "allocations", index: number) =>
    setData(previous => ({ ...previous, [key]: previous[key].filter((_, at) => at !== index) }));
  const importFile = async (file?: File) => {
    if (!file) return;
    try {
      if (file.name.toLowerCase().endsWith(".xlsx")) {
        const employees = await importPayrollXlsx(file);
        setData(previous => ({ ...previous, employees, allocations: [], residencyExpenses: [] }));
        setNotice(`استوردت ${employees.length} موظفًا. راجع المبالغ ومراكز التكلفة، ثم أضف مصروفات الإقامة الموثقة. لم تُستورد الهوية أو الآيبان أو رسوم الإقامة الشهرية المحسوبة في الملف.`);
      } else if (file.name.toLowerCase().endsWith(".json")) {
        if (file.size > 15_000_000) throw new Error("الملف كبير جدًا");
        const saved: unknown = JSON.parse(await file.text());
        if (!saved || typeof saved !== "object" || !("version" in saved) || saved.version !== 1 || !("data" in saved) ||
          !saved.data || typeof saved.data !== "object" || !("employees" in saved.data) || !Array.isArray(saved.data.employees) ||
          !("residencyExpenses" in saved.data) || !Array.isArray(saved.data.residencyExpenses) ||
          !("allocations" in saved.data) || !Array.isArray(saved.data.allocations) || saved.data.employees.length > 3000)
          throw new Error("نسخة الاحتياط لا تطابق تنسيق المسير");
        const imported = saved.data as State;
        const hasStringFields = (value: unknown, keys: string[]) => Boolean(value && typeof value === "object" && !Array.isArray(value) &&
          keys.every(key => typeof (value as Record<string, unknown>)[key] === "string" && String((value as Record<string, unknown>)[key]).length < 500));
        if (typeof imported.month !== "string" || typeof imported.daysInPeriod !== "string" ||
          imported.residencyExpenses.length > 10000 || imported.allocations.length > 10000 ||
          !imported.employees.every(value => hasStringFields(value, Object.keys(blankEmployee()))) ||
          !imported.residencyExpenses.every(value => hasStringFields(value, Object.keys(blankExpense()))) ||
          !imported.allocations.every(value => hasStringFields(value, Object.keys(blankAllocation()))))
          throw new Error("حقول نسخة الاحتياط غير صالحة");
        setData(imported);
        setNotice("تم استيراد نسخة العمل. راجع التنبيهات قبل تصدير التقارير.");
      } else throw new Error("اختر ملف FIN-PY-01.xlsx أو نسخة JSON من هذا القسم");
    } catch (error) { setNotice(error instanceof Error ? error.message : "تعذر استيراد الملف"); }
    if (uploadRef.current) uploadRef.current.value = "";
  };
  const exportCsv = (scope: "payroll" | "centers" | "departments" | "projects") => {
    if (!valid) { setNotice("أكمل البيانات وعالج التنبيهات قبل تصدير المسير والملخص."); return; }
    const summary = scope === "centers" ? result.summaries : grouped(result.summaries, scope === "projects" ? "project" : "department");
    const rows: (string | number)[][] = scope === "payroll"
      ? [["الرقم الوظيفي", "الاسم", "المسمى", "الإدارة", "المشروع", "الاستحقاقات", "الخصومات", "صافي الراتب", "خصم الغياب", "مصروف الإقامة للفترة", "مخصص نهاية الخدمة", "مخصص الإجازة", "التأمين الطبي", "تأمينات الشركة", "التذاكر", "التكلفة الاسمية", "التكلفة بعد الغياب"],
        ...result.rows.map(row => [row.id, row.name, row.jobTitle, row.department, row.project, row.gross, row.deductions, row.net,
          row.absenceDeduction, row.residency, row.eosAccrual, row.leaveAccrual, row.medical, row.employerInsurance, row.airfare, row.nominalCompanyCost, row.companyCost])]
      : [["الإدارة", "المشروع", "العمالة المكافئة", "الاستحقاقات", "الخصومات", "صافي الرواتب", "خصم الغياب", "الإقامة", "نهاية الخدمة", "الإجازات", "التأمين الطبي", "تأمينات الشركة", "التذاكر", "التكلفة الاسمية", "التكلفة بعد الغياب"],
        ...summary.map(row => [row.department, row.project, row.employees, row.gross, row.deductions, row.net, row.absenceDeduction, row.residency,
          row.eosAccrual, row.leaveAccrual, row.medical, row.employerInsurance, row.airfare, row.nominalCompanyCost, row.companyCost])];
    download(`FIN-PY-01-${scope}-${data.month}.csv`, "text/csv;charset=utf-8", csv(rows));
  };
  const total = { gross: sum(result.rows.map(row => row.gross)), net: sum(result.rows.map(row => row.net)),
    extras: sum(result.rows.map(row => row.employerExtras)), nominal: sum(result.rows.map(row => row.nominalCompanyCost)), cost: sum(result.rows.map(row => row.companyCost)) };

  return <div className="min-h-screen bg-background" dir="rtl">
    <AppHeader />
    <main className="payroll-workspace" id="main-content">
      <div className="payroll-head no-print">
        <div><Link to="/">مكتبة النماذج</Link><span> / المالية والموارد البشرية</span><h1>مسير الرواتب ومراكز التكلفة</h1>
          <p>مسير شهري، مصروفات إقامة مؤيدة بالمراجع، وتوزيع تكلفة العاملين على الإدارات والمشاريع.</p></div>
        <span className="payroll-code">FIN-PY-01</span>
      </div>
      <div className="payroll-toolbar no-print">
        <label>شهر المسير<input aria-label="شهر المسير" type="month" value={data.month} onChange={event => setData(previous => ({ ...previous, month: event.target.value }))} /></label>
        <label>أيام احتساب الغياب<input aria-label="أيام احتساب الغياب" type="number" min="1" max="31" value={data.daysInPeriod}
          onChange={event => setData(previous => ({ ...previous, daysInPeriod: event.target.value }))} /></label>
        <input ref={uploadRef} className="sr-only" type="file" accept=".xlsx,.json" aria-label="استيراد مسير أو نسخة احتياط" onChange={event => void importFile(event.target.files?.[0])} />
        <button type="button" onClick={() => uploadRef.current?.click()}>استيراد Excel / JSON</button>
        <button type="button" onClick={() => download(`FIN-PY-01-backup-${data.month}.json`, "application/json;charset=utf-8",
          JSON.stringify({ version: 1, data }, null, 2))}>حفظ نسخة عمل JSON</button>
      </div>
      <p className="payroll-info no-print">يعمل القسم على الجهاز الحالي أثناء فتح الصفحة. حمّل نسخة JSON قبل إغلاقها لاستكمال العمل لاحقًا، واحفظها في مكان آمن لاحتوائها على أسماء ورواتب. لا تُرسل بيانات المسير إلى خادم التطبيق.</p>
      {notice && <p className="payroll-notice no-print" role="status">{notice}</p>}
      <nav className="payroll-tabs no-print" aria-label="أقسام مسير الرواتب">
        {([['payroll', 'المسير'], ['residency', 'الإقامات'], ['allocation', 'التوزيع'], ['summary', 'الملخصات']] as const).map(([id, label]) =>
          <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>{label}</button>)}
      </nav>
      {result.issues.length > 0 && <section className="payroll-issues no-print" aria-label="تنبيهات مراجعة المسير"><strong>{result.issues.length} تنبيه للمراجعة</strong>
        <ul>{result.issues.slice(0, 20).map(issue => <li key={issue.code}>{issue.employeeId && `${issue.employeeId}: `}{issue.message}</li>)}</ul>
        {result.issues.length > 20 && <p>هناك تنبيهات إضافية. راجع البيانات والمراكز قبل التصدير.</p>}
      </section>}
      {tab === "payroll" && <section className="payroll-panel no-print"><div className="payroll-section-heading"><div><h2>بيانات مسير الرواتب</h2><p>يمكن الاستيراد من ملف FIN-PY-01 أو إضافة الموظفين يدويًا. السلف والتأمينات المخصومة من الموظف لا تخفض مصروف راتبه؛ أثر الغياب غير المدفوع يظهر مستقلاً في تكلفة الشركة.</p></div>
        <button type="button" onClick={() => setData(previous => ({ ...previous, employees: [...previous.employees, blankEmployee()] }))}>+ إضافة موظف</button></div>
        {data.employees.length === 0 && <p className="payroll-empty">ابدأ بإضافة موظف أو استيراد ملف مسير الرواتب.</p>}
        {data.employees.map((employee, index) => <details className="payroll-person" key={index} open={data.employees.length < 4}>
          <summary>{employee.name || `موظف جديد ${index + 1}`} <span>{employee.id} · {employee.department || employee.project}</span></summary>
          <div className="payroll-fields">
            {([['id', 'الرقم الوظيفي'], ['name', 'اسم الموظف'], ['jobTitle', 'المسمى الوظيفي'], ['department', 'الإدارة'], ['project', 'المشروع']] as const)
              .map(([key, label]) => <label key={key}>{label}<input value={employee[key]} onChange={event => updateList("employees", index, { [key]: event.target.value })} /></label>)}
            {fields.map(([key, label]) => <label key={key}>{label}<input inputMode="decimal" value={employee[key]} onChange={event => updateList("employees", index, { [key]: event.target.value })} /></label>)}
          </div>
          {result.rows.find(row => row.id === employee.id && employee.id) && <p className="payroll-person-total">صافي الراتب: {display(result.rows.find(row => row.id === employee.id)!.net)} ر.س · تكلفة الشركة: {display(result.rows.find(row => row.id === employee.id)!.companyCost)} ر.س</p>}
          <button type="button" className="payroll-remove" onClick={() => remove("employees", index)}>حذف الموظف</button>
        </details>)}
      </section>}
      {tab === "residency" && <section className="payroll-panel no-print"><div className="payroll-section-heading"><div><h2>توزيع مصاريف الإقامات</h2>
        <p>أدخل الرسم الفعلي المدفوع ومرجعه وتاريخ بدء وانتهاء تغطيته. يوزع على أيام التغطية؛ يظهر نصيب شهر المسير في تكلفة الموظف.</p></div>
        <button type="button" onClick={() => setData(previous => ({ ...previous, residencyExpenses: [...previous.residencyExpenses, blankExpense()] }))}>+ إضافة مصروف</button></div>
        <p className="payroll-info">الرسم المدفوع نقديًا لا يعني تحميله كاملًا على هذا الشهر. لا تستورد قيمة الإقامة الشهرية المحسوبة من المصنف بوصفها دفعة جديدة.</p>
        {data.residencyExpenses.map((expense, index) => <div className="payroll-item" key={index}><div className="payroll-fields">
          {([['employeeId', 'الرقم الوظيفي'], ['reference', 'مرجع السداد'], ['amount', 'المبلغ الفعلي']] as const).map(([key, label]) =>
            <label key={key}>{label}<input value={expense[key]} onChange={event => updateList("residencyExpenses", index, { [key]: event.target.value })} /></label>)}
          {([['coverageStart', 'بداية التغطية'], ['coverageEnd', 'نهاية التغطية']] as const).map(([key, label]) =>
            <label key={key}>{label}<input type="date" value={expense[key]} onChange={event => updateList("residencyExpenses", index, { [key]: event.target.value })} /></label>)}
        </div><button type="button" className="payroll-remove" onClick={() => remove("residencyExpenses", index)}>حذف المصروف</button></div>)}
        {data.residencyExpenses.length === 0 && <p className="payroll-empty">لم تُدخل مصروفات إقامات موثقة لهذه النسخة.</p>}
      </section>}
      {tab === "allocation" && <section className="payroll-panel no-print"><div className="payroll-section-heading"><div><h2>توزيع تكاليف العاملين</h2>
        <p>إذا لم تضف نسبًا لموظف، تُحمّل 100% على إدارته ومشروعه في المسير. عند إضافة أكثر من مركز يجب أن يبلغ مجموع النسب 100%.</p></div>
        <button type="button" onClick={() => setData(previous => ({ ...previous, allocations: [...previous.allocations, blankAllocation()] }))}>+ إضافة نسبة توزيع</button></div>
        {data.allocations.map((allocation, index) => <div className="payroll-item" key={index}><div className="payroll-fields">
          {([['employeeId', 'الرقم الوظيفي'], ['department', 'الإدارة'], ['project', 'المشروع'], ['percent', 'نسبة التحميل %']] as const).map(([key, label]) =>
            <label key={key}>{label}<input value={allocation[key]} onChange={event => updateList("allocations", index, { [key]: event.target.value })} /></label>)}
        </div><button type="button" className="payroll-remove" onClick={() => remove("allocations", index)}>حذف النسبة</button></div>)}
        {data.allocations.length === 0 && <p className="payroll-empty">يستخدم المسير مركز الموظف الافتراضي؛ أضف نسبًا إذا كان يعمل لأكثر من إدارة أو مشروع.</p>}
      </section>}
      {tab === "summary" && <section className="payroll-panel"><div className="payroll-section-heading no-print"><div><h2>ملخص الرواتب والتكلفة</h2>
        <p>العمالة المكافئة تعكس نسب التحميل، وقد تكون أقل من عدد الموظفين الفعلي للمركز.</p></div>
        <button type="button" disabled={!valid} onClick={() => window.print()}>طباعة / PDF</button></div>
        <h2 className="payroll-print-title">مسير الرواتب وملخص مراكز التكلفة — {data.month}</h2>
        <div className="payroll-metrics"><div>الموظفون<strong>{result.rows.length}</strong></div><div>إجمالي الاستحقاقات<strong>{display(total.gross)}</strong></div>
          <div>صافي الرواتب<strong>{display(total.net)}</strong></div><div>مصاريف ومخصصات الشركة<strong>{display(total.extras)}</strong></div>
          <div>التكلفة الاسمية<strong>{display(total.nominal)}</strong></div><div>التكلفة بعد الغياب<strong>{display(total.cost)}</strong></div></div>
        {!valid && <p className="payroll-info">الملخص مسودة حتى اكتمال جميع البيانات ومعالجة التنبيهات. التصدير والطباعة غير متاحين قبل المراجعة.</p>}
        {([['centers', 'الإدارات والمشاريع', result.summaries], ['departments', 'الإدارات', grouped(result.summaries, 'department')],
          ['projects', 'المشاريع', grouped(result.summaries, 'project')]] as const).map(([scope, title, rows]) => <section key={scope} className="payroll-summary-section">
          <div className="payroll-summary-heading"><h3>{title}</h3><button className="no-print" type="button" disabled={!valid} onClick={() => exportCsv(scope)}>تصدير CSV</button></div>
          <div className="payroll-table-wrap"><table><thead><tr><th>الإدارة</th><th>المشروع</th><th>عمالة مكافئة</th><th>الاستحقاقات</th><th>الخصومات</th><th>الصافي</th>
            <th>خصم الغياب</th><th>الإقامة</th><th>نهاية الخدمة</th><th>الإجازات</th><th>الطبي</th><th>تأمينات الشركة</th><th>التذاكر</th><th>التكلفة الاسمية</th><th>بعد الغياب</th></tr></thead><tbody>
            {rows.map((row, index) => <tr key={index}><td>{row.department || '—'}</td><td>{row.project || '—'}</td><td>{row.employees.toLocaleString('ar-SA', { maximumFractionDigits: 3 })}</td>
              {(['gross', 'deductions', 'net', 'absenceDeduction', 'residency', 'eosAccrual', 'leaveAccrual', 'medical', 'employerInsurance', 'airfare', 'nominalCompanyCost', 'companyCost'] as const)
                .map(key => <td key={key}>{display(row[key])}</td>)}</tr>)}
          </tbody></table></div></section>)}
        <button className="no-print" type="button" disabled={!valid} onClick={() => exportCsv('payroll')}>تصدير المسير CSV</button>
        <p className="payroll-info">مخصصا نهاية الخدمة والإجازة مدخلات شهرية تحتاج مراجعة الموارد البشرية والمالية؛ لا يحسب هذا القسم استحقاق التسوية النهائي أو نسبة تأمينات نظامية تلقائيًا.</p>
      </section>}
    </main>
  </div>;
}
