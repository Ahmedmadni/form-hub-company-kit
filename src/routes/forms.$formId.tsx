import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronDown, ChevronLeft, FileDown, Info, Printer, RotateCcw } from "lucide-react";
import { categories, getForm, type FormField, type FormSection } from "@/lib/forms";
import { workflows, workflowsForForm } from "@/lib/workflows";
import { policyForForm, departmentLabels, informationClassLabels, conditionalReviews } from "@/lib/form-policies";
import { AppHeader, Wordmark } from "@/components/Brand";
import { AdministrativeDecision } from "@/components/AdministrativeDecision";
import tyre from "@/assets/letterhead-tyre.png.asset.json";
import tyreLight from "@/assets/letterhead-tyre-light.png.asset.json";
import { Button } from "@/components/ui/button";
import { localizedHRForm, type HRLanguage } from "@/lib/hr-localization";
import { deriveFormValues, isDerivedField, isMoneyField, tableMoneyColumn, completeItemRow, SAR_SYMBOL } from "@/lib/form-calculations";
import { isAutoNumberedForm, numberingConfig, reserveDocumentNumber } from "@/lib/document-numbering";
import { canViewApproval, canViewField, defaultViewerRole, viewerRoleLabels, type FormViewerRole } from "@/lib/form-access";
import { paginateDocumentBlocks } from "@/lib/document-pagination";
import { lastDocumentNumber, primaryParentDocument, rememberDocumentNumber } from "@/lib/document-linkage";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/forms/$formId")({
  loader: ({ params }) => {
    const form = getForm(params.formId);
    if (!form) throw notFound();
    return { form };
  },
  head: ({ loaderData }) => {
    const title = loaderData ? `${loaderData.form.title} (${loaderData.form.code}) | الأسطول الآلي` : "نموذج | الأسطول الآلي";
    const description = loaderData?.form.description ?? "نموذج إداري رسمي لشركة الأسطول الآلي";
    return { meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] };
  },
  component: FormPage,
});

type Values = Record<string, unknown>;
type FieldProps = { field: FormField; values: Values; set: (name: string, value: unknown) => void; english?: boolean | undefined; rowOffset?: number; hideTableHeader?: boolean };

