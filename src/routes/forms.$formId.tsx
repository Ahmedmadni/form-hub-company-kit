import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, FileDown, FileSpreadsheet, FolderOpen, Info, Plus, Printer, RotateCcw, Save, Trash2, ClipboardCheck } from "lucide-react";
import { categories, getForm, type FormField, type FormSection } from "@/lib/forms";
import { AppHeader, Wordmark } from "@/components/Brand";
import { AdministrativeDecision } from "@/components/AdministrativeDecision";
import { ProjectReferenceReview } from "@/components/ProjectReferenceReview";
import { referenceFormIds } from "@/lib/project-reference-review";
import { ControlReferenceReview } from "@/components/ControlReferenceReview";
import { controlReferenceFormIds } from "@/lib/control-reference-review";
import tyre from "@/assets/letterhead-tyre.png.asset.json";
import tyreLight from "@/assets/letterhead-tyre-light.png.asset.json";
import { Button } from "@/components/ui/button";
import { localizedHRForm, type HRLanguage } from "@/lib/hr-localization";
import { deriveFormValues, isDerivedField, isMoneyField, tableMoneyColumn, completeItemRow, calculatedTableColumns, normalizeNumericText, SAR_SYMBOL } from "@/lib/form-calculations";
import { reviewStandaloneForm } from "@/lib/form-validation";
import { isAutoNumberedForm, numberingConfig, reserveDocumentNumber } from "@/lib/document-numbering";
import { paginateDocumentBlocks } from "@/lib/document-pagination";
import { previewScale, previewFootprint, type PreviewMode } from "@/lib/document-preview";
import { hasExportableTable } from "@/lib/form-excel-export";
import { normalizeFormValues, restoreDraftValues, sectionEntryCounts } from "@/lib/form-entry";
import { clampRowIndex, describeItemRow, duplicateItemRow } from "@/lib/table-entry";
import { nextEditableCell, parseExcelTsv, pasteExcelCells } from "@/lib/table-clipboard";
import { reviewTablePaste } from "@/lib/table-paste-review";
import { rememberDocumentNumber } from "@/lib/document-linkage";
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
type FieldProps = { field: FormField; values: Values; set: (name: string, value: unknown) => void; english?: boolean | undefined; errorDescriptionId?: string | undefined; rowOffset?: number; hideTableHeader?: boolean; screenEditor?: boolean; tableStart?: number; tableEnd?: number };

