import { additionalForms } from "@/lib/additional-forms";
import { constructionForms } from "@/lib/construction-forms";
import { projectFinanceForms } from "@/lib/project-finance-forms";
import { operationalControlForms } from "@/lib/operational-control-forms";
import { policyForForm } from "@/lib/form-policies";
import { additionalHRForms } from "@/lib/hr-extras";
import { settlementPaymentForm } from "@/lib/settlement-payment-spec";
import { applyDomainSpec } from "@/lib/form-domain-specs";
import { deepenInterviewEvaluation } from "@/lib/hr-interview-spec";
export type FieldType = "text" | "textarea" | "number" | "date" | "select" | "checkboxes" | "table" | "structured-table" | "panels";

export interface FormField {
  name: string;
  label: string;
  type: FieldType;
  options?: string[];
  columns?: string[];
  full?: boolean;
  compact?: boolean;
  rows?: number;
  defaultValue?: string;
  placeholder?: string;
  labelEn?: string;
  optionsEn?: string[];
  monetary?: boolean;
  readOnly?: boolean;
  defaultValueEn?: string;
  columnsEn?: string[];
  entries?: { label: string; labelEn: string; fields: FormField[]; heading?: boolean; total?: boolean }[];
}

export interface FormSection {
  title: string;
  titleEn?: string;
  fields: FormField[];
  page?: number;
  approval?: boolean;
  supportingDocuments?: boolean;
  note?: string;
  noteEn?: string;
}

export interface FormDef {
  id: string;
  code: string;
  title: string;
  description: string;
  descriptionEn?: string;
  titleEn?: string;
  category: string;
  sections: FormSection[];
  signatures: string[];
  signaturesEn?: string[];
  notice?: string;
  noticeEn?: string;
}

export interface Category {
  id: string;
  title: string;
  description: string;
}

export const categories: Category[] = [
  { id: "hr", title: "نماذج الموارد البشرية", description: "التوظيف والمقابلات وشؤون الموظفين والجزاءات وإنهاء العلاقة التعاقدية" },
  { id: "finance", title: "النماذج المالية والمحاسبية", description: "الصرف والسلف والتحويلات والمطابقات والتسويات" },
  { id: "procurement", title: "نماذج المشتريات والموردين", description: "طلبات الشراء والمنافسات والعروض والتوريد والاستلام" },
  { id: "assets", title: "نماذج الأصول الثابتة", description: "الفحص الفني والجرد والرسملة والنقل والاستبعاد والبيع" },
  { id: "fleet", title: "نماذج الأسطول والمركبات", description: "الفحص والتسليم والجاهزية وطلبات الوقود" },
  { id: "operations", title: "نماذج التشغيل والنقل", description: "التكليف بالرحلات وتسليم الشحنات والتقارير الختامية" },
  { id: "warehouse", title: "نماذج المخازن والمستودعات", description: "إذن استلام وصرف وتحويل المواد بين المستودعات" },
  { id: "admin", title: "النماذج الإدارية", description: "المذكرات والاجتماعات والتفويضات والخدمات المشتركة" },
  { id: "projects", title: "نماذج المشاريع", description: "محاضر الإنجاز والمتابعة الفنية للمشاريع" },
  { id: "hse", title: "نماذج الجودة والسلامة", description: "الإبلاغ عن الحوادث والإصابات وإجراءات السلامة" },
  { id: "it", title: "نماذج تقنية المعلومات", description: "طلبات الصلاحيات والتحكم في الوصول إلى الأنظمة" },
  { id: "legal", title: "نماذج الشؤون القانونية", description: "مراجعة العقود والمخاطر والمستندات القانونية" },
];

const text = (name: string, label: string, full = false): FormField => ({ name, label, type: "text", full });
const number = (name: string, label: string): FormField => ({ name, label, type: "number" });
const date = (name: string, label: string): FormField => ({ name, label, type: "date" });
const area = (name: string, label: string, rows = 3): FormField => ({ name, label, type: "textarea", full: true, rows });
const choice = (name: string, label: string, options: string[]): FormField => ({ name, label, options, type: "select", full: true });
const table = (columns: string[]): FormField => ({ name: "items", label: "البنود", type: "table", columns, full: true, rows: 5 });
const departments = ["الإدارة العليا", "مكتب الرئيس التنفيذي", "مكتب العضو المنتدب", "الإدارة المالية", "المحاسبة والحسابات", "الخزينة", "الموارد البشرية", "الشؤون الإدارية", "المشتريات والتعاقدات", "المخازن والمستودعات", "العمليات", "المشاريع", "العقود والمطالبات", "التخطيط وضبط التكاليف", "الصيانة والورش", "المعدات والأسطول", "النقل واللوجستيات", "الجودة والسلامة (HSE)", "الشؤون القانونية", "تقنية المعلومات", "الشؤون الحكومية (التعقيب)", "المبيعات والتسويق", "المحاجر والكسارات", "أخرى"];
const requester: FormSection = { title: "بيانات الطلب", fields: [
  text("cost_center", "المشروع / مركز التكلفة"), text("employee_name", "اسم مقدم الطلب"),
  { ...text("employee_id", "الرقم الوظيفي"), compact: true }, { ...text("reference", "المرجع (عقد / أمر شراء / مستخلص)"), compact: true },
  choice("department", "الإدارة / القسم الطالب", departments), text("department_other", "إدارة أخرى / تفاصيل القسم", true),
] };
const attachments = (options: string[]): FormSection => ({ title: "المستندات المؤيدة والإقرار", page: 2, fields: [
  { name: "attachments", label: "المرفقات", type: "checkboxes", options, full: true },
  number("attachment_count", "عدد المرفقات"), text("attachment_other", "مرفقات أخرى"),
] });
const approval = (name: string, title: string, options = ["موافقة", "موافقة مشروطة / معدلة", "إعادة", "رفض"], amount = false): FormSection => ({ title, page: 2, approval: true, fields: [
  ...(amount ? [number(`${name}_amount`, "المبلغ الموصى به (ر.س)")] : []),
  choice(`${name}_decision`, "القرار / التوصية", options),
  area(`${name}_notes`, "الملاحظات والتوجيهات", 2),
  text(`${name}_name`, "اسم الموقّع"), { ...text(`${name}_capacity`, "صفة الموقّع / المسمى الوظيفي"), placeholder: title }, text(`${name}_signature`, "التوقيع"), date(`${name}_date`, "التاريخ"),
] });
const financialApprovals = [
  approval("finance", "الإدارة المالية", ["مستوفٍ ومعتمد ماليًا", "يتطلب استكمالًا", "غير موصى به"], true),
  approval("ceo", "الرئيس التنفيذي"),
  approval("md", "العضو المنتدب — القرار النهائي", ["اعتماد", "اعتماد مشروط / معدل", "إعادة", "رفض"]),
];
const standardNotice = "تُستكمل المراجعة والاعتمادات وفق الصلاحيات والسياسات المعتمدة لدى الشركة.";

