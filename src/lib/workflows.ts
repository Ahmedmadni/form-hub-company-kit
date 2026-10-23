/**
 * Workflow contracts for departmental handoffs.
 *
 * IMPORTANT: This module is process metadata, NOT an authorization boundary.
 * Enforce recipient access, field visibility and prerequisites on a trusted
 * server before storing private records or distributing sensitive PDFs.
 */
export type DepartmentRole =
  | "assets" | "technical" | "finance" | "management"
  | "procurement" | "sales" | "warehouse" | "operations" | "legal";

export interface WorkflowStep {
  id: string;
  title: string;
  formId: string;
  owner: DepartmentRole;
  readers: readonly DepartmentRole[];
  requires: readonly string[];
  /** Conditional branch: only the selected prior outcome allows this step. */
  when?: { step: string; anyOf: readonly string[] };
  evidence: readonly string[];
  sensitivity: "operational" | "financial" | "commercial";
}

export interface Workflow {
  id: string;
  title: string;
  description: string;
  steps: readonly WorkflowStep[];
}

export const workflows: readonly Workflow[] = [
  {
    id: "asset-sale",
    title: "استبعاد وبيع أصل ثابت",
    description: "لا يُعد طلب الاستبعاد أو التوصية الفنية عقد بيع. يجب فصل التقييم والبيع والتحصيل والتسوية.",
    steps: [
      {
        id: "request", title: "طلب دراسة استبعاد الأصل", formId: "asset-disposal",
        owner: "assets", readers: ["assets", "technical"], requires: [],
        evidence: ["رقم الأصل", "حالة العهدة", "سبب الطلب"], sensitivity: "operational",
      },
      {
        id: "inspection", title: "تقرير الفحص الفني", formId: "asset-technical-report",
        owner: "technical", readers: ["technical", "assets", "management"], requires: ["request"],
        evidence: ["تقرير فني مستقل", "صور وفحص حالة الأصل"], sensitivity: "operational",
      },
      {
        id: "recommendation", title: "توصية بالاستبعاد أو الإصلاح أو البيع", formId: "asset-disposal-recommendation",
        owner: "assets", readers: ["assets", "technical", "management"], requires: ["inspection"],
        evidence: ["تقرير فني معتمد", "توصية معللة"], sensitivity: "operational",
      },
      {
        id: "financial", title: "التقييم المحاسبي والمالي", formId: "asset-financial-assessment",
        owner: "finance", readers: ["finance", "management"], requires: ["recommendation"], when: { step: "recommendation", anyOf: ["بيع"] },
        evidence: ["التكلفة", "مجمع الإهلاك", "صافي القيمة الدفترية", "تقييم مالي"], sensitivity: "financial",
      },
      {
        id: "authorization", title: "اعتماد طريقة البيع وشروطه", formId: "asset-sale",
        owner: "management", readers: ["management", "finance"], requires: ["financial"],
        evidence: ["الموافقة على البيع", "عرض أو مزايدة وفق السياسة"], sensitivity: "commercial",
      },
      {
        id: "sale", title: "محضر البيع الفعلي والتسليم", formId: "asset-sale-record",
        owner: "sales", readers: ["sales", "finance", "legal", "management"], requires: ["authorization"],
        evidence: ["بيانات المشتري", "القيمة النهائية", "إثبات التحصيل", "محضر التسليم"], sensitivity: "commercial",
      },
      {
        id: "close", title: "إقفال البيع في سجل الأصول", formId: "asset-sale-close",
        owner: "finance", readers: ["finance", "management"], requires: ["sale"],
        evidence: ["مستند التحصيل", "إثبات الاستبعاد", "الربح أو الخسارة", "مرجع القيد"], sensitivity: "financial",
      },
    ],
  },
  {
    id: "purchase-cycle",
    title: "دورة المشتريات",
    description: "من إثبات الاحتياج والفحص الفني للموردين إلى الاستلام، ثم إجراء الصرف.",
    steps: [
      { id: "request", title: "طلب شراء", formId: "purchase-request", owner: "operations", readers: ["operations", "procurement", "warehouse"], requires: [], evidence: ["وصف الاحتياج"], sensitivity: "operational" },
      { id: "rfq", title: "طلب عروض", formId: "rfq", owner: "procurement", readers: ["procurement", "operations"], requires: ["request"], when: { step: "request", anyOf: ["طرح طلب عروض"] }, evidence: ["طلب شراء معتمد"], sensitivity: "operational" },
      { id: "evaluation", title: "مقارنة وترسية", formId: "bid-comparison", owner: "procurement", readers: ["procurement", "finance", "management"], requires: ["rfq"], evidence: ["عروض الموردين"], sensitivity: "commercial" },
      { id: "order", title: "إصدار أمر شراء", formId: "purchase-order", owner: "procurement", readers: ["procurement", "finance", "management"], requires: ["evaluation"], when: { step: "evaluation", anyOf: ["ترسية"] }, evidence: ["اعتماد الترسية"], sensitivity: "commercial" },
      { id: "receipt", title: "الاستلام والفحص", formId: "goods-receipt", owner: "warehouse", readers: ["warehouse", "procurement", "finance"], requires: ["order"], evidence: ["محضر استلام"], sensitivity: "operational" },
      { id: "payment", title: "طلب الصرف", formId: "payment-request", owner: "finance", readers: ["finance", "management"], requires: ["receipt"], evidence: ["فاتورة مطابقة", "محضر استلام"], sensitivity: "financial" },
    ],
  },
  {
    id: "trip-cycle",
    title: "دورة تشغيل رحلة نقل",
    description: "فحص المركبة ثم التكليف والتسليم والتقرير الختامي.",
    steps: [
      { id: "inspection", title: "فحص المركبة", formId: "vehicle-inspection", owner: "technical", readers: ["technical", "operations"], requires: [], evidence: ["فحص السلامة"], sensitivity: "operational" },
      { id: "dispatch", title: "أمر تشغيل الرحلة", formId: "trip-order", owner: "operations", readers: ["operations", "technical"], requires: ["inspection"], when: { step: "inspection", anyOf: ["جاهزة"] }, evidence: ["صلاحية المركبة"], sensitivity: "operational" },
      { id: "delivery", title: "محضر تسليم الشحنة", formId: "cargo-delivery", owner: "operations", readers: ["operations"], requires: ["dispatch"], evidence: ["إقرار المستلم"], sensitivity: "operational" },
      { id: "report", title: "تقرير الرحلة", formId: "trip-report", owner: "operations", readers: ["operations", "finance"], requires: ["delivery"], evidence: ["الرحلة المنجزة"], sensitivity: "operational" },
    ],
  },
] as const;

