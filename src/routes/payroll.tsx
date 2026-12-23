import { PayrollReviewPanel } from "@/components/PayrollReviewPanel";
import { PayrollBankPanel } from "@/components/PayrollBankPanel";
import { bankPayrollSignature, bankFileFingerprint, parseBankCsv, reconcileBankLines, bankReconciliationCsv, buildBankReport, type BankLine, type BankSource } from "@/lib/payroll-bank-reconciliation";
import { reviewPayrollMonth,buildReviewReport,reviewCsv } from "@/lib/payroll-review";
import { PayrollComparisonPanel } from "@/components/PayrollComparisonPanel";
import { comparePayrollMonths,previousPayrollMonth,buildComparisonReport,comparisonCsv } from "@/lib/payroll-comparison";
import { PayrollPolicyEditor } from "@/components/PayrollPolicyEditor";
import { assertCostPolicyHistory, monthlyResidencyCost, policyNumber, type PayrollCostPolicy } from "@/lib/payroll-policy";
import { PayrollInsuranceEditor } from "@/components/PayrollInsuranceEditor";
import { validInsuranceEmployee } from "@/lib/payroll-insurance";
import { PayrollPrintReport } from "@/components/PayrollPrintReport";
import { buildPayrollReport, type PayrollReportScope } from "@/lib/payroll-report";
import { PayrollEmployeeHistoryEditor } from "@/components/PayrollEmployeeHistoryEditor";
import { employeeForMonth, scheduleEmployeeRevision } from "@/lib/payroll-employment";
import { PayrollGovernancePanel } from "@/components/PayrollGovernancePanel";
import { payrollPeriodClosed } from "@/lib/payroll-governance";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppHeader } from "@/components/Brand";
import { calculatePayroll, type PayrollInput, type ResidencyExpense, type CostAllocation, type CostSummary, type PayrollResult, residencyForMonth, nationalityLabel } from "@/lib/payroll-costs";
import { importPayrollXlsx } from "@/lib/payroll-import";
import { PayrollCloudGate, type PayrollCloud } from "@/components/PayrollCloudGate";
import type { EmployeeAdvance, AdvancePayment } from "@/lib/payroll-advances";
import { registerKey, prepareMonth, mergeRoster, parseRegister, isPayrollEmployee, applyNationalities, type PayrollMonth, type RegisteredEmployee, type PayrollRegister } from "@/lib/payroll-register";

export const Route = createFileRoute("/payroll")({
  head: () => ({ meta: [{ title: "مسير الرواتب وتوزيع التكاليف | الأسطول الآلي" }] }),
  component: PayrollCloudPage,
});

const blankEmployee = (): PayrollInput => ({ id: "", name: "", jobTitle: "", department: "", project: "", nationality: "unknown",
  basic: "0", housing: "0", transport: "0", otherAllowance: "0", overtime: "0", employeeInsurance: "0",
  absenceDays: "0", advances: "0", penalties: "0", otherDeduction: "0", eosAccrual: "0",
  leaveAccrual: "0", medical: "0", employerInsurance: "0", airfare: "0" });