// Domain-specific detail is kept with each form, using the same shared document flow.
const additionalDetails: Record<string, FormField[]> = {
  "expense-settlement": [number("detail_22", "فرق المصروف عن المعتمد (ر.س)"), text("settlement_check_ref", "مرجع مراجعة الحسابات"), date("settlement_review_date", "تاريخ المطابقة"), area("settlement_variance_notes", "مبررات الفرق والإجراءات", 2)],
  "payment-request": [date("due_date", "تاريخ الاستحقاق"), text("invoice_reference", "رقم الفاتورة / المستند"), text("currency", "العملة"), text("budget_item", "بند الميزانية")],
  "cash-advance": [date("disbursement_date", "تاريخ الصرف المطلوب"), text("beneficiary", "اسم المستفيد"), text("previous_advance_ref", "مرجع آخر سلفة / عهدة"), text("settlement_reference", "مستند التسوية المرجعي"), text("employment_date", "تاريخ الالتحاق بالعمل"), text("other_deductions", "الاستقطاعات والالتزامات الأخرى"), text("advance_other", "تفاصيل نوع السلفة / أخرى"), text("repayment_other", "تفاصيل وسيلة السداد / أخرى")],
  "purchase-request": [text("stock_code", "رقم المادة / مرجع المخزون"), text("available_stock", "الرصيد المتاح بالمخزن"), text("budget_balance", "الرصيد المتاح للميزانية"), text("supplier_reason", "مبرر اختيار المورد المقترح"), text("delivery_window", "مواعيد / مراحل التوريد"), text("technical_contact", "مسؤول الاستلام الفني"), text("purchase_other", "تفاصيل نوع الاحتياج / أخرى"), text("alternatives", "بدائل الشراء / الاستئجار")],
  "purchase-order": [text("supplier_address", "عنوان المورد"), text("supplier_email", "البريد الإلكتروني للمورد"), text("currency", "العملة"), text("supplier_bank", "البنك / حساب المورد"), text("delivery_contact", "مسؤول الاستلام والتواصل"), text("acceptance_terms", "شروط الفحص وقبول التوريد"), text("delivery_milestones", "مراحل التوريد / الدفعات"), text("contract_reference", "مرجع العقد / الاتفاقية")],
  "price-quotation": [text("client_address", "عنوان العميل"), text("client_email", "البريد الإلكتروني للعميل"), text("currency", "العملة"), date("valid_until", "تاريخ انتهاء صلاحية العرض"), text("delivery_location", "موقع التسليم / التنفيذ"), text("installation", "اشتراطات التركيب والتشغيل"), text("price_basis", "أساس التسعير / الافتراضات"), text("commercial_contact", "مسؤول العرض والتواصل")],
  "leave-request": [text("job_title", "المسمى الوظيفي"), text("work_location", "موقع العمل"), date("balance_date", "تاريخ بيان رصيد الإجازة"), text("previous_leave", "آخر إجازة / تاريخ العودة"), text("handover_reference", "مرجع محضر تسليم المهام"), text("pending_tasks", "الأعمال المعلقة والمتابعات"), text("travel_destination", "وجهة السفر (إن وجدت)"), text("contact_alternative", "وسيلة التواصل البديلة")],
  "business-trip": [text("assignment_reference", "رقم خطاب التكليف / المرجع"), text("travel_booking", "مرجع حجز السفر"), text("hotel_booking", "مرجع حجز الإقامة"), text("daily_allowance", "البدل اليومي المطلوب (ر.س)"), number("advance_amount", "السلفة المطلوبة للمهمة (ر.س)"), date("settlement_deadline", "تاريخ تقديم تسوية المصروفات"), text("companions", "المرافقون / فريق المهمة"), text("report_recipient", "الجهة المستلمة لتقرير المهمة")],
  "internal-memo": [text("project", "المشروع / موقع العمل"), text("related_policy", "السياسة / القرار المرتبط"), text("coordination", "الجهات المطلوب التنسيق معها"), text("resources", "الموارد / التكلفة المتوقعة"), text("risks", "المخاطر والآثار المحتملة"), text("success_criteria", "معيار إتمام الإجراء"), text("followup_reference", "مرجع المتابعة / سجل الإجراء"), text("response_due", "الموعد المطلوب للرد")],
  "asset-disposal": [text("study_request_ref", "مرجع طلب الدراسة"), text("prior_maintenance", "آخر صيانة أو عطل"), text("inspection_requested_by", "الجهة الطالبة للفحص"), text("handoff_reference", "مرجع إحالة التقرير الفني")],
  "asset-sale": [text("sale_authorization", "مرجع الموافقة على البيع"), text("buyer_contact", "بيانات التواصل مع المشتري"), text("collection_reference", "مرجع التحصيل بعد البيع"), text("handover_reference", "مرجع محضر التسليم")],
  "asset-transfer": [text("asset_register_ref", "مرجع السجل"), text("transfer_authority", "مرجع اعتماد النقل"), text("meter_reading", "قراءة العداد / ساعات التشغيل"), text("handover_reference", "مرجع التسليم")],
  "asset-acquisition": [text("warranty_expiry", "انتهاء الضمان"), text("register_reference", "مرجع التسجيل"), text("depreciation_start", "تاريخ بدء الإهلاك"), text("invoice_reference", "مرجع الفاتورة")],
  "asset-maintenance": [text("work_order", "رقم أمر العمل"), text("vendor_reference", "مرجع الورشة"), text("delivery_notes", "متطلبات الاستلام"), text("previous_maintenance", "آخر صيانة")],
  "asset-damage-loss": [text("incident_reference", "مرجع البلاغ"), text("witnesses", "الشهود"), text("insurance_status", "حالة التأمين"), text("follow_up_owner", "مسؤول المتابعة")],
  "asset-inventory": [text("inventory_period", "الفترة محل الجرد"), text("register_date", "تاريخ كشف الأصول"), text("exceptions_reference", "مرجع كشف الفروقات"), text("corrective_owner", "مسؤول متابعة المعالجة")],
};

