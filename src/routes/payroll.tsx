import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppHeader } from "@/components/Brand";
import { calculatePayroll, type PayrollInput, type ResidencyExpense, type CostAllocation, type CostSummary } from "@/lib/payroll-costs";
import { importPayrollXlsx } from "@/lib/payroll-import";
import { unlockCompanyEmployees } from "@/lib/company-employees";
import { registerKey, prepareMonth, mergeRoster, parseRegister, type RegisteredEmployee, type PayrollRegister } from "@/lib/payroll-register";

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
type RemovedEmployee = { month: string; index: number; employee: PayrollInput; allocations: CostAllocation[]; expenses: ResidencyExpense[] };
type Tab = "employees" | "payroll" | "residency" | "allocation" | "summary";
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
  ["eosAccrual", "مخصص نهاية الخدمة"], ["leaveAccrual", "مخصص الإجازة"], ["medical", "التأمين الطبي لهذا الشهر"],
  ["employerInsurance", "تأمينات الشركة"], ["airfare", "تذاكر الطيران لهذا الشهر"],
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
  const [searchEmployee, setSearchEmployee] = useState("");
  const [draftEmployee, setDraftEmployee] = useState<{ month: string; index: number; employee: PayrollInput } | null>(null);
  const [removedEmployee, setRemovedEmployee] = useState<RemovedEmployee | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const editEmployee = (index: number) => {
    setDraftEmployee({ month: data.month, index, employee: index < 0 ? blankEmployee() : { ...data.employees[index]! } });
    setTimeout(() => editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };
  const saveEmployee = () => {
    if (!draftEmployee || draftEmployee.month !== data.month) return;
    const employee = { ...draftEmployee.employee, id: draftEmployee.employee.id.trim(), name: draftEmployee.employee.name.trim() };
    if (!employee.id || !employee.name) { setNotice("أدخل الرقم الوظيفي واسم الموظف قبل الحفظ."); return; }
    if (data.employees.some((row, index) => index !== draftEmployee.index && row.id.trim() === employee.id)) {
      setNotice("الرقم الوظيفي موجود بالفعل في مسير هذا الشهر."); return;
    }
    const oldId = data.employees[draftEmployee.index]?.id.trim();
    setData(previous => ({ ...previous,
      employees: draftEmployee.index < 0 ? [...previous.employees, employee] : previous.employees.map((row, index) => index === draftEmployee.index ? employee : row),
      allocations: previous.allocations.map(row => oldId && row.employeeId.trim() === oldId ? { ...row, employeeId: employee.id } : row),
      residencyExpenses: previous.residencyExpenses.map(row => oldId && row.employeeId.trim() === oldId ? { ...row, employeeId: employee.id } : row) }));
    setDraftEmployee(null); setSearchEmployee("");
    setNotice("حُفظ بند الموظف في مسير " + data.month + ". يمكنك حفظه كقيمة افتراضية للأشهر القادمة من الزر المخصص.");
  };
  const deleteEmployee = (index: number) => {
    const employee = data.employees[index]; if (!employee) return;
    const id = employee.id.trim();
    setRemovedEmployee({ month: data.month, index, employee,
      allocations: data.allocations.filter(row => row.employeeId.trim() === id),
      expenses: data.residencyExpenses.filter(row => row.employeeId.trim() === id) });
    setData(previous => ({ ...previous, employees: previous.employees.filter((_, at) => at !== index),
      allocations: previous.allocations.filter(row => row.employeeId.trim() !== id),
      residencyExpenses: previous.residencyExpenses.filter(row => row.employeeId.trim() !== id) }));
    setDraftEmployee(null); setNotice("حُذف الموظف من مسير هذا الشهر. سجله الافتراضي محفوظ، ويمكنك التراجع عن آخر حذف.");
  };
  const undoDelete = () => {
    if (!removedEmployee || removedEmployee.month !== data.month) return;
    if (data.employees.some(row => row.id.trim() === removedEmployee.employee.id.trim())) {
      setNotice("تعذر التراجع لأن الرقم الوظيفي أضيف بالفعل إلى المسير."); return;
    }
    setData(previous => { const employees = [...previous.employees];
      employees.splice(Math.min(removedEmployee.index, employees.length), 0, removedEmployee.employee);
      return { ...previous, employees, allocations: [...previous.allocations, ...removedEmployee.allocations],
        residencyExpenses: [...previous.residencyExpenses, ...removedEmployee.expenses] }; });
    setRemovedEmployee(null); setNotice("استعيد الموظف وتوزيعاته ومصاريف إقامته في مسير الشهر.");
  };
  const [setupCode, setSetupCode] = useState("");
  const [settingUp, setSettingUp] = useState(false);
  const initializeCompany = async () => {
    if (settingUp) return;
    setSettingUp(true);
    try {
      const response = await fetch("/data/company-employees.encrypted.json", { cache: "no-store" });
      if (!response.ok) throw new Error("تعذر تحميل بيانات الشركة. أعد المحاولة بعد تحديث الصفحة.");
      const register = await unlockCompanyEmployees(await response.json(), setupCode);
      const existing = new Set(roster.map(item => item.employee.id.trim()));
      const merged = [...roster, ...register.roster.filter(item => !existing.has(item.employee.id.trim()))];
      setRoster(merged);
      if (data.employees.length === 0) setData(prepareMonth(data.month, merged, data));
      setLoaded(true); setSetupCode(""); setTab("payroll");
      setNotice("حُمّلت قائمة النشطين من قاعدة 31 أغسطس 2026: 57 موظفًا. راجع تغيرات التوظيف والرواتب منذ تاريخ المصدر. الإقامات تحتاج مستندات سداد وفترة تغطية قبل إدراجها.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "تعذر تحميل بيانات الشركة"); }
    finally { setSettingUp(false); }
  };
  const [roster, setRoster] = useState<RegisteredEmployee[]>([]);
  const [months, setMonths] = useState<Record<string, State>>({});
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(registerKey);
      if (raw) {
        const saved = parseRegister(raw);
        setRoster(saved.roster);
        setMonths(saved.months);
        setData(saved.months[saved.lastMonth]!);
      }
    } catch { setNotice("تعذر قراءة السجل المحفوظ؛ استورد نسخة JSON سليمة قبل حفظ بيانات جديدة."); return; }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(registerKey, JSON.stringify({ version: 2, roster, months: { ...months, [data.month]: data }, lastMonth: data.month }));
    } catch { setNotice("تعذر الحفظ على الجهاز. حمّل نسخة JSON حتى لا تفقد التعديلات."); }
  }, [data, roster, months, loaded]);
  const switchMonth = (month: string) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return;
    setDraftEmployee(null); setRemovedEmployee(null); setSearchEmployee("");
    const archived = { ...months, [data.month]: data };
    setMonths(archived);
    setData(archived[month] ?? prepareMonth(month, roster, data));
  };
  const saveDefaults = () => {
    if (draftEmployee) { setNotice("احفظ بند الموظف أو ألغِ التعديل أولًا، ثم احفظ القيم الافتراضية."); return; }
    try {
      setRoster(mergeRoster(roster, data.employees));
      setNotice("حُفظت قائمة الموظفين وقيمهم الافتراضية للأشهر الجديدة. حذف موظف من مسير شهر لا يوقفه في السجل.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "تعذر حفظ الموظفين"); }
  };
  const backup = (): PayrollRegister => ({ version: 2, roster, months: { ...months, [data.month]: data }, lastMonth: data.month });
  const uploadRef = useRef<HTMLInputElement>(null);
  const result = useMemo(() => calculatePayroll(data), [data]);
  const valid = data.employees.length > 0 && result.issues.length === 0;
  const updateList = <K extends "employees" | "residencyExpenses" | "allocations">(key: K, index: number, patch: Partial<State[K][number]>) => {
    setData(previous => ({ ...previous, [key]: previous[key].map((item, at) => at === index ? { ...item, ...patch } : item) }));
  };
  const remove = (key: "employees" | "residencyExpenses" | "allocations", index: number) =>
    setData(previous => {
      if (key !== "employees") return { ...previous, [key]: previous[key].filter((_, at) => at !== index) };
      const id = previous.employees[index]?.id.trim();
      return { ...previous, employees: previous.employees.filter((_, at) => at !== index),
        allocations: previous.allocations.filter(row => row.employeeId.trim() !== id),
        residencyExpenses: previous.residencyExpenses.filter(row => row.employeeId.trim() !== id) };
    });
  const importFile = async (file?: File) => {
    if (!file) return;
    setDraftEmployee(null); setRemovedEmployee(null); setSearchEmployee("");
    try {
      if (file.name.toLowerCase().endsWith(".xlsx")) {
        const employees = await importPayrollXlsx(file);
        setLoaded(true);
        if (!roster.length) setRoster(mergeRoster([], employees));
        setData(previous => ({ ...previous, employees, allocations: [], residencyExpenses: [] }));
        setNotice(`استوردت ${employees.length} موظفًا. راجع المبالغ ومراكز التكلفة، ثم أضف مصروفات الإقامة الموثقة. لم تُستورد الهوية أو الآيبان أو رسوم الإقامة الشهرية المحسوبة في الملف.`);
      } else if (file.name.toLowerCase().endsWith(".json")) {
        if (file.size > 15_000_000) throw new Error("الملف كبير جدًا");
        const text = await file.text();
        const saved: unknown = JSON.parse(text);
        if (saved && typeof saved === "object" && "version" in saved && saved.version === 2) {
          const register = parseRegister(text);
          setRoster(register.roster); setMonths(register.months); setData(register.months[register.lastMonth]!); setLoaded(true);
          setNotice("استعيد سجل الموظفين والمسيرات الشهرية."); return;
        }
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
        setData(imported); setLoaded(true);
        if (!roster.length) setRoster(mergeRoster([], imported.employees));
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
        <label>شهر المسير<input aria-label="شهر المسير" type="month" value={data.month} onChange={event => switchMonth(event.target.value)} /></label>
        <label>أيام احتساب الغياب<input aria-label="أيام احتساب الغياب" type="number" min="1" max="31" value={data.daysInPeriod}
          onChange={event => setData(previous => ({ ...previous, daysInPeriod: event.target.value }))} /></label>
        <input ref={uploadRef} className="sr-only" type="file" accept=".xlsx,.json" aria-label="استيراد مسير أو نسخة احتياط" onChange={event => void importFile(event.target.files?.[0])} />
        <button type="button" onClick={() => uploadRef.current?.click()}>استيراد Excel / JSON</button>
        <button type="button" onClick={() => download(`FIN-PY-01-backup-${data.month}.json`, "application/json;charset=utf-8",
          JSON.stringify(backup(), null, 2))}>حفظ نسخة السجل والمسيرات JSON</button>
      </div>
      <p className="payroll-info no-print">تُحفظ قائمة الموظفين والمسيرات تلقائيًا في هذا المتصفح على هذا الجهاز. الأشهر الجديدة تبدأ بالموظفين النشطين وقيمهم الافتراضية، مع تصفير الغياب والسلف والجزاءات والإضافي والخصومات المتغيرة. حمّل نسخة JSON للنسخ الاحتياطي أو الانتقال لجهاز آخر؛ مسح بيانات المتصفح يحذف الحفظ المحلي.</p>
      {roster.length === 0 && <section className="payroll-panel no-print" aria-label="تهيئة بيانات موظفي الشركة">
        <div className="payroll-section-heading"><div><h2>تحميل الموظفين النشطين من بيانات الشركة</h2>
          <p>قائمة مجهزة تضم 57 موظفًا بحالة نشط في قاعدة التكاليف بتاريخ 31 أغسطس 2026. أدخل رمز التهيئة المرسل لك لتحميلها مرة واحدة على هذا الجهاز.</p></div></div>
        <div className="payroll-toolbar">
          <label>رمز تهيئة بيانات الشركة<input aria-label="رمز تهيئة بيانات الشركة" type="password" autoComplete="off"
            value={setupCode} onChange={event => setSetupCode(event.target.value)} /></label>
          <button type="button" disabled={settingUp || !setupCode.trim()} onClick={() => void initializeCompany()}>
            {settingUp ? "جارٍ تحميل بيانات الموظفين…" : "تحميل الموظفين النشطين"}</button>
        </div>
        <p className="payroll-info">راجع حالة النشاط وقيم الرواتب والطبي والتذاكر قبل اعتماد المسير؛ هذه نسخة من بيانات أغسطس وليست تحديثًا تلقائيًا لحالة الموظفين اليوم.</p>
      </section>}
      {notice && <p className="payroll-notice no-print" role="status">{notice}</p>}
      <nav className="payroll-tabs no-print" aria-label="أقسام مسير الرواتب">
        {([['employees', 'سجل الموظفين'], ['payroll', 'المسير'], ['residency', 'الإقامات'], ['allocation', 'التوزيع'], ['summary', 'الملخصات']] as const).map(([id, label]) =>
          <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>{label}</button>)}
      </nav>
      {tab === "employees" && <section className="payroll-panel no-print">
        <div className="payroll-section-heading"><div><h2>سجل الموظفين النشطين</h2>
          <p>استورد المسير مرة واحدة أو أضف الموظفين في مسير الشهر ثم احفظهم في السجل. راجع حالة النشاط؛ ملف المسير لا يثبت أن جميع الموظفين ما زالوا نشطين.</p></div>
          <button type="button" onClick={saveDefaults}>حفظ موظفي المسير كقيم افتراضية</button></div>
        <p className="payroll-info">تعديلات السجل تُستخدم عند إنشاء شهر جديد. المسيرات المحفوظة تحتفظ ببياناتها السابقة. إلغاء النشاط يستبعد الموظف من الأشهر الجديدة.</p>
        {!roster.length && <p className="payroll-empty">لم تُحفظ قائمة الموظفين بعد. استورد ملفك أو أضف الموظفين ثم احفظ القائمة.</p>}
        {roster.map((item, index) => <div className="payroll-item" key={item.employee.id}>
          <strong>{item.employee.id} — {item.employee.name}</strong>
          <div className="payroll-fields">
            <label>حالة الموظف<select aria-label={`حالة ${item.employee.id}`} value={item.active ? "active" : "inactive"}
              onChange={event => setRoster(previous => previous.map((row, at) => at === index ? { ...row, active: event.target.value === "active" } : row))}>
              <option value="active">نشط</option><option value="inactive">غير نشط</option></select></label>
            {([["medical", "التأمين الطبي الافتراضي شهريًا"], ["airfare", "تذاكر الطيران الافتراضية شهريًا"]] as const).map(([key, label]) =>
              <label key={key}>{label}<input aria-label={`${label} ${item.employee.id}`} inputMode="decimal" value={item.employee[key]}
                onChange={event => setRoster(previous => previous.map((row, at) => at === index ? { ...row, employee: { ...row.employee, [key]: event.target.value } } : row))} /></label>)}
          </div>
        </div>)}
      </section>}
      {result.issues.length > 0 && <section className="payroll-issues no-print" aria-label="تنبيهات مراجعة المسير"><strong>{result.issues.length} تنبيه للمراجعة</strong>
        <ul>{result.issues.slice(0, 20).map(issue => <li key={issue.code}>{issue.employeeId && `${issue.employeeId}: `}{issue.message}</li>)}</ul>
        {result.issues.length > 20 && <p>هناك تنبيهات إضافية. راجع البيانات والمراكز قبل التصدير.</p>}
      </section>}
      {tab === "payroll" && <section className="payroll-panel no-print">
        <div className="payroll-section-heading"><div><h2>إدارة مسير الرواتب</h2>
          <p>أضف موظفًا أو عدّل بنوده أو احذفه من مسير الشهر. الحذف والتعديل هنا يخصان الشهر المعروض؛ سجل الموظفين الافتراضي والأشهر السابقة محفوظة.</p></div>
          <div className="payroll-row-actions"><button type="button" onClick={() => editEmployee(-1)}>+ إضافة موظف للمسير</button>
            <button type="button" onClick={saveDefaults}>حفظ موظفي المسير كقيم افتراضية</button></div></div>
        <div className="payroll-list-tools"><label>البحث في موظفي المسير<input type="search" aria-label="البحث في موظفي المسير" value={searchEmployee}
          placeholder="اسم الموظف أو الرقم الوظيفي أو الإدارة" onChange={event => setSearchEmployee(event.target.value)} /></label>
          <strong>{data.employees.length} موظفًا في مسير {data.month}</strong>
          {removedEmployee?.month === data.month && <button type="button" onClick={undoDelete}>تراجع عن آخر حذف</button>}</div>
        {draftEmployee?.month === data.month && <div className="payroll-employee-editor" ref={editorRef} role="region" aria-label="تحرير بند الموظف">
          <h3>{draftEmployee.index < 0 ? "إضافة موظف إلى المسير" : "تعديل بيانات الموظف وبنود راتبه"}</h3>
          <div className="payroll-fields">
            {([['id', 'الرقم الوظيفي'], ['name', 'اسم الموظف'], ['jobTitle', 'المسمى الوظيفي'], ['department', 'الإدارة'], ['project', 'المشروع']] as const)
              .map(([key, label]) => <label key={key}>{label}<input value={draftEmployee.employee[key]}
                onChange={event => setDraftEmployee(previous => previous && ({ ...previous, employee: { ...previous.employee, [key]: event.target.value } }))} /></label>)}
            {fields.map(([key, label]) => <label key={key}>{label}<input inputMode="decimal" value={draftEmployee.employee[key]}
              onChange={event => setDraftEmployee(previous => previous && ({ ...previous, employee: { ...previous.employee, [key]: event.target.value } }))} /></label>)}
          </div>
          <div className="payroll-row-actions"><button type="button" onClick={saveEmployee}>حفظ بند الموظف</button>
            <button type="button" onClick={() => setDraftEmployee(null)}>إلغاء التعديل</button></div>
        </div>}
        {data.employees.length === 0 && <p className="payroll-empty">ابدأ بإضافة موظف أو تحميل بيانات الشركة أو استيراد ملف المسير.</p>}
        {data.employees.length > 0 && !data.employees.some(employee => [employee.id, employee.name, employee.department, employee.project].join(" ").toLocaleLowerCase().includes(searchEmployee.trim().toLocaleLowerCase())) &&
          <p className="payroll-empty">لا يوجد موظف يطابق البحث.</p>}
        {data.employees.map((employee, index) => {
          if (![employee.id, employee.name, employee.department, employee.project].join(" ").toLocaleLowerCase().includes(searchEmployee.trim().toLocaleLowerCase())) return null;
          const calculated = result.rows.find(row => row.id === employee.id && employee.id);
          return <article className="payroll-person payroll-person-row" key={index}>
            <div><h3>{employee.name || `موظف ${index + 1}`}</h3><p>{employee.id} · {employee.department || "إدارة غير محددة"} · {employee.project || "مشروع غير محدد"}</p>
              {calculated && <p className="payroll-person-total">صافي الراتب: {display(calculated.net)} ر.س · تكلفة الشركة: {display(calculated.companyCost)} ر.س</p>}</div>
            <div className="payroll-row-actions"><button type="button" aria-label={`تعديل الموظف ${employee.id || index + 1}`} onClick={() => editEmployee(index)}>تعديل</button>
              <button type="button" className="payroll-remove" aria-label={`حذف الموظف ${employee.id || index + 1} من المسير`} onClick={() => deleteEmployee(index)}>حذف من المسير</button></div>
          </article>;
        })}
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