function Field({ field: f, values, set, english, errorDescriptionId, rowOffset = 0, hideTableHeader = false, screenEditor = false, tableStart = 0, tableEnd }: FieldProps) {
  const controlGroupId = useId();
  const errorAccessibility = errorDescriptionId ? { "aria-describedby": errorDescriptionId, "aria-invalid": true } : {};
  const [focusSingleRow, setFocusSingleRow] = useState(false);
  const [focusedRow, setFocusedRow] = useState(0);
  const [pastePanelOpen, setPastePanelOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteMode, setPasteMode] = useState<"append" | "replace">("append");
  const [pasteTarget, setPasteTarget] = useState({ row: 0, column: 0 });
  const [pasteMessage, setPasteMessage] = useState("");
  const tableEditorRef = useRef<HTMLDivElement>(null);
  const t = (arabic: string, englishText: string) => english ? englishText : arabic;
  const value = values[f.name] ?? f.defaultValue;
  const contactPurpose = /(?:^|_)email(?:_|$)/.test(f.name)
    ? "email"
    : /(?:^|_)(?:phone|mobile)(?:_|$)/.test(f.name)
      ? "tel"
      : undefined;
  if (screenEditor && f.type === "select" && (f.options?.length ?? 0) >= 7) {
    return <label className="form-field form-field-full">
      <span>{english ? (f.labelEn ?? f.label) : f.label}</span>
      <select aria-label={english ? (f.labelEn ?? f.label) : f.label} {...errorAccessibility}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => set(f.name, event.target.value)}>
        <option value="">{english ? "Choose an option" : "اختر من القائمة…"}</option>
        {(f.options ?? []).map((option, index) =>
          <option key={option} value={option}>{english ? (f.optionsEn?.[index] ?? option) : option}</option>)}
      </select>
    </label>;
  }
  if (f.type === "panels") return <div className={`form-field ${f.full ? "form-field-full" : ""} structured-panels`}>
    {f.entries?.map((item) => <div className="structured-panel" key={item.label}><h3>{item.label}</h3><div className="form-grid">{item.fields.map((field) => <Field key={field.name} field={field} values={values} set={set} english={english} screenEditor={screenEditor} />)}</div></div>)}
  </div>;
  if (f.type === "structured-table") return <div className="form-field form-field-full"><table className="form-table structured-table"><colgroup><col className="structured-index-column" /><col className="structured-label-column" /><col /><col /></colgroup>{!hideTableHeader && <thead><tr><th>#</th>{f.columns?.map((label) => <th key={label}>{label}</th>)}</tr></thead>}<tbody>
    {f.entries?.map((item, i) => item.heading ? <tr className="structured-total" key={item.label}><td colSpan={4}>{item.label}</td></tr> : <tr className={item.total ? "structured-total" : undefined} key={item.label}>
      <td>{item.total ? "" : rowOffset + (f.entries?.slice(0, i).filter((row) => !row.heading && !row.total).length ?? 0) + 1}</td><td>{item.label}</td>
      {item.fields.map((field) => <td key={field.name}><Field field={field} values={values} set={set} english={english} screenEditor={screenEditor} /></td>)}
      {item.fields.length === 1 && <td />}
    </tr>)}
  </tbody></table></div>;
  if (f.type === "select" || f.type === "checkboxes") {
    const multiple = f.type === "checkboxes";
    const selected = Array.isArray(value) ? value : [];
    return <fieldset className="form-field form-field-full" {...errorAccessibility}>
      <legend>{f.label} <small>{english ? (multiple ? "(Select any applicable)" : "(Select one)") : (multiple ? "(يمكن اختيار أكثر من مستند)" : "(حدد خيارًا واحدًا)")}</small></legend>
      <div className={`form-choices ${(f.options?.length ?? 0) > 10 ? "form-choices-dense" : ""}`}>
        {(f.options ?? []).map((option, i) => <label key={option} className="form-option">
          <input type={multiple ? "checkbox" : "radio"} name={`${controlGroupId}-${f.name}`} {...errorAccessibility}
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
    const rawRows = values[f.name];
    const allRows: string[][] = Array.isArray(rawRows) && rawRows.length
      ? rawRows as string[][]
      : Array.from({ length: screenEditor ? 2 : (f.rows ?? 5) }, () => cols.map(() => ""));
    const computedColumns = calculatedTableColumns(cols);
    const wideTable = cols.length >= 6;
    const selectedRow = clampRowIndex(focusedRow, allRows.length);
    const visibleRows = screenEditor && focusSingleRow
      ? allRows.slice(selectedRow, selectedRow + 1)
      : allRows.slice(tableStart, tableEnd ?? allRows.length);
    const firstVisibleIndex = screenEditor && focusSingleRow ? selectedRow : tableStart;
    const removeRow = (index: number) => {
      const next = allRows.filter((_, rowIndex) => rowIndex !== index);
      set(f.name, next.length ? next : [cols.map(() => "")]);
      setFocusedRow(clampRowIndex(index, Math.max(1, next.length)));
    };
    const addRow = () => {
      if (allRows.length >= 30) return;
      set(f.name, [...allRows, cols.map(() => "")]);
      if (focusSingleRow) setFocusedRow(allRows.length);
    };
    const updateCell = (rowIndex: number, colIndex: number, cellValue: string) => {
      const next = allRows.map((row) => [...row]);
      if (!next[rowIndex]) return;
      next[rowIndex]![colIndex] = normalizeNumericText(cellValue);
      const source = next[rowIndex]!;
      const calculated = completeItemRow(cols, source);
      // A value-only debit/credit adjustment has no quantity or unit price.
      // Keep that amount editable instead of discarding it on every keystroke.
      if (f.name === "note_lines" && !String(source[1] ?? "").trim() &&
        !String(source[2] ?? "").trim()) calculated[3] = source[3] ?? "";
      next[rowIndex] = calculated;
      set(f.name, next);
    };
    const pasteReview = screenEditor && pastePanelOpen && pasteText.trim()
      ? reviewTablePaste({
        rows: allRows, columns: cols, text: pasteText, mode: pasteMode,
        startRow: pasteMode === "replace" ? pasteTarget.row : 0,
        startColumn: pasteMode === "replace" ? pasteTarget.column : 0,
      }) : null;
    const pasteRange = (text: string, mode: "append" | "replace", row = 0, column = 0) => {
      const result = pasteExcelCells({
        rows: allRows, columns: cols, text, mode, startRow: row,
        startColumn: column,
      });
      setPasteMessage(result.message);
      if (!result.ok) return false;
      set(f.name, result.rows);
      setPasteText("");
      setPastePanelOpen(false);
      if (focusSingleRow && mode === "replace") {
        setFocusedRow(clampRowIndex(row + result.written - 1, result.rows.length));
      }
      return true;
    };
    const focusGridCell = (row: number, column: number) => {
      const action = () => {
        const input = tableEditorRef.current?.querySelector<HTMLInputElement>(
          'input[data-table-row="' + row + '"][data-table-col="' + column + '"]'
        );
        if (!input) return;
        input.focus();
        input.select();
      };
      if (focusSingleRow && selectedRow !== row) setFocusedRow(row);
      requestAnimationFrame(action);
    };
    return <div ref={tableEditorRef} className={"form-field form-field-full" + (screenEditor ? " smart-table" : "")}>
      {screenEditor && <div className="smart-row-navigation" aria-label={t("التنقل بين بنود الجدول", "Table row navigation")}>
        <div className="smart-row-navigation-heading">
          <strong>{t("بنود المستند", "Document rows")} ({allRows.length})</strong>
          <button type="button" className="smart-row-mode" aria-pressed={focusSingleRow}
            onClick={() => { setFocusSingleRow((current) => !current); setFocusedRow(clampRowIndex(focusedRow, allRows.length)); }}>
            {focusSingleRow ? t("عرض جميع البنود", "Show all rows") : t("تحرير بند واحد", "Edit one row")}
          </button>
        </div>
        <button type="button" className="smart-row-paste-toggle"
          aria-expanded={pastePanelOpen} onClick={() => {
            if (!pastePanelOpen) { setPasteMode("append"); setPasteTarget({ row: 0, column: 0 }); setPasteText(""); }
            setPastePanelOpen((open) => !open); setPasteMessage("");
          }}>
          {pastePanelOpen ? t("إغلاق لصق Excel", "Close Excel paste") : t("لصق بنود من Excel", "Paste rows from Excel")}
        </button>
        {focusSingleRow && <div className="smart-row-stepper">
          <button type="button" disabled={selectedRow === 0}
            aria-label={t("البند السابق", "Previous row")} onClick={() => setFocusedRow((current) => clampRowIndex(current - 1, allRows.length))}>{t("السابق", "Previous")}</button>
          <label>{t("البند", "Row")}
            <select aria-label={t("اختيار البند للتحرير", "Select row to edit")} value={String(selectedRow)}
              onChange={(event) => setFocusedRow(clampRowIndex(Number(event.target.value), allRows.length))}>
              {allRows.map((row, index) => <option key={index} value={String(index)}>
                {index + 1} — {describeItemRow(row, cols, index + 1, english)}
              </option>)}
            </select>
          </label>
          <button type="button" disabled={selectedRow >= allRows.length - 1}
            aria-label={t("البند التالي", "Next row")} onClick={() => setFocusedRow((current) => clampRowIndex(current + 1, allRows.length))}>{t("التالي", "Next")}</button>
        </div>}
        {pastePanelOpen && <div className="smart-excel-paste-panel">
          <div className="smart-excel-paste-heading">
            <span className="smart-paste-step" aria-hidden="true">01</span>
            <div>
              <strong>{pasteMode === "append" ? "استيراد بنود جديدة" : "مراجعة الخلايا المستبدلة"}</strong>
              <p>{pasteMode === "append"
                ? "ألصق خلايا Excel أو Google Sheets. لن تتم إضافة أي بنود إلا بعد التأكيد."
                : "النطاق يبدأ من البند " + (pasteTarget.row + 1) + "، عمود «" +
                  (cols[pasteTarget.column] ?? "") + "». لم تُعدّل بيانات النموذج بعد."}</p>
            </div>
          </div>
          <label className="smart-paste-input-label" htmlFor={controlGroupId + "-excel"}>البيانات المنسوخة</label>
          <textarea id={controlGroupId + "-excel"} rows={4} dir="auto"
            aria-label="بيانات البنود المنسوخة من Excel"
            placeholder="انسخ الخلايا من Excel ثم ألصقها هنا…"
            value={pasteText} onChange={(event) => { setPasteText(event.target.value); setPasteMessage(""); }} />
          {pasteReview && <div className="smart-paste-review" aria-label="معاينة بنود Excel قبل الإضافة">
            <div className="smart-paste-review-header">
              <div>
                <span className="smart-paste-step" aria-hidden="true">02</span>
                <strong>معاينة قبل الحفظ</strong>
              </div>
              <span className="smart-paste-status" data-ok={pasteReview.result.ok}>
                {pasteReview.result.ok ? pasteReview.result.written + " بندًا جاهزًا للمراجعة" : "يحتاج تصحيح النطاق"}
              </span>
            </div>
            {!pasteReview.result.ok ? <p role="alert" className="smart-paste-review-error">{pasteReview.result.message}</p> : <>
              <div className="smart-paste-review-metrics">
                <span>بنود المعاينة <strong>{pasteReview.previewRows.length}</strong></span>
                <span>قيم ستُستبدل <strong>{pasteReview.overwriteCount}</strong></span>
                <span>ملاحظات آلية <strong>{pasteReview.issues.length}</strong></span>
              </div>
              <div className="smart-paste-review-scroll" role="region" aria-label="جدول معاينة بيانات Excel" tabIndex={0}>
                <table>
                  <thead><tr><th scope="col">#</th>{cols.map((column) => <th key={column} scope="col">
                    {column}{pasteReview.computedColumns.includes(cols.indexOf(column)) ? " • محسوب" : ""}
                  </th>)}</tr></thead>
                  <tbody>{pasteReview.previewRows.map((line) => <tr key={line.number}>
                    <th scope="row">{line.number}</th>
                    {line.values.map((value, index) => <td key={index} className={line.changed[index] ? "is-updated" : ""}>
                      {value || <span className="smart-paste-blank">—</span>}
                    </td>)}
                  </tr>)}</tbody>
                </table>
              </div>
              {pasteReview.remainder > 0 && <p className="smart-paste-review-more">
                + {pasteReview.remainder} بنود إضافية ستُعالج بنفس القواعد عند التأكيد
              </p>}
              {pasteReview.result.headersSkipped && <p className="smart-paste-review-hint">✓ تم التعرف على عناوين أعمدة Excel وربطها بأعمدة النموذج.</p>}
              {pasteReview.issues.length > 0 && <div className="smart-paste-issues" role="note">
                <strong>تنبيهات تحتاج مراجعة بشرية ({pasteReview.issues.length})</strong>
                <ul>{pasteReview.issues.slice(0, 5).map((issue, index) => <li key={index}>
                  البند {issue.row} · {issue.column}: {issue.message}
                </li>)}</ul>
                {pasteReview.issues.length > 5 && <small>توجد تنبيهات أخرى؛ تحقق من بيانات Excel الأصلية.</small>}
              </div>}
              <p className="smart-paste-review-hint">الخانات الحسابية أُعيد احتسابها، والنتائج لا تعني اعتماد المستند ماليًا أو ضريبيًا.</p>
            </>}
          </div>}
          <div className="smart-excel-paste-actions">
            <button type="button" disabled={!pasteReview?.result.ok}
              onClick={() => pasteRange(pasteText, pasteMode, pasteTarget.row, pasteTarget.column)}>
              {pasteMode === "append" ? "تأكيد إضافة البنود" : "تأكيد تحديث الخلايا"}
            </button>
            <button type="button" onClick={() => { setPastePanelOpen(false); setPasteText(""); setPasteMessage(""); }}>إلغاء</button>
          </div>
        </div>}
        {pasteMessage && <p role="status" aria-live="polite" className="smart-paste-message">{pasteMessage}</p>}
        <p className="smart-row-help">اختصار: Tab أو Enter للحقل التالي، وShift للرجوع، وAlt+↑/↓ للانتقال بين الصفوف. يمكن لصق خلايا Excel داخل أول خلية مستهدفة مباشرة.</p>
      </div>}
      <div className="smart-table-scroll" role={errorDescriptionId ? "group" : undefined}
        aria-label={errorDescriptionId ? (english ? (f.labelEn ?? f.label) : f.label) : undefined}
        {...errorAccessibility} tabIndex={errorDescriptionId ? -1 : undefined}>
        <table className={"form-table" + (wideTable ? " form-table-wide" : "")}>
        <thead><tr><th>#</th>{cols.map((col) => <th key={col}>{col}</th>)}{screenEditor && <th>{t("إجراء", "Actions")}</th>}</tr></thead>
        <tbody>{visibleRows.map((row, i) => {
          const rowIndex = firstVisibleIndex + i;
          return <tr key={rowIndex}>
            <td data-column="رقم البند">{rowIndex + 1}</td>
            {cols.map((col, columnIndex) => {
              const manualNoteAmount = f.name === "note_lines" && columnIndex === 3 &&
                !String(row[1] ?? "").trim() && !String(row[2] ?? "").trim();
              const computed = computedColumns.includes(columnIndex) && !manualNoteAmount;
              return <td key={columnIndex} data-column={col}><span className={tableMoneyColumn(col) ? "sar-table-cell" : ""}>
                {tableMoneyColumn(col) && <span className="sar-symbol" aria-hidden="true">{SAR_SYMBOL}</span>}
                <input aria-label={col + (english ? " — row " : " — صف ") + (rowIndex + 1)}
                  data-field={f.name + "_r" + (rowIndex + 1) + "_c" + (columnIndex + 1)}
                  data-table-row={screenEditor ? rowIndex : undefined}
                  data-table-col={screenEditor ? columnIndex : undefined}
                  value={String(row[columnIndex] ?? "")} readOnly={computed}
                  inputMode={/الكمية|كمية|سعر|قيمة|إجمالي|المطلوب|المعتمد|المصروف|تراكم|التزامات|الفعلي|الطول|العرض|العمق|انحراف|موازنة|qty|quantity|price|amount|total/i.test(col) ? "decimal" : undefined}
                  onChange={(event) => updateCell(rowIndex, columnIndex, event.target.value)}
                  onPaste={screenEditor && !computed ? (event) => {
                    const incoming = event.clipboardData.getData("text/plain");
                    if (!incoming.includes("\t") && !/[\r\n]/.test(incoming)) return;
                    const grid = parseExcelTsv(incoming);
                    if (grid.length === 1 && grid[0]?.length === 1) return;
                    event.preventDefault();
                    setPasteMode("replace");
                    setPasteTarget({ row: rowIndex, column: columnIndex });
                    setPasteText(incoming);
                    setPasteMessage("");
                    setPastePanelOpen(true);
                  } : undefined}
                  onKeyDown={screenEditor && !computed ? (event) => {
                    const direction = event.altKey && event.key === "ArrowDown" ? "down"
                      : event.altKey && event.key === "ArrowUp" ? "up"
                      : event.key === "Enter" || event.key === "Tab"
                        ? (event.shiftKey ? "previous" : "next") : null;
                    if (!direction || event.ctrlKey || event.metaKey) return;
                    const target = nextEditableCell(
                      { row: rowIndex, column: columnIndex },
                      allRows.length, cols.length, computedColumns, direction,
                    );
                    if (!target) {
                      if (event.key === "Enter") event.preventDefault();
                      return;
                    }
                    event.preventDefault();
                    focusGridCell(target.row, target.column);
                  } : undefined} />
              </span></td>;
            })}
            {screenEditor && <td data-column={t("إجراء", "Actions")} className="smart-table-delete"><button type="button"
              aria-label={t("حذف البند ", "Delete row ") + (rowIndex + 1)}
              onClick={() => removeRow(rowIndex)}><Trash2 size={16} /></button>
              <button type="button" aria-label={t("نسخ البند ", "Duplicate row ") + (rowIndex + 1)} disabled={allRows.length >= 30}
                onClick={() => {
                  set(f.name, duplicateItemRow(allRows, rowIndex, cols, completeItemRow));
                  if (focusSingleRow) setFocusedRow(rowIndex + 1);
                }}><span aria-hidden="true">⧉</span></button></td>}
          </tr>;
        })}</tbody>
      </table></div>
      {screenEditor && <div className="smart-table-actions">
        <button type="button" disabled={allRows.length >= 30}
          onClick={addRow}><Plus size={16} /> {t("إضافة سطر", "Add row")}</button>
        <span>{english ? `${allRows.length} of 30 rows` : `${allRows.length} من 30 سطرًا`}</span>
      </div>}
    </div>;
  }
  const input = <input type={f.type === "date" ? "date" : "text"} {...errorAccessibility}
    autoComplete={f.name === "employee_name" ? "name" : contactPurpose}
    inputMode={contactPurpose ?? (f.type === "number" ? "decimal" : undefined)}
    dir={contactPurpose || f.type === "number" || f.type === "date" || f.name.includes("iban") ? "ltr" : undefined}
    data-field={f.name} placeholder={f.placeholder} readOnly={f.readOnly}
    value={typeof value === "string" ? value : ""}
    onChange={(e) => set(f.name, f.type === "number" ? normalizeNumericText(e.target.value).replace(/[^0-9.,-]/g, "") : e.target.value)} />;
  return <label className={`form-field ${f.full ? "form-field-full" : ""} ${f.compact ? "form-field-compact" : ""}`}>
    <span>{f.label}</span>
    {f.type === "textarea"
      ? <textarea rows={f.rows ?? 3} data-field={f.name} data-multiline="1" {...errorAccessibility} value={typeof value === "string" ? value : ""} onChange={(e) => set(f.name, e.target.value)} />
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
  const [values, setValues] = useState<Values>({});
  const [draftMessage, setDraftMessage] = useState("");
  const [reviewRequested, setReviewRequested] = useState(false);
  const sheetsRef = useRef<HTMLDivElement>(null);
  const smartEditorRef = useRef<HTMLElement>(null);
  const previewViewportRef = useRef<HTMLDivElement>(null);
  const [previewMode, setPreviewMode] = useState<PreviewMode>("fit");
  const [previewContainerWidth, setPreviewContainerWidth] = useState(794);
  const numberReservationRef = useRef<{ formId: string; number: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const hasTable = hasExportableTable(form);
  const [error, setError] = useState("");
  const set = (name: string, value: unknown) => { setValues((s) => ({ ...s, [name]: value })); setReviewRequested(false); };
  useEffect(() => {
    const viewport = previewViewportRef.current;
    if (!viewport) return;
    const update = () => setPreviewContainerWidth(viewport.clientWidth);
    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    update();
    return () => observer.disconnect();
  }, []);
  const normalizedValues = useMemo(() => normalizeFormValues(form, values), [form, values]);
  const calculated = useMemo(() => deriveFormValues(form.id, normalizedValues), [form.id, normalizedValues]);
  const effectiveValues = { ...normalizedValues, ...calculated };
  const constructionIds = ["equipment-daily-log", "excavation-daily-measurement", "hauling-daily-log", "project-daily-progress"];
  const construction = constructionIds.includes(form.id);
  const financeProjects = ["subcontractor-certificate", "boq-quantity-survey", "project-cost-variance"].includes(form.id);
  // Every catalogue template has a responsive editor, not only the first 13.
  const guided = true;
  // Detailed validation exists only for these specialised templates; don't
  // incorrectly report all other templates as fully validated.
  const reviewAvailable = construction || financeProjects ||
    ["payment-request", "purchase-request", "purchase-order", "price-quotation", "budget-request", "debit-credit-note"].includes(form.id);
  const reviewIssues = useMemo(() => reviewAvailable ? reviewStandaloneForm(form.id, normalizedValues) : [],
    [form.id, reviewAvailable, normalizedValues]);
  useEffect(() => {
    if (!reviewRequested || !reviewIssues.some((issue) => issue.severity === "error")) return;
    const frame = requestAnimationFrame(() => {
      const control = smartEditorRef.current?.querySelector<HTMLElement>('input[aria-invalid="true"], textarea[aria-invalid="true"], select[aria-invalid="true"]');
      if (!control) return;
      const section = control.closest("details");
      if (section) section.open = true;
      control.focus({ preventScroll: true });
      control.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [reviewRequested, reviewIssues]);
  const reviewIssueId = (code: string) => `form-review-issue-${code}`;
  const fieldReviewError = (name: string) => reviewRequested
    ? reviewIssues.find((issue) => issue.severity === "error" && issue.field === name)
    : undefined;
  const summaryFields = form.id === "payment-request" ? ["amount"] :
    form.id === "purchase-request" ? ["estimated_total"] :
    ["purchase-order", "price-quotation"].includes(form.id) ? ["subtotal", "vat_amount", "total"] :
    form.id === "budget-request" ? ["budget_total"] :
    form.id === "debit-credit-note" ? ["note_net", "note_vat", "note_total"] :
    form.id === "equipment-daily-log" ? ["engine_hours", "productive_hours", "fuel_cost", "operating_cost", "productivity_m3_per_hour", "unit_cost"] :
    form.id === "excavation-daily-measurement" ? ["geometric_volume_m3", "estimated_work_value"] :
    form.id === "hauling-daily-log" ? ["total_trips", "estimated_haul_volume_m3", "estimated_haul_cost"] :
    form.id === "project-daily-progress" ? ["cumulative_completed", "remaining_quantity", "completion_percent", "estimated_completed_value", "daily_cost_per_unit"] :
    form.id === "subcontractor-certificate" ? ["period_gross", "retention_amount", "net_before_vat", "period_payable"] :
    form.id === "boq-quantity-survey" ? ["period_quantity_total", "cumulative_quantity_total", "quantity_remaining"] :
    form.id === "project-cost-variance" ? ["budget_total", "actual_total", "forecast_total", "budget_variance", "budget_variance_pct"] : [];
  const summaryUnits: Readonly<Record<string, string>> = {
    engine_hours: "ساعة", productive_hours: "ساعة", productivity_m3_per_hour: "م³/ساعة",
    geometric_volume_m3: "م³", estimated_haul_volume_m3: "م³", total_trips: "رحلة",
    cumulative_completed: form.id === "project-daily-progress" ? String(values["unit"] || "وحدة") : "وحدة",
    remaining_quantity: form.id === "project-daily-progress" ? String(values["unit"] || "وحدة") : "وحدة",
    completion_percent: "%", budget_variance_pct: "%",
    period_quantity_total: String(values["measurement_unit"] || "وحدة"),
    cumulative_quantity_total: String(values["measurement_unit"] || "وحدة"),
    quantity_remaining: String(values["measurement_unit"] || "وحدة"),
  };
  const english = language === "en";
  const autoNumbered = isAutoNumberedForm(form.id);
  const numberConfig = numberingConfig(form.id);
  // Every template is an independent printable document. No assigned role or
  // workflow stage is required to fill in or export a form.
  const visibleSections = form.sections;
  // The administrative decision uses a bespoke bilingual letter rather than
  // generic section rendering. Only expose fields actually on that letter.
  const adminDecisionFields = new Set([
    "employee_name", "employee_name_en", "employee_id", "assigned_position",
    "assigned_position_en", "supervisor", "supervisor_en", "effective_date",
    "decision_ceo_name", "decision_ceo_capacity", "decision_ceo_signature",
  ]);
  const editorSections = form.sections.map((section) => ({
    ...section,
    fields: form.id === "administrative-decision"
      ? section.fields.filter((field) => adminDecisionFields.has(field.name))
      : section.fields,
  })).filter((section) => section.fields.length > 0);
  const entrySections = editorSections.filter((section) => !section.approval);
  const optionalSignoffs = editorSections.filter((section) => section.approval);
  // The counter tracks document content only, never optional manual signoffs.
  const populatedSections = entrySections;
  const entryCounts = populatedSections.reduce((totals, section) => {
    const count = sectionEntryCounts(form.id, section, normalizedValues);
    return { entered: totals.entered + count.entered, total: totals.total + count.total };
  }, { entered: 0, total: 0 });
  const measureRef = useRef<HTMLDivElement>(null);
  const [pageBlocks, setPageBlocks] = useState<number[][]>([]);
  const [layoutReady, setLayoutReady] = useState(false);

  useEffect(() => {
    if (!isAutoNumberedForm(form.id)) return;
    if (numberReservationRef.current?.formId === form.id) return;
    const number = reserveDocumentNumber(form.id);
    numberReservationRef.current = { formId: form.id, number };
    if (!referenceFormIds.some(id => id === form.id)) rememberDocumentNumber(form.id, number);
    setValues((current) => current["request_number"] ? current : { ...current, request_number: number });
  }, [form.id]);

  const draftKey = `form-hub-company-kit:manual-draft:${form.id}`;
  const saveDraft = () => {
    try {
      window.localStorage.setItem(draftKey, JSON.stringify({ values: normalizedValues, savedAt: new Date().toISOString() }));
      setDraftMessage("حُفظت المسودة على هذا المتصفح فقط. لا تستخدم الحفظ المحلي للبيانات الحساسة على جهاز مشترك.");
    } catch {
      setDraftMessage("تعذر حفظ المسودة محليًا. يمكنك تنزيل نسخة PDF.");
    }
  };
  const loadDraft = () => {
    try {
      const raw = window.localStorage.getItem(draftKey);
      if (!raw) { setDraftMessage("لا توجد مسودة محفوظة لهذا النموذج على هذا المتصفح."); return; }
      const saved = JSON.parse(raw) as { values?: Values };
      if (!saved.values || typeof saved.values !== "object" || Array.isArray(saved.values)) throw new Error("Invalid draft");
      setValues((current) => restoreDraftValues(form, saved.values!, current));
      setDraftMessage("استُعيدت بيانات المسودة بعد فحصها، وأُعيد حساب الإجماليات مع الاحتفاظ برقم المستند الحالي بدل إعادة استخدام رقم قديم.");
    } catch {
      setDraftMessage("تعذر استرجاع المسودة. قد تكون البيانات المحفوظة تالفة.");
    }
  };
  const clearForm = () => {
    setValues((current) => autoNumbered && current["request_number"] ? { request_number: current["request_number"] } : {});
    setDraftMessage("تم مسح الحقول الحالية فقط؛ المسودة المحفوظة لا تزال متاحة حتى تحفظ مسودة جديدة.");
  };

  const download = async () => {
    const sheets = sheetsRef.current;
    if (!sheets || busy || !layoutReady) return;
    setBusy(true); setError("");
    if (reviewAvailable && reviewIssues.length) setReviewRequested(true);
    // A scaled preview changes getBoundingClientRect(). Disable its transform
    // throughout PDF capture so all AcroForm fields align with the true A4 page.
    sheets.classList.add("pdf-export-unscaled");
    try {
      if (autoNumbered && !values["request_number"]) {
        const number = reserveDocumentNumber(form.id);
        numberReservationRef.current = { formId: form.id, number };
        if (!referenceFormIds.some(id => id === form.id)) rememberDocumentNumber(form.id, number);
        setValues((current) => ({ ...current, request_number: number }));
      }
      const { exportFillablePdf } = await import("@/lib/fillable-pdf");
      await exportFillablePdf(sheets, `${form.title}_${form.code}_${String(effectiveValues["request_number"] ?? values["request_number"] ?? "draft")}.pdf`);
    } catch (e) {
      console.error(e); setError("تعذّر إنشاء ملف PDF، حاول مرة أخرى.");
    } finally { sheets.classList.remove("pdf-export-unscaled"); setBusy(false); }
  };
  const downloadExcel = async () => {
    if (busy || !hasTable) return;
    setBusy(true); setError("");
    try {
      // No network call, login, file upload or database.
      const { downloadFormXlsx } = await import("@/lib/form-excel-export");
      downloadFormXlsx(form, effectiveValues, form.code + "_" + String(effectiveValues["request_number"] ?? "draft") + ".xlsx");
    } catch (error) {
      console.error(error);
      setError("تعذر إنشاء ملف Excel، تحقق من المساحة المتاحة وأعد المحاولة.");
    } finally { setBusy(false); }
  };
  const renderSection = (section: FormSection, si: number) => <section className="form-section" data-section-title={section.title} key={section.title}>
    <SectionBar number={si + 1} title={section.title} />
    <div className="form-grid">{section.fields.map((field) => <Field key={field.name} field={prepareField(field)} values={effectiveValues} set={set} english={english} />)}</div>
    {section.note && <p className="form-notice">{section.note}</p>}
  </section>;
  function prepareField(field: FormField): FormField {
    return { ...field, readOnly: field.readOnly || isDerivedField(form.id, field.name),
      ...(field.entries ? { entries: field.entries.map((entry) => ({ ...entry, fields: entry.fields.map(prepareField) })) } : {}),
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
  // Long item tables are printed in numbered 5-row continuations.
  // Each fragment is independently measured for A4 page breaks.
  const tableSignature = form.sections.flatMap((section) => section.fields)
    .filter((field) => field.type === "table")
    .map((field) => field.name + ":" + (Array.isArray(values[field.name]) ? (values[field.name] as unknown[]).length : field.rows ?? 5))
    .join("|");
  const contentBlocks = contentSections.flatMap((section, sectionIndex) => {
    const tableIndex = section.fields.findIndex((field) =>
      field.type === "table" && Array.isArray(values[field.name]) && (values[field.name] as unknown[]).length > 5);
    if (tableIndex < 0) return [renderSection(section, sectionIndex)];
    const field = section.fields[tableIndex]!;
    const rows = values[field.name] as unknown[];
    const before = section.fields.slice(0, tableIndex);
    const after = section.fields.slice(tableIndex + 1);
    const parts = [];
    if (before.length) parts.push(<section className="form-section" key={section.title + ":start"}>
      <SectionBar number={sectionIndex + 1} title={section.title} />
      <div className="form-grid">{before.map((item) => <Field key={item.name} field={prepareField(item)} values={effectiveValues} set={set} english={english} />)}</div>
    </section>);
    for (let start = 0; start < rows.length; start += 5) {
      parts.push(<section className="form-section" key={section.title + ":table:" + start}>
        <SectionBar number={sectionIndex + 1} title={section.title + (start ? " — تابع البنود" : " — البنود")} />
        <div className="form-grid"><Field field={prepareField(field)} values={effectiveValues} set={set} english={english} tableStart={start} tableEnd={start + 5} /></div>
      </section>);
    }
    if (after.length) parts.push(<section className="form-section" key={section.title + ":end"}>
      <SectionBar number={sectionIndex + 1} title={section.title + " — الإجماليات والتفاصيل"} />
      <div className="form-grid">{after.map((item) => <Field key={item.name} field={prepareField(item)} values={effectiveValues} set={set} english={english} />)}</div>
      {section.note && <p className="form-notice">{section.note}</p>}
    </section>);
    return parts;
  });

  const isDecision = form.id === "administrative-decision";
  const blocks = isDecision ? [<AdministrativeDecision key="decision" values={effectiveValues} set={set} />] : [
    ...(form.id === "final-settlement" ? continuousSections : contentBlocks),
    ...(form.signatures.length ? [<div className="form-signatures" key="signatures">{form.signatures.map((name, index) => <Signature key={name} name={name} index={index + 1} values={values} set={set} english={english} />)}</div>] : []),
    ...approvalSections.map((section, i) => <div key={section.title}>
      {i === 0 && <SectionBar number={contentSections.length + 1} title={construction || financeProjects ? "توثيق التقرير (اختياري، دون إحالة موظفين)" : english ? "Review and Approval" : "المراجعة والاعتماد"} />}
      <section className="form-approval" data-section-title={section.title}><h3><span>{i + 1}</span>{section.title}</h3><div className="form-grid">{section.fields.map((field) => <Field key={field.name} field={{ ...field, readOnly: isDerivedField(form.id, field.name) }} values={effectiveValues} set={set} english={english} />)}</div></section>
    </div>),
    ...(form.notice && !contentSections.some((section) => section.note === form.notice) ? [<p className="form-notice" key="notice">{form.notice}</p>] : []),
  ];
  const pages = pageBlocks.length ? pageBlocks : [blocks.map((_, index) => index)];
  const scale = previewScale(Math.max(0, previewContainerWidth - 32), previewMode);
  const frame = previewFootprint(pages.length, scale);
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
  }, [form, tableSignature]);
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

      </div>
      <div className="form-overview-code" dir="ltr">
        <span>FORM CODE</span>
        <strong>{form.code}</strong>
        {numberConfig && <small>{numberConfig.labelEn}</small>}
      </div>
    </div>
    <div className="no-print form-guidance-wrap">
      <div className="form-guidance rounded-lg border bg-background px-4 py-3 text-sm">
        <p className="flex items-center gap-2 font-semibold"><Info size={18} />نموذج مستقل — بدون إحالات بين الموظفين</p>
        <p className="mt-1 text-xs text-muted-foreground">عبّئ البيانات واطبع النموذج أو نزّله PDF مباشرة. خانات المراجعة والتوقيع توثيقية داخل المستند ولا يلزم تنفيذ سلسلة موافقات إلكترونية. الرقم المرجعي محلي لهذا المتصفح وليس رقمًا مركزيًا معتمدًا على مستوى الشركة.</p>
        <p className="mt-1 text-xs text-muted-foreground">حفظ المسودة اختياري وعلى الجهاز الحالي فقط؛ لا تحفظ رواتب أو هويات أو حسابات بنكية على أجهزة مشتركة.</p>
      </div>
    </div>
    <div className="no-print form-toolbar">
      <Button asChild variant="ghost" size="sm"><Link to="/"><ArrowRight />العودة للنماذج</Link></Button>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" aria-label={english ? "Switch form to Arabic" : "تغيير لغة النموذج إلى الإنجليزية"} onClick={() => setLanguage((current) => current === "ar" ? "en" : "ar")}>{english ? "العربية" : "English"}</Button>
        <AlertDialog><AlertDialogTrigger asChild><Button variant="outline" size="icon" title="مسح الحقول" aria-label="مسح الحقول"><RotateCcw /></Button></AlertDialogTrigger>
          <AlertDialogContent dir="rtl"><AlertDialogHeader className="text-right sm:text-right"><AlertDialogTitle>مسح بيانات النموذج؟</AlertDialogTitle><AlertDialogDescription>ستُحذف البيانات والاختيارات المدخلة في هذا النموذج، مع الاحتفاظ برقم المعاملة التلقائي.</AlertDialogDescription></AlertDialogHeader>
            <AlertDialogFooter className="gap-2"><AlertDialogCancel>إلغاء</AlertDialogCancel><AlertDialogAction onClick={clearForm}>مسح البيانات</AlertDialogAction></AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <Button variant="outline" onClick={saveDraft}><Save />حفظ مسودة محلية</Button>
        <Button variant="outline" onClick={loadDraft}><FolderOpen />استرجاع المسودة</Button>
        {reviewAvailable && <Button variant="outline" onClick={() => setReviewRequested(true)}><ClipboardCheck />مراجعة البيانات</Button>}
        {hasTable && <Button variant="outline" disabled={busy} onClick={downloadExcel} title="تصدير جدول البنود مع الإجماليات إلى Excel دون إرسال البيانات للخادم"><FileSpreadsheet />تنزيل Excel للبنود</Button>}
        <Button variant="outline" disabled={busy || !layoutReady} onClick={download}><FileDown />{busy ? "جارٍ التجهيز..." : "تنزيل PDF لاستكماله إلكترونيًا"}</Button>
        <Button size="icon" disabled={!layoutReady} title="طباعة" aria-label="طباعة" onClick={() => { if (reviewAvailable && reviewIssues.length) setReviewRequested(true); window.print(); }}><Printer /></Button>
      </div>
      {error && <p role="alert" className="w-full text-sm text-destructive">{error}</p>}
      {draftMessage && <p role="status" className="w-full text-xs text-muted-foreground">{draftMessage}</p>}
    </div>
    {guided && <section ref={smartEditorRef} className="no-print smart-editor" dir="rtl" aria-label="تعبئة ميسرة للنموذج">
      <div className="smart-editor-heading">
        <div>
          <span className="smart-editor-kicker"><ClipboardCheck size={15} /> مساحة تحرير المستند</span>
          <h2>تعبئة النموذج</h2>
          <p>اختر القسم وأدخل البيانات هنا. ستظهر فورًا في ورقة A4 الرسمية بالأسفل، دون تمرير طلبات أو موافقات إلكترونية بين الموظفين.</p>
        </div>
        <a href="#a4-preview" className="smart-preview-link"><FileDown size={16} /> معاينة الورقة</a>
      </div>
      <div className="smart-editor-journey" aria-label="خطوات العمل">
        <span className="is-active"><b>01</b> إدخال البيانات</span>
        <span><b>02</b> مراجعة البنود والحقول</span>
        <a href="#a4-preview"><b>03</b> معاينة ورقة A4</a>
      </div>
      <div className="smart-editor-progress">
        <div><strong>الحقول المدخلة: {entryCounts.entered} من {entryCounts.total}</strong>
          <span>مؤشر تنظيم فقط؛ الحقول قد تكون اختيارية، وليس فحصًا لصحة المستند أو اعتمادًا له</span>
        </div>
        <progress max={Math.max(entryCounts.total, 1)} value={entryCounts.entered}
          aria-label="الحقول التي تم إدخال بيانات فيها" />
      </div>
      <div className="smart-editor-section smart-editor-metadata">
        <h3>بيانات المستند</h3>
        <div className="smart-editor-fields">
          <Field field={{ name: "request_date", label: "تاريخ إعداد المستند", type: "date" }} values={effectiveValues} set={set} screenEditor english={english} />
          <div className="smart-reference"><span>الرقم المرجعي — محلي لهذا المتصفح فقط</span>
            <strong dir="ltr">{String(values["request_number"] ?? "—")}</strong></div>
        </div>
      </div>
      {entrySections.map((section, index) => {
        const count = sectionEntryCounts(form.id, section, normalizedValues);
        return <details className="smart-editor-section" key={section.title + index} open={index === 0}>
          <summary><span className="smart-section-number">{String(index + 1).padStart(2, "0")}</span>
            <span className="smart-section-name">{section.title}</span>
            <span className="smart-section-progress">{count.entered} / {count.total}</span>
            <ChevronLeft aria-hidden="true" size={18} className="smart-section-chevron" />
          </summary>
          <div className="smart-editor-fields">
            {section.fields.map((field) => {
              const issue = fieldReviewError(field.name);
              return <Field key={field.name} field={prepareField(field)} values={effectiveValues} set={set} screenEditor english={english}
                errorDescriptionId={issue ? reviewIssueId(issue.code) : undefined} />;
            })}
          </div>
          {section.supportingDocuments && <p className="smart-editor-note">
            تحديد أنواع المرفقات لا يرفع ملفات فعليًا؛ سجل مرجع المستندات ثم احتفظ بالنسخ الأصلية بصورة آمنة.
          </p>}
          {section.note && <p className="smart-editor-note">{section.note}</p>}
        </details>;
      })}
      {(optionalSignoffs.length > 0 || form.signatures.length > 0) && <details className="smart-editor-section smart-signoff-section">
        <summary><span className="smart-section-number"><Info size={16} /></span>
          <span className="smart-section-name">بيانات التوثيق والتوقيع (اختيارية)</span>
          <ChevronLeft aria-hidden="true" size={18} className="smart-section-chevron" />
        </summary>
        <p className="smart-editor-note">هذه خانات توثيق ورقية داخل المستند؛ لا تُرسل لأي موظف ولا تشترط موافقة إلكترونية لإعداد النموذج أو طباعته.</p>
        {form.signatures.map((name, index) => <div className="smart-signoff-group" key={name + index}>
          <h4>{name}</h4>
          <div className="smart-editor-fields">
            <Field field={{ name: "sign_" + (index + 1) + "_name", label: "اسم الموقّع", type: "text" }} values={effectiveValues} set={set} screenEditor />
            <Field field={{ name: "sign_" + (index + 1) + "_capacity", label: "الصفة", type: "text" }} values={effectiveValues} set={set} screenEditor />
            <Field field={{ name: "sign_" + (index + 1) + "_signature", label: "نص التوقيع", type: "text" }} values={effectiveValues} set={set} screenEditor />
            <Field field={{ name: "sign_" + (index + 1) + "_date", label: "تاريخ التوثيق", type: "date" }} values={effectiveValues} set={set} screenEditor />
          </div>
        </div>)}
        {optionalSignoffs.map((section, index) => <div className="smart-signoff-group" key={section.title + index}>
          <h4>{section.title}</h4>
          <div className="smart-editor-fields">
            {section.fields.map((field) => <Field key={field.name} field={prepareField(field)} values={effectiveValues} set={set} screenEditor english={english} />)}
          </div>
        </div>)}
      </details>}
      {!!summaryFields.length && <div className="smart-summary">
        <h3>ملخص القيم المحسوبة</h3>
        <div className="smart-summary-values">
          {summaryFields.map((name) => {
            const label = form.sections.flatMap((section) => section.fields).find((field) => field.name === name)?.label ?? name;
            return <div key={name}><span>{label}</span><strong dir="ltr">{String(effectiveValues[name] ?? "—")} {summaryUnits[name] ?? SAR_SYMBOL}</strong></div>;
          })}
        </div>
        <p>{financeProjects
          ? "هذا تقرير حسابي ولا يمثل مستخلصًا معتمدًا أو أمر صرف أو قيدًا محاسبيًا. تحقق من المستندات، وفصل الالتزامات عن الفعليات وتجنب تكرار الحسميات."
          : construction
            ? "هذه مؤشرات تشغيلية تقديرية وليست كميات مستخلص معتمدة تلقائيًا. المراجع النصية لا تربط السجلات بين الأجهزة."
            : "المبالغ المحسوبة تحتاج مراجعة المستندات ونسبة الضريبة المنطبقة قبل إصدار المستند."}</p>
      </div>}
      {reviewRequested && reviewAvailable && <div className="smart-review" role="status" aria-live="polite" aria-atomic="true">
        <h3>مراجعة البيانات قبل إصدار المستند</h3>
        {reviewIssues.length === 0
          ? <p>لم تظهر ملاحظات ضمن القواعد الآلية المحددة لهذا النموذج. هذا لا يعد موافقة مالية أو ضريبية نهائية.</p>
          : <>
            <p>توجد {reviewIssues.filter((issue) => issue.severity === "error").length} ملاحظة استكمال و{reviewIssues.filter((issue) => issue.severity === "warning").length} تنبيه. يمكنك تنزيل مسودة PDF رغم الملاحظات.</p>
            <ul>{reviewIssues.map((issue) => <li key={issue.code} id={reviewIssueId(issue.code)} data-severity={issue.severity}>{issue.message}</li>)}</ul>
          </>}
      </div>}
    </section>}
    {referenceFormIds.map(id => id === form.id ? <ProjectReferenceReview key={id} formId={id} values={normalizedValues} onTransfer={(items, references) => {
      setValues(current => ({ ...current, items, item_references: references })); setReviewRequested(false);
    }} /> : null)}
    {controlReferenceFormIds.map(id => id === form.id ? <ControlReferenceReview key={id} formId={id} values={normalizedValues} /> : null)}
    <nav className="no-print form-section-navigation" aria-label="أقسام النموذج">
      <label htmlFor="form-section-jump">أقسام النموذج</label>
      <select id="form-section-jump" value="" onChange={(event) => {
        const target = [...(sheetsRef.current?.querySelectorAll<HTMLElement>("[data-section-title]") ?? [])].find((element) => element.dataset["sectionTitle"] === event.target.value);
        target?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "center" });
      }}><option value="">انتقل إلى قسم…</option>{visibleSections.map((section, index) => <option key={section.title} value={section.title}>{index + 1}. {section.title}</option>)}</select>
      <span>{layoutReady ? `${pages.length} ${english ? "pages" : "صفحات"}` : "جارٍ ترتيب الصفحات…"}</span>
    </nav>
    <div className="no-print form-mobile-hint">{guided
      ? "املأ البيانات بسهولة من الأعلى؛ هذه معاينة ورقة A4 بالمقاس الحقيقي. مررها أفقيًا للتكبير البصري دون التأثير على الطباعة."
      : "معاينة A4 بالمقاس الحقيقي؛ مرر أفقيًا على الهاتف لقراءة جميع الأعمدة. الطباعة وPDF يحتفظان بتنسيق الورقة."}</div>
    <div className="no-print form-preview-controls" aria-label="التحكم في حجم معاينة A4">
      <span>معاينة ورقة A4 — {pages.length} صفحة</span>
      <div className="form-preview-mode">
        <Button type="button" variant={previewMode === "fit" ? "default" : "outline"} size="sm" aria-pressed={previewMode === "fit"} onClick={() => setPreviewMode("fit")}>ملاءمة الشاشة</Button>
        <Button type="button" variant={previewMode === "actual" ? "default" : "outline"} size="sm" aria-pressed={previewMode === "actual"} onClick={() => setPreviewMode("actual")}>الحجم الحقيقي 100%</Button>
      </div>
    </div>
    <div className="form-workspace" ref={previewViewportRef} id="a4-preview">
      <div className="form-preview-frame" style={{ width: frame.width, height: frame.height }}>
        <div ref={sheetsRef} dir={english ? "ltr" : "rtl"} lang={english ? "en" : "ar"}
          className={`form-pages ${form.id === "final-settlement" ? "settlement-document" : ""}`}
          style={{ transform: scale < 1 ? "scale(" + scale + ")" : "none", transformOrigin: "top left" }}
          key={form.id}>
      {pages.map((indices, pageIndex) => <div data-pdf-page className="print-sheet document-sheet" key={pageIndex}>
        <header className="document-header">
      <div className="letterhead-artwork letterhead-top" aria-hidden="true"><img src={tyreLight.url} alt="" className="letterhead-tyre" onError={(event) => { event.currentTarget.style.display = "none"; event.currentTarget.parentElement?.classList.add("letterhead-artwork-fallback"); }} /></div>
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

            {pageIndex === 0 && <Field field={{ name: "request_date", label: english ? "Request date" : isDecision ? "التاريخ / Date" : "تاريخ الطلب", type: "date" }} values={effectiveValues} set={set} />}
            </> : null}
          </div>
          {indices.map((index) => <div data-document-block key={index}>{blocks[index]}</div>)}
        </main>
        <footer className="document-footer">
          <div className="letterhead-artwork letterhead-bottom" aria-hidden="true"><img src={tyre.url} alt="" className="letterhead-tyre" onError={(event) => { event.currentTarget.style.display = "none"; event.currentTarget.parentElement?.classList.add("letterhead-artwork-fallback"); }} /></div>
          <div className="letterhead-contact" dir="ltr"><p>P.O. BOX: 240162 RIYADH 11322, KSA</p><p>TEL: 920026556</p><p>FAX: +966112002525</p><p>E-MAIL: INFO@ALOSTOOL.COM.SA</p></div>
          <span>{english ? `Page ${pageIndex + 1} of ${pages.length}` : `صفحة ${pageIndex + 1} من ${pages.length}`}</span>
        </footer>
      </div>)}
    </div></div></div>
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