export const forms: FormDef[] = [
  {
    id: "payment-request", code: "FIN-PR-01", title: "طلب صرف واعتماد مالي", category: "finance",
    description: "بيانات الصرف والمستفيد والمرفقات والمراجعة والاعتماد المالي",
    sections: [requester,
      { title: "نوع الطلب وطريقة الصرف", fields: [
        choice("request_type", "نوع الطلب", ["سداد مورد / مقاول", "مستخلص مقاول من الباطن", "عهدة جديدة / تعزيز عهدة", "تسوية / إقفال عهدة", "تعويض مصروفات موظف", "سلفة موظف", "رواتب", "إضافي / ساعات إضافية", "بدلات / مكافآت / حوافز", "مخالصة نهاية خدمة", "مدفوعات حكومية (رسوم / تأشيرات)", "أقساط بنكية / تمويل", "إيجارات", "فواتير خدمات (كهرباء / اتصالات)", "تأمينات (طبية / مركبات)", "زكاة / ضرائب / ضريبة مضافة", "مصروفات تشغيلية (وقود / صيانة)", "دفعة مقدمة", "أخرى"]),
        text("request_type_other", "تفاصيل نوع الطلب / أخرى", true),
        choice("payment_method", "طريقة الصرف", ["نقدًا", "شيك", "تحويل بنكي", "سداد عبر منصة حكومية", "من العهدة", "مقاصة / خصم", "أخرى"]),
      ] },
      { title: "بيانات المبلغ والمستفيد", fields: [number("amount", "المبلغ المطلوب (ر.س)"), text("amount_words", "المبلغ كتابةً"), text("beneficiary", "اسم المستفيد / الجهة / صاحب العهدة"), text("beneficiary_type", "صفة المستفيد (مورد، موظف، جهة حكومية)"), text("beneficiary_id", "رقم الهوية أو السجل التجاري"), text("sadad_reference", "رقم فاتورة سداد / المعاملة الحكومية"), text("bank", "اسم البنك (عند التحويل)"), text("iban", "رقم الآيبان (IBAN)")] },
      { title: "الغرض من الصرف والمبررات", fields: [area("purpose", "وصف المصروف وسبب الحاجة إليه", 3)] },
      attachments(["فاتورة", "عقد / أمر شراء", "مستخلص", "مسير", "مستند حكومي", "أخرى"]), ...financialApprovals,
    ], signatures: ["مقدم طلب الصرف", "المدير المباشر"],
    notice: "لا يُعد هذا الطلب أمرًا بتنفيذ الصرف إلا بعد استكمال الاعتمادات وفق الصلاحيات والسياسات المعتمدة.",
  },
  {
    id: "cash-advance", code: "FIN-CA-02", title: "طلب سلفة مالية", category: "finance", description: "طلب سلفة مع بيانات الالتزامات وخطة السداد والمراجعة",
    sections: [requester,
      { title: "تفاصيل السلفة", fields: [choice("advance_type", "نوع السلفة", ["سلفة على الراتب", "سلفة مؤقتة", "عهدة مهمة عمل", "تعزيز عهدة", "أخرى"]), number("amount", "المبلغ المطلوب (ر.س)"), text("amount_words", "المبلغ كتابةً"), number("salary", "الراتب الشهري (ر.س)"), number("outstanding", "رصيد السلف القائمة (ر.س)"), choice("payment_method", "وسيلة الصرف", ["تحويل بنكي", "شيك", "نقدًا"]), text("bank", "اسم البنك"), text("iban", "رقم الآيبان (IBAN)")] },
      { title: "خطة السداد والتسوية", fields: [number("installments", "عدد الأقساط"), number("installment_amount", "قيمة القسط (ر.س)"), date("start_month", "بداية الاستقطاع"), date("settlement_date", "تاريخ التسوية المتوقع"), choice("repayment", "طريقة السداد", ["استقطاع من الراتب", "سداد مباشر", "تسوية بمستندات", "أخرى"])] },
      { title: "المبررات والتعهد", fields: [area("reason", "سبب الطلب والغرض من السلفة"), text("undertaking", "بيان التعهد بالسداد / التسوية", true)] },
      attachments(["بيان الراتب", "كشف السلف", "مستندات المهمة", "مستندات مؤيدة", "أخرى"]),
      approval("hr", "الموارد البشرية — مراجعة الاستحقاق", ["مستحق", "يتطلب استكمالًا", "غير مستحق"]),
      approval("finance", "الإدارة المالية", undefined, true), approval("authorized", "صاحب الصلاحية — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "المدير المباشر"], notice: standardNotice,
  },
  {
    id: "purchase-request", code: "PRC-PR-01", title: "طلب شراء", category: "procurement", description: "طلب مواد أو خدمات مع المواصفات والتكلفة ومراجعة المشتريات",
    sections: [requester,
      { title: "بيانات الاحتياج", fields: [choice("purchase_type", "نوع الاحتياج", ["مواد / قطع غيار", "معدات / أصول", "خدمات", "أعمال مقاول", "أخرى"]), date("needed_by", "تاريخ الاحتياج"), text("delivery_location", "موقع التسليم"), text("equipment", "رقم المعدة / الأصل"), text("budget_reference", "بند الميزانية / مرجع الاحتياج")] },
      { title: "الأصناف والمواصفات المطلوبة", fields: [table(["الصنف / المواصفات", "الوحدة", "الكمية", "السعر التقديري", "الإجمالي"]), number("estimated_total", "التكلفة التقديرية (ر.س)"), text("suggested_supplier", "المورد المقترح (إن وجد)")] },
      { title: "مبررات الشراء", fields: [area("justification", "سبب الاحتياج والبدائل المتاحة"), text("specifications", "اشتراطات الجودة / الضمان", true)] },
      attachments(["مواصفات فنية", "عروض أسعار", "صور / مخططات", "تقرير صيانة", "أخرى"]),
      approval("warehouse", "المخازن — التحقق من التوافر", ["غير متوفر", "متوفر جزئيًا", "متوفر", "يتطلب مراجعة"]),
      approval("procurement", "إدارة المشتريات — التوصية", undefined, true), approval("authorized", "صاحب الصلاحية — اعتماد الشراء"),
    ], signatures: ["مقدم الطلب", "المدير المباشر"], notice: "هذا طلب داخلي؛ لا يُعد أمر شراء أو التزامًا تجاه المورد قبل استكمال الاعتماد.",
  },
  {
    id: "purchase-order", code: "PRC-PO-02", title: "أمر شراء", category: "procurement", description: "أمر شراء تفصيلي للمورد مع الأسعار وشروط التسليم والدفع",
    sections: [
      { title: "بيانات المورد والمرجع", fields: [text("supplier", "اسم المورد / المنشأة"), text("supplier_cr", "السجل التجاري"), text("supplier_vat", "الرقم الضريبي"), text("contact", "اسم مسؤول التواصل"), text("phone", "رقم الهاتف / البريد الإلكتروني"), text("pr_ref", "رقم طلب الشراء المرجعي"), text("quotation_ref", "مرجع عرض المورد"), text("cost_center", "المشروع / مركز التكلفة")] },
      { title: "الأصناف والأسعار", fields: [table(["الصنف / الوصف", "الوحدة", "الكمية", "سعر الوحدة", "الإجمالي"]), number("subtotal", "الإجمالي قبل الضريبة (ر.س)"), number("discount", "الخصم (ر.س)"), number("vat_rate", "نسبة الضريبة (%)"), number("vat_amount", "مبلغ الضريبة (ر.س)"), number("total", "الإجمالي شامل الضريبة (ر.س)"), text("amount_words", "المبلغ كتابةً")] },
      { title: "شروط التسليم والدفع", fields: [date("delivery_date", "تاريخ التسليم المتفق عليه"), text("delivery_location", "مكان التسليم"), text("payment_terms", "شروط الدفع"), text("warranty", "الضمان / فترة الصيانة"), choice("delivery_method", "طريقة التوريد", ["توريد كامل", "توريد على دفعات", "استلام من المورد"])] },
      { title: "الشروط الخاصة", fields: [area("notes", "الاشتراطات الفنية والتجارية والملاحظات", 2)] },
      attachments(["طلب شراء معتمد", "عرض المورد", "مقارنة أسعار", "مواصفات فنية", "أخرى"]),
      approval("procurement", "إدارة المشتريات — مراجعة الأمر"), approval("finance", "الإدارة المالية — مراجعة الالتزام", undefined, true), approval("authorized", "صاحب الصلاحية — إصدار الأمر"),
    ], signatures: ["مُعد أمر الشراء", "المورد — إقرار الاستلام"], notice: "تُفسر شروط هذا الأمر وفق العقد والمرفقات والسياسات المعتمدة بعد اعتماد إصداره.",
  },
  {
    id: "price-quotation", code: "PRC-QT-03", title: "عرض سعر", category: "procurement", description: "عرض تجاري مفصل يشمل البنود والأسعار والضريبة والشروط",
    sections: [
      { title: "بيانات العميل والعرض", fields: [text("client", "اسم العميل / المنشأة"), text("client_cr", "السجل التجاري / الرقم الضريبي"), text("contact", "اسم مسؤول التواصل"), text("phone", "رقم الهاتف / البريد الإلكتروني"), text("subject", "موضوع العرض"), text("inquiry_ref", "مرجع طلب التسعير"), number("validity", "صلاحية العرض (يوم)"), text("project", "المشروع / موقع التنفيذ")] },
      { title: "بنود العرض والأسعار", fields: [table(["البند / الوصف", "الوحدة", "الكمية", "سعر الوحدة", "الإجمالي"]), number("subtotal", "الإجمالي قبل الضريبة (ر.س)"), number("discount", "الخصم (ر.س)"), number("vat_rate", "نسبة الضريبة (%)"), number("vat_amount", "مبلغ الضريبة (ر.س)"), number("total", "الإجمالي شامل الضريبة (ر.س)"), text("amount_words", "المبلغ كتابةً")] },
      { title: "النطاق وشروط التنفيذ", fields: [text("delivery_period", "مدة التوريد / التنفيذ"), text("payment_terms", "شروط الدفع"), text("warranty", "الضمان"), text("exclusions", "الاستثناءات / ما لا يشمله العرض"), area("scope", "نطاق العمل والمواصفات", 2)] },
      { title: "الشروط والملاحظات", fields: [area("terms", "الشروط التجارية والملاحظات", 2)] },
      attachments(["مواصفات فنية", "جدول كميات", "مخططات", "ملف تعريفي", "أخرى"]),
      approval("technical", "المراجعة الفنية", ["مطابق", "مطابق مع ملاحظات", "يتطلب تعديلًا", "غير مطابق"]), approval("commercial", "المراجعة التجارية", undefined, true), approval("authorized", "اعتماد إصدار العرض"),
    ], signatures: ["مُعد العرض", "العميل — قبول العرض"], notice: "يُعتمد نطاق العمل والشروط النهائية وفق العرض المقبول والعقد أو أمر الشراء المتفق عليه.",
  },
  {
    id: "leave-request", code: "HR-LV-01", title: "طلب إجازة", category: "hr", description: "تفاصيل الإجازة والبديل ورصيد الاستحقاق والموافقة",
    sections: [requester,
      { title: "نوع الإجازة ومدتها", fields: [choice("leave_type", "نوع الإجازة", ["سنوية", "اضطرارية", "مرضية", "بدون راتب", "زواج", "وفاة", "أمومة", "أخرى"]), date("from", "من تاريخ"), date("to", "إلى تاريخ"), number("days", "عدد الأيام المطلوبة"), date("return_date", "تاريخ مباشرة العمل المتوقع"), text("leave_other", "تفاصيل نوع الإجازة / أخرى", true)] },
      { title: "تسليم المهام والتواصل", fields: [text("substitute", "اسم الموظف البديل"), text("substitute_id", "الرقم الوظيفي للبديل"), text("phone", "رقم التواصل أثناء الإجازة"), text("address", "العنوان أثناء الإجازة"), area("handover", "المهام المسلّمة وترتيبات تغطية العمل")] },
      { title: "سبب الطلب والملاحظات", fields: [area("reason", "سبب الإجازة والملاحظات", 3)] },
      attachments(["تقرير طبي", "مستند مؤيد", "تسليم مهام", "أخرى"]),
      approval("manager", "المدير المباشر — تغطية العمل"),
      { ...approval("hr", "الموارد البشرية — الرصيد والاستحقاق", ["مستحق", "مستحق جزئيًا", "يتطلب استكمالًا", "غير مستحق"]), fields: [number("leave_balance", "الرصيد المتاح (يوم)"), number("approved_days", "الأيام الموصى بها"), ...approval("hr", "").fields] },
      approval("authorized", "صاحب الصلاحية — اعتماد الإجازة"),
    ], signatures: ["مقدم الطلب", "الموظف البديل"], notice: "يُحدد الاستحقاق والمدة المعتمدة وفق الأنظمة والسياسات؛ تقديم الطلب لا يُعد موافقة على الإجازة.",
  },
  {
    id: "business-trip", code: "HR-BT-02", title: "طلب انتداب / مهمة عمل", category: "hr", description: "تفاصيل المهمة والسفر والتكلفة المتوقعة والمراجعة والاعتماد",
    sections: [requester,
      { title: "بيانات المهمة ومدتها", fields: [choice("trip_type", "نوع الانتداب", ["داخلي", "خارجي"]), text("destination", "جهة / مدينة الانتداب"), text("host", "الجهة المستضيفة / مسؤول التواصل"), date("from", "تاريخ بداية المهمة"), date("to", "تاريخ نهاية المهمة"), number("days", "عدد أيام المهمة"), date("return_date", "تاريخ العودة المتوقع")] },
      { title: "ترتيبات السفر والتكاليف", fields: [choice("transport", "وسيلة النقل", ["طيران", "سيارة الشركة", "سيارة خاصة", "قطار", "أخرى"]), text("accommodation", "ترتيبات الإقامة"), text("equipment", "المعدة / المركبة المخصصة"), number("travel_cost", "تكلفة السفر التقديرية (ر.س)"), number("housing_cost", "تكلفة الإقامة التقديرية (ر.س)"), number("allowance", "البدلات المطلوبة (ر.س)"), number("total", "إجمالي التكلفة التقديرية (ر.س)")] },
      { title: "الغرض والمخرجات المتوقعة", fields: [area("mission", "وصف المهمة وأهدافها"), text("deliverables", "التقرير / المخرجات المطلوبة", true)] },
      attachments(["خطاب تكليف", "دعوة / برنامج", "تقدير تكاليف", "حجز مبدئي", "أخرى"]),
      approval("hr", "الموارد البشرية — مراجعة الانتداب"), approval("finance", "الإدارة المالية — التكلفة والبدلات", undefined, true), approval("authorized", "صاحب الصلاحية — اعتماد المهمة"),
    ], signatures: ["مقدم الطلب", "المدير المباشر"], notice: "تُصرف البدلات وتُسوّى المصروفات وفق السياسة المعتمدة والمستندات المؤيدة بعد اعتماد المهمة.",
  },
  {
    id: "internal-memo", code: "ADM-MM-01", title: "مذكرة داخلية", category: "admin", description: "مذكرة تفصيلية بين الإدارات مع التوصيات والتوجيهات والمتابعة",
    sections: [
      { title: "بيانات المذكرة والتوزيع", fields: [text("from", "من / الإدارة المرسلة"), text("to", "إلى / الإدارة المستلمة"), text("author", "اسم مُعد المذكرة"), text("reference", "المرجع / المراسلة السابقة"), choice("confidentiality", "درجة السرية", ["داخلي", "سري", "سري للغاية"]), text("copies", "نسخة إلى", true), text("subject", "الموضوع", true)] },
      { title: "الخلفية وبيان الموضوع", fields: [area("body", "نص المذكرة والوقائع", 6)] },
      { title: "التوصيات والإجراء المطلوب", fields: [area("recommendations", "التوصيات والمقترحات", 3), text("action", "الإجراء المطلوب", true)] },
      { title: "المسؤولية والموعد المستهدف", fields: [text("action_owner", "الإدارة / المسؤول عن التنفيذ"), date("target_date", "تاريخ الإنجاز المستهدف")] },
      attachments(["مراسلات سابقة", "تقرير", "كشف / بيان", "مستند مؤيد", "أخرى"]),
      approval("manager", "مدير الإدارة المرسلة — مراجعة المذكرة"), approval("recipient", "الإدارة المستلمة — الرد والتوجيه", ["تم الاطلاع", "للتنفيذ", "للدراسة", "إعادة للاستكمال"]), approval("authorized", "صاحب الصلاحية — التوجيه النهائي"),
    ], signatures: ["مُعد المذكرة", "مسؤول الاستلام"], notice: "تُحفظ المذكرة ومرفقاتها ويُتابع تنفيذ التوجيهات وفق إجراءات الشركة المعتمدة.",
  },
  {
    id: "asset-disposal", code: "AST-DP-01", title: "طلب دراسة استبعاد أصل ثابت", category: "assets",
    description: "بدء دراسة استبعاد الأصل دون كشف بياناته المحاسبية أو المشتري للإدارة الفنية",
    sections: [requester,
      { title: "تعريف الأصل وموقعه", fields: [text("asset_number", "رقم الأصل / الملصق"), text("asset_name", "اسم الأصل"), text("asset_category", "فئة الأصل"), text("serial_number", "الرقم التسلسلي / لوحة المركبة"), text("location", "الموقع / المشروع"), text("custodian", "مسؤول العهدة"), date("purchase_date", "تاريخ الاقتناء"), date("in_service_date", "تاريخ بدء الاستخدام")] },
      { title: "المعلومات التشغيلية الحالية", fields: [text("last_service", "آخر فحص / صيانة"), text("run_hours", "ساعات التشغيل / عداد المركبة"), text("damage_reference", "مرجع البلاغ أو الصيانة"), text("current_status", "الحالة التشغيلية الحالية"), area("request_observations", "الملاحظات الظاهرة عند تقديم الطلب", 2)] },
      { title: "أسباب طلب الفحص", fields: [choice("reason", "سبب تقديم الطلب", ["عطل متكرر", "تقادم أو انتهاء العمر المتوقع", "تلف ظاهر", "فقد / سرقة", "عدم الحاجة التشغيلية", "أخرى"]), area("observed_problem", "وصف الحالة التي تستدعي الفحص"), area("reason_details", "مبررات طلب دراسة الاستبعاد")] },
      attachments(["بطاقة الأصل", "صور الحالة الحالية", "سجل الصيانة السابق", "بلاغ عطل / تلف", "أخرى"]),
      approval("assets", "إدارة الأصول — استلام طلب الفحص"),
    ], signatures: ["طالب الاستبعاد", "مسؤول عهدة الأصل"],
    notice: "هذا طلب بدء دراسة فقط. التقرير الفني والتوصية والتقييم المالي واعتماد التصرف تتم في مستندات منفصلة قبل أي بيع أو شطب.",
  },
  {
    id: "asset-sale", code: "AST-SL-02", title: "طلب اعتماد بيع أصل ثابت", category: "assets",
    description: "طلب بيع أصل مع تقييم السعر والعروض والمراجعة المالية واعتماد البيع",
    sections: [requester,
      { title: "بيانات الأصل المعروض للبيع", fields: [text("asset_number", "رقم الأصل"), text("asset_name", "وصف الأصل / المركبة"), text("serial_number", "الرقم التسلسلي / لوحة المركبة"), text("location", "مكان الأصل"), text("custodian", "مسؤول العهدة"), date("purchase_date", "تاريخ الاقتناء")] },
      { title: "البيانات المالية والتقييم", fields: [number("original_cost", "تكلفة الأصل (ر.س)"), number("accumulated_depreciation", "مجمع الإهلاك (ر.س)"), number("impairment", "خسائر الهبوط (ر.س)"), number("book_value", "صافي القيمة الدفترية (ر.س)"), number("appraised_value", "القيمة المقدرة للبيع (ر.س)"), number("offer_value", "قيمة العرض المقترح (ر.س)"), date("valuation_date", "تاريخ التقييم"), text("valuation_reference", "مرجع التقييم")] },
      { title: "البيع والمشتري المحتمل", fields: [choice("sale_method", "طريقة البيع", ["منافسة / مزاد", "عروض أسعار", "بيع مباشر وفق السياسة"]), text("buyer", "اسم المشتري المقترح"), text("buyer_id", "هوية المشتري / سجله التجاري"), text("offers_reference", "مرجع عروض الأسعار"), choice("payment_method", "آلية التحصيل", ["تحويل بنكي", "شيك مصدق", "أخرى"]), area("sale_justification", "مبررات البيع وآلية المفاضلة بين العروض")] },
      attachments(["موافقة مبدئية على الاستبعاد", "تقييم الأصل", "عروض أسعار / محضر مزاد", "صور الأصل", "بيان القيمة الدفترية", "أخرى"]),
      approval("finance", "الإدارة المالية — مراجعة السعر والالتزام", undefined, true), approval("authorized", "صاحب الصلاحية — اعتماد البيع"),
    ], signatures: ["مُعد طلب البيع — الإدارة المالية", "صاحب الصلاحية"],
    notice: "لا يُعد الطلب عقد بيع؛ يلزم اعتماد العرض وتوثيق التحصيل والتسليم ثم إثبات الربح أو الخسارة والقيد المحاسبي وفق السياسة المعتمدة.",
  },
  {
    id: "asset-transfer", code: "AST-TR-03", title: "محضر نقل وتسليم أصل", category: "assets",
    description: "نقل عهدة أصل بين الموظفين أو المواقع وتوثيق حالة التسليم والاستلام",
    sections: [requester,
      { title: "تعريف الأصل", fields: [text("asset_number", "رقم الأصل"), text("asset_name", "وصف الأصل"), text("serial_number", "الرقم التسلسلي / اللوحة"), text("current_location", "الموقع الحالي"), text("new_location", "الموقع الجديد"), date("transfer_date", "تاريخ النقل")] },
      { title: "التسليم والاستلام", fields: [text("from_department", "الإدارة المسلمة"), text("from_custodian", "اسم مسؤول العهدة المسلِّم"), text("to_department", "الإدارة المستلمة"), text("to_custodian", "اسم مسؤول العهدة المستلم"), text("current_condition", "حالة الأصل عند التسليم"), text("accessories", "الملحقات والمفاتيح والمستندات")] },
      { title: "الغرض والملاحظات", fields: [area("reason", "سبب النقل"), area("condition_notes", "الملاحظات والأعطال والنواقص")] },
      attachments(["بطاقة الأصل", "صور حالة الأصل", "محضر فحص", "مستند اعتماد النقل", "أخرى"]),
      approval("source", "الإدارة المسلمة — إقرار"), approval("target", "الإدارة المستلمة — إقرار"), approval("authorized", "إدارة الأصول — اعتماد تحديث السجل"),
    ], signatures: ["مسؤول العهدة المسلِّم", "مسؤول العهدة المستلم"],
    notice: "يُحدّث سجل الأصول والعهد بعد استكمال التوقيعات والاستلام الفعلي؛ ولا يمثل النقل الداخلي بيعًا أو استبعادًا محاسبيًا.",
  },
  {
    id: "asset-inventory", code: "AST-IV-04", title: "محضر جرد وفحص أصول", category: "assets",
    description: "حصر الأصول والتحقق من وجودها وحالتها وتوثيق الفروقات وإجراءات المعالجة",
    sections: [requester,
      { title: "معلومات الجرد", fields: [date("inventory_date", "تاريخ الجرد"), text("site", "الموقع / المشروع"), text("committee_reference", "مرجع قرار لجنة الجرد"), text("responsible_person", "أمين العهدة / مسؤول الموقع"), choice("inventory_type", "نوع الجرد", ["دوري", "مفاجئ", "عند تسليم عهدة", "استثنائي"])] },
      { title: "الأصول محل الجرد", fields: [{ name: "asset_items", label: "نتائج جرد الأصول", type: "table", columns: ["رقم الأصل", "الوصف", "الموقع", "الحالة", "الفرق / الملاحظة"], rows: 5, full: true }] },
      { title: "الفروقات والنتائج", fields: [number("recorded_count", "عدد الأصول حسب السجل"), number("actual_count", "عدد الأصول التي تم حصرها"), number("missing_count", "أصول غير موجودة"), number("extra_count", "أصول غير مسجلة"), area("findings", "الفروقات والملاحظات"), area("recommendations", "إجراءات المعالجة المقترحة")] },
      attachments(["كشف سجل الأصول", "صور الجرد", "محاضر سابقة", "تقارير صيانة", "أخرى"]),
      approval("committee", "لجنة الجرد — تأكيد النتائج"), approval("finance", "الإدارة المالية — مطابقة السجلات"), approval("authorized", "صاحب الصلاحية — اعتماد الإجراءات"),
    ], signatures: ["رئيس لجنة الجرد", "مسؤول عهدة الموقع"],
    notice: "تحتاج فروقات الجرد إلى مراجعة مستقلة وإجراءات معتمدة قبل تعديل سجل الأصول أو إثبات أي شطب محاسبي.",
  },

  {
    id: "asset-acquisition", code: "AST-AC-05", title: "محضر استلام ورسملة أصل", category: "assets",
    description: "تسجيل اقتناء الأصل واستلامه وتجهيزه للاستخدام وتحديد مكونات التكلفة قبل الرسملة",
    sections: [requester,
      { title: "تعريف الأصل والمورّد", fields: [text("asset_number", "رقم الأصل المقترح"), text("asset_name", "وصف الأصل"), text("asset_type", "تصنيف الأصل"), text("serial_number", "الرقم التسلسلي / اللوحة"), text("supplier", "المورد"), text("purchase_order", "رقم أمر الشراء"), text("invoice_number", "رقم الفاتورة"), text("location", "الموقع / مركز التكلفة")] },
      { title: "التكلفة والتواريخ المحاسبية", fields: [number("purchase_price", "سعر الشراء (ر.س)"), number("transport_cost", "تكلفة النقل (ر.س)"), number("installation_cost", "التركيب والتجهيز (ر.س)"), number("other_direct_cost", "تكاليف مباشرة أخرى (ر.س)"), number("capitalized_cost", "التكلفة المقترحة للرسملة (ر.س)"), date("receipt_date", "تاريخ الاستلام"), date("ready_date", "تاريخ الجاهزية للاستخدام"), number("useful_life", "العمر النافع المقدر (سنة)")] },
      { title: "الفحص والرسملة", fields: [choice("receipt_status", "نتيجة الفحص والاستلام", ["مقبول", "مقبول بملاحظات", "مرفوض"]), text("custodian", "مسؤول عهدة الأصل"), text("depreciation_method", "طريقة الإهلاك المقترحة"), number("residual_value", "القيمة المتبقية المقدرة (ر.س)"), area("inspection_notes", "نتيجة الفحص ومبررات التكاليف الرأسمالية")] },
      attachments(["فاتورة الشراء", "أمر شراء", "محضر استلام", "شهادة ضمان", "مستند نقل / تركيب", "أخرى"]),
      approval("technical", "الإدارة الفنية — قبول الأصل"), approval("finance", "الإدارة المالية — مراجعة الرسملة", undefined, true), approval("authorized", "صاحب الصلاحية — اعتماد الإضافة"),
    ], signatures: ["مسؤول الاستلام", "مسؤول عهدة الأصل"], notice: "إثبات الأصل وتاريخ بدء الإهلاك يخضعان للتحقق من الجاهزية للاستخدام والسياسة المحاسبية المعتمدة.",
  },
  {
    id: "asset-maintenance", code: "AST-MT-06", title: "طلب صيانة أصل أو معدة", category: "assets",
    description: "طلب صيانة وقائية أو علاجية للأصول والمعدات مع تقدير التكلفة ومتابعة الإغلاق",
    sections: [requester,
      { title: "بيانات الأصل وبلاغ الصيانة", fields: [text("asset_number", "رقم الأصل"), text("asset_name", "وصف الأصل / المعدة"), text("serial_number", "الرقم التسلسلي / اللوحة"), text("location", "الموقع"), text("custodian", "مسؤول العهدة"), date("fault_date", "تاريخ ظهور العطل"), choice("maintenance_type", "نوع الصيانة", ["وقائية", "تصحيحية", "طارئة", "عمرة رئيسية"])] },
      { title: "التشخيص وأثر التوقف", fields: [area("fault_description", "وصف العطل والأعراض"), text("hours_meter", "قراءة عداد التشغيل"), choice("operational_impact", "أثر العطل على التشغيل", ["لا يوجد توقف", "توقف جزئي", "توقف كامل"]), text("maintenance_vendor", "الورشة / الجهة المقترحة")] },
      { title: "التكاليف والتوصية", fields: [number("parts_estimate", "قطع الغيار المقدرة (ر.س)"), number("labor_estimate", "العمالة المقدرة (ر.س)"), number("total_estimate", "إجمالي التكلفة المقدرة (ر.س)"), date("target_date", "موعد الإنجاز المتوقع"), choice("expense_type", "التصنيف المقترح", ["مصروف صيانة", "تحسين رأسمالي يحتاج مراجعة"]), area("work_scope", "نطاق العمل الفني والمبررات")] },
      attachments(["صور العطل", "تقرير فني", "عرض سعر", "سجل الصيانة", "أخرى"]),
      approval("technical", "الصيانة / الورشة — التشخيص"), approval("finance", "الإدارة المالية — مراجعة التكلفة", undefined, true), approval("authorized", "صاحب الصلاحية — اعتماد الإصلاح"),
    ], signatures: ["مقدم البلاغ", "مشرف الصيانة"], notice: "الطلب لا يثبت إتمام الصيانة؛ يُوثّق التنفيذ والاستلام لاحقًا، وتُقيّم الرسملة مقابل المصروف وفق طبيعة الأعمال.",
  },
  {
    id: "asset-damage-loss", code: "AST-DL-07", title: "بلاغ تلف أو فقد أصل", category: "assets",
    description: "توثيق واقعة تلف أو فقد أصل وحصر الأضرار والإجراءات اللازمة دون شطب تلقائي",
    sections: [requester,
      { title: "بيانات الأصل والواقعة", fields: [text("asset_number", "رقم الأصل"), text("asset_name", "وصف الأصل"), text("serial_number", "الرقم التسلسلي / اللوحة"), text("location", "موقع الواقعة"), text("custodian", "مسؤول العهدة"), date("incident_date", "تاريخ الواقعة"), choice("incident_type", "نوع الواقعة", ["تلف جزئي", "تلف كلي", "فقد", "سرقة", "حادث تشغيلي"])] },
      { title: "الآثار والإجراءات الفورية", fields: [area("incident_details", "وصف الواقعة والظروف"), area("immediate_actions", "إجراءات السلامة والحفظ والتبليغ"), text("police_report", "رقم البلاغ الرسمي إن وجد"), text("insurance_reference", "مرجع المطالبة التأمينية إن وجدت")] },
      { title: "الضرر والتقييم المبدئي", fields: [number("estimated_damage", "قيمة الضرر المبدئية (ر.س)"), number("book_value", "صافي القيمة الدفترية (ر.س)"), choice("asset_condition", "حالة الأصل", ["قابل للإصلاح", "غير قابل للإصلاح", "مجهولة"]), area("investigation", "نتائج الفحص والتحقيق والتوصية")] },
      attachments(["صور الواقعة", "بلاغ الجهات المختصة", "محضر تحقيق", "تقرير فني", "وثيقة تأمين", "أخرى"]),
      approval("technical", "الإدارة الفنية / السلامة — التحقق"), approval("finance", "الإدارة المالية — تقدير الأثر", undefined, true), approval("authorized", "صاحب الصلاحية — توجيه المعالجة"),
    ], signatures: ["محرر البلاغ", "مسؤول عهدة الأصل"], notice: "لا يُعد البلاغ إثبات مسؤولية أو موافقة على شطب الأصل؛ تُستكمل التحقيقات والتقييم والاعتمادات قبل أي تعديل للسجلات.",
  },

  {
    id: "expense-settlement", code: "FIN-ST-03", title: "تسوية عهدة ومصروفات", category: "finance",
    description: "نموذج تسوية عهدة ومصروفات مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [number("detail_1", "المبلغ المصروف"), number("detail_2", "المبلغ المعتمد"), text("detail_3", "رقم العهدة"), date("detail_4", "تاريخ التسوية")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "بنود المصروفات والفواتير", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "سبب المصروفات", 2), number("detail_21", "المبلغ المسترد أو المستحق")] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "المحاسبة — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "الخزينة — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "petty-cash", code: "FIN-PC-04", title: "طلب عهدة نقدية", category: "finance",
    description: "نموذج طلب عهدة نقدية مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [number("detail_1", "مبلغ العهدة"), text("detail_2", "اسم أمين العهدة"), text("detail_3", "مدة العهدة"), date("detail_4", "تاريخ التسوية المتوقع")] },
      { title: "التفاصيل التشغيلية", fields: [area("detail_10", "أوجه الاستخدام", 2), number("detail_11", "الحد الأقصى للصرف")] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "مبررات العهدة", 2), text("detail_21", "وسيلة الصرف")] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "المحاسبة — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "الخزينة — الاعتماد النهائي"),
    ], signatures: ["طالب العهدة"],
    notice: standardNotice,
  },
  {
    id: "bank-transfer", code: "FIN-BT-05", title: "طلب تحويل بنكي", category: "finance",
    description: "نموذج طلب تحويل بنكي مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "اسم المستفيد"), text("detail_2", "رقم الآيبان"), text("detail_3", "اسم البنك"), number("detail_4", "مبلغ التحويل")] },
      { title: "التفاصيل التشغيلية", fields: [text("detail_10", "مرجع الفاتورة"), date("detail_11", "تاريخ الاستحقاق")] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "سبب التحويل", 2), text("detail_21", "مركز التكلفة")] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "المحاسبة — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "الخزينة — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "vendor-reconciliation", code: "FIN-VR-06", title: "محضر مطابقة حساب مورد", category: "finance",
    description: "نموذج محضر مطابقة حساب مورد مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "اسم المورد"), text("detail_2", "رقم المورد"), text("detail_3", "فترة المطابقة"), number("detail_4", "رصيد دفاتر الشركة")] },
      { title: "التفاصيل التشغيلية", fields: [number("detail_10", "رصيد كشف المورد"), number("detail_11", "الفرق")] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "تفاصيل الفروق", 2), area("detail_21", "الإجراء التصحيحي", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "المحاسبة — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "المشتريات — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "rfq", code: "PRC-RF-04", title: "طلب عروض أسعار", category: "procurement",
    description: "نموذج طلب عروض أسعار مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "وصف الاحتياج"), date("detail_2", "موعد تقديم العروض"), text("detail_3", "رقم طلب الشراء"), text("detail_4", "موقع التسليم")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "الأصناف والكميات", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "الشروط والمواصفات", 2), area("detail_21", "قائمة الموردين المدعوين", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "المشتريات — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "الإدارة الطالبة — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "bid-comparison", code: "PRC-BC-05", title: "محضر مقارنة عروض الموردين", category: "procurement",
    description: "نموذج محضر مقارنة عروض الموردين مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "رقم طلب الشراء"), number("detail_2", "عدد العروض"), date("detail_3", "تاريخ التقييم"), text("detail_4", "المورد الموصى به")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "جدول المقارنة الفنية والمالية", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "مبررات الترسية", 2), area("detail_21", "الاستثناءات", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "اللجنة الفنية — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "المشتريات — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "goods-receipt", code: "PRC-GR-06", title: "محضر استلام مشتريات", category: "procurement",
    description: "نموذج محضر استلام مشتريات مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "رقم أمر الشراء"), text("detail_2", "المورد"), date("detail_3", "تاريخ الاستلام"), text("detail_4", "موقع الاستلام")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "الأصناف المستلمة", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "نتيجة الفحص", 2), area("detail_21", "العجز أو التلف", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "المستودع — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "المشتريات — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "employee-onboarding", code: "HR-ON-03", title: "نموذج مباشرة عمل", category: "hr",
    description: "نموذج نموذج مباشرة عمل مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "اسم الموظف"), text("detail_2", "الرقم الوظيفي"), text("detail_3", "المسمى الوظيفي"), date("detail_4", "تاريخ المباشرة")] },
      { title: "التفاصيل التشغيلية", fields: [text("detail_10", "موقع العمل"), text("detail_11", "المدير المباشر")] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "التجهيزات والعهد المسلمة", 2), area("detail_21", "ملاحظات التهيئة", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "الموارد البشرية — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "مدير الإدارة — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "overtime-request", code: "HR-OT-04", title: "طلب عمل إضافي", category: "hr",
    description: "نموذج طلب عمل إضافي مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "اسم الموظف"), date("detail_2", "تاريخ العمل"), number("detail_3", "عدد الساعات"), text("detail_4", "موقع العمل")] },
      { title: "التفاصيل التشغيلية", fields: [area("detail_10", "سبب الحاجة للعمل الإضافي", 2), area("detail_11", "المهمة المكلف بها", 2)] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "مراجعة الاستحقاق", 2), text("detail_21", "مرجع التكليف")] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "المدير المباشر — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "الموارد البشرية — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "clearance", code: "HR-CL-05", title: "نموذج إخلاء طرف", category: "hr",
    description: "نموذج نموذج إخلاء طرف مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "اسم الموظف"), text("detail_2", "الرقم الوظيفي"), date("detail_3", "آخر يوم عمل"), text("detail_4", "الإدارة")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "العهد والأجهزة المسلمة", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "الالتزامات والملاحظات", 2), area("detail_21", "سبب الإخلاء", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "الموارد البشرية — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "الإدارة المالية — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "salary-certificate", code: "HR-SC-06", title: "طلب تعريف بالراتب", category: "hr",
    description: "نموذج طلب تعريف بالراتب مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "اسم الموظف"), text("detail_2", "الرقم الوظيفي"), text("detail_3", "جهة توجيه الخطاب"), date("detail_4", "تاريخ الطلب")] },
      { title: "التفاصيل التشغيلية", fields: [area("detail_10", "الغرض من التعريف", 2), text("detail_11", "لغة الخطاب")] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "ملاحظات طلب التعريف", 2), text("detail_21", "وسيلة الاستلام")] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "الموارد البشرية — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "صاحب الصلاحية — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "meeting-minutes", code: "ADM-MN-02", title: "محضر اجتماع", category: "admin",
    description: "نموذج محضر اجتماع مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "عنوان الاجتماع"), date("detail_2", "التاريخ"), text("detail_3", "المكان"), text("detail_4", "رئيس الاجتماع")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "الحاضرون والقرارات", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "ملخص النقاش", 2), area("detail_21", "التكليفات والمتابعة", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "محرر المحضر — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "مدير الإدارة — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "delegation", code: "ADM-DG-03", title: "طلب تفويض صلاحية", category: "admin",
    description: "نموذج طلب تفويض صلاحية مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "اسم المفوض"), text("detail_2", "اسم المفوض إليه"), date("detail_3", "تاريخ البداية"), date("detail_4", "تاريخ النهاية")] },
      { title: "التفاصيل التشغيلية", fields: [area("detail_10", "نطاق الصلاحيات", 2), area("detail_11", "القيود والحدود", 2)] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "سبب التفويض", 2), text("detail_21", "مرجع الصلاحية")] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "الشؤون القانونية — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "صاحب الصلاحية — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "service-request", code: "ADM-SR-04", title: "طلب خدمات إدارية", category: "admin",
    description: "نموذج طلب خدمات إدارية مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "نوع الخدمة"), text("detail_2", "موقع الخدمة"), date("detail_3", "الموعد المطلوب"), text("detail_4", "المستفيد")] },
      { title: "التفاصيل التشغيلية", fields: [area("detail_10", "وصف الخدمة المطلوبة", 2), area("detail_11", "الموارد اللازمة", 2)] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "مبررات الطلب", 2), area("detail_21", "ملاحظات التنفيذ", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "الشؤون الإدارية — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "المدير المباشر — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "material-issue", code: "WH-IS-01", title: "إذن صرف مواد من المستودع", category: "warehouse",
    description: "نموذج إذن صرف مواد من المستودع مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "رقم المستودع"), text("detail_2", "المشروع"), date("detail_3", "تاريخ الصرف"), text("detail_4", "المستلم")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "الأصناف والكميات المصروفة", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "الغرض من الصرف", 2), area("detail_21", "ملاحظات الرصيد", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "أمين المستودع — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "مدير المشروع — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "material-receipt", code: "WH-RC-02", title: "إذن استلام مواد", category: "warehouse",
    description: "نموذج إذن استلام مواد مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "رقم المستودع"), text("detail_2", "المورد أو الجهة"), date("detail_3", "تاريخ الاستلام"), text("detail_4", "المرجع")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "الأصناف والكميات المستلمة", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "نتيجة الفحص", 2), area("detail_21", "الفروقات", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "أمين المستودع — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "فاحص المواد — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "stock-transfer", code: "WH-TR-03", title: "تحويل مواد بين المستودعات", category: "warehouse",
    description: "نموذج تحويل مواد بين المستودعات مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "المستودع المصدر"), text("detail_2", "المستودع المستلم"), date("detail_3", "تاريخ التحويل"), text("detail_4", "رقم المرجع")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "الأصناف المحولة", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "سبب التحويل", 2), area("detail_21", "حالة التسليم", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "أمين المستودع المصدر — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "أمين المستودع المستلم — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "vehicle-handover", code: "FLT-HO-01", title: "محضر تسليم واستلام مركبة", category: "fleet",
    description: "نموذج محضر تسليم واستلام مركبة مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "رقم المركبة"), text("detail_2", "رقم اللوحة"), text("detail_3", "اسم السائق"), date("detail_4", "تاريخ التسليم")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "العداد والوقود والملحقات", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "حالة المركبة", 2), area("detail_21", "الملاحظات والأضرار", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "مشرف الأسطول — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "المدير المباشر — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "vehicle-inspection", code: "FLT-IN-02", title: "قائمة فحص شاحنة", category: "fleet",
    description: "نموذج قائمة فحص شاحنة مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "رقم المركبة"), text("detail_2", "رقم اللوحة"), date("detail_3", "تاريخ الفحص"), number("detail_4", "قراءة العداد")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "بنود فحص السلامة", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "الأعطال المكتشفة", 2), area("detail_21", "قرار السماح بالتشغيل", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "مسؤول السلامة — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "مشرف الصيانة — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "fuel-request", code: "FLT-FU-03", title: "طلب صرف وقود", category: "fleet",
    description: "نموذج طلب صرف وقود مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "رقم المركبة"), text("detail_2", "اسم السائق"), date("detail_3", "التاريخ"), number("detail_4", "قراءة العداد")] },
      { title: "التفاصيل التشغيلية", fields: [number("detail_10", "كمية الوقود المطلوبة"), text("detail_11", "موقع التعبئة")] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "سبب طلب الوقود", 2), text("detail_21", "رقم بطاقة الوقود")] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "مسؤول الوقود — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "مشرف الأسطول — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "trip-order", code: "OPS-TO-01", title: "أمر تشغيل رحلة نقل", category: "operations",
    description: "نموذج أمر تشغيل رحلة نقل مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "العميل"), text("detail_2", "رقم المركبة"), text("detail_3", "السائق"), date("detail_4", "موعد التحميل")] },
      { title: "التفاصيل التشغيلية", fields: [text("detail_10", "موقع التحميل"), text("detail_11", "موقع التفريغ")] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "نوع الحمولة", 2), area("detail_21", "تعليمات التشغيل", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "مسؤول التشغيل — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "مدير العمليات — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "cargo-delivery", code: "OPS-CD-02", title: "محضر تسليم شحنة", category: "operations",
    description: "نموذج محضر تسليم شحنة مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "رقم الرحلة"), text("detail_2", "العميل"), date("detail_3", "تاريخ التسليم"), text("detail_4", "الموقع")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "الشحنات والكميات", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "حالة التسليم", 2), area("detail_21", "الفروقات والتلفيات", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "السائق — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "المستلم — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "trip-report", code: "OPS-TR-03", title: "تقرير تنفيذ رحلة", category: "operations",
    description: "نموذج تقرير تنفيذ رحلة مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "رقم الرحلة"), text("detail_2", "رقم المركبة"), date("detail_3", "تاريخ العودة"), text("detail_4", "اسم السائق")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "الرحلات والمسافات", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "المصروفات والتأخير", 2), area("detail_21", "الحوادث أو الأعطال", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "مشرف التشغيل — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "مدير العمليات — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "incident-report", code: "HSE-IR-01", title: "بلاغ حادث أو إصابة عمل", category: "hse",
    description: "نموذج بلاغ حادث أو إصابة عمل مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "موقع الحادث"), date("detail_2", "تاريخ الحادث"), text("detail_3", "نوع الحادث"), text("detail_4", "المبلغ")] },
      { title: "التفاصيل التشغيلية", fields: [area("detail_10", "الأشخاص والمعدات المتأثرة", 2), area("detail_11", "الإجراءات الفورية", 2)] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "السبب المحتمل", 2), area("detail_21", "الإجراءات التصحيحية", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "مسؤول السلامة — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "مدير الموقع — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "work-completion", code: "PRJ-WC-01", title: "محضر إنجاز أعمال مشروع", category: "projects",
    description: "نموذج محضر إنجاز أعمال مشروع مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "رقم المشروع"), text("detail_2", "المقاول"), text("detail_3", "فترة الأعمال"), date("detail_4", "تاريخ المعاينة")] },
      { title: "التفاصيل التشغيلية", fields: [{ name: "detail_10", label: "الأعمال المنجزة", type: "table", columns: ["الوصف", "الوحدة / المرجع", "الكمية / الحالة", "الملاحظات"], rows: 4, full: true }] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "العيوب والملاحظات", 2), number("detail_21", "نسبة الإنجاز")] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "مهندس الموقع — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "مدير المشروع — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "it-access", code: "IT-AC-01", title: "طلب صلاحية نظام", category: "it",
    description: "نموذج طلب صلاحية نظام مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "اسم الموظف"), text("detail_2", "اسم النظام"), text("detail_3", "نوع الصلاحية"), date("detail_4", "تاريخ الحاجة")] },
      { title: "التفاصيل التشغيلية", fields: [area("detail_10", "مبررات الصلاحية", 2), text("detail_11", "مدة الصلاحية")] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "ضوابط الوصول", 2), area("detail_21", "الأنظمة المتأثرة", 2)] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "مدير الإدارة — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "تقنية المعلومات — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },
  {
    id: "contract-review", code: "LEG-CR-01", title: "طلب مراجعة عقد", category: "legal",
    description: "نموذج طلب مراجعة عقد مع المستندات المؤيدة ومسار المراجعة والاعتماد",
    sections: [requester,
      { title: "البيانات الأساسية", fields: [text("detail_1", "الطرف المتعاقد"), text("detail_2", "نوع العقد"), number("detail_3", "قيمة العقد"), date("detail_4", "تاريخ التوقيع المقترح")] },
      { title: "التفاصيل التشغيلية", fields: [area("detail_10", "نطاق العقد", 2), area("detail_11", "الشروط محل المراجعة", 2)] },
      { title: "المبررات والملاحظات", fields: [area("detail_20", "المخاطر والملاحظات", 2), date("detail_21", "تاريخ الرد المطلوب")] },
      attachments(["مستند مرجعي", "تقرير مؤيد", "مراسلات / صور", "أخرى"]),
      approval("review", "الشؤون القانونية — المراجعة"),
      approval("finance", "الإدارة المالية — التحقق عند اللزوم"),
      approval("authorized", "الإدارة الطالبة — الاعتماد النهائي"),
    ], signatures: ["مقدم الطلب", "مسؤول الاستلام"],
    notice: standardNotice,
  },

  {
    id: "asset-technical-report", code: "AST-TE-08", title: "تقرير فحص فني لأصل ثابت", category: "assets",
    description: "تقرير فني مستقل دون تكلفة شراء أو إهلاك أو عروض بيع أو بيانات مشتري",
    sections: [requester,
      { title: "تعريف الأصل والفحص", fields: [text("asset_number", "رقم الأصل"), text("asset_name", "وصف الأصل"), text("serial_number", "الرقم التسلسلي / لوحة المركبة"), date("inspection_date", "تاريخ الفحص"), text("location", "الموقع"), text("inspector", "اسم الفاحص")] },
      { title: "الحالة الفنية", fields: [choice("condition", "الحالة الفنية", ["صالح للتشغيل", "يحتاج إصلاح", "خارج الخدمة", "غير آمن للتشغيل"]), text("hours", "ساعات التشغيل / العداد"), area("defects", "تفاصيل الأعطال والملاحظات الفنية"), area("repair_feasibility", "إمكانية الإصلاح والعمر المتوقع")] },
      { title: "النتيجة الفنية", fields: [choice("technical_opinion", "النتيجة", ["إصلاح", "استمرار استخدام", "استبعاد فني", "يحتاج فحصًا إضافيًا"]), area("technical_reason", "الأسباب والمبررات الفنية"), text("request_reference", "مرجع طلب دراسة الاستبعاد")] },
      attachments(["صور الأصل", "تقرير فحص", "كشف الصيانة", "قراءات التشغيل", "أخرى"]),
      approval("technical", "مسؤول الفحص الفني — اعتماد التقرير"),
    ], signatures: ["الفاحص", "مشرف الصيانة"], notice: "تقرير حالة فنية فقط؛ لا تُدرج فيه القيمة الدفترية أو سعر البيع أو بيانات المشتري.",
  },
  {
    id: "asset-disposal-recommendation", code: "AST-RC-09", title: "توصية التصرف في أصل ثابت", category: "assets",
    description: "توصية مبنية على تقرير فني معتمد، دون بيانات السعر النهائي أو المشتري",
    sections: [requester,
      { title: "المراجع", fields: [text("asset_number", "رقم الأصل"), text("technical_report_ref", "مرجع التقرير الفني"), date("technical_report_date", "تاريخ التقرير الفني"), text("committee", "الإدارة / اللجنة الموصية")] },
      { title: "بدائل التصرف", fields: [choice("recommended_action", "التوصية", ["إصلاح", "استمرار تشغيل", "بيع بعد الاعتماد", "تخريد بعد الاعتماد", "إتلاف بعد الاعتماد"]), area("alternatives", "البدائل التي تمت دراستها"), area("technical_summary", "ملخص التقييم الفني")] },
      { title: "مبررات القرار", fields: [area("recommendation", "التوصية المسببة"), text("followup_reference", "مرجع الإحالة للإدارة المالية"), date("recommendation_date", "تاريخ التوصية")] },
      attachments(["التقرير الفني المعتمد", "صور", "محضر اللجنة", "أخرى"]),
      approval("assets", "إدارة الأصول — اعتماد التوصية"),
    ], signatures: ["مُعد التوصية", "رئيس لجنة الأصول"], notice: "التوصية لا تجيز البيع أو الشطب؛ يُعد التقييم المالي والقرار الإداري في الخطوات اللاحقة.",
  },
  {
    id: "asset-financial-assessment", code: "AST-FA-10", title: "تقييم مالي ومحاسبي لأصل", category: "assets",
    description: "البيانات المالية الحساسة محصورة في مستند منفصل عن التقرير الفني",
    sections: [requester,
      { title: "هوية الأصل والمراجع", fields: [text("asset_number", "رقم الأصل"), text("asset_name", "وصف الأصل"), text("recommendation_ref", "مرجع توصية التصرف"), date("assessment_date", "تاريخ التقييم")] },
      { title: "القيمة الدفترية", fields: [number("original_cost", "التكلفة التاريخية (ر.س)"), number("accumulated_depreciation", "مجمع الإهلاك (ر.س)"), number("impairment", "خسائر الهبوط (ر.س)"), number("book_value", "صافي القيمة الدفترية (ر.س)"), number("estimated_market_value", "تقدير القيمة البيعية (ر.س)"), text("valuation_reference", "مرجع التقييم")] },
      { title: "الأثر المالي", fields: [area("accounting_effect", "الأثر المحاسبي المتوقع"), area("financial_recommendation", "الملاحظات المالية وتوصية الإدارة المالية"), text("register_reference", "مرجع سجل الأصول")] },
      attachments(["سجل الأصل", "جدول الإهلاك", "تقييم مستقل", "مرجع التوصية", "أخرى"]),
      approval("finance", "الإدارة المالية — اعتماد التقييم"),
    ], signatures: ["محاسب الأصول", "المدير المالي"], notice: "مستند مالي داخلي؛ لا يُرسل إلى الفريق الفني أو المشتري، ولا يُستخدم بدلًا من الاعتماد الإداري للبيع.",
  },
  {
    id: "asset-sale-record", code: "AST-MN-11", title: "محضر بيع وتسليم أصل ثابت", category: "assets",
    description: "بيانات المشتري والقيمة الفعلية والتسليم لا تُحرر إلا بعد اعتماد البيع",
    sections: [requester,
      { title: "مرجع الاعتماد والأصل", fields: [text("asset_number", "رقم الأصل"), text("asset_name", "وصف الأصل"), text("sale_approval_ref", "رقم موافقة البيع"), date("sale_date", "تاريخ البيع"), text("serial_number", "الرقم التسلسلي / لوحة المركبة")] },
      { title: "المشتري والبيع الفعلي", fields: [text("buyer", "اسم المشتري"), text("buyer_cr", "رقم الهوية / السجل التجاري"), text("buyer_contact", "وسيلة التواصل"), number("sale_price", "قيمة البيع النهائية (ر.س)"), number("vat_amount", "الضريبة (إن انطبقت) (ر.س)"), number("total_collected", "المبلغ المحصل (ر.س)"), text("payment_reference", "مرجع سند القبض / التحويل")] },
      { title: "التسليم", fields: [date("handover_date", "تاريخ التسليم"), text("delivery_location", "مكان التسليم"), area("condition_on_handover", "حالة الأصل والملحقات المسلمة"), area("conditions", "شروط البيع والملاحظات")] },
      attachments(["موافقة البيع المعتمدة", "فاتورة البيع", "سند القبض", "محضر تسليم", "أخرى"]),
      approval("finance", "الإدارة المالية — مراجعة التحصيل"),
      approval("authorized", "صاحب الصلاحية — اعتماد محضر البيع"),
    ], signatures: ["مسؤول التسليم", "المشتري / المستلم"], notice: "يُحرر المحضر بعد اعتماد البيع وبناءً على سعر البيع الفعلي وإثبات التحصيل؛ تُراجع الضريبة حسب حالة العملية.",
  },
  {
    id: "asset-sale-close", code: "AST-CL-12", title: "إقفال بيع أصل في السجلات", category: "assets",
    description: "تسوية مالية بعد تنفيذ البيع وإثبات الاستبعاد والأرباح والخسائر",
    sections: [requester,
      { title: "مراجع التنفيذ", fields: [text("asset_number", "رقم الأصل"), text("sale_record_ref", "رقم محضر البيع"), text("payment_reference", "سند التحصيل"), date("posting_date", "تاريخ المعالجة المحاسبية")] },
      { title: "بيان التسوية", fields: [number("original_cost", "التكلفة التاريخية"), number("accumulated_depreciation", "مجمع الإهلاك"), number("impairment", "خسائر الهبوط"), number("book_value", "القيمة الدفترية"), number("net_sale_proceeds", "صافي حصيلة البيع"), number("gain_loss", "الربح / الخسارة"), text("journal_reference", "مرجع القيد المحاسبي")] },
      { title: "إغلاق السجل", fields: [choice("status", "حالة التسجيل", ["تم الإقفال", "معلّق للمراجعة", "أعيد للتصحيح"]), text("asset_register_ref", "مرجع تحديث سجل الأصول"), area("notes", "فروقات أو ملاحظات التسوية")] },
      attachments(["محضر البيع", "إثبات التحصيل", "القيد المحاسبي", "تحديث سجل الأصول", "أخرى"]),
      approval("finance", "الإدارة المالية — إقفال المعاملة"),
    ], signatures: ["محاسب الأصول", "المراجع المالي"], notice: "لا يُزال الأصل من السجل إلا بعد تحقق المستندات وإتمام المعالجة المحاسبية وفق السياسة.",
  },

];

