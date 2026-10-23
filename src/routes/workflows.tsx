import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AppHeader } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { formPolicies } from "@/lib/form-policies";
import { workflows } from "@/lib/workflows";
import {
  evaluateStepReadiness, simulateWorkflowEvent,
  type DemoEvent, type WorkflowSnapshot,
} from "@/lib/workflow-engine";

export const Route = createFileRoute("/workflows")({
  head: () => ({ meta: [{ title: "معاينة مسارات النماذج | الأسطول الآلي" }] }),
  component: WorkflowPreview,
});

const statusLabel: Record<string, string> = {
  in_progress: "قيد الإعداد", submitted: "بانتظار المراجعة", returned: "مُعاد للاستكمال",
  completed: "اكتملت المرحلة", rejected: "مرفوض",
};

function WorkflowPreview() {
  const [workflowId, setWorkflowId] = useState(workflows[0]!.id);
  const workflow = workflows.find((item) => item.id === workflowId) ?? workflows[0]!;
  const [stepId, setStepId] = useState(workflow.steps[0]!.id);
  const [snapshot, setSnapshot] = useState<WorkflowSnapshot>({});
  const [selectedOutcome, setSelectedOutcome] = useState("");
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState("");

  const step = workflow.steps.find((item) => item.id === stepId) ?? workflow.steps[0]!;
  const policy = formPolicies[step.formId];
  const record = snapshot[step.id];
  const readiness = evaluateStepReadiness(workflow, step.id, snapshot);

  const chooseWorkflow = (id: string) => {
    const chosen = workflows.find((item) => item.id === id);
    if (!chosen) return;
    setWorkflowId(id);
    setStepId(chosen.steps[0]!.id);
    setSnapshot({});
    setSelectedOutcome("");
    setNote("");
    setFeedback("");
  };
  const chooseStep = (id: string) => {
    setStepId(id);
    setSelectedOutcome("");
    setNote("");
    setFeedback("");
  };
  const apply = (event: DemoEvent) => {
    const result = simulateWorkflowEvent(workflow, snapshot, event);
    if (result.ok) {
      setSnapshot(result.snapshot);
      if (event.kind === "complete" || event.kind === "return" || event.kind === "reject") {
        setSelectedOutcome("");
        setNote("");
      }
    }
    setFeedback(result.message);
  };

  return <div className="min-h-screen bg-muted" dir="rtl">
    <AppHeader />
    <main className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-charcoal">معاينة وتسلسل المعاملات</h1>
          <p className="mt-2 text-sm text-muted-foreground">جرّب السيناريوهات الأربعة عشر والنتائج المختلفة لفهم متى تُفتح كل مرحلة ومتى تتوقف.</p>
        </div>
        <Button variant="outline" asChild><Link to="/">العودة لمكتبة النماذج</Link></Button>
      </div>
      <div className="rounded-md border border-border bg-card p-4 text-sm">
        <p className="font-semibold text-charcoal">بيئة تجريبية فقط — دون معاملات أو معلومات حقيقية</p>
        <p className="mt-1 text-muted-foreground">الخطوات التي تنفذها هنا لا تُحفظ ولا تُرسل لأي إدارة. لا يوجد تحقق من هوية الموظف أو صلاحيات سرية أو توقيع إلكتروني. اعتماد المعاملات الحقيقية يحتاج خادمًا ونظام مستخدمين.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[270px_1fr]">
        <aside className="space-y-3 rounded-lg border border-border bg-card p-4">
          <label className="block text-sm font-semibold" htmlFor="workflow-selector">نوع المعاملة</label>
          <select id="workflow-selector" className="w-full rounded-md border border-input bg-background p-2 text-sm"
            value={workflowId} onChange={(e) => chooseWorkflow(e.target.value)}>
            {workflows.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
          <p className="text-xs leading-6 text-muted-foreground">{workflow.description}</p>
          <div className="space-y-2">
            {workflow.steps.map((item, index) => {
              const status = snapshot[item.id]?.status;
              const active = item.id === step.id;
              return <button key={item.id} type="button" onClick={() => chooseStep(item.id)}
                aria-current={active ? "step" : undefined}
                className={`w-full rounded-md border p-3 text-right text-sm transition ${active ? "border-gold bg-secondary" : "border-border hover:bg-muted"}`}>
                <span className="block font-semibold">{index + 1}. {item.title}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{status ? statusLabel[status] : "لم تبدأ"}</span>
              </button>;
            })}
          </div>
          <Button variant="outline" className="w-full" onClick={() => { setSnapshot({}); setSelectedOutcome(""); setNote(""); setFeedback("تمت إعادة ضبط التجربة"); }}>إعادة بدء المحاكاة</Button>
        </aside>

        <section className="space-y-4 rounded-lg border border-border bg-card p-5">
          <div>
            <h2 className="text-xl font-semibold text-charcoal">{step.title}</h2>
            <p className="mt-1 text-xs text-muted-foreground">النموذج: <Link to="/forms/$formId" params={{ formId: step.formId }} className="underline underline-offset-2">{step.formId}</Link> — الحالة: {record ? statusLabel[record.status] : "لم تبدأ"}</p>
            <p className="mt-2 text-sm">{step.evidence.length} متطلبات توثيق لهذه المرحلة، و{policy?.outcomes.length ?? 0} قرارات ممكنة.</p>
          </div>

          {!record && <div className="space-y-3">
            {!readiness.ready && <div role="status" className="rounded-md bg-secondary p-3 text-sm">
              <p className="font-semibold">المرحلة غير متاحة الآن للأسباب التالية:</p>
              <ul className="mt-2 list-disc space-y-1 pr-5">{readiness.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
            </div>}
            <Button disabled={!readiness.ready} onClick={() => apply({ kind: "start", stepId: step.id })}>بدء المرحلة في المحاكاة</Button>
          </div>}

          {record?.status === "returned" && <div className="space-y-2">
            <p className="text-sm">سبب الإرجاع: {record.note}</p>
            <Button disabled={!readiness.ready} onClick={() => apply({ kind: "start", stepId: step.id })}>استكمال المرحلة المعادة</Button>
          </div>}

          {record?.status === "in_progress" && <div className="space-y-3">
            <h3 className="text-sm font-semibold">تحقق من متطلبات ومستندات المرحلة (افتراضيًا)</h3>
            {step.evidence.map((item) => <label key={item} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1 accent-charcoal" checked={record.evidence.includes(item)}
                onChange={(e) => apply({ kind: "evidence", stepId: step.id, item, selected: e.target.checked })} />
              <span>{item}</span>
            </label>)}
            <Button onClick={() => apply({ kind: "submit", stepId: step.id })}>إرسال للمراجعة التجريبية</Button>
          </div>}

          {record?.status === "submitted" && <div className="space-y-3">
            <label className="block text-sm font-semibold" htmlFor="decision-selector">القرار النهائي لهذه المرحلة</label>
            <select id="decision-selector" className="w-full rounded-md border border-input bg-background p-2 text-sm" value={selectedOutcome} onChange={(e) => setSelectedOutcome(e.target.value)}>
              <option value="">اختر القرار</option>
              {policy?.outcomes.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            <Button disabled={!selectedOutcome} onClick={() => apply({ kind: "complete", stepId: step.id, outcome: selectedOutcome })}>تسجيل القرار في المحاكاة</Button>
            <div className="border-t border-border pt-3">
              <label className="block text-sm" htmlFor="return-note">سبب الإرجاع أو الرفض</label>
              <textarea id="return-note" value={note} onChange={(e) => setNote(e.target.value)}
                className="mt-2 min-h-20 w-full rounded-md border border-input bg-background p-2 text-sm" />
              <div className="mt-2 flex flex-wrap gap-2">
                <Button variant="outline" disabled={!note.trim()} onClick={() => apply({ kind: "return", stepId: step.id, note })}>إرجاع للاستكمال</Button>
                <Button variant="outline" disabled={!note.trim()} onClick={() => apply({ kind: "reject", stepId: step.id, note })}>رفض المرحلة</Button>
              </div>
            </div>
          </div>}

          {record?.status === "completed" && <div className="rounded-md bg-secondary p-3 text-sm">
            <strong>القرار المسجل تجريبيًا: {record.outcome}</strong>
            <p className="mt-1">اختر المرحلة التالية لمعرفة ما إذا كانت هذه النتيجة تتيح الانتقال إليها.</p>
          </div>}
          {record?.status === "rejected" && <p className="rounded-md bg-secondary p-3 text-sm">تم رفض المرحلة. لا يمكن تجاوزها أو إعادة فتحها في هذه المحاكاة.</p>}
          {feedback && <p role="status" className="border-t border-border pt-3 text-sm text-muted-foreground">{feedback}</p>}
        </section>
      </div>
    </main>
  </div>;
}
