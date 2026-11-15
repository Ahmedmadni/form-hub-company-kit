import { useRef, useState } from "react";
import { FileDown, FolderOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { exportLocalReference, parseLocalReference, prepareSurveyTransfer, reviewProjectReferences, type LocalReference, type ReferenceFormId } from "@/lib/project-reference-review";

type Values = Record<string, unknown>;
export function ProjectReferenceReview({ formId, values, onTransfer }: { formId: ReferenceFormId; values: Values; onTransfer: (items: string[][], references: string[][]) => void }) {
  const [sources, setSources] = useState<LocalReference[]>([]);
  const [message, setMessage] = useState("");
  const [selected, setSelected] = useState("");
  const [row, setRow] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const [audit, setAudit] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const findings = reviewProjectReferences(formId, values, sources);
  const source = sources.find(s => s.checksum === selected);
  let transfer: ReturnType<typeof prepareSurveyTransfer> | undefined;
  let transferError = "";
  if (source && formId === "subcontractor-certificate") {
    try { transfer = prepareSurveyTransfer(values, source, row); }
    catch (e) { transferError = e instanceof Error ? e.message : "تعذر إعداد النقل"; }
  }
  const download = async () => {
    try {
      const reference = await exportLocalReference(formId, values);
      const url = URL.createObjectURL(new Blob([JSON.stringify(reference, null, 2)], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = `${formId}_reference.json`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("نُزّل المرجع بناء على طلبك؛ احفظه بمكان آمن، فقد يتضمن بيانات تعاقدية.");
    } catch { setMessage("تعذر تنزيل المرجع المحلي"); }
  };
  const importFile = async (file: File) => {
    try {
      if (file.size > 1_000_000) throw new Error("الملف أكبر من الحد المسموح (1 MB)");
      const reference = await parseLocalReference(await file.text());
      setSources(current => current.some(s => s.checksum === reference.checksum) ? current : [...current, reference]);
      setMessage("استُورد المرجع للمراجعة فقط؛ لم تتغير بيانات المستند. يلزم مراجعة الأصل، فالبصمة ليست توقيعًا موثوقًا.");
      setConfirmed(false);
    } catch (e) { setMessage(e instanceof Error ? e.message : "تعذر قراءة الملف"); }
  };
  return <section className="no-print reference-review" dir="rtl" aria-label="مراجعة المراجع التعاقدية والمستندية">
    <h2 className="text-lg font-semibold">مراجعة المراجع التعاقدية والمستندية</h2>
    <p className="my-2 text-sm text-muted-foreground">مراجعة استرشادية في المتصفح، لا تعتمد المستند ولا تمنع الطباعة. لا تُرفع الملفات ولا تُحفظ المراجع تلقائيًا. لا يمكن إثبات التكرار بين أجهزة مختلفة بلا مصدر مشترك. صحة الملف وأصالته تحتاج الرجوع إلى المستند الأصلي؛ البصمة تكشف تغيير المحتوى دون تحديثها فقط.</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={download}><FileDown />تنزيل مرجع JSON</Button>
      <Button variant="outline" onClick={() => fileRef.current?.click()}><FolderOpen />استيراد مرجع للمراجعة</Button>
      <input ref={fileRef} type="file" accept=".json,application/json" hidden aria-label="ملف مرجع محلي" onChange={e => {
        const file = e.target.files?.[0]; if (file) void importFile(file); e.target.value = "";
      }} />
    </div>
    {message && <p role="status" className="my-2 text-sm">{message}</p>}
    <ul className="my-3 space-y-2">{sources.map(s => <li key={s.checksum} className="flex flex-wrap items-center gap-2 text-sm">
      <span>{s.formId} — {String(s.values["request_number"] || "مرجع بلا رقم")} — {String(s.values["project_id"] || "مشروع غير محدد")}</span>
      <Button size="icon" variant="ghost" aria-label="إزالة المرجع" title="إزالة المرجع" onClick={() => { setSources(all => all.filter(r => r.checksum !== s.checksum)); setConfirmed(false); }}><Trash2 /></Button>
    </li>)}</ul>
    {formId === "subcontractor-certificate" && <div className="my-4 space-y-3 border-y border-border py-3">
      <h3 className="font-semibold">نقل حصر إلى بند موجود — بعد مراجعة الفروقات</h3>
      <div className="flex flex-wrap gap-3">
        <label className="form-field"><span>مرجع الحصر للنقل</span><select aria-label="مرجع الحصر للنقل" value={selected} onChange={e => { setSelected(e.target.value); setConfirmed(false); }}>
          <option value="">اختر حصرًا مستوردًا…</option>{sources.filter(s => s.formId === "boq-quantity-survey").map(s => <option key={s.checksum} value={s.checksum}>{String(s.values["request_number"] || "حصر")} / {String(s.values["boq_item_ref"] || "بند مفقود")}</option>)}
        </select></label>
        <label className="form-field"><span>بند المستخلص المستهدف</span><select aria-label="بند المستخلص المستهدف" value={row} onChange={e => { setRow(Number(e.target.value)); setConfirmed(false); }}>
          {(Array.isArray(values["items"]) ? values["items"] : []).map((r: string[], i: number) => Array.isArray(r) && r.some(c => String(c).trim()) ? <option key={i} value={i}>{i + 1}. {r[7] || "رقم BOQ مفقود"} — {r[1]}</option> : null)}
        </select></label>
      </div>
      {transferError && <p role="alert" className="text-sm text-destructive">{transferError}</p>}
      {transfer && <><ul className="space-y-1 text-sm">{transfer.differences.map((d, i) => <li key={i}>{d}</li>)}</ul>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />راجعت الأصل والمشروع والعقد والبند والوحدة والفروقات المعروضة</label>
        <Button disabled={!confirmed} onClick={() => {
          if (!source) return;
          try {
            const checked = prepareSurveyTransfer(values, source, row);
            onTransfer(checked.rows, checked.itemReferences);
            setAudit(previous => [...previous, ...checked.differences]); setConfirmed(false);
            setMessage("نُقلت القيم بعد تأكيدك، مع الاحتفاظ بأثر الفروقات في هذه الجلسة فقط.");
          } catch (e) { setMessage(e instanceof Error ? e.message : "تعذر النقل"); }
        }}>تطبيق نقل الحصر بعد المراجعة</Button></>}
    </div>}
    {audit.length > 0 && <details className="my-3" open><summary>أثر النقل في الجلسة الحالية</summary><ul className="text-sm">{audit.map((a, i) => <li key={i}>{a}</li>)}</ul></details>}
    <div className="smart-review" aria-live="polite">
      <h3>نتائج المقارنة — لا تعني اعتمادًا</h3>
      <p className="text-sm text-muted-foreground">{findings.filter(f => f.status === "difference").length} فروق أو احتمالات تداخل؛ {findings.filter(f => f.status === "unknown").length} مقارنات تعذر التحقق منها.</p>
      <ul>{findings.map((f, i) => <li key={f.code + i} data-severity={f.status === "difference" ? "warning" : undefined}>{f.message}</li>)}</ul>
    </div>
  </section>;
}