forms.push(...additionalHRForms);

for (const form of forms) {
  const policy = policyForForm(form.id);
  if (!policy) throw new Error(`Missing workflow policy for form: ${form.id}`);

  // Preserve each form's actual data sections, but NEVER reuse a generic
  // approval chain. The required signoffs are explicitly defined per form.
  const contentSections = form.sections.filter((section) => !section.approval);
  const routedApprovals = policy.approvals.map((route, index) => approval(
    `route_${route.id}`, route.title,
    index === policy.approvals.length - 1
      ? [...policy.outcomes]
      : ["مستوفٍ للإحالة", "يحتاج استكمال", "غير موصى به"],
    ["payment-request", "asset-sale"].includes(form.id) && index === 0,
  ));
  form.sections.splice(0, form.sections.length, ...contentSections, ...routedApprovals);

  const detailFields = additionalDetails[form.id] ?? [text("supplement_reference", "المرجع التكميلي"), text("supplement_contact", "مسؤول المتابعة"), date("supplement_due", "الموعد المتوقع"), area("supplement_notes", "ملاحظات التوثيق", 2)];
  const attachmentIndex = form.sections.findIndex((section) => section.page === 2);
  form.sections.splice(attachmentIndex, 0, { title: "البيانات التكميلية والتوثيق", fields: detailFields });
}

