import { useRef, useState } from "react";
import { FileDown, FolderOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { exportControlReference, parseControlReference, reviewControlReferences, type ControlLocalReference, type ControlReferenceFormId } from "@/lib/control-reference-review";

type Values = Record<string, unknown>;
export function ControlReferenceReview({ formId, values }: { formId: ControlReferenceFormId; values: Values }) {
  const [sources, setSources] = useState<ControlLocalReference[]>([]);
  const [message, setMessage] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const findings = reviewControlReferences(formId, values, sources);
  const download = async () => {
    try {
      const reference = await exportControlReference(formId, values);
      const url = URL.createObjectURL(new Blob([JSON.stringify(reference, null, 2)], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${formId}_reference.json`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("نزل المرجع بناء على طلبك؛ قد يتضمن بيانات تعاقدية أو تجارية، فاحفظه بمكان آمن.");
    } catch { setMessage("تعذر تنزيل المرجع المحلي"); }
  };
  const importFile = async (file: File) => {
    try {
      if (file.size > 1_000_000) throw new Error("الملف أكبر من الحد المسموح (1 MB)");
      const reference = await parseControlReference(await file.text());
      setSources((current) => current.some((item) => item.checksum === reference.checksum) ? current : [...current, reference]);
      setMessage("استورد المرجع للمقارنة فقط؛ لم تتغير بيانات المستند. راجع الأصل، فالبصمة ليست إثبات أصالة.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "تعذر قراءة الملف"); }
  };
  return <section className="no-print reference-review" dir="rtl" aria-label="مراجعة المستندات المرجعية">
    <h2 className="text-lg font-semibold">مراجعة اختيارية بمرجع JSON محلي</h2>
    <p className="my-2 text-sm text-muted-foreground">المقارنة استرشادية ولا تعتمد المستند أو تمنع الطباعة. لا ترفع الملفات ولا تحفظ المراجع تلقائيًا، ولا تنتقل أي قيم إلى النموذج. لا يمكن إثبات التكرار بين أجهزة مختلفة بلا مصدر مشترك؛ البصمة تكشف تعديل المحتوى دون تحديثها فقط.</p>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={download}><FileDown />تنزيل مرجع JSON</Button>
      <Button variant="outline" onClick={() => fileRef.current?.click()}><FolderOpen />استيراد مرجع للمقارنة</Button>
      <input ref={fileRef} type="file" accept=".json,application/json" hidden aria-label="ملف مرجع محلي للمطابقة" onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) void importFile(file);
        event.target.value = "";
      }} />
    </div>
    {message && <p role="status" className="my-2 text-sm">{message}</p>}
    <ul className="my-3 space-y-2">{sources.map((source) => <li key={source.checksum} className="flex flex-wrap items-center gap-2 text-sm">
      <span>{String(source.values[formId === "client-interim-certificate" ? "certificate_number" : "invoice_number"] || "مرجع بلا رقم")} — {String(source.values[formId === "client-interim-certificate" ? "contract_reference" : "purchase_order_ref"] || "مرجع عقد غير محدد")}</span>
      <Button size="icon" variant="ghost" aria-label="إزالة المرجع" title="إزالة المرجع" onClick={() => setSources((all) => all.filter((item) => item.checksum !== source.checksum))}><Trash2 /></Button>
    </li>)}</ul>
    <div className="smart-review" aria-live="polite">
      <h3>نتائج المقارنة — لا تعني اعتمادًا</h3>
      <p className="text-sm text-muted-foreground">{findings.filter((finding) => finding.status === "difference").length} فروق أو احتمالات تكرار؛ {findings.filter((finding) => finding.status === "unknown").length} مقارنات تعذر التحقق منها.</p>
      <ul>{findings.map((finding, index) => <li key={finding.code + index} data-severity={finding.status === "difference" ? "warning" : undefined}>{finding.message}</li>)}</ul>
    </div>
  </section>;
}