function Field({ field: f, values, set, english, rowOffset = 0, hideTableHeader = false }: FieldProps) {
  const controlGroupId = useId();
  const value = values[f.name] ?? f.defaultValue;
  if (f.type === "panels") return <div className={`form-field ${f.full ? "form-field-full" : ""} structured-panels`}>
    {f.entries?.map((item) => <div className="structured-panel" key={item.label}><h3>{item.label}</h3><div className="form-grid">{item.fields.map((field) => <Field key={field.name} field={field} values={values} set={set} english={english} />)}</div></div>)}
  </div>;
  if (f.type === "structured-table") return <div className="form-field form-field-full"><table className="form-table structured-table"><colgroup><col className="structured-index-column" /><col className="structured-label-column" /><col /><col /></colgroup>{!hideTableHeader && <thead><tr><th>#</th>{f.columns?.map((label) => <th key={label}>{label}</th>)}</tr></thead>}<tbody>
    {f.entries?.map((item, i) => item.heading ? <tr className="structured-total" key={item.label}><td colSpan={4}>{item.label}</td></tr> : <tr className={item.total ? "structured-total" : undefined} key={item.label}>
      <td>{item.total ? "" : rowOffset + (f.entries?.slice(0, i).filter((row) => !row.heading && !row.total).length ?? 0) + 1}</td><td>{item.label}</td>
      {item.fields.map((field) => <td key={field.name}><Field field={field} values={values} set={set} english={english} /></td>)}
      {item.fields.length === 1 && <td />}
    </tr>)}
  </tbody></table></div>;
  if (f.type === "select" || f.type === "checkboxes") {
    const multiple = f.type === "checkboxes";
    const selected = Array.isArray(value) ? value : [];
    return <fieldset className="form-field form-field-full">
      <legend>{f.label} <small>{english ? (multiple ? "(Select any applicable)" : "(Select one)") : (multiple ? "(يمكن اختيار أكثر من مستند)" : "(حدد خيارًا واحدًا)")}</small></legend>
      <div className={`form-choices ${(f.options?.length ?? 0) > 10 ? "form-choices-dense" : ""}`}>
        {(f.options ?? []).map((option, i) => <label key={option} className="form-option">
          <input type={multiple ? "checkbox" : "radio"} name={`${controlGroupId}-${f.name}`}
            data-radio={multiple ? undefined : f.name} data-option={option}
            data-checkbox={multiple ? `${f.name}_${i + 1}` : undefined}
            checked={multiple ? selected.includes(option) : value === option}
            onChange={() => set(f.name, multiple ? selected.includes(option) ? selected.filter((o) => o !== option) : [...selected, option] : option)} />
          <span>{english ? (f.optionsEn?.[i] ?? option) : option}</span>
        </label>)}
      </div>
    </fieldset>;
  }
  if (f.type === "table") {
    const cols = f.columns ?? [];
    const rows: string[][] = Array.isArray(value) && value.length ? value as string[][] : Array.from({ length: f.rows ?? 5 }, () => cols.map(() => ""));
    return <div className="form-field form-field-full"><table className="form-table"><thead><tr><th>#</th>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead><tbody>
      {rows.map((row, i) => <tr key={i}><td>{i + 1}</td>{row.map((cell, j) => <td key={j}><span className={tableMoneyColumn(cols[j] ?? "") ? "sar-table-cell" : ""}>{tableMoneyColumn(cols[j] ?? "") && <span className="sar-symbol" aria-hidden="true">{SAR_SYMBOL}</span>}<input aria-label={`${cols[j]} — صف ${i + 1}`} data-field={`${f.name}_r${i + 1}_c${j + 1}`} readOnly={/الإجمالي|total/i.test(cols[j] ?? "") && /سعر الوحدة|unit price/i.test(cols.join(" "))} value={cell} onChange={(e) => {
        const next = rows.map((r) => [...r]);
        const target = next[i];
        if (target) { target[j] = e.target.value; next[i] = completeItemRow(cols, target); }
        set(f.name, next);
      }} /></span></td>)}</tr>)}
    </tbody></table></div>;
  }
  const input = <input type={f.type === "date" ? "date" : "text"}
    inputMode={f.type === "number" ? "decimal" : undefined}
    dir={f.type === "number" || f.type === "date" || f.name.includes("iban") ? "ltr" : undefined}
    data-field={f.name} placeholder={f.placeholder} readOnly={f.readOnly}
    value={typeof value === "string" ? value : ""}
    onChange={(e) => set(f.name, f.type === "number" ? e.target.value.replace(/[^0-9.,-]/g, "") : e.target.value)} />;
  return <label className={`form-field ${f.full ? "form-field-full" : ""} ${f.compact ? "form-field-compact" : ""}`}>
    <span>{f.label}</span>
    {f.type === "textarea"
      ? <textarea rows={f.rows ?? 3} data-field={f.name} data-multiline="1" value={typeof value === "string" ? value : ""} onChange={(e) => set(f.name, e.target.value)} />
      : isMoneyField(f)
        ? <div className="sar-input" dir="ltr"><span className="sar-symbol" aria-label="SAR">{SAR_SYMBOL}</span>{input}</div>
        : input}
  </label>;
}

function SectionBar({ number, title }: { number: number; title: string }) {
  return <h2 className="form-section-bar"><span>{String(number).padStart(2, "0")}</span><i />{title}</h2>;
}

function Signature({ name, index, values, set, english = false }: { name: string; index: number; values: Values; set: FieldProps["set"]; english?: boolean }) {
  return <div className="form-signature"><h3>{english ? `Acknowledgement ${index}` : name}</h3><div className="form-grid">
    <Field field={textField(`sign_${index}_name`, english ? "Signatory name" : "اسم الموقّع")} values={values} set={set} english={english} />
    <Field field={{ ...textField(`sign_${index}_capacity`, english ? "Job title / capacity" : "صفة الموقّع / المسمى الوظيفي"), placeholder: name }} values={values} set={set} english={english} />
    <Field field={textField(`sign_${index}_signature`, english ? "Signature" : "التوقيع")} values={values} set={set} english={english} />
    <Field field={{ name: `sign_${index}_date`, label: english ? "Date" : "التاريخ", type: "date" }} values={values} set={set} />
  </div></div>;
}
function textField(name: string, label: string): FormField { return { name, label, type: "text" }; }

function FormPage() {
  const { form } = Route.useLoaderData();
  return <FormEditor key={form.id} />;
}

function FormEditor() {
  const { form: baseForm } = Route.useLoaderData();
  const [language, setLanguage] = useState<HRLanguage>("ar");
  const form = useMemo(() => localizedHRForm(baseForm, language), [baseForm, language]);
  const workflowContexts = workflowsForForm(form.id);
  const parentReference = useMemo(() => primaryParentDocument(form.id, workflows), [form.id]);
  const policy = policyForForm(form.id);
  const [viewerRole, setViewerRole] = useState<FormViewerRole>(() => defaultViewerRole(policy?.owner));
  const [values, setValues] = useState<Values>({});
  const [sourceDocumentNumber, setSourceDocumentNumber] = useState<string>();
  const sheetsRef = useRef<HTMLDivElement>(null);
  const numberReservationRef = useRef<{ formId: string; number: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (name: string, value: unknown) => setValues((s) => ({ ...s, [name]: value }));
  const calculated = useMemo(() => deriveFormValues(form.id, values), [form.id, values]);
  const effectiveValues = { ...values, ...calculated };
  const english = form.category === "hr" && language === "en";
  const autoNumbered = isAutoNumberedForm(form.id);
  const numberConfig = numberingConfig(form.id);
  const visibleSections = useMemo(() => form.sections
    .map((section) => ({ ...section, fields: section.fields.filter((field) => canViewField(form.id, field.name, viewerRole)) }))
    .filter((section) => section.fields.length > 0 && (!section.approval || canViewApproval(section.title, viewerRole))), [form, viewerRole]);
  const measureRef = useRef<HTMLDivElement>(null);
  const [pageBlocks, setPageBlocks] = useState<number[][]>([]);
  const [layoutReady, setLayoutReady] = useState(false);

  useEffect(() => {
    setViewerRole(defaultViewerRole(policy?.owner));
  }, [form.id, policy?.owner]);

  useEffect(() => {
    if (!isAutoNumberedForm(form.id)) return;
    if (numberReservationRef.current?.formId === form.id) return;
    const number = reserveDocumentNumber(form.id);
    numberReservationRef.current = { formId: form.id, number };
    rememberDocumentNumber(form.id, number);
    setValues((current) => current["request_number"] ? current : { ...current, request_number: number });
  }, [form.id]);

  useEffect(() => {
    if (!parentReference) {
      setSourceDocumentNumber(undefined);
      return;
    }
    setSourceDocumentNumber(lastDocumentNumber(parentReference.parentFormId));
  }, [parentReference?.parentFormId]);

  const clearForm = () => setValues((current) => autoNumbered && current["request_number"] ? { request_number: current["request_number"] } : {});

  const download = async () => {
    const sheets = sheetsRef.current;
    if (!sheets || busy || !layoutReady) return;
    setBusy(true); setError("");
    try {
      if (autoNumbered && !values["request_number"]) {
        const number = reserveDocumentNumber(form.id);
        numberReservationRef.current = { formId: form.id, number };
        rememberDocumentNumber(form.id, number);
        setValues((current) => ({ ...current, request_number: number }));
      }
      const { exportFillablePdf } = await import("@/lib/fillable-pdf");
      await exportFillablePdf(sheets, `${form.title}_${form.code}_${String(effectiveValues["request_number"] ?? values["request_number"] ?? "draft")}.pdf`);
    } catch (e) {
      console.error(e); setError("تعذّر إنشاء ملف PDF، حاول مرة أخرى.");
    } finally { setBusy(false); }
  };
  const renderSection = (section: FormSection, si: number) => <section className="form-section" data-section-title={section.title} key={section.title}>
    <SectionBar number={si + 1} title={section.title} />
    <div className="form-grid">{section.fields.map((field) => <Field key={field.name} field={prepareField(field)} values={effectiveValues} set={set} english={english} />)}</div>
    {section.note && <p className="form-notice">{section.note}</p>}
  </section>;
  function prepareField(field: FormField): FormField {
    return { ...field, readOnly: field.readOnly || isDerivedField(form.id, field.name),
      ...(field.entries ? { entries: field.entries.map((entry) => ({ ...entry, fields: entry.fields.filter((child) => canViewField(form.id, child.name, viewerRole)).map(prepareField) })) } : {}),
    };
  }
  const contentSections = visibleSections.filter((section) => !section.approval);
  const approvalSections = visibleSections.filter((section) => section.approval);
  // Small row-sized blocks allow the next section to begin in remaining space.
  const continuousSections = contentSections.flatMap((section, si) => {
    const parts: { fields: FormField[]; offset: number; table: boolean }[] = [];
    let row: FormField[] = [];
    const flush = () => { if (row.length) parts.push({ fields: row, offset: 0, table: false }); row = []; };
    section.fields.forEach((field) => {
      if (field.type === "structured-table") {
        flush();
        let offset = 0;
        let headings: NonNullable<FormField["entries"]> = [];
        field.entries?.forEach((entry) => {
          if (entry.heading) { headings.push(entry); return; }
          parts.push({ fields: [{ ...field, entries: [...headings, entry] }], offset, table: true });
          headings = [];
          if (!entry.total) offset++;
        });
      } else if (field.full || field.type === "select" || field.type === "checkboxes") {
        flush(); parts.push({ fields: [field], offset: 0, table: false });
      } else {
        row.push(field);
        if (row.length === 4) flush();
      }
    });
    flush();
    return parts.map((part, pi) => <section className="form-section continuous-section" key={`${section.title}-${pi}`}>
      {pi === 0 && <div data-section-title={section.title}><SectionBar number={si + 1} title={section.title} /></div>}
      <div className="form-grid">{part.fields.map((field) => <Field key={field.name} field={prepareField(field)} values={effectiveValues} set={set} english={english} rowOffset={part.offset} hideTableHeader={part.table && pi > 0} />)}</div>
      {pi === parts.length - 1 && section.note && <p className="form-notice">{section.note}</p>}
    </section>);
  });
  const isDecision = form.id === "administrative-decision";
  const blocks = isDecision ? [<AdministrativeDecision key="decision" values={effectiveValues} set={set} />] : [
    ...(form.id === "final-settlement" ? continuousSections : contentSections.map(renderSection)),
    ...(form.signatures.length ? [<div className="form-signatures" key="signatures">{form.signatures.map((name, index) => <Signature key={name} name={name} index={index + 1} values={values} set={set} english={english} />)}</div>] : []),
    ...approvalSections.map((section, i) => <div key={section.title}>
      {i === 0 && <SectionBar number={contentSections.length + 1} title={english ? "Review and Approval" : "المراجعة والاعتماد"} />}
      <section className="form-approval" data-section-title={section.title}><h3><span>{i + 1}</span>{section.title}</h3><div className="form-grid">{section.fields.map((field) => <Field key={field.name} field={{ ...field, readOnly: isDerivedField(form.id, field.name) }} values={effectiveValues} set={set} english={english} />)}</div></section>
    </div>),
    ...(form.notice && !contentSections.some((section) => section.note === form.notice) ? [<p className="form-notice" key="notice">{form.notice}</p>] : []),
  ];
  const pages = pageBlocks.length ? pageBlocks : [blocks.map((_, index) => index)];
  useEffect(() => {
    const measure = measureRef.current;
    if (!measure) return;
    let active = true;
    let fontsReady = false;
    setLayoutReady(false);
    const update = () => {
      if (!active || !fontsReady) return;
      const body = measure.querySelector<HTMLElement>(".document-body");
      const meta = measure.querySelector<HTMLElement>(".form-meta");
      if (!body || !meta) return;
      const heights = [...body.querySelectorAll<HTMLElement>(":scope > [data-document-block]")].map((block) => block.getBoundingClientRect().height + 6);
      const capacity = body.getBoundingClientRect().height - meta.getBoundingClientRect().height - 18;
      const next = paginateDocumentBlocks(heights, capacity);
      setPageBlocks((current) => JSON.stringify(current) === JSON.stringify(next) ? current : next);
      setLayoutReady(true);
    };
    const observer = new ResizeObserver(update);
    observer.observe(measure);
    measure.querySelectorAll("[data-document-block]").forEach((block) => observer.observe(block));
    void document.fonts.ready.then(() => { fontsReady = true; update(); });
    return () => { active = false; observer.disconnect(); };
  }, [form, viewerRole]);
  return <div className="min-h-screen bg-muted print:bg-paper">
    <AppHeader />
    <div className="no-print form-overview">
      <div className="form-overview-copy">
        <div className="form-overview-breadcrumb">
          <Link to="/">مكتبة النماذج</Link><ChevronLeft size={14} aria-hidden="true" />
          <span>{categories.find((item) => item.id === form.category)?.title ?? "النماذج"}</span>
        </div>
        <h1>{form.title}</h1>
        <p>{form.description}</p>
        {parentReference && <p className="mt-2 text-xs text-muted-foreground">المرحلة السابقة: <strong>{parentReference.parentTitle}</strong>{sourceDocumentNumber ? <> — المرجع التلقائي: <span dir="ltr" className="font-semibold">{sourceDocumentNumber}</span></> : " — سيظهر مرجعها تلقائيًا عند وجوده"}</p>}
      </div>
      <div className="form-overview-code" dir="ltr">
        <span>FORM CODE</span>
        <strong>{form.code}</strong>
        {numberConfig && <small>{numberConfig.labelEn}</small>}
      </div>
    </div>
    <div className="no-print form-guidance-wrap">
      {policy && <details className="form-guidance">
        <summary>
          <span className="form-guidance-heading">
            <Info size={18} aria-hidden="true" />
            <span><strong>متطلبات ومراجعات النموذج</strong><small>{departmentLabels[policy.owner]} · {policy.approvals.length} مراحل اعتماد</small></span>
          </span>
          <ChevronDown size={18} className="form-guidance-chevron" aria-hidden="true" />
        </summary>
        <div className="form-guidance-body">
          <p className="text-xs text-muted-foreground">المسؤول المختص: {departmentLabels[policy.owner]} — طبيعة المعلومات: {informationClassLabels[policy.sensitivity]}</p>
          <p className="mt-1 text-xs text-muted-foreground">الجهات ذات العلاقة المقترحة: {policy.readers.map((role) => departmentLabels[role]).join("، ")}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div><h3 className="mb-2 text-sm font-semibold">قبل بدء الإجراء</h3><ul className="list-disc pr-5 text-xs leading-6">{policy.evidence.map((item) => <li key={item}>{item}</li>)}</ul></div>
            <div><h3 className="mb-2 text-sm font-semibold">المراجعات والاعتمادات</h3><ol className="list-decimal pr-5 text-xs leading-6">{policy.approvals.map((item) => <li key={item.id}>{item.title}</li>)}</ol></div>
            <div><h3 className="mb-2 text-sm font-semibold">نتائج الإجراء الممكنة</h3><ul className="list-disc pr-5 text-xs leading-6">{policy.outcomes.map((item) => <li key={item}>{item}</li>)}</ul></div>
          </div>
          {(conditionalReviews[form.id]?.length ?? 0) > 0 && <div className="mt-3 rounded-md bg-secondary px-3 py-2">
            <h3 className="mb-1 text-xs font-semibold">استثناءات ومراجعات إضافية حسب حالة المعاملة</h3>
            <ul className="list-disc pr-5 text-xs leading-6">{conditionalReviews[form.id]?.map((item) => (
              <li key={item.trigger}><strong>{item.trigger}:</strong> {item.action} ({departmentLabels[item.owner]})</li>
            ))}</ul>
          </div>}
          <p className="mt-3 text-xs text-destructive">هذه قواعد وإرشادات مسار العمل وليست صلاحيات وصول أو توثيقًا لاعتمادات الموظفين. لا تشارك الملفات الحساسة مع جهة غير مخولة.</p>
        </div>
      </details>}
      {workflowContexts.length > 0 && <details className="form-guidance">
        <summary>
          <span className="form-guidance-heading">
            <Info size={18} aria-hidden="true" />
            <span><strong>مسارات المعاملات المرتبطة</strong><small>{workflowContexts.length} {workflowContexts.length === 1 ? "مسار محتمل" : "مسارات محتملة"}</small></span>
          </span>
          <ChevronDown size={18} className="form-guidance-chevron" aria-hidden="true" />
        </summary>
        <div className="form-guidance-body">
          {workflowContexts.map((workflowInfo) => <section key={workflowInfo.workflow.id} className="form-flow-item">
            <h3>مسار: {workflowInfo.workflow.title}</h3>
            <p className="text-sm text-muted-foreground">{workflowInfo.workflow.description}</p>
            <ol className="mt-3 flex flex-wrap gap-2">
              {workflowInfo.workflow.steps.map((stage, index) => <li key={stage.id} aria-current={stage.id === workflowInfo.step.id ? "step" : undefined} className={`rounded-lg border px-3 py-2 text-xs ${stage.id === workflowInfo.step.id ? "border-gold bg-secondary font-semibold" : "border-border"}`}>
                {index + 1}. {stage.title}
              </li>)}
            </ol>
            <p className="mt-2 text-xs text-muted-foreground">متطلبات هذه المرحلة: {workflowInfo.step.evidence.join("، ")}. {workflowInfo.step.when && `تشترط نتيجة: ${workflowInfo.step.when.anyOf.join(" أو ")}.`}</p>
          </section>)}
          <p className="mt-3 text-xs text-destructive">هذا عرض إرشادي وليس نظام موافقات خادميًا. لا يمنع فتح المستندات أو تنزيلها ولا يوفر صلاحيات لإخفاء البيانات.</p>
        </div>
      </details>}
    </div>
    <div className="no-print form-toolbar">
      <Button asChild variant="ghost" size="sm"><Link to="/"><ArrowRight />العودة للنماذج</Link></Button>
      <div className="flex flex-wrap items-center gap-2">
        {policy && <label className="flex items-center gap-2 text-xs font-semibold">
          <span>عرض البيانات كـ</span>
          <select aria-label="الدور الحالي" value={viewerRole} onChange={(event) => setViewerRole(event.target.value as FormViewerRole)} className="h-9 rounded-md border bg-background px-2 text-xs">
            {Object.entries(viewerRoleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
          </select>
        </label>}
        {form.category === "hr" && <Button variant="outline" aria-label="تغيير لغة نموذج الموارد البشرية" onClick={() => setLanguage((current) => current === "ar" ? "en" : "ar")}>{english ? "العربية" : "English"}</Button>}
        <AlertDialog><AlertDialogTrigger asChild><Button variant="outline" size="icon" title="مسح الحقول" aria-label="مسح الحقول"><RotateCcw /></Button></AlertDialogTrigger>
          <AlertDialogContent dir="rtl"><AlertDialogHeader className="text-right sm:text-right"><AlertDialogTitle>مسح بيانات النموذج؟</AlertDialogTitle><AlertDialogDescription>ستُحذف البيانات والاختيارات المدخلة في هذا النموذج، مع الاحتفاظ برقم المعاملة التلقائي.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter className="gap-2"><AlertDialogCancel>إلغاء</AlertDialogCancel><AlertDialogAction onClick={clearForm}>مسح البيانات</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Button variant="outline" disabled={busy || !layoutReady} onClick={download}><FileDown />{busy ? "جارٍ التجهيز..." : "تنزيل PDF لاستكماله إلكترونيًا"}</Button>
        <Button size="icon" disabled={!layoutReady} title="طباعة" aria-label="طباعة" onClick={() => window.print()}><Printer /></Button>
      </div>
      {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
    </div>
    <nav className="no-print form-section-navigation" aria-label="أقسام النموذج">
      <label htmlFor="form-section-jump">أقسام النموذج</label>
      <select id="form-section-jump" value="" onChange={(event) => {
        const target = [...(sheetsRef.current?.querySelectorAll<HTMLElement>("[data-section-title]") ?? [])].find((element) => element.dataset["sectionTitle"] === event.target.value);
        target?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
      }}><option value="">انتقل إلى قسم…</option>{visibleSections.map((section, index) => <option key={section.title} value={section.title}>{index + 1}. {section.title}</option>)}</select>
      <span>{layoutReady ? `${pages.length} ${english ? "pages" : "صفحات"}` : "جارٍ ترتيب الصفحات…"}</span>
    </nav>
    <div className="no-print form-mobile-hint">يمكنك تمرير الورقة أفقيًا على الهاتف لمراجعة جميع الحقول.</div>
    <div className="form-workspace"><div ref={sheetsRef} dir={english ? "ltr" : "rtl"} lang={english ? "en" : "ar"} className={`form-pages ${form.id === "final-settlement" ? "settlement-document" : ""}`} key={`${form.id}-${viewerRole}`}>
      {pages.map((indices, pageIndex) => <div data-pdf-page className="print-sheet document-sheet" key={pageIndex}>
        <header className="document-header">
      <div className="letterhead-artwork letterhead-top" aria-hidden="true"><img src={tyreLight.url} alt="" className="letterhead-tyre" /></div>
          <Wordmark className="document-logo" />
        </header>
        <div className="document-title-row">
            <div className="document-heading"><h1>{isDecision ? `${form.title} | ${form.titleEn}` : form.title}</h1></div>
          <div className="document-code"><span>FORM CODE</span><strong dir="ltr">{form.code}</strong><small>{numberConfig?.labelEn ?? (english ? "Document reference" : "مرجع المعاملة")}</small></div>
        </div>
        <main className="document-body">
          <div className="form-meta form-grid">
            {form.id !== "final-settlement" || pageIndex > 0 ? <>
            <Field field={{ ...textField("request_number", numberConfig ? (english ? numberConfig.labelEn : numberConfig.label) : english ? "Document Reference" : "مرجع المعاملة"), readOnly: true }} values={effectiveValues} set={set} />
            {parentReference && <Field field={{ ...textField("source_document_number", english ? `Preceding ${parentReference.parentTitle} reference` : `مرجع ${parentReference.parentTitle} السابق`), readOnly: true }} values={{ ...effectiveValues, source_document_number: sourceDocumentNumber ?? "" }} set={set} />}
            {pageIndex === 0 && <Field field={{ name: "request_date", label: english ? "Request date" : isDecision ? "التاريخ / Date" : "تاريخ الطلب", type: "date" }} values={effectiveValues} set={set} />}
            </> : null}
          </div>
          {indices.map((index) => <div data-document-block key={index}>{blocks[index]}</div>)}
        </main>
        <footer className="document-footer">
          <div className="letterhead-artwork letterhead-bottom" aria-hidden="true"><img src={tyre.url} alt="" className="letterhead-tyre" /></div>
          <div className="letterhead-contact" dir="ltr"><p>P.O. BOX: 240162 RIYADH 11322, KSA</p><p>TEL: 920026556</p><p>FAX: +966112002525</p><p>E-MAIL: INFO@ALOSTOOL.COM.SA</p></div>
          <span>{english ? `Page ${pageIndex + 1} of ${pages.length}` : `صفحة ${pageIndex + 1} من ${pages.length}`}</span>
        </footer>
      </div>)}
    </div></div>
    <div ref={measureRef} aria-hidden="true" inert className={`document-measure no-print ${form.id === "final-settlement" ? "settlement-document" : ""}`} dir={english ? "ltr" : "rtl"}>
      <div className="document-sheet">
        <header className="document-header" />
        <div className="document-title-row"><div className="document-heading"><h1>{form.title}</h1></div></div>
        <main className="document-body">
          <div className="form-meta form-grid"><Field field={textField("measure_reference", "مرجع المعاملة")} values={{}} set={() => {}} /><Field field={{ name: "measure_date", label: "تاريخ الطلب", type: "date" }} values={{}} set={() => {}} /></div>
          {blocks.map((block, index) => <div data-document-block key={index}>{block}</div>)}
        </main>
        <footer className="document-footer" />
      </div>
    </div>
  </div>;
}
