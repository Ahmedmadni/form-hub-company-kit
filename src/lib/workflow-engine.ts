import { formPolicies } from "@/lib/form-policies";
import type { Workflow, WorkflowStep } from "@/lib/workflows";

/**
 * Read-only process evaluator and an IN-MEMORY DEMO state machine.
 * Not a login system, signature system, audit log or permission check.
 * Never send confidential documents to another department using client data alone.
 */
export type DemoStepStatus = "in_progress" | "submitted" | "returned" | "completed" | "rejected";
export interface DemoStepRecord {
  status: DemoStepStatus;
  evidence: readonly string[];
  outcome?: string;
  note?: string;
}
export type WorkflowSnapshot = Readonly<Record<string, DemoStepRecord>>;

/**
 * These decisions are intentionally defined PER WORKFLOW and PER STAGE.
 * Completion is NOT equivalent to authorization to advance: rejection,
 * repair, return, and partial outcomes must be handled explicitly.
 */
export const allowedForwardOutcomes: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  "asset-sale": {
    request: ["طلب فحص"], inspection: ["ترشيح للاستبعاد"],
    recommendation: ["بيع"], financial: ["إحالة لاعتماد البيع"],
    authorization: ["اعتماد بيع"], sale: ["إتمام بيع"], close: ["إقفال"],
  },
  "purchase-cycle": {
    request: ["طرح طلب عروض"], rfq: ["استقبال عروض"],
    evaluation: ["ترسية"], order: ["إصدار أمر شراء"],
    receipt: ["استلام كامل", "استلام جزئي"], payment: ["اعتماد الصرف"],
  },
  "trip-cycle": {
    inspection: ["جاهزة"], dispatch: ["إصدار رحلة"],
    delivery: ["تسليم"], report: ["إقفال"],
  },
  "capital-acquisition": {
    order: ["إصدار أمر شراء"], receipt: ["استلام كامل", "استلام جزئي"],
    capitalization: ["رسملة"],
  },
  "equipment-repair": {
    inspection: ["صيانة مطلوبة"], repair: ["إصلاح"], handover: ["تسليم"],
  },
  "petty-cash-settlement": { custody: ["صرف عهدة"], settle: ["تسوية"] },
  "project-claim": { completion: ["إنجاز"], payment: ["اعتماد الصرف"] },
  "new-employee-setup": { onboard: ["مباشرة"], access: ["منح صلاحية", "تقييد"] },
  "asset-incident": {
    incident: ["تصعيد", "متابعة"],
    asset: ["طلب إصلاح", "إحالة استبعاد"],
    technical: ["ترشيح للاستبعاد"],
  },
  "hiring-cycle": {
    requisition:["اعتماد الشاغر"],interview:["ترشيح"],offer:["إصدار"],
    appointment:["تعيين"],joining:["مباشرة"],probation:["اجتياز"],
  },
  "disciplinary-warning": { investigation:["إنذار"],warning:["إنذار"] },
  "disciplinary-dismissal-review": { investigation:["رفع للمخول"],review:["اعتماد مشروط بالنظام"] },
  "mutual-exit": { agreement:["اتفاق موثق"],settlement:["اعتماد الصرف"] },
  "notice-exit": { notice:["إشعار معتمد"],settlement:["اعتماد الصرف"] },
};

export interface StepReadiness { ready: boolean; reasons: readonly string[] }

/**
 * Validate the full ancestor chain, not just the immediately previous step.
 * In particular, a repair decision must never unlock the sale documents,
 * even if later stage IDs are incorrectly marked "completed".
 */