export function workflowForForm(formId: string): { workflow: Workflow; step: WorkflowStep } | undefined {
  for (const workflow of workflows) {
    const step = workflow.steps.find((item) => item.formId === formId);
    if (step) return { workflow, step };
  }
  return undefined;
}

export function canStartStep(
  workflow: Workflow, stepId: string, completed: ReadonlySet<string>,
  decisions: Readonly<Record<string, string>> = {},
): boolean {
  const step = workflow.steps.find((item) => item.id === stepId);
  return !!step && !completed.has(stepId)
    && step.requires.every((required) => completed.has(required))
    && (!step.when || (completed.has(step.when.step) && step.when.anyOf.includes(decisions[step.when.step] ?? "")));
}

/**
 * Fail-closed packet projection specification for a future trusted backend.
 * Never distribute a full combined form/document to actors outside its readers.
 * Do not call this a security check when run in an unauthenticated browser.
 */
/**
 * Explicit output field allowlists. Never accept an allowlist supplied by
 * a browser/client, since that would let callers expose restricted fields.
 * Unknown workflows and unknown stage fields produce an empty document.
 */
export const packetFieldAllowlist: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  "asset-sale": {
    request: ["asset_number", "asset_name", "asset_category", "serial_number", "location", "custodian", "current_status", "reason", "reason_details"],
    inspection: ["asset_number", "asset_name", "condition", "hours", "defects", "repair_feasibility", "technical_opinion", "technical_reason"],
    recommendation: ["asset_number", "technical_report_ref", "recommended_action", "technical_summary", "recommendation"],
    financial: ["asset_number", "asset_name", "recommendation_ref", "original_cost", "accumulated_depreciation", "impairment", "book_value", "estimated_market_value", "accounting_effect"],
    authorization: ["asset_number", "asset_name", "original_cost", "accumulated_depreciation", "book_value", "offer_value", "sale_method", "buyer", "buyer_id", "offers_reference", "sale_justification"],
    sale: ["asset_number", "asset_name", "sale_approval_ref", "buyer", "buyer_cr", "buyer_contact", "sale_date", "sale_price", "vat_amount", "total_collected", "payment_reference", "handover_date", "condition_on_handover"],
    close: ["asset_number", "sale_record_ref", "payment_reference", "original_cost", "accumulated_depreciation", "impairment", "book_value", "net_sale_proceeds", "gain_loss", "journal_reference"],
  },
};

export function projectWorkflowPacket(
  workflow: Workflow,
  stepId: string,
  recipient: DepartmentRole,
  stepDocuments: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
): Record<string, unknown> | null {
  const step = workflow.steps.find((item) => item.id === stepId);
  if (!step || !step.readers.includes(recipient)) return null;
  const available = stepDocuments[stepId] ?? {};
  const fields = packetFieldAllowlist[workflow.id]?.[stepId] ?? [];
  return Object.fromEntries(fields.filter((key) => Object.prototype.hasOwnProperty.call(available, key)).map((key) => [key, available[key]]));
}