const blankExpense = (): ResidencyExpense => ({ employeeId: "", reference: "", amount: "0", coverageStart: "", coverageEnd: "" });
const blankAllocation = (): CostAllocation => ({ employeeId: "", department: "", project: "", percent: "100" });
type State = PayrollMonth;
type RemovedEmployee = { month: string; index: number; employee: PayrollInput; allocations: CostAllocation[]; expenses: ResidencyExpense[]; sources: NonNullable<State["rosterSources"]>; reviews: NonNullable<State["rosterReview"]> };
type Tab = "employees" | "payroll" | "residency" | "allocation" | "summary" | "policy" | "comparison" | "review" | "bank";
const initial = (): State => ({ month: new Date().toISOString().slice(0, 7), residencyPolicy: "nationality-monthly", daysInPeriod: "30", employees: [], residencyExpenses: [], allocations: [] });
const display = (value: number) => value.toLocaleString("ar-SA-u-nu-latn", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const download = (filename: string, mime: string, content: string) => {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
};
const csv = (rows: (string | number)[][]) => "\uFEFF" + rows.map(row => row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")).join("\r\n");
const fields = [
  ["basic", "الأساسي"], ["housing", "بدل السكن"], ["transport", "بدل النقل"], ["otherAllowance", "بدلات أخرى"],
  ["overtime", "إضافي وحوافز"], ["absenceDays", "أيام الغياب"], ["employeeInsurance", "تأمينات الموظف"],
  ["advances", "سلف يدوية خارج السجل"], ["penalties", "جزاءات"], ["otherDeduction", "خصومات أخرى"],
  ["eosAccrual", "مخصص نهاية الخدمة"], ["leaveAccrual", "مخصص الإجازة"], ["medical", "التأمين الطبي لهذا الشهر"],
  ["employerInsurance", "تأمينات الشركة"], ["airfare", "تذاكر الطيران لهذا الشهر"],
] as const satisfies readonly (readonly [keyof PayrollInput, string])[];

const companyCostColumns = [
  { key: "residency", label: "الإقامة ورخص العمل", note: "المبلغ الشهري وفق نسخة سياسة الشهر؛ السعودي صفر" },
  { key: "medical", label: "التأمين الطبي", note: "تكلفة شهرية على الشركة" },
  { key: "employerInsurance", label: "التأمينات الاجتماعية", note: "حصة الشركة فقط؛ حصة الموظف ضمن الخصومات" },
  { key: "airfare", label: "تذاكر الطيران", note: "تكلفة أو مخصص هذا الشهر" },
  { key: "eosAccrual", label: "مخصص نهاية الخدمة", note: "مخصص شهري" },
  { key: "leaveAccrual", label: "مخصص الإجازة", note: "مخصص شهري" },
] as const;
const gridGroups = [
  ["identity", "الموظف"], ["attendance", "الغياب"], ["assignment", "الإدارة والعمل"], ["earnings", "الاستحقاقات"], ["deductions", "الخصومات"],
  ["net", "صافي الراتب"], ["company", "تكاليف الشركة الأخرى"], ["total", "إجمالي تكلفة الموظف"],
] as const;
type GridGroup = typeof gridGroups[number][0];
type CalculatedKey = "managedAdvances" | "gross" | "absenceDeduction" | "deductions" | "net" | "residency" | "employerExtras" | "nominalCompanyCost" | "companyCost";
type InputKey = Exclude<keyof PayrollInput, "insurance">;
type GridColumn = { label: string; group: GridGroup } & (
  { key: InputKey; calculated: false } | { key: CalculatedKey; calculated: true });
const inputColumns = (items: readonly (readonly [InputKey, string])[], group: GridGroup): GridColumn[] =>
  items.map(([key, label]) => ({ key, label, group, calculated: false }));
const calculatedColumn = (key: CalculatedKey, label: string, group: GridGroup): GridColumn => ({ key, label, group, calculated: true });
const gridColumns: GridColumn[] = [
  ...inputColumns([["id", "الرقم الوظيفي"], ["name", "اسم الموظف"]], "identity"),
  ...inputColumns([fields[5]], "attendance"), calculatedColumn("absenceDeduction", "خصم الغياب", "attendance"),
  ...inputColumns([["jobTitle", "المسمى الوظيفي"], ["department", "الإدارة / القسم"], ["project", "المشروع"], ["nationality", "الجنسية"]], "assignment"),
  ...inputColumns(fields.slice(0, 5), "earnings"), calculatedColumn("gross", "إجمالي الاستحقاقات", "earnings"),
  ...inputColumns(fields.slice(6, 10), "deductions"), calculatedColumn("managedAdvances", "أقساط من سجل السلف", "deductions"),
  calculatedColumn("deductions", "إجمالي الخصومات", "deductions"), calculatedColumn("net", "صافي الراتب", "net"),
  calculatedColumn("residency", "الإقامة ورخص العمل للفترة", "company"),
  ...inputColumns([fields[12], fields[13], fields[14], fields[10], fields[11]], "company"),
  calculatedColumn("employerExtras", "إجمالي التكاليف الأخرى", "company"),
  calculatedColumn("nominalCompanyCost", "التكلفة الاسمية", "total"), calculatedColumn("companyCost", "التكلفة بعد الغياب", "total"),
];
const columnClass = (column: GridColumn) => [
  "payroll-group-" + column.group,
  companyCostColumns.some(item => item.key === column.key) ? "payroll-cost-" + column.key : "",
  column.calculated ? "payroll-calculated-cell" : "",
  column.key === "id" ? "payroll-sticky-id" : column.key === "name" ? "payroll-sticky-name" : "",
  gridColumns.find(item => item.group === column.group)?.key === column.key ? "payroll-group-start" : "",
].filter(Boolean).join(" ");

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


function DepartmentSelect({ label, value, options, onChange, onCreate }: {
  label: string; value: string; options: string[]; onChange: (value: string) => void; onCreate: (name: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [error, setError] = useState("");
  // Preserve the exact stored selection, including legacy whitespace, until explicitly edited.
  const choices = [...new Set([...options, value].filter(option => option.trim()))]
    .sort((a, b) => a.localeCompare(b, "ar"));
  const add = () => {
    const name = newName.trim();
    if (!name || name.length > 150) { setError("أدخل اسم إدارة أو قسم من 1 إلى 150 حرفًا."); return; }
    const existing = choices.find(option => option.trim() === name);
    if (!existing) onCreate(name);
    onChange(existing ?? name);
    setAdding(false); setNewName(""); setError("");
  };
  return <div className="payroll-department-control">
    <div className="payroll-department-choice"><select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>
      <option value="">اختر الإدارة / القسم</option>
      {choices.map(option => <option value={option} key={option}>{option}</option>)}
    </select><button type="button" aria-label={`إضافة إدارة أو قسم — ${label}`} aria-expanded={adding}
      onClick={() => { setAdding(previous => !previous); setNewName(""); setError(""); }}>+ جديد</button></div>
    {adding && <div className="payroll-department-add">
      <input aria-label={`اسم إدارة أو قسم جديد — ${label}`} value={newName} maxLength={150}
        placeholder="اسم الإدارة أو القسم" onChange={event => { setNewName(event.target.value); setError(""); }}
        onKeyDown={event => {
          if (event.key === "Enter") { event.preventDefault(); add(); }
          if (event.key === "Escape") { event.preventDefault(); setAdding(false); setError(""); }
        }} />
      <div className="payroll-row-actions"><button type="button" onClick={add} disabled={!newName.trim()} aria-label={`اختيار الإدارة أو القسم الجديد — ${label}`}>اختيار الاسم</button>
        <button type="button" aria-label={`إلغاء إضافة إدارة أو قسم — ${label}`} onClick={() => { setAdding(false); setNewName(""); setError(""); }}>إلغاء</button></div>
      {error && <p role="alert">{error}</p>}
      <small>يُحفظ الاسم الجديد في القائمة. احفظ بند الموظف لتطبيق اختياره على المسير؛ تعديل القيم الافتراضية يخص الأشهر الجديدة.</small>
    </div>}
  </div>;
}

function PayrollCloudPage() {
  return <PayrollCloudGate>{cloud => <PayrollWorkspace cloud={cloud} />}</PayrollCloudGate>;
}
function PayrollWorkspace({ cloud }: { cloud: PayrollCloud }) {
  const [data, setData] = useState<State>(() => {
    const empty = initial();
    return cloud.register.months[cloud.register.lastMonth] ?? prepareMonth(empty.month, cloud.register.roster, empty, cloud.register.costPolicies);
  });
  const periodClosed = payrollPeriodClosed(cloud.governance, data.month);
  const [periodBusy, setPeriodBusy] = useState(false);
  const [tab, setTab] = useState<Tab>("payroll");
  const [notice, setNotice] = useState("");
  const [searchEmployee, setSearchEmployee] = useState("");
  const [draftEmployee, setDraftEmployee] = useState<{ month: string; index: number; employee: PayrollInput } | null>(null);
  const [comparisonBaseline,setComparisonBaseline]=useState("");
  const [bankFile,setBankFile]=useState<{month:string;signature:string;source:BankSource;lines:BankLine[]}|null>(null);
  const [reportScope,setReportScope] = useState<PayrollReportScope>("payroll");
  const [reportPreview,setReportPreview] = useState(false);
  const [reportReady,setReportReady] = useState(false);
  const [removedEmployee, setRemovedEmployee] = useState<RemovedEmployee | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const editEmployee = (index: number) => {
    setDraftEmployee({ month: data.month, index, employee: index < 0 ? blankEmployee() : { ...data.employees[index]! } });
    setTimeout(() => {
      editorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      editorRef.current?.querySelector(".is-editing")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    }, 0);
  };
  const saveEmployee = () => {
    if (!draftEmployee || draftEmployee.month !== data.month) return;
    const employee = { ...draftEmployee.employee, id: draftEmployee.employee.id.trim(), name: draftEmployee.employee.name.trim() };
    if (!employee.id || !employee.name) { setNotice("أدخل الرقم الوظيفي واسم الموظف قبل الحفظ."); return; }
    if (data.employees.some((row, index) => index !== draftEmployee.index && row.id.trim() === employee.id)) {
      setNotice("الرقم الوظيفي موجود بالفعل في مسير هذا الشهر."); return;
    }
    if (!validInsuranceEmployee(employee)) { setNotice("راجع الأجر الخاضع ونسب التأمينات؛ الأجر بمنزلتين والنسب حتى أربع منازل عشرية."); return; }
    const oldId = data.employees[draftEmployee.index]?.id.trim();
    if (oldId && oldId !== employee.id && ledgerAdvances.some(row => row.employeeId.trim() === oldId)) {
      setNotice("الرقم الوظيفي مرتبط بسجل السلف؛ احتفظ به للحفاظ على مرجع الحركات."); return;
    }
    setData(previous => ({ ...previous,
      employees: draftEmployee.index < 0 ? [...previous.employees, employee] : previous.employees.map((row, index) => index === draftEmployee.index ? employee : row),
      allocations: previous.allocations.map(row => oldId && row.employeeId.trim() === oldId ? { ...row, employeeId: employee.id } : row),
      residencyExpenses: previous.residencyExpenses.map(row => oldId && row.employeeId.trim() === oldId ? { ...row, employeeId: employee.id } : row), rosterSources: (previous.rosterSources ?? []).map(row => row.employeeId === oldId ? { ...row, employeeId: employee.id } : row), rosterReview: (previous.rosterReview ?? []).map(row => row.employeeId === oldId ? { ...row, employeeId: employee.id } : row) }));
    setDraftEmployee(null); setSearchEmployee("");
    setNotice("طُبق بند الموظف في مسير " + data.month + ". يمكنك حفظه كقيمة افتراضية للأشهر القادمة من الزر المخصص.");
  };
  const deleteEmployee = (index: number) => {
    const employee = data.employees[index]; if (!employee) return;
    const id = employee.id.trim();
    if (data.advanceDeductions?.some(row => row.employeeId.trim() === id)) {
      setNotice("ألغِ ربط أقساط الموظف من صفحة السلف قبل حذفه من مسير هذا الشهر."); return;
    }
    setRemovedEmployee({ month: data.month, index, employee,
      allocations: data.allocations.filter(row => row.employeeId.trim() === id),
      expenses: data.residencyExpenses.filter(row => row.employeeId.trim() === id), sources: (data.rosterSources ?? []).filter(row => row.employeeId === id), reviews: (data.rosterReview ?? []).filter(row => row.employeeId === id) });
    setData(previous => ({ ...previous, employees: previous.employees.filter((_, at) => at !== index),
      allocations: previous.allocations.filter(row => row.employeeId.trim() !== id),
      residencyExpenses: previous.residencyExpenses.filter(row => row.employeeId.trim() !== id), rosterSources: (previous.rosterSources ?? []).filter(row => row.employeeId !== id), rosterReview: (previous.rosterReview ?? []).filter(row => row.employeeId !== id) }));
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
        residencyExpenses: [...previous.residencyExpenses, ...removedEmployee.expenses], rosterSources: [...(previous.rosterSources ?? []), ...removedEmployee.sources], rosterReview: [...(previous.rosterReview ?? []), ...removedEmployee.reviews] }; });
    setRemovedEmployee(null); setNotice("استعيد الموظف وتوزيعاته ومصاريف إقامته في مسير الشهر.");
  };
  const [costPolicies,setCostPolicies]=useState<PayrollCostPolicy[]>(cloud.register.costPolicies ?? []);
  const [roster, setRoster] = useState<RegisteredEmployee[]>(cloud.register.roster);
  const [months, setMonths] = useState<Record<string, State>>(cloud.register.months);
  const [ledgerAdvances, setLedgerAdvances] = useState<EmployeeAdvance[]>(cloud.register.advances ?? []);
  const [ledgerPayments, setLedgerPayments] = useState<AdvancePayment[]>(cloud.register.advancePayments ?? []);
  const [departmentCatalog, setDepartmentCatalog] = useState<string[]>(cloud.register.departments ?? []);
  const addDepartment = (name: string) => setDepartmentCatalog(previous => previous.some(value => value.trim() === name) ? previous : [...previous, name]);
  const departmentOptions = useMemo(() => {
    const recorded = [
      ...departmentCatalog, ...roster.flatMap(item => [item.employee.department, ...(item.revisions ?? []).map(row => row.employee.department)]),
      ...Object.values(months).flatMap(month => [...month.employees.map(employee => employee.department), ...month.allocations.map(allocation => allocation.department)]),
      ...data.employees.map(employee => employee.department), ...data.allocations.map(allocation => allocation.department),
      draftEmployee?.employee.department ?? "",
    ];
    return [...new Set(recorded.filter(value => value.trim()))].sort((a, b) => a.localeCompare(b, "ar"));
  }, [departmentCatalog, roster, months, data.employees, data.allocations, draftEmployee]);
  const [saveState, setSaveState] = useState("محفوظ في قاعدة البيانات");
  const [leavingForAdvances, setLeavingForAdvances] = useState(false);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [retrySave, setRetrySave] = useState(0);
  const savedSignature = useRef(JSON.stringify(cloud.register));
  const saveSequence = useRef(0);
  const snapshot = useMemo<PayrollRegister>(() => ({ version: 2, ...(costPolicies.length ? {costPolicies} : {}), roster, months: { ...months, [data.month]: data }, lastMonth: data.month, ...(departmentCatalog.length ? { departments: departmentCatalog } : {}), ...(ledgerAdvances.length ? { advances: ledgerAdvances } : {}), ...(ledgerPayments.length ? { advancePayments: ledgerPayments } : {}) }), [data, roster, months, departmentCatalog, ledgerAdvances, ledgerPayments, costPolicies]);
  useEffect(() => {
    const signature = JSON.stringify(snapshot);
    if (signature === savedSignature.current) return;
    const sequence = ++saveSequence.current;
    setSaveState("تعديلات بانتظار الحفظ");
    const timer = setTimeout(() => {
      setSaveState("جارٍ الحفظ في قاعدة البيانات…");
      void cloud.save(snapshot).then(() => {
        savedSignature.current = signature;
        if (saveSequence.current === sequence) setSaveState("محفوظ في قاعدة البيانات");
      }).catch(error => {
        if (saveSequence.current === sequence) setSaveState(error instanceof Error ? error.message : "تعذر الحفظ السحابي");
      });
    }, 800);
    autosaveTimer.current = timer;
    return () => { clearTimeout(timer); if (autosaveTimer.current === timer) autosaveTimer.current = null; };
  }, [snapshot, cloud.save, retrySave]);
  const switchMonth = (month: string) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return;
    setDraftEmployee(null); setRemovedEmployee(null); setSearchEmployee("");setComparisonBaseline("");
    const archived = { ...months, [data.month]: data };
    setMonths(archived);
    setData(archived[month] ?? prepareMonth(month, roster, data, costPolicies));
  };
  const saveDefaults = () => {
    if (draftEmployee) { setNotice("احفظ بند الموظف أو ألغِ التعديل أولًا، ثم احفظ القيم الافتراضية."); return; }
    try {
      setRoster(mergeRoster(roster, data.employees));
      setNotice("أُضيف الموظفون الجدد إلى السجل. لتغيير بيانات موظف موجود استخدم التغيير المؤرخ؛ المسيرات الموجودة محفوظة.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "تعذر حفظ الموظفين"); }
  };
  const backup = (): PayrollRegister => ({ version: 2, ...(costPolicies.length ? {costPolicies} : {}), roster, months: { ...months, [data.month]: data }, lastMonth: data.month, ...(departmentCatalog.length ? { departments: departmentCatalog } : {}), ...(ledgerAdvances.length ? { advances: ledgerAdvances } : {}), ...(ledgerPayments.length ? { advancePayments: ledgerPayments } : {}) });
  const uploadRef = useRef<HTMLInputElement>(null);
  const nationalityUploadRef = useRef<HTMLInputElement>(null);
  const result = useMemo(() => calculatePayroll(data), [data]);
  const review=useMemo(()=>reviewPayrollMonth(data,result),[data,result]);
  const bankSignature=useMemo(()=>bankPayrollSignature(data.month,result.rows),[data.month,result.rows]);
  const bankCurrent=!!bankFile && bankFile.month===data.month && bankFile.signature===bankSignature;
  const bankReady=review.canFinalize && !draftEmployee;
  const bankResult=useMemo(()=>bankCurrent && bankReady && bankFile ? reconcileBankLines(data.month,result.rows,bankFile.lines) : undefined,[bankCurrent,bankReady,bankFile,data.month,result.rows]);
  const baselineMonth=comparisonBaseline || previousPayrollMonth(data.month) || "";
  const baselineData=months[baselineMonth];
  const comparisonActive=tab==="comparison" || reportScope==="comparison";
  const comparison=useMemo(()=>comparisonActive ? comparePayrollMonths(data,baselineData) : undefined,[data,baselineData,comparisonActive]);
  const comparisonChoices=Object.keys(months).filter(month=>month<data.month).sort().reverse();
  const reportSections = useMemo(() => reportScope==="bank" ? bankResult ? buildBankReport(bankResult,bankFile?.source) : [] : reportScope==="review" ? buildReviewReport(review) : reportScope==="comparison" ? comparison ? buildComparisonReport(comparison) : [] : buildPayrollReport(result.rows,data.employees,[
    {title:"الإدارات والمشاريع",rows:result.summaries},{title:"الإدارات",rows:grouped(result.summaries,"department")},{title:"المشاريع",rows:grouped(result.summaries,"project")},
  ],reportScope),[result,data.employees,reportScope,comparison,review,bankResult,bankFile]);
  const valid = !draftEmployee && review.canFinalize;
  const canPrint=reportScope==="bank" ? !!bankResult : reportScope==="review" ? !draftEmployee : reportScope==="comparison" ? !draftEmployee && comparison?.valid===true : valid;
  const importBankFile=async(file?:File)=>{
    if(!file)return;
    if(!file.name.toLowerCase().endsWith(".csv") || file.size>2_000_000)throw new Error("اختر ملف CSV بحجم لا يتجاوز 2 ميجابايت.");
    const bytes=await file.arrayBuffer();
    const source=new TextDecoder("utf-8",{fatal:true}).decode(bytes);
    const lines=parseBankCsv(source,data.month);
    const sha256=await bankFileFingerprint(bytes);
    setBankFile({month:data.month,signature:bankSignature,source:{filename:file.name,sha256,lineCount:lines.length},lines});setReportReady(false);
  };
  const exportComparison=(scope:"employees"|"centers"|"bridge")=>{if(!comparison?.valid || draftEmployee) return;download(`FIN-PY-01-comparison-${data.month}-vs-${baselineMonth}-${scope}.csv`,"text/csv;charset=utf-8",comparisonCsv(comparison,scope));};
  const comparisonPrintNote=reportScope==="comparison" && baselineData ? ` · المقارنة مع: ${baselineMonth} (${payrollPeriodClosed(cloud.governance,baselineMonth) ? "مقفل" : "مسودة"}) · أيام المقارنة: ${baselineData.daysInPeriod} · سياسة المقارنة: ${baselineData.costPolicy?.effectiveMonth ?? "الطريقة الأساسية السابقة"}` : "";
  const transitionPeriod = async (close: boolean, reason: string) => {
    if (draftEmployee) throw new Error("احفظ بند الموظف أو ألغِ التعديل قبل تغيير حالة المسير.");
    if (periodBusy) return;
    if (autosaveTimer.current) { clearTimeout(autosaveTimer.current); autosaveTimer.current = null; }
    ++saveSequence.current; setPeriodBusy(true); setSaveState("جارٍ تأكيد الحفظ وحالة الشهر…");
    try {
      await cloud.save(snapshot);
      savedSignature.current = JSON.stringify(snapshot);
      await cloud.setPeriodState(data.month, close, reason);
      setSaveState("محفوظ في قاعدة البيانات");
    } catch (error) {
      setSaveState(error instanceof Error ? error.message : "تعذر تأكيد حالة الشهر");
      throw error;
    } finally { setPeriodBusy(false); }
  };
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
        if (data.advanceDeductions?.length) throw new Error("ألغِ ربط أقساط الشهر من صفحة السلف قبل استبدال المسير بملف Excel.");
        const employees = await importPayrollXlsx(file);
        
        if (!roster.length) setRoster(mergeRoster([], employees));
        setData(previous => ({ ...previous, employees, residencyPolicy: "nationality-monthly", allocations: [], residencyExpenses: [], rosterSources: [], rosterReview: [] }));
        setNotice(`استوردت ${employees.length} موظفًا. راجع الجنسيات والمبالغ ومراكز التكلفة. تُحسب الإقامة ورخص العمل وفق تكلفة الشهر ${display(monthlyResidencyCost(data) ?? 862.5)} لغير السعودي و0 للسعودي. لم تُستورد الهوية أو الآيبان أو قيمة الإقامة المحسوبة من الملف كدفعة إضافية.`);
      } else if (file.name.toLowerCase().endsWith(".json")) {
        if (file.size > 15_000_000) throw new Error("الملف كبير جدًا");
        const text = await file.text();
        const saved: unknown = JSON.parse(text);
        if (saved && typeof saved === "object" && "version" in saved && saved.version === 2) {
          const register = parseRegister(text);
          assertCostPolicyHistory(backup(),register);
          setCostPolicies(register.costPolicies ?? []); setRoster(register.roster); setMonths(register.months); setDepartmentCatalog(register.departments ?? []); setLedgerAdvances(register.advances ?? []); setLedgerPayments(register.advancePayments ?? []); setData(register.months[register.lastMonth]!); 
          setNotice("استعيد سجل الموظفين والمسيرات الشهرية."); return;
        }
        if (!saved || typeof saved !== "object" || !("version" in saved) || saved.version !== 1 || !("data" in saved) ||
          !saved.data || typeof saved.data !== "object" || !("employees" in saved.data) || !Array.isArray(saved.data.employees) ||
          !("residencyExpenses" in saved.data) || !Array.isArray(saved.data.residencyExpenses) ||
          !("allocations" in saved.data) || !Array.isArray(saved.data.allocations) || saved.data.employees.length > 3000)
          throw new Error("نسخة الاحتياط لا تطابق تنسيق المسير");
        if (data.advanceDeductions?.length) throw new Error("ألغِ ربط أقساط الشهر قبل استبدال بيانات الشهر بنسخة قديمة.");
        const imported = saved.data as State;
        if (imported.costPolicy) throw new Error("لاستيراد شهر بسياسة مؤرخة استخدم نسخة السجل الكاملة للإصدار 2 للحفاظ على تاريخ السياسات.");
        if (imported.advanceDeductions !== undefined) throw new Error("استخدم نسخة سجل كاملة بصيغة JSON للإصدار 2 لاستيراد روابط أقساط السلف.");
        const hasStringFields = (value: unknown, keys: string[]) => Boolean(value && typeof value === "object" && !Array.isArray(value) &&
          keys.every(key => typeof (value as Record<string, unknown>)[key] === "string" && String((value as Record<string, unknown>)[key]).length < 500));
        if (typeof imported.month !== "string" || typeof imported.daysInPeriod !== "string" ||
          imported.residencyExpenses.length > 10000 || imported.allocations.length > 10000 ||
          !imported.employees.every(isPayrollEmployee) ||
          !imported.residencyExpenses.every(value => hasStringFields(value, Object.keys(blankExpense()))) ||
          !imported.allocations.every(value => hasStringFields(value, Object.keys(blankAllocation()))))
          throw new Error("حقول نسخة الاحتياط غير صالحة");
        const restoredMonths={...months,[data.month]:data,[imported.month]:imported};
        const restored=parseRegister(JSON.stringify({ ...backup(), months: restoredMonths, lastMonth: imported.month }));
        assertCostPolicyHistory(backup(),restored);
        setMonths(restoredMonths);setData(imported); 
        if (!roster.length) setRoster(mergeRoster([], imported.employees));
        setNotice("تم استيراد نسخة العمل. راجع التنبيهات قبل تصدير التقارير.");
      } else throw new Error("اختر ملف FIN-PY-01.xlsx أو نسخة JSON من هذا القسم");
    } catch (error) { setNotice(error instanceof Error ? error.message : "تعذر استيراد الملف"); }
    if (uploadRef.current) uploadRef.current.value = "";
  };
  const importNationalities = async (file?: File) => {
    if (!file) return;
    try {
      const source = await importPayrollXlsx(file);
      const applied = applyNationalities(data.employees, source);
      if (!applied.matched) throw new Error("لم تتطابق جنسيات مع الرقم الوظيفي واسم موظف في المسير؛ لم تُغيّر بيانات");
      setDraftEmployee(null);
      setData(previous => ({ ...previous, residencyPolicy: "nationality-monthly", employees: applyNationalities(previous.employees, source).employees }));
      setRoster(previous => previous.map(item => {
        const current = employeeForMonth(item, data.month).employee;
        const match = applyNationalities([current], source);
        return match.matched ? scheduleEmployeeRevision(item, match.employees[0]!, data.month, "استيراد جنسية بمطابقة الرقم والاسم") : item;
      }));
      setNotice(`طابقت جنسية ${applied.matched} موظف وطبقت سياسة الإقامة ورخص العمل لهذا الشهر وللموظفين المطابقين في السجل. ${applied.missing} موظف يحتاج مراجعة الجنسية. مبالغ الرواتب والأشهر الأخرى محفوظة.`);
    } catch (error) { setNotice(error instanceof Error ? error.message : "تعذر استيراد الجنسيات"); }
    if (nationalityUploadRef.current) nationalityUploadRef.current.value = "";
  };
  const exportCsv = (scope: "payroll" | "centers" | "departments" | "projects") => {
    if (!valid) { setNotice("أكمل البيانات وعالج التنبيهات قبل تصدير المسير والملخص."); return; }
    const summary = scope === "centers" ? result.summaries : grouped(result.summaries, scope === "projects" ? "project" : "department");
    const rows: (string | number)[][] = scope === "payroll"
      ? [["الرقم الوظيفي", "الاسم", "المسمى", "الإدارة", "المشروع", "الجنسية", ...fields.map(([, label]) => label),
          "إجمالي الاستحقاقات", "خصم الغياب", "أقساط من سجل السلف", "إجمالي الخصومات", "صافي الراتب", "الإقامة ورخص العمل للفترة", "تكاليف ومخصصات إضافية", "التكلفة الاسمية", "التكلفة بعد الغياب"],
        ...result.rows.map(row => {
          const source = data.employees.find(employee => employee.id.trim() === row.id);
          return [row.id, row.name, row.jobTitle, row.department, row.project, nationalityLabel(source?.nationality), ...fields.map(([key]) => source?.[key] ?? ""),
            row.gross, row.absenceDeduction, row.managedAdvances, row.deductions, row.net, row.residency, row.employerExtras, row.nominalCompanyCost, row.companyCost];
        })]
      : [["الإدارة", "المشروع", "العمالة المكافئة", "الاستحقاقات", "الخصومات", "صافي الرواتب", "خصم الغياب", "الإقامة", "نهاية الخدمة", "الإجازات", "التأمين الطبي", "تأمينات الشركة", "التذاكر", "إجمالي التكاليف الأخرى", "التكلفة الاسمية", "التكلفة بعد الغياب"],
        ...summary.map(row => [row.department, row.project, row.employees, row.gross, row.deductions, row.net, row.absenceDeduction, row.residency,
          row.eosAccrual, row.leaveAccrual, row.medical, row.employerInsurance, row.airfare, row.employerExtras, row.nominalCompanyCost, row.companyCost])];
    download(`FIN-PY-01-${scope}-${data.month}.csv`, "text/csv;charset=utf-8", csv(rows));
  };
  const total = { gross: sum(result.rows.map(row => row.gross)), net: sum(result.rows.map(row => row.net)),
    extras: sum(result.rows.map(row => row.employerExtras)), nominal: sum(result.rows.map(row => row.nominalCompanyCost)), cost: sum(result.rows.map(row => row.companyCost)) };

  const costTotals = Object.fromEntries(companyCostColumns.map(({ key }) => [key, sum(result.rows.map(row => row[key]))])) as Record<typeof companyCostColumns[number]["key"], number>;
  const showCostColumn = (key: string) => {
    editorRef.current?.querySelector<HTMLElement>(`thead [data-payroll-key="${key}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  };
  const costBreakdown = (navigation = false) => <section className="payroll-cost-breakdown" aria-label="تفاصيل التكاليف الأخرى">
    <div className="payroll-summary-heading"><div><h3>تفاصيل تكاليف الشركة الأخرى — {data.month}</h3>
      <p>إجماليات مسير الشهر كاملًا، وتُحدّث بعد حفظ بند الموظف. تشمل المصروفات والمخصصات ولا تمثل إجمالي المدفوعات النقدية.</p></div>
      <div className="payroll-cost-grand">إجمالي التكاليف الأخرى<strong>{display(total.extras)}</strong></div></div>
    <div className="payroll-cost-cards">{companyCostColumns.map(({ key, label, note }) => <article className={`payroll-cost-card payroll-cost-${key}`} key={key} data-cost-key={key}>
      <h4>{label}</h4><strong>{display(costTotals[key])}</strong><p>{note}</p>
      {navigation && <button type="button" onClick={() => showCostColumn(key)} aria-label={`عرض عمود ${label}`}>عرض العمود</button>}
    </article>)}</div>
    <p className="payroll-cost-equation">تكلفة الشركة بعد الغياب = الاستحقاقات − خصم الغياب + التكاليف الأخرى. حصة الموظف في التأمينات والسلف والجزاءات تؤثر على صافي الراتب، ولا تُضاف كتكلفة جديدة.</p>
  </section>;

  return <div className="min-h-screen bg-background payroll-app" dir="rtl">
    <AppHeader />
    <main className="payroll-workspace no-print" id="main-content" inert={leavingForAdvances || periodBusy} aria-busy={leavingForAdvances || periodBusy}>
      <div className="payroll-head no-print">
        <div><Link to="/">مكتبة النماذج</Link><span> / المالية والموارد البشرية</span><h1>مسير الرواتب ومراكز التكلفة</h1>
          <p>مسير شهري، مصروفات إقامة مؤيدة بالمراجع، وتوزيع تكلفة العاملين على الإدارات والمشاريع.</p></div>
        <span className="payroll-code">FIN-PY-01</span>
      </div>
      <div className="payroll-toolbar no-print">
        <label>شهر المسير<input aria-label="شهر المسير" type="month" value={data.month} onChange={event => switchMonth(event.target.value)} /></label>
        <label>أيام احتساب الغياب<input aria-label="أيام احتساب الغياب" disabled={periodClosed} type="number" min="1" max="31" value={data.daysInPeriod}
          onChange={event => setData(previous => ({ ...previous, daysInPeriod: event.target.value }))} /></label>
        {data.costPolicy && policyNumber(data.daysInPeriod)!==policyNumber(data.costPolicy.daysInPeriod) && <label>سبب استثناء أيام الاحتساب<input aria-label="سبب استثناء أيام الاحتساب" disabled={periodClosed} maxLength={200} value={data.policyOverrideReason ?? ""} onChange={event=>setData(previous=>({...previous,policyOverrideReason:event.target.value}))}/></label>}

        <input ref={uploadRef} className="sr-only" type="file" accept=".xlsx,.json" disabled={periodClosed} aria-label="استيراد مسير أو نسخة احتياط" onChange={event => void importFile(event.target.files?.[0])} />
        <button type="button" disabled={periodClosed} onClick={() => uploadRef.current?.click()}>استيراد Excel / JSON</button>
        <button type="button" onClick={() => download(`FIN-PY-01-backup-${data.month}.json`, "application/json;charset=utf-8",
          JSON.stringify(backup(), null, 2))}>حفظ نسخة السجل والمسيرات JSON</button>
      </div>
      <div className="payroll-toolbar payroll-report-controls no-print" aria-label="طباعة التقرير الرسمي">
        <label>محتوى التقرير<select aria-label="محتوى التقرير الرسمي" value={reportScope} onChange={event => {const next=event.target.value as PayrollReportScope;if(next!==reportScope){setReportScope(next);setReportReady(false);}}}>
          <option value="payroll">المسير والاستحقاقات والتأمينات</option><option value="costs">تكلفة الموظفين</option><option value="summary">ملخص الإدارات والمشاريع</option><option value="all">التقرير الكامل</option><option value="comparison">مقارنة المسيرات</option><option value="review">تقرير مراجعة البيانات</option><option value="bank">مطابقة ملف التحويل</option>
        </select></label>
        <button type="button" disabled={!canPrint || !reportReady} onClick={() => setReportPreview(previous=>!previous)}>{reportPreview ? "إخفاء المعاينة الرسمية" : "معاينة أوراق الشركة"}</button>
        <button type="button" disabled={!canPrint || !reportReady} onClick={() => window.print()}>طباعة التقرير الرسمي / PDF</button>
        <span>ورق A4 أفقي — الترويسة والتذييل الرسميان في كل صفحة. الطباعة تشمل كامل المسير، مع فصل الاستحقاقات والخصومات والتكاليف لسهولة القراءة.</span>
      </div>
      {reportScope==="comparison" && <p className="payroll-info no-print">التقرير المختار يقارن <bdi dir="ltr">{data.month}</bdi> مع <bdi dir="ltr">{baselineMonth || "غير محدد"}</bdi>. <button type="button" onClick={()=>setTab("comparison")}>اختيار شهر المقارنة ومراجعة الفروق</button></p>}
      {data.costPolicy && <p className="payroll-info no-print" aria-label="نسخة سياسة الشهر">نسخة سياسة الشهر: <bdi dir="ltr">{data.costPolicy.effectiveMonth}</bdi> · الأيام المرجعية: {data.costPolicy.daysInPeriod} · سبب السياسة: {data.costPolicy.reason}{data.policyChangeReason && ` · سبب التطبيق: ${data.policyChangeReason}`}</p>}
      <p className="payroll-info no-print">قائمة الموظفين والمسيرات محفوظة في قاعدة بيانات النظام للحسابات المخوّلة. يبدأ الشهر الجديد بالنشطين وقيمهم الافتراضية مع تصفير البنود المتغيرة. تابع حالة الحفظ أدناه قبل إغلاق الصفحة. بيانات الموظفين الأولية مصدرها 31 أغسطس 2026 وتحتاج مراجعة التغيرات اللاحقة.</p>
      <div className="payroll-toolbar no-print"><Link to="/advances" className="payroll-advances-link" onClick={event => {
        event.preventDefault();
        if (draftEmployee) { setNotice("احفظ بند الموظف أو ألغِ التعديل قبل الانتقال لإدارة السلف."); return; }
        if (autosaveTimer.current) { clearTimeout(autosaveTimer.current); autosaveTimer.current = null; }
        ++saveSequence.current; setLeavingForAdvances(true);
        setSaveState("جارٍ الحفظ في قاعدة البيانات…");
        void cloud.save(snapshot).then(() => { savedSignature.current = JSON.stringify(snapshot); window.location.assign("/advances"); })
          .catch(error => { setLeavingForAdvances(false); setSaveState(error instanceof Error ? error.message : "تعذر الحفظ قبل الانتقال"); });
      }}>إدارة السلف</Link><p role="status" className="payroll-info">{saveState}</p>
        <button type="button" onClick={() => setRetrySave(value => value + 1)}>إعادة محاولة الحفظ</button>
        <button type="button" onClick={() => window.location.reload()}>إعادة تحميل البيانات السحابية</button>
        <button type="button" disabled={saveState !== "محفوظ في قاعدة البيانات"} onClick={cloud.logout}>تسجيل الخروج</button>
        <button type="button" onClick={() => {
          const raw = localStorage.getItem(registerKey);
          if (!raw) { setNotice("لا توجد نسخة محلية سابقة في هذا المتصفح."); return; }
          download("payroll-previous-local.json", "application/json;charset=utf-8", raw);
          setNotice("نُزلت النسخة المحلية السابقة. استوردها من زر JSON فقط إذا أردت نقل بياناتها إلى القاعدة، بعد مقارنة الأشهر الحالية.");
        }}>تنزيل النسخة المحلية السابقة</button>
      </div>
      {notice && <p className="payroll-notice no-print" role="status">{notice}</p>}
      <PayrollGovernancePanel cloud={cloud} month={data.month} canClose={valid && !draftEmployee} transition={transitionPeriod} />
      <nav className="payroll-tabs no-print" aria-label="أقسام مسير الرواتب">
        {([['employees', 'سجل الموظفين'], ['payroll', 'المسير'], ['residency', 'الإقامات'], ['allocation', 'التوزيع'], ['summary', 'الملخصات'], ['policy', 'السياسات'], ['comparison', 'المقارنة'], ['review', 'المراجعة'], ['bank', 'مطابقة التحويل']] as const).map(([id, label]) =>
          <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>{label}</button>)}
      </nav>
      <div className="payroll-review-summary no-print" aria-label="ملخص فحص المسير"><span>{review.blocking} ملاحظة يلزم تصحيحها · {review.advisory} للمراجعة الاسترشادية</span><button type="button" onClick={()=>setTab("review")}>فتح مراجعة بيانات المسير</button></div>
      {tab==="review" && <PayrollReviewPanel key={data.month} value={review} editing={!!draftEmployee} open={(target,id)=>{setTab(target);if(target==="payroll")setSearchEmployee(id);}} exportCsv={()=>{if(!draftEmployee)download(`FIN-PY-01-review-${data.month}.csv`,"text/csv;charset=utf-8",reviewCsv(review));}} preview={()=>{setReportScope("review");setReportPreview(true);setTimeout(()=>document.querySelector(".payroll-print-report")?.scrollIntoView({behavior:"smooth",block:"start"}),0);}} />}
      {tab==="bank" && <PayrollBankPanel month={data.month} value={bankResult} source={bankFile?.source} stale={!!bankFile&&!bankCurrent} ready={bankReady} importFile={importBankFile} clear={()=>{setBankFile(null);setReportPreview(false);}} template={()=>download(`FIN-PY-01-bank-template-${data.month}.csv`,"text/csv;charset=utf-8","\uFEFFmonth,employee_id,amount,reference\r\n")} exportCsv={()=>{if(bankResult)download(`FIN-PY-01-bank-review-${data.month}.csv`,"text/csv;charset=utf-8",bankReconciliationCsv(bankResult,bankFile?.source));}} preview={()=>{setReportScope("bank");setReportPreview(true);setTimeout(()=>document.querySelector(".payroll-print-report")?.scrollIntoView({behavior:"smooth",block:"start"}),0);}} />}
      {tab==="comparison" && comparison && <PayrollComparisonPanel key={data.month+":"+baselineMonth} value={comparison} baseline={baselineMonth} choices={comparisonChoices} choose={setComparisonBaseline} editing={!!draftEmployee} currentClosed={periodClosed} baselineClosed={payrollPeriodClosed(cloud.governance,baselineMonth)} exportCsv={exportComparison} preview={()=>{setReportScope("comparison");setReportPreview(true);setTimeout(()=>document.querySelector(".payroll-print-report")?.scrollIntoView({behavior:"smooth",block:"start"}),0);}} />}
      {tab === "policy" && <PayrollPolicyEditor key={data.month} policies={costPolicies} month={data} closed={periodClosed} editing={!!draftEmployee} save={setCostPolicies} apply={updated => {setData(updated);setNotice("طُبقت نسخة السياسة على الشهر المعروض بسبب موثق. راجع الإجماليات وحالة الحفظ.");}} />}
      <fieldset disabled={periodClosed} className="payroll-edit-controls"><section className="payroll-residency-policy no-print" aria-label="سياسة الإقامة ورخص العمل">
        <div><h2>الإقامة ورخص العمل حسب الجنسية</h2>
          <p>سعودي: 0.00 · غير سعودي: {display(monthlyResidencyCost(data) ?? 862.5)} ريال شهريًا إجمالًا للبندين، وفق السياسة التي حددتها. لا يُخفض هذا المبلغ بسبب أيام الغياب.</p>
          <p>{data.residencyPolicy === "nationality-monthly" ? "السياسة مفعّلة لهذا الشهر. مصروفات السداد الموثقة لا تُضاف مرة ثانية فوق الرسم الشهري." :
            "هذا الشهر محفوظ بطريقة توزيع المصروفات الموثقة السابقة؛ تفعيل السياسة يغيّر حساب هذا الشهر فقط."}</p>
          {data.employees.some(employee => !["saudi", "non-saudi"].includes(employee.nationality ?? "")) &&
            <p className="payroll-nationality-warning">الجنسية غير محددة لبعض الموظفين. استوردها من ملف المسير أو عدّلها في صف الموظف؛ لا تُستنتج من الاسم أو قيمة التأمينات.</p>}
        </div>
        <div className="payroll-row-actions">
          <input type="file" accept=".xlsx" className="sr-only" ref={nationalityUploadRef} aria-label="ملف استيراد الجنسيات فقط"
            onChange={event => void importNationalities(event.target.files?.[0])} />
          <button type="button" onClick={() => nationalityUploadRef.current?.click()}>استيراد الجنسيات فقط وتطبيق السياسة</button>
          {data.residencyPolicy !== "nationality-monthly" && <button type="button" onClick={() => {
            setData(previous => ({ ...previous, residencyPolicy: "nationality-monthly" }));
            setNotice(`فُعّلت سياسة ${display(monthlyResidencyCost(data) ?? 862.5)} لغير السعودي و0 للسعودي في الشهر المعروض. حدد الجنسيات الناقصة قبل التصدير.`);
          }}>تطبيق السياسة على هذا الشهر</button>}
        </div>
      </section></fieldset>
      {tab === "employees" && <section className="payroll-panel no-print">
        <div className="payroll-section-heading"><div><h2>سجل الموظفين النشطين</h2>
          <p>استورد المسير مرة واحدة أو أضف الموظفين في مسير الشهر ثم احفظهم في السجل. راجع حالة النشاط؛ ملف المسير لا يثبت أن جميع الموظفين ما زالوا نشطين.</p></div>
          <button type="button" onClick={saveDefaults}>إضافة موظفي المسير الجدد إلى السجل</button></div>
        <p className="payroll-info">تُحفظ الرواتب والتكاليف والإدارات بتاريخ سريان. الأشهر الموجودة لا تتغير عند تعديل السجل. تاريخ الانتهاء يمنع الإدراج بعد آخر يوم عمل؛ الموظف غير النشط وله تاريخ انتهاء يبقى مؤهلًا لإنشاء الأشهر التاريخية داخل فترة عمله. لا يفترض النظام تاريخ مباشرة أو انتهاء للبيانات القديمة.</p>
        {!roster.length && <p className="payroll-empty">لم تُحفظ قائمة الموظفين بعد. استورد ملفك أو أضف الموظفين ثم احفظ القائمة.</p>}
        {roster.map((item, index) => <div className="payroll-item" key={item.employee.id}>
          <strong>{item.employee.id} — {item.employee.name}</strong>
          <div className="payroll-fields">
            <label>حالة الموظف<select aria-label={`حالة ${item.employee.id}`} value={item.active ? "active" : "inactive"}
              onChange={event => setRoster(previous => previous.map((row, at) => at === index ? { ...row, active: event.target.value === "active" } : row))}>
              <option value="active">نشط</option><option value="inactive">غير نشط</option></select></label>

          </div>
          <PayrollEmployeeHistoryEditor key={item.employee.id + ":" + data.month} item={item} month={data.month}
            save={updated => setRoster(previous => previous.map(row => row.employee.id === item.employee.id ? updated : row))}
            department={(value, change) => <div className="payroll-department-field"><span>الإدارة / القسم المؤرخ</span><DepartmentSelect label={`الإدارة / القسم المؤرخ ${item.employee.id}`} value={value} options={departmentOptions} onCreate={addDepartment} onChange={change} /></div>} />
        </div>)}
      </section>}
      {(data.rosterReview?.length ?? 0) > 0 && <fieldset disabled={periodClosed} className="payroll-edit-controls"><section className="payroll-panel no-print" aria-label="مراجعة إعداد الشهر">
        <h2>مراجعة إعداد الشهر</h2><p className="payroll-info">تغيير جهة العمل لا ينقل نسب التوزيع القديمة تلقائيًا. مبالغ الشهر لم تُخفض تلقائيًا عند المباشرة أو الانتهاء خلاله؛ راجع الراتب والأيام والتوزيع وفق السياسة المعتمدة قبل تأكيد المراجعة والتصدير أو الإقفال.</p>
        {data.rosterReview?.map((row,index) => <label className="payroll-info" style={{ display:"block" }} key={row.employeeId}>
          <input type="checkbox" aria-label={`مراجعة إعداد ${row.employeeId}`} checked={row.acknowledged} onChange={event => setData(previous => ({ ...previous, rosterReview: (previous.rosterReview ?? []).map((item,at) => at === index ? { ...item, acknowledged:event.target.checked } : item) }))} />
          {row.employeeId}: راجعت {row.assignmentChanged ? "تغيير الإدارة أو المشروع وتوزيع التكلفة، " : ""} بيانات الشهر وفترة العمل {row.startDate || "غير محددة"} إلى {row.endDate || "مستمرة"}.
        </label>)}
      </section></fieldset>}
      {result.issues.length > 0 && <section className="payroll-issues no-print" aria-label="تنبيهات مراجعة المسير"><strong>{result.issues.length} تنبيه للمراجعة</strong>
        <ul>{result.issues.slice(0, 20).map(issue => <li key={issue.code}>{issue.employeeId && `${issue.employeeId}: `}{issue.message}</li>)}</ul>
        {result.issues.length > 20 && <p>هناك تنبيهات إضافية. راجع البيانات والمراكز قبل التصدير.</p>}
      </section>}
      {tab === "payroll" && <section className="payroll-panel no-print">
        <div className="payroll-section-heading"><div><h2>إدارة مسير الرواتب</h2>
          <p>أضف موظفًا أو عدّل بنوده أو احذفه من مسير الشهر. اختر الإدارة أو القسم من المسميات المحفوظة، أو أضف اسمًا جديدًا. الحذف والتعديل هنا يخصان الشهر المعروض؛ سجل الموظفين الافتراضي والأشهر السابقة محفوظة.</p></div>
          <div className="payroll-row-actions"><button type="button" disabled={periodClosed} onClick={() => editEmployee(-1)}>+ إضافة موظف للمسير</button>
            <button type="button" disabled={periodClosed} onClick={saveDefaults}>إضافة موظفي المسير الجدد إلى السجل</button></div></div>
        {costBreakdown(true)}
        <div className="payroll-list-tools"><label>البحث في موظفي المسير<input type="search" aria-label="البحث في موظفي المسير" value={searchEmployee}
          placeholder="اسم الموظف أو الرقم الوظيفي أو الإدارة" onChange={event => setSearchEmployee(event.target.value)} /></label>
          <strong>{data.employees.length} موظفًا في مسير {data.month}</strong>
          {removedEmployee?.month === data.month && <button type="button" disabled={periodClosed} onClick={undoDelete}>تراجع عن آخر حذف</button>}</div>
        <p className="payroll-info">كل موظف في صف أفقي واحد. حرّك الشريط أسفل الجدول لعرض جميع البنود؛ الرقم الوظيفي ثابت أثناء التمرير، ويثبت الاسم وأزرار الإجراءات أيضًا على الشاشات الواسعة. الصف المفتوح للتعديل مسودة حتى تضغط «حفظ بند الموظف».</p>
        <p className="payroll-absence-help">أدخل أيام الغياب مباشرة في الخلية المظللة؛ الخصم والصافي يتحدثان تلقائيًا. خصم الغياب = (الأساسي + السكن + النقل + البدلات الأخرى) × أيام الغياب ÷ أيام الاحتساب. الصف المفتوح للتعديل يحتاج حفظ بند الموظف.</p>
        <p className="payroll-info">أقساط سجل السلف تظهر في عمود مستقل. خانة السلف اليدوية للخصومات المستقلة عنها؛ راجع الفصل بينهما لمنع التكرار.</p>
        {data.employees.length === 0 && draftEmployee?.index !== -1 && <p className="payroll-empty">ابدأ بإضافة موظف أو استيراد ملف المسير.</p>}
        {data.employees.length > 0 && !draftEmployee && searchEmployee.trim() && !data.employees.some(employee => [employee.id, employee.name, employee.department, employee.project].join(" ").toLocaleLowerCase().includes(searchEmployee.trim().toLocaleLowerCase())) &&
          <div className="payroll-empty" role="status"><p>لا يوجد موظف يطابق هذا البحث في مسير هذا الشهر.</p>
            <button type="button" onClick={() => setSearchEmployee("")}>مسح البحث وعرض جميع الموظفين</button>
          </div>}
        {periodClosed && <p className="payroll-info">المسير مقفل للقراءة فقط؛ يمكنك البحث والتنقل بين الأعمدة دون تعديل البيانات.</p>}
        <fieldset className="payroll-edit-controls" disabled={periodClosed}>
        {draftEmployee?.month === data.month && <PayrollInsuranceEditor employee={draftEmployee.employee} onChange={employee => setDraftEmployee(previous => previous && ({ ...previous, employee }))} />}
        <div className="payroll-grid-scroll" role="region" aria-label="جدول مسير الرواتب الأفقي" tabIndex={0} ref={editorRef}>
          <table className="payroll-grid"><thead><tr className="payroll-column-groups">
            {gridGroups.map(([group, label]) => <th scope="colgroup" key={group} className={`payroll-group-${group}`} colSpan={gridColumns.filter(column => column.group === group).length}>{label}</th>)}
            <th scope="colgroup" colSpan={1}>الإجراءات</th>
          </tr><tr className="payroll-column-labels">
            {gridColumns.map(column => <th key={column.key} scope="col" data-payroll-key={column.key} className={columnClass(column)}>{column.label}</th>)}
            <th scope="col" className="payroll-sticky-actions">الإجراءات</th>
          </tr></thead><tbody>
            {[...data.employees.map((employee, index) => ({ employee, index })), ...(draftEmployee?.month === data.month && draftEmployee.index === -1 ? [{ employee: draftEmployee.employee, index: -1 }] : [])].map(({ employee, index }) => {
              const editing = draftEmployee?.month === data.month && draftEmployee.index === index;
              if (!editing && ![employee.id, employee.name, employee.department, employee.project].join(" ").toLocaleLowerCase().includes(searchEmployee.trim().toLocaleLowerCase())) return null;
              const shown = editing ? draftEmployee.employee : employee;
              const calculated = editing ? calculatePayroll({ ...data, employees: [shown], allocations: [],
                residencyExpenses: data.residencyExpenses.filter(row => row.employeeId.trim() === employee.id.trim()).map(row => ({ ...row, employeeId: shown.id.trim() })) }).rows[0]
                : result.rows.find(row => row.id === employee.id && employee.id);
              return <tr className={`payroll-grid-row ${editing ? "is-editing" : ""}`} key={index} data-employee-id={shown.id}>
                {gridColumns.map(column => <td key={column.key} data-payroll-key={column.key} className={columnClass(column)}>
                  {!column.calculated && column.key === "absenceDays" ? <input className="payroll-absence-input" type="number" min="0" max={Number(data.daysInPeriod) || 31} step="1"
                    aria-label={editing ? "أيام الغياب" : `أيام الغياب ${employee.id}`} value={shown.absenceDays}
                    onChange={event => {
                      const value = event.target.value;
                      if (editing) setDraftEmployee(previous => previous && ({ ...previous, employee: { ...previous.employee, absenceDays: value } }));
                      else updateList("employees", index, { absenceDays: value });
                    }} /> : column.calculated ? column.key === "residency" && data.residencyPolicy === "nationality-monthly" && !["saudi", "non-saudi"].includes(shown.nationality ?? "") ? "حدد الجنسية" : calculated ? display(calculated[column.key]) : "—" :
                    column.key === "nationality" ? editing ? <select aria-label="الجنسية" value={shown.nationality ?? "unknown"}
                      onChange={event => setDraftEmployee(previous => previous && ({ ...previous, employee: { ...previous.employee, nationality: event.target.value as NonNullable<PayrollInput["nationality"]> } }))}>
                      <option value="unknown">غير محدد — يحتاج مراجعة</option><option value="saudi">سعودي</option><option value="non-saudi">غير سعودي</option>
                    </select> : nationalityLabel(shown.nationality) :
                    column.key === "department" && editing ? <DepartmentSelect label={column.label} value={shown.department} options={departmentOptions} onCreate={addDepartment}
                      onChange={department => setDraftEmployee(previous => previous && ({ ...previous, employee: { ...previous.employee, department } }))} /> :
                    shown.insurance && (column.key === "employeeInsurance" || column.key === "employerInsurance") ? <span className="payroll-auto-insurance">{calculated ? display(calculated[column.key]) : "راجع الإعداد"} <small>آلي</small></span> :
                    editing ? <input aria-label={column.label} inputMode={fields.some(([field]) => field === column.key) ? "decimal" : "text"} value={shown[column.key]}
                      onChange={event => setDraftEmployee(previous => previous && ({ ...previous, employee: { ...previous.employee, [column.key]: event.target.value } }))} />
                      : <span>{shown[column.key] || "—"}</span>}
                </td>)}
                <td className="payroll-sticky-actions"><div className="payroll-row-actions">
                  {editing ? <><button type="button" onClick={saveEmployee}>حفظ بند الموظف</button>
                    <button type="button" onClick={() => setDraftEmployee(null)}>إلغاء التعديل</button></> :
                    <><button type="button" aria-label={`تعديل الموظف ${employee.id || index + 1}`} onClick={() => editEmployee(index)}>تعديل</button>
                      <button type="button" className="payroll-remove" aria-label={`حذف الموظف ${employee.id || index + 1} من المسير`} onClick={() => deleteEmployee(index)}>حذف</button></>}
                </div></td>
              </tr>;
            })}
          </tbody><tfoot><tr>{gridColumns.map(column => <td key={column.key} className={columnClass(column)} data-payroll-key={column.key}>
            {column.key === "name" ? "إجمالي المسير كاملًا" : column.group === "identity" || column.group === "assignment" || column.key === "absenceDays" ? "—" :
              display(sum(result.rows.map(row => Number(row[column.key as keyof PayrollResult]))))}
          </td>)}<td className="payroll-sticky-actions">{result.rows.length} موظف</td></tr></tfoot></table>
        </div>
      </fieldset>
      </section>}
      {tab === "residency" && <fieldset className="payroll-edit-controls" disabled={periodClosed}><section className="payroll-panel no-print"><div className="payroll-section-heading"><div><h2>الإقامات ورخص العمل ومراجع السداد</h2>
        <p>عند تفعيل السياسة تُحمّل {display(monthlyResidencyCost(data) ?? 862.5)} ريال شهريًا لغير السعودي و0 للسعودي. يمكنك الاحتفاظ بمراجع السداد الفعلي وفترة تغطيتها للمراجعة.</p></div>
        <button type="button" onClick={() => setData(previous => ({ ...previous, residencyExpenses: [...previous.residencyExpenses, blankExpense()] }))}>+ إضافة مصروف</button></div>
        <p className="payroll-info">عند تفعيل السياسة لا تُجمع حصة المستند مع الرسم الشهري، منعًا لتكرار التكلفة. الأشهر السابقة التي لم تُفعّل لها السياسة تحتفظ بطريقة توزيع المصروف على فترة التغطية.</p>
        {data.residencyExpenses.map((expense, index) => <div className="payroll-item payroll-cost-residency" key={index}><div className="payroll-fields">
          {([['employeeId', 'الرقم الوظيفي'], ['reference', 'مرجع السداد'], ['amount', 'المبلغ الفعلي']] as const).map(([key, label]) =>
            <label key={key}>{label}<input value={expense[key]} onChange={event => updateList("residencyExpenses", index, { [key]: event.target.value })} /></label>)}
          {([['coverageStart', 'بداية التغطية'], ['coverageEnd', 'نهاية التغطية']] as const).map(([key, label]) =>
            <label key={key}>{label}<input type="date" value={expense[key]} onChange={event => updateList("residencyExpenses", index, { [key]: event.target.value })} /></label>)}
        </div><p className="payroll-residency-share">الموظف: {data.employees.find(employee => employee.id.trim() === expense.employeeId.trim())?.name || "اختر رقمًا وظيفيًا صحيحًا"} · حصة المستند في {data.month}{data.residencyPolicy === "nationality-monthly" ? " (للمراجعة فقط)" : ""}: <strong>{residencyForMonth(expense, data.month) === undefined ? "تحتاج مراجعة" : display(residencyForMonth(expense, data.month)!)}</strong></p>
          <button type="button" className="payroll-remove" onClick={() => remove("residencyExpenses", index)}>حذف المصروف</button></div>)}
        {data.residencyExpenses.length === 0 && <p className="payroll-empty">لم تُدخل مصروفات إقامات موثقة لهذه النسخة.</p>}
      </section></fieldset>}
      {tab === "allocation" && <fieldset className="payroll-edit-controls" disabled={periodClosed}><section className="payroll-panel no-print"><div className="payroll-section-heading"><div><h2>توزيع تكاليف العاملين</h2>
        <p>اختر الإدارة / القسم من القائمة. إذا لم تضف نسبًا لموظف، تُحمّل 100% على إدارته ومشروعه في المسير. عند إضافة أكثر من مركز يجب أن يبلغ مجموع النسب 100%.</p></div>
        <button type="button" onClick={() => setData(previous => ({ ...previous, allocations: [...previous.allocations, blankAllocation()] }))}>+ إضافة نسبة توزيع</button></div>
        {data.allocations.map((allocation, index) => <div className="payroll-item" key={index}><div className="payroll-fields">
          {([['employeeId', 'الرقم الوظيفي'], ['department', 'الإدارة / القسم'], ['project', 'المشروع'], ['percent', 'نسبة التحميل %']] as const).map(([key, label]) =>
            key === "department" ? <div key={key} className="payroll-department-field"><span>{label}</span>
              <DepartmentSelect label={`الإدارة / القسم للتوزيع ${index + 1}`} value={allocation.department} options={departmentOptions} onCreate={addDepartment}
                onChange={department => updateList("allocations", index, { department })} />
            </div> : <label key={key}>{label}<input value={allocation[key]} onChange={event => updateList("allocations", index, { [key]: event.target.value })} /></label>)}
        </div><button type="button" className="payroll-remove" onClick={() => remove("allocations", index)}>حذف النسبة</button></div>)}
        {data.allocations.length === 0 && <p className="payroll-empty">يستخدم المسير مركز الموظف الافتراضي؛ أضف نسبًا إذا كان يعمل لأكثر من إدارة أو مشروع.</p>}
      </section></fieldset>}
      {tab === "summary" && <section className="payroll-panel"><div className="payroll-section-heading no-print"><div><h2>ملخص الرواتب والتكلفة</h2>
        <p>العمالة المكافئة تعكس نسب التحميل، وقد تكون أقل من عدد الموظفين الفعلي للمركز.</p></div>
        <button type="button" disabled={!canPrint || !reportReady} onClick={() => window.print()}>طباعة / PDF</button></div>
        <h2 className="payroll-print-title">مسير الرواتب وملخص مراكز التكلفة — {data.month}</h2>
        <div className="payroll-metrics"><div>الموظفون<strong>{result.rows.length}</strong></div><div>إجمالي الاستحقاقات<strong>{display(total.gross)}</strong></div>
          <div>صافي الرواتب<strong>{display(total.net)}</strong></div><div>مصاريف ومخصصات الشركة<strong>{display(total.extras)}</strong></div>
          <div>التكلفة الاسمية<strong>{display(total.nominal)}</strong></div><div>التكلفة بعد الغياب<strong>{display(total.cost)}</strong></div></div>
        {costBreakdown()}
        {!valid && <p className="payroll-info">الملخص مسودة حتى اكتمال جميع البيانات ومعالجة التنبيهات. التصدير والطباعة غير متاحين قبل المراجعة.</p>}
        {([['centers', 'الإدارات والمشاريع', result.summaries], ['departments', 'الإدارات', grouped(result.summaries, 'department')],
          ['projects', 'المشاريع', grouped(result.summaries, 'project')]] as const).map(([scope, title, rows]) => <section key={scope} className="payroll-summary-section">
          <div className="payroll-summary-heading"><h3>{title}</h3><button className="no-print" type="button" disabled={!valid} onClick={() => exportCsv(scope)}>تصدير CSV</button></div>
          <div className="payroll-table-wrap"><table><thead><tr><th>الإدارة</th><th>المشروع</th><th>عمالة مكافئة</th><th>الاستحقاقات</th><th>الخصومات</th><th>الصافي</th>
            <th>خصم الغياب</th><th className="payroll-cost-residency">الإقامة</th><th className="payroll-cost-eosAccrual">نهاية الخدمة</th><th className="payroll-cost-leaveAccrual">الإجازات</th><th className="payroll-cost-medical">التأمين الطبي</th><th className="payroll-cost-employerInsurance">التأمينات — حصة الشركة</th><th className="payroll-cost-airfare">التذاكر</th><th className="payroll-group-company">إجمالي التكاليف الأخرى</th><th>التكلفة الاسمية</th><th>بعد الغياب</th></tr></thead><tbody>
            {rows.map((row, index) => <tr key={index}><td>{row.department || '—'}</td><td>{row.project || '—'}</td><td>{row.employees.toLocaleString('ar-SA-u-nu-latn', { maximumFractionDigits: 3 })}</td>
              {(['gross', 'deductions', 'net', 'absenceDeduction', 'residency', 'eosAccrual', 'leaveAccrual', 'medical', 'employerInsurance', 'airfare', 'employerExtras', 'nominalCompanyCost', 'companyCost'] as const)
                .map(key => <td key={key} className={companyCostColumns.some(column => column.key === key) ? "payroll-cost-" + key : key === "employerExtras" ? "payroll-group-company" : ""}>{display(row[key])}</td>)}</tr>)}
          </tbody></table></div></section>)}
        <button className="no-print" type="button" disabled={!valid} onClick={() => exportCsv('payroll')}>تصدير المسير CSV</button>
        <p className="payroll-info">مخصصا نهاية الخدمة والإجازة مدخلات شهرية تحتاج مراجعة الموارد البشرية والمالية؛ لا يحسب هذا القسم استحقاق التسوية النهائي. التأمينات تُحسب تلقائيًا عند ضبط الأجر الخاضع والنسب لكل موظف، مع إبقاء المبالغ اليدوية السابقة.</p>
      </section>}
    </main>
    {canPrint && <PayrollPrintReport sections={reportSections} month={data.month} days={data.daysInPeriod} closed={periodClosed} policyNote={`سياسة التكلفة: ${data.costPolicy?.effectiveMonth ?? "الطريقة الأساسية السابقة"}${data.costPolicy ? " · أيام السياسة: "+data.costPolicy.daysInPeriod : ""} · ${data.residencyPolicy === "nationality-monthly" ? `إقامة ورخص غير السعودي: ${display(monthlyResidencyCost(data) ?? 862.5)} · السعودي: 0` : "الإقامة: توزيع المستندات الموثقة حسب فترة التغطية"}${data.policyOverrideReason ? " · استثناء الأيام: "+data.policyOverrideReason : ""}${data.policyChangeReason ? " · سبب تطبيق السياسة: "+data.policyChangeReason : ""}${comparisonPrintNote}`} preview={reportPreview} onReady={setReportReady} />}
    {!canPrint && <p className="payroll-print-invalid">{reportScope==="bank" ? "مطابقة التحويل غير جاهزة للطباعة. عالج أخطاء المسير ثم ارفع ملف CSV للشهر والصافي الحاليين." : reportScope==="review" ? "احفظ بند الموظف المفتوح أو ألغِ تعديله قبل طباعة تقرير المراجعة." : reportScope==="comparison" ? "المقارنة غير جاهزة للطباعة. اختر شهرًا مرجعيًا موجودًا وصحح تنبيهات الشهرين واحفظ بند الموظف المفتوح." : "التقرير غير جاهز للطباعة. احفظ بند الموظف المفتوح وعالج التنبيهات ومراجعات الشهر أولًا."}</p>}
  </div>;
}