export function evaluateStepReadiness(
  workflow: Workflow,
  stepId: string,
  snapshot: WorkflowSnapshot,
): StepReadiness {
  const target = workflow.steps.find((step) => step.id === stepId);
  if (!target) return { ready: false, reasons: ["المرحلة غير موجودة في هذا المسار"] };

  const reasons: string[] = [];
  const visited = new Set<string>();
  const active = new Set<string>();

  const walk = (step: WorkflowStep) => {
    if (active.has(step.id)) { reasons.push("دورة اعتماد غير صالحة"); return; }
    if (visited.has(step.id)) return;
    active.add(step.id);
    for (const prerequisiteId of step.requires) {
      const previous = workflow.steps.find((candidate) => candidate.id === prerequisiteId);
      if (!previous) { reasons.push(`المرحلة المرجعية ${prerequisiteId} غير موجودة`); continue; }
      walk(previous);
      const record = snapshot[previous.id];
      if (record?.status !== "completed") {
        reasons.push(`يلزم استكمال «${previous.title}» أولًا`);
        continue;
      }
      const forward = allowedForwardOutcomes[workflow.id]?.[previous.id] ?? [];
      if (!record.outcome || !forward.includes(record.outcome)) {
        reasons.push(`نتيجة «${previous.title}» لا تجيز الانتقال إلى هذه المرحلة`);
      }
      if (!formPolicies[previous.formId]?.outcomes.includes(record.outcome ?? "")) {
        reasons.push(`قرار «${previous.title}» غير معرّف لهذا النموذج`);
      }
    }
    if (step.when) {
      const prior = snapshot[step.when.step];
      if (prior?.status !== "completed" || !step.when.anyOf.includes(prior.outcome ?? "")) {
        reasons.push(`يشترط قرار محدد في «${step.when.step}»: ${step.when.anyOf.join(" أو ")}`);
      }
    }
    active.delete(step.id);
    visited.add(step.id);
  };
  walk(target);
  const current = snapshot[stepId];
  if (current?.status === "completed" || current?.status === "rejected") {
    reasons.push("المرحلة مغلقة ولا يمكن فتحها من جديد في هذه المعاينة");
  } else if (current?.status === "submitted") {
    reasons.push("المرحلة مُرسلة للمراجعة بالفعل");
  } else if (current?.status === "in_progress") {
    reasons.push("المرحلة قيد الإعداد بالفعل");
  }
  return { ready: reasons.length === 0, reasons: [...new Set(reasons)] };
}

export type DemoEvent =
  | { kind: "start"; stepId: string }
  | { kind: "evidence"; stepId: string; item: string; selected: boolean }
  | { kind: "submit"; stepId: string }
  | { kind: "complete"; stepId: string; outcome: string }
  | { kind: "return" | "reject"; stepId: string; note: string };

export interface EventResult { ok: boolean; snapshot: WorkflowSnapshot; message: string }

/** Pure transition logic; no network calls, identity or persistent records. */
export function simulateWorkflowEvent(
  workflow: Workflow, snapshot: WorkflowSnapshot, event: DemoEvent,
): EventResult {
  const step = workflow.steps.find((candidate) => candidate.id === event.stepId);
  const error = (message: string): EventResult => ({ ok: false, snapshot, message });
  if (!step) return error("المرحلة غير معروفة");
  const record = snapshot[step.id];
  const updated = (next: DemoStepRecord): EventResult => ({
    ok: true, snapshot: { ...snapshot, [step.id]: next }, message: "تم تحديث المعاينة التجريبية",
  });

  if (event.kind === "start") {
    const result = evaluateStepReadiness(workflow, step.id, snapshot);
    if (!result.ready) return error(result.reasons.join("؛ "));
    return updated({ status: "in_progress", evidence: record?.status === "returned" ? record.evidence : [] });
  }
  if (!record) return error("ابدأ هذه المرحلة أولًا");
  if (event.kind === "evidence") {
    if (record.status !== "in_progress") return error("إضافة المستندات متاحة أثناء إعداد المرحلة فقط");
    if (!step.evidence.includes(event.item)) return error("المستند ليس ضمن متطلبات هذه المرحلة");
    const current = new Set(record.evidence);
    if (event.selected) current.add(event.item); else current.delete(event.item);
    return updated({ ...record, evidence: [...current] });
  }
  if (event.kind === "submit") {
    if (record.status !== "in_progress") return error("المرحلة ليست قيد الإعداد");
    const missing = step.evidence.filter((item) => !record.evidence.includes(item));
    if (missing.length) return error(`متطلبات ناقصة: ${missing.join("، ")}`);
    return updated({ ...record, status: "submitted" });
  }
  if (record.status !== "submitted") return error("يجب إرسال المرحلة للمراجعة أولًا");
  if (event.kind === "complete") {
    if (!formPolicies[step.formId]?.outcomes.includes(event.outcome)) {
      return error("النتيجة غير معرّفة في سياسة هذا النموذج");
    }
    // Even an out-of-order or tampered previous stage cannot bypass the full chain.
    const pending = evaluateStepReadiness(workflow, step.id, { ...snapshot, [step.id]: { ...record, status: "returned" } });
    if (!pending.ready) return error(pending.reasons.join("؛ "));
    return updated({ ...record, status: "completed", outcome: event.outcome });
  }
  if (!event.note.trim()) return error("اذكر سبب الإرجاع أو الرفض");
  return updated({ ...record, status: event.kind === "return" ? "returned" : "rejected", note: event.note.trim() });
}
