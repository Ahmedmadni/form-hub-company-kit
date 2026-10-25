import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AppHeader } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { formPolicies, departmentLabels, informationClassLabels, type DepartmentRole } from "@/lib/form-policies";
import { workflows } from "@/lib/workflows";
import {
  evaluateStepReadiness, simulateWorkflowEvent,
  type DemoEvent, type WorkflowSnapshot,
} from "@/lib/workflow-engine";
import { summarizeWorkflow, workflowRoleView } from "@/lib/workflow-runtime";
import { viewerRoleLabels, type FormViewerRole } from "@/lib/form-access";

export const Route = createFileRoute("/workflows")({
  head: () => ({ meta: [{ title: "معاينة مسارات النماذج | الأسطول الآلي" }, { name: "description", content: "معاينة مراحل المعاملات والمراجعات في نماذج الأسطول الآلي." }, { property: "og:title", content: "مسارات معاملات الأسطول الآلي" }, { property: "og:description", content: "مراجعة تسلسل مراحل المعاملات ومتطلبات كل مرحلة." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }),
  component: WorkflowPreview,
});

const statusLabel: Record<string, string> = {
  in_progress: "قيد الإعداد", submitted: "بانتظار المراجعة", returned: "مُعاد للاستكمال",
  completed: "اكتملت المرحلة", rejected: "مرفوض",
};

const sensitivityLabel: Record<string, string> = {
  operational: "تشغيلي", financial: "مالي مقيد", commercial: "تجاري", personal: "بيانات موظفين", restricted: "مقيد / حساس",
};

function WorkflowPreview() {
  const [workflowId, setWorkflowId] = useState(workflows[0]!.id);
  const workflow = workflows.find((item) => item.id === workflowId) ?? workflows[0]!;
  const [stepId, setStepId] = useState(workflow.steps[0]!.id);
  const [snapshot, setSnapshot] = useState<WorkflowSnapshot>({});
  const [selectedOutcome, setSelectedOutcome] = useState("");
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState("");
  const [viewerRole, setViewerRole] = useState<FormViewerRole>(() => workflow.steps[0]?.owner ?? "requester");

  const step = workflow.steps.find((item) => item.id === stepId) ?? workflow.steps[0]!;
  const policy = formPolicies[step.formId];
  const record = snapshot[step.id];
  const readiness = evaluateStepReadiness(workflow, step.id, snapshot);
  const progress = useMemo(() => summarizeWorkflow(workflow, snapshot, (id) => evaluateStepReadiness(workflow, id, snapshot)), [workflow, snapshot]);
  const roleStages = useMemo(() => workflowRoleView(workflow, viewerRole as DepartmentRole), [workflow, viewerRole]);
  const roleStageIds = new Set(roleStages.map((item) => item.step.id));

  const chooseWorkflow = (id: string) => {
    const chosen = workflows.find((item) => item.id === id);
    if (!chosen) return;
    setWorkflowId(id);
    setStepId(chosen.steps[0]!.id);
    setViewerRole(chosen.steps[0]?.owner ?? "requester");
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
          <p className="mt-2 text-sm text-muted-foreground">المسار هنا ليس قالبًا ثابتًا: كل معاملة تملك مراحلها وشروطها ونتائجها والجهات التي ترى كل مرحلة.</p>
        </div>
        <Button variant="outline" asChild><Link to="/">العودة لمكتبة النماذج</Link></Button>
      </div>

      <div className="rounded-md border border-border bg-card p-4 text-sm">
        <p className="font-semibold text-charcoal">بيئة تجريبية فقط — دون معاملات أو معلومات حقيقية</p>
        <p className="mt-1 text-muted-foreground">المحاكاة توضح منطق الانتقال والبيانات الظاهرة لكل طرف. الاعتماد الحقيقي، الهوية، التوقيع، التخزين وسجل التدقيق يجب أن تُفرض على الخادم.</p>
      </div>

      <section className="rounded-lg border border-border bg-card p-5">
        <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-muted-foreground">تقدم المعاملة</p>
                <p className="mt-1 text-lg font-bold">{progress.completed} من {progress.total} مراحل مكتملة</p>
              </div>
              <span className="rounded-full border border-border px-3 py-1 text-sm font-semibold">{progress.percent}%</span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-muted" aria-label={`تقدم ${progress.percent}%`}>
              <div className="h-full rounded-full bg-charcoal transition-all" style={{ width: `${progress.percent}%` }} />
            </div>
            <div className="mt-4 rounded-md bg-secondary p-3 text-sm">
              {progress.current ? <><strong>المرحلة الحالية:</strong> {progress.current.title}</> : progress.next ? <><strong>المرحلة التالية:</strong> {progress.next.title} — المسؤول: {departmentLabels[progress.next.owner]}</> : <strong>اكتمل المسار.</strong>}
            </div>
          </div>
          <div className="space-y-2">
            <label className="block text-xs font-semibold" htmlFor="role-preview">أعرض المسار من منظور</label>
            <select id="role-preview" className="w-full rounded-md border border-input bg-background p-2 text-sm" value={viewerRole} onChange={(e) => setViewerRole(e.target.value as FormViewerRole)}>
              {Object.entries(viewerRoleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
            </select>
            <p className="text-xs leading-5 text-muted-foreground">سيظهر فقط ما يرتبط بهذا الطرف، مع تمييز المراحل التي يملك مسؤوليتها عن المراحل التي يطّلع عليها فقط.</p>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[270px_1fr]">
        <aside className="space-y-3 rounded-lg border border-border bg-card p-4">
          <label className="block text-sm font-semibold" htmlFor="workflow-selector">نوع المعاملة</label>
          <select id="workflow-selector" className="w-full rounded-md border border-input bg-background p-2 text-sm" value={workflowId} onChange={(e) => chooseWorkflow(e.target.value)}>
            {workflows.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
          <p className="text-xs leading-6 text-muted-foreground">{workflow.description}</p>
          <div className="space-y-2">
            {workflow.steps.map((item, index) => {
              const status = snapshot[item.id]?.status;
              const active = item.id === step.id;
              const visibleToRole = roleStageIds.has(item.id);
              return <button key={item.id} type="button" onClick={() => chooseStep(item.id)} aria-current={active ? "step" : undefined}
                className={`w-full rounded-md border p-3 text-right text-sm transition ${active ? "border-gold bg-secondary" : visibleToRole ? "border-border hover:bg-muted" : "border-border/50 opacity-55"}`}>
                <span className="block font-semibold">{index + 1}. {item.title}</span>
                <span className="mt-1 block text-xs text-muted-foreground">{status ? statusLabel[status] : "لم تبدأ"} · {departmentLabels[item.owner]}</span>
                {!visibleToRole && <span className="mt-1 block text-[11px] text-muted-foreground">غير معروضة لهذا الدور</span>}
              </button>;
            })}
          </div>
          <Button variant="outline" className="w-full" onClick={() => { setSnapshot({}); setSelectedOutcome(""); setNote(""); setFeedback("تمت إعادة ضبط التجربة"); }}>إعادة بدء المحاكاة</Button>
        </aside>

        <section className="space-y-4 rounded-lg border border-border bg-card p-5">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-charcoal">{step.title}</h2>
                <p className="mt-1 text-xs text-muted-foreground">النموذج: <Link to="/forms/$formId" params={{ formId: step.formId }} className="underline underline-offset-2">{step.formId}</Link> — الحالة: {record ? statusLabel[record.status] : "لم تبدأ"}</p>
              </div>
              <span className="rounded-full border border-border px-3 py-1 text-xs">{sensitivityLabel[step.sensitivity] ?? step.sensitivity}</span>
            </div>
            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <div className="rounded-md border border-border p-3"><p className="text-[11px] text-muted-foreground">المسؤول عن المرحلة</p><strong className="text-sm">{departmentLabels[step.owner]}</strong></div>
              <div className="rounded-md border border-border p-3"><p className="text-[11px] text-muted-foreground">الجهات المسموح لها بالاطلاع</p><strong className="text-sm">{step.readers.map((role) => departmentLabels[role]).join("، ")}</strong></div>
              <div className="rounded-md border border-border p-3"><p className="text-[11px] text-muted-foreground">متطلبات التوثيق</p><strong className="text-sm">{step.evidence.length}</strong></div>
            </div>
          </div>

          {!record && <div className="space-y-3">
            {!readiness.ready && <div role="status" className="rounded-md bg-secondary p-3 text-sm">
              <p className="font-semibold">المرحلة غير متاحة الآن للأسباب التالية:</p>
              <ul className="mt-2 list-disc space-y-1 pr-5">{readiness.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
            </div>}
            <Button disabled={!readiness.ready} onClick={() => apply({ kind: "start", stepId: step.id })}>بدء المرحلة في المحاكاة</Button>
          </div>}

          {record?.status === "returned" && <div className="space-y-2"><p className="text-sm">سبب الإرجاع: {record.note}</p><Button disabled={!readiness.ready} onClick={() => apply({ kind: "start", stepId: step.id })}>استكمال المرحلة المعادة</Button></div>}

          {record?.status === "in_progress" && <div className="space-y-3">
            <h3 className="text-sm font-semibold">متطلبات المرحلة</h3>
            {step.evidence.map((item) => <label key={item} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-charcoal" checked={record.evidence.includes(item)} onChange={(e) => apply({ kind: "evidence", stepId: step.id, item, selected: e.target.checked })} /><span>{item}</span></label>)}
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
              <textarea id="return-note" value={note} onChange={(e) => setNote(e.target.value)} className="mt-2 min-h-20 w-full rounded-md border border-input bg-background p-2 text-sm" />
              <div className="mt-2 flex flex-wrap gap-2"><Button variant="outline" disabled={!note.trim()} onClick={() => apply({ kind: "return", stepId: step.id, note })}>إرجاع للاستكمال</Button><Button variant="outline" disabled={!note.trim()} onClick={() => apply({ kind: "reject", stepId: step.id, note })}>رفض المرحلة</Button></div>
            </div>
          </div>}

          {record?.status === "completed" && <div className="space-y-3 rounded-md bg-secondary p-3 text-sm">
            <strong>القرار المسجل تجريبيًا: {record.outcome}</strong>
            {progress.next && <p className="mt-1">المرحلة المقترحة التالية: <strong>{progress.next.title}</strong> — {departmentLabels[progress.next.owner]}.</p>}
            {progress.next && <Button className="mt-2" onClick={() => chooseStep(progress.next!.id)}>الانتقال إلى المرحلة التالية</Button>}
          </div>}
          {record?.status === "rejected" && <p className="rounded-md bg-secondary p-3 text-sm">تم رفض المرحلة. لا يمكن تجاوزها أو إعادة فتحها في هذه المحاكاة.</p>}
          {feedback && <p role="status" className="border-t border-border pt-3 text-sm text-muted-foreground">{feedback}</p>}
        </section>
      </div>
    </main>
  </div>;
}
