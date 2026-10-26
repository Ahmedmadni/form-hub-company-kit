/**
 * Workflow contracts for departmental handoffs.
 *
 * IMPORTANT: This module is process metadata, NOT an authorization boundary.
 * Enforce recipient access, field visibility and prerequisites on a trusted
 * server before storing private records or distributing sensitive PDFs.
 */
import { evaluateStepReadiness, type WorkflowSnapshot } from "@/lib/workflow-engine";

export type DepartmentRole =
  | "assets" | "technical" | "finance" | "management"
  | "procurement" | "sales" | "warehouse" | "operations" | "legal"
  | "hr" | "it" | "hse" | "projects" | "fleet" | "admin";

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
  sensitivity: "operational" | "financial" | "commercial" | "personal" | "restricted";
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

  {
    id: "capital-acquisition",
    title: "اقتناء أصل من مشتريات معتمدة",
    description: "مسار خاص بالمشتريات الرأسمالية فقط؛ طلب شراء الأصل قد يسلك مسارات أخرى وفق نوع الشراء.",
    steps: [
      { id: "order", title: "أمر شراء أصل معتمد", formId: "purchase-order", owner: "procurement", readers: ["procurement", "finance"], requires: [], evidence: ["أمر شراء معتمد"], sensitivity: "commercial" },
      { id: "receipt", title: "استلام الأصل", formId: "goods-receipt", owner: "warehouse", readers: ["warehouse", "technical", "finance"], requires: ["order"], evidence: ["محضر فحص واستلام"], sensitivity: "operational" },
      { id: "capitalization", title: "تسجيل ورسملة الأصل", formId: "asset-acquisition", owner: "finance", readers: ["finance", "assets", "management"], requires: ["receipt"], when: { step: "receipt", anyOf: ["استلام كامل", "استلام جزئي"] }, evidence: ["مستند جاهزية أصل", "تكلفة معتمدة"], sensitivity: "financial" },
    ],
  },
  {
    id: "equipment-repair",
    title: "معالجة عطل وفحص مركبة",
    description: "ينطبق إذا كشف الفحص الحاجة للصيانة، ولا يلزم لكل محضر تسليم مركبة.",
    steps: [
      { id: "inspection", title: "فحص المركبة", formId: "vehicle-inspection", owner: "technical", readers: ["technical", "operations"], requires: [], evidence: ["نتيجة الفحص"], sensitivity: "operational" },
      { id: "repair", title: "اعتماد طلب الإصلاح", formId: "asset-maintenance", owner: "technical", readers: ["technical", "management"], requires: ["inspection"], when: { step: "inspection", anyOf: ["صيانة مطلوبة"] }, evidence: ["تشخيص العطل", "نطاق الصيانة"], sensitivity: "operational" },
      { id: "handover", title: "إعادة المركبة للتشغيل", formId: "vehicle-handover", owner: "operations", readers: ["operations", "technical"], requires: ["repair"], when: { step: "repair", anyOf: ["إصلاح"] }, evidence: ["محضر إتمام الإصلاح", "فحص جاهزية"], sensitivity: "operational" },
    ],
  },
  {
    id: "petty-cash-settlement",
    title: "عهدة نقدية وتسويتها",
    description: "الطلب ثم تسوية السندات؛ الفروقات تذهب للمحاسبة ولا تمر على الإدارة الفنية.",
    steps: [
      { id: "custody", title: "طلب وصرف عهدة", formId: "petty-cash", owner: "finance", readers: ["finance", "management"], requires: [], evidence: ["مسؤول العهدة", "اعتماد حد العهدة"], sensitivity: "financial" },
      { id: "settle", title: "تسوية العهدة", formId: "expense-settlement", owner: "finance", readers: ["finance"], requires: ["custody"], when: { step: "custody", anyOf: ["صرف عهدة"] }, evidence: ["فواتير", "كشف السندات"], sensitivity: "financial" },
    ],
  },
  {
    id: "project-claim",
    title: "إنجاز مشروع وصرف مستحق",
    description: "يُستخدم للصرف المرتبط بأعمال مشروع؛ ولا يقيّد طلب الصرف الخاص برواتب أو عهدة أو مشتريات.",
    steps: [
      { id: "completion", title: "إثبات إنجاز العمل", formId: "work-completion", owner: "projects", readers: ["projects", "operations", "finance"], requires: [], evidence: ["محضر الإنجاز"], sensitivity: "operational" },
      { id: "payment", title: "طلب صرف مستحق", formId: "payment-request", owner: "finance", readers: ["finance", "management"], requires: ["completion"], when: { step: "completion", anyOf: ["إنجاز"] }, evidence: ["المستخلص", "استحقاق معتمد"], sensitivity: "financial" },
    ],
  },
  {
    id: "new-employee-setup",
    title: "تهيئة موظف جديد",
    description: "تمنح صلاحيات الأنظمة بعد إثبات المباشرة، وليس قبل تحقق الموارد البشرية.",
    steps: [
      { id: "onboard", title: "محضر المباشرة", formId: "employee-onboarding", owner: "hr", readers: ["hr", "management"], requires: [], evidence: ["عقد وتاريخ مباشرة"], sensitivity: "operational" },
      { id: "access", title: "تفعيل صلاحيات الأنظمة", formId: "it-access", owner: "it", readers: ["it", "management"], requires: ["onboard"], when: { step: "onboard", anyOf: ["مباشرة"] }, evidence: ["موافقة المدير", "نطاق صلاحية"], sensitivity: "operational" },
    ],
  },
  {
    id: "asset-incident",
    title: "حادث أدى إلى ضرر بأصل",
    description: "فرع خاص عندما يؤثر حادث السلامة على أصل؛ لا تُحوّل كل الحوادث تلقائيًا إلى معاملة استبعاد.",
    steps: [
      { id: "incident", title: "توثيق الحادث", formId: "incident-report", owner: "hse", readers: ["hse", "management"], requires: [], evidence: ["بلاغ حادث وإجراءات السلامة"], sensitivity: "operational" },
      { id: "asset", title: "تقييم حالة الضرر", formId: "asset-damage-loss", owner: "hse", readers: ["hse", "technical", "assets"], requires: ["incident"], when: { step: "incident", anyOf: ["تصعيد", "متابعة"] }, evidence: ["رقم الأصل", "محضر واقعة"], sensitivity: "operational" },
      { id: "technical", title: "فحص الأصل المتضرر", formId: "asset-technical-report", owner: "technical", readers: ["technical", "assets"], requires: ["asset"], when: { step: "asset", anyOf: ["طلب إصلاح", "إحالة استبعاد"] }, evidence: ["تقرير تلف معتمد"], sensitivity: "operational" },
    ],
  },
  {
    id: "hiring-cycle", title: "التوظيف والتعيين", description: "فتح شاغر واختيار المرشح والعرض والتعيين ثم المباشرة والتجربة. عقد العمل الموثق إجراء مستقل واجب.",
    steps: [
      { id:"requisition", title:"المرحلة الأولى — recruitment-requisition",
        formId:"recruitment-requisition", owner:"hr",
        readers:["hr","management"],
        requires:[],
        
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"personal"},
      { id:"interview", title:"المرحلة اللاحقة — interview-evaluation",
        formId:"interview-evaluation", owner:"hr",
        readers:["hr","management"],
        requires:["requisition"],
        when:{ step:"requisition", anyOf:["اعتماد الشاغر"] },
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"personal"},
      { id:"offer", title:"المرحلة اللاحقة — job-offer",
        formId:"job-offer", owner:"hr",
        readers:["hr","management"],
        requires:["interview"],
        when:{ step:"interview", anyOf:["ترشيح"] },
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"personal"},
      { id:"appointment", title:"المرحلة اللاحقة — appointment-decision",
        formId:"appointment-decision", owner:"hr",
        readers:["hr","management"],
        requires:["offer"],
        when:{ step:"offer", anyOf:["إصدار"] },
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"personal"},
      { id:"joining", title:"المرحلة اللاحقة — employee-onboarding",
        formId:"employee-onboarding", owner:"hr",
        readers:["hr","management"],
        requires:["appointment"],
        when:{ step:"appointment", anyOf:["تعيين"] },
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"personal"},
      { id:"probation", title:"المرحلة اللاحقة — probation-evaluation",
        formId:"probation-evaluation", owner:"hr",
        readers:["hr","management"],
        requires:["joining"],
        when:{ step:"joining", anyOf:["مباشرة"] },
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"personal"},
    ],
  },
  {
    id: "disciplinary-warning", title: "تحقيق وإنذار وظيفي", description: "الإنذار مسار تأديبي يتطلب تبليغ الموظف وسماع الدفاع. وليس فصلًا.",
    steps: [
      { id:"investigation", title:"المرحلة الأولى — disciplinary-hearing",
        formId:"disciplinary-hearing", owner:"hr",
        readers:["hr","management"],
        requires:[],
        
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"restricted"},
      { id:"warning", title:"المرحلة اللاحقة — written-warning",
        formId:"written-warning", owner:"hr",
        readers:["hr","management"],
        requires:["investigation"],
        when:{ step:"investigation", anyOf:["إنذار"] },
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"restricted"},
    ],
  },
  {
    id: "disciplinary-dismissal-review", title: "تحقيق وإحالة لمراجعة فصل", description: "مراجعة قانونية لحالة استثنائية؛ إحالة الملف لا تنشئ فصلًا نافذًا تلقائيًا.",
    steps: [
      { id:"investigation", title:"المرحلة الأولى — disciplinary-hearing",
        formId:"disciplinary-hearing", owner:"hr",
        readers:["hr","management"],
        requires:[],
        
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"restricted"},
      { id:"review", title:"المرحلة اللاحقة — dismissal-review",
        formId:"dismissal-review", owner:"legal",
        readers:["legal","hr","management"],
        requires:["investigation"],
        when:{ step:"investigation", anyOf:["رفع للمخول"] },
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"restricted"},
    ],
  },
  {
    id: "mutual-exit", title: "إنهاء بالتراضي وتسوية حقوق", description: "موافقة العامل الكتابية مطلوبة؛ تسوية الحقوق لا تتوقف على مقابلة مغادرة اختيارية.",
    steps: [
      { id:"agreement", title:"المرحلة الأولى — mutual-termination",
        formId:"mutual-termination", owner:"hr",
        readers:["hr","management","finance","legal"],
        requires:[],
        
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"restricted"},
      { id:"settlement", title:"المرحلة اللاحقة — final-settlement",
        formId:"final-settlement", owner:"finance",
        readers:["finance","hr","management","legal"],
        requires:["agreement"],
        when:{ step:"agreement", anyOf:["اتفاق موثق"] },
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"restricted"},
    ],
  },
  {
    id: "notice-exit", title: "إشعار إنهاء عقد وتسوية", description: "التحقق من السند النظامي وفترة الإشعار أولًا ثم تسوية الحقوق، دون فصل تلقائي.",
    steps: [
      { id:"notice", title:"المرحلة الأولى — termination-notice",
        formId:"termination-notice", owner:"hr",
        readers:["hr","management","finance","legal"],
        requires:[],
        
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"restricted"},
      { id:"settlement", title:"المرحلة اللاحقة — final-settlement",
        formId:"final-settlement", owner:"finance",
        readers:["finance","hr","management","legal"],
        requires:["notice"],
        when:{ step:"notice", anyOf:["إشعار معتمد"] },
        evidence:["مرجع المستند","استيفاء الشروط والإجراءات"],
        sensitivity:"restricted"},
    ],
  },
] as const;

export function workflowsForForm(formId: string): Array<{ workflow: Workflow; step: WorkflowStep }> {
  return workflows.flatMap((workflow) =>
    workflow.steps.filter((step) => step.formId === formId).map((step) => ({ workflow, step })),
  );
}
/** Legacy first matching context; UI should display all possible contexts. */
export function workflowForForm(formId: string): { workflow: Workflow; step: WorkflowStep } | undefined {
  return workflowsForForm(formId)[0];
}

/** Compatibility helper: validate ALL ancestors, not only direct prerequisites.
 * Completed stages without explicit, advancing decisions fail closed.
 */
export function canStartStep(
  workflow: Workflow, stepId: string, completed: ReadonlySet<string>,
  decisions: Readonly<Record<string, string>> = {},
): boolean {
  const records: Record<string, WorkflowSnapshot[string]> = {};
  for (const id of completed) {
    records[id] = { status: "completed", evidence: [], ...(decisions[id] === undefined ? {} : { outcome: decisions[id] }) };
  }
  return evaluateStepReadiness(workflow, stepId, records).ready;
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