const settlementIndex = forms.findIndex((form) => form.id === settlementPaymentForm.id);
if (settlementIndex >= 0) forms.splice(settlementIndex, 1, settlementPaymentForm);

forms.push(...additionalForms, ...constructionForms, ...projectFinanceForms, ...operationalControlForms);

// Activate the already-authored domain-specific definitions for the older
// generic forms. Keep their authored attachment and manual signoff sections.
for (const form of forms) {
  const hasGenericFields = form.sections.some((section) =>
    section.fields.some((field) => /^detail_\d+/.test(field.name)),
  );
  if (hasGenericFields || form.id === "interview-evaluation") {
    const specialized = applyDomainSpec(form);
    const sections = specialized.sections;
    if (sections !== form.sections) {
      const specialistFields = new Set(sections.flatMap((section) => section.fields.map((field) => field.name)));
      const attachments = form.sections
        .filter((section) => section.supportingDocuments || section.fields.some((field) => field.name === "attachments"))
        .filter((section) => section.fields.every((field) => !specialistFields.has(field.name)));
      form.sections.splice(0, form.sections.length, ...sections, ...attachments);
    }
  }
  if (form.id === "interview-evaluation") {
    const enhanced = deepenInterviewEvaluation(form);
    form.sections.splice(0, form.sections.length, ...enhanced.sections);
  }
}

export const getForm = (id: string) => forms.find((f) => f.id === id);
