export type FieldType = "text" | "textarea" | "number" | "date" | "select" | "checkboxes" | "table";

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
}

export interface FormSection {
  title: string;
  fields: FormField[];
  page?: number;
  approval?: boolean;
}

export interface FormDef {
  id: string;
  code: string;
  title: string;
  description: string;
  category: string;
  sections: FormSection[];
  signatures: string[];
  notice?: string;
}

export interface Category {
  id: string;
  title: string;
  description: string;
}

export const categories: Category[] = [
  { id: "assets", title: "نماذج الأصول الثابتة", description: "استبعاد وبيع ونقل وجرد الأصول والمعدات والمركبات" },
  { id: "finance", title: "النماذج المالية", description: "طلبات الصرف والسلف والتسويات المالية" },
  { id: "procurement", title: "نماذج المشتريات", description: "طلبات وأوامر الشراء وعروض الأسعار" },
  { id: "hr", title: "نماذج الموارد البشرية", description: "الإجازات والانتدابات وشؤون الموظفين" },
  { id: "admin", title: "النماذج الإدارية", description: "المذكرات الداخلية وطلبات الخدمات العامة" },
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
  text(`${name}_name`, "اسم الموقّع"), { ...text(`${name}_capacity`, "صفة الموقّع / المسمى الوظيفي"), defaultValue: title }, text(`${name}_signature`, "التوقيع"), date(`${name}_date`, "التاريخ"),
] });
const financialApprovals = [
  approval("finance", "الإدارة المالية", ["مستوفٍ ومعتمد ماليًا", "يتطلب استكمالًا", "غير موصى به"], true),
  approval("ceo", "الرئيس التنفيذي"),
  approval("md", "العضو المنتدب — القرار النهائي", ["اعتماد", "اعتماد مشروط / معدل", "إعادة", "رفض"]),
];
const standardNotice = "تُستكمل المراجعة والاعتمادات وفق الصلاحيات والسياسات المعتمدة لدى الشركة.";

// Domain-specific detail is kept with each form, using the same shared document flow.
const additionalDetails: Record<string, FormField[]> = {
  "payment-request": [date("due_date", "تاريخ الاستحقاق"), text("invoice_reference", "رقم الفاتورة / المستند"), text("currency", "العملة"), text("budget_item", "بند الميزانية")],
  "cash-advance": [date("disbursement_date", "تاريخ الصرف المطلوب"), text("beneficiary", "اسم المستفيد"), text("previous_advance_ref", "مرجع آخر سلفة / عهدة"), text("settlement_reference", "مستند التسوية المرجعي"), text("employment_date", "تاريخ الالتحاق بالعمل"), text("other_deductions", "الاستقطاعات والالتزامات الأخرى"), text("advance_other", "تفاصيل نوع السلفة / أخرى"), text("repayment_other", "تفاصيل وسيلة السداد / أخرى")],
  "purchase-request": [text("stock_code", "رقم المادة / مرجع المخزون"), text("available_stock", "الرصيد المتاح بالمخزن"), text("budget_balance", "الرصيد المتاح للميزانية"), text("supplier_reason", "مبرر اختيار المورد المقترح"), text("delivery_window", "مواعيد / مراحل التوريد"), text("technical_contact", "مسؤول الاستلام الفني"), text("purchase_other", "تفاصيل نوع الاحتياج / أخرى"), text("alternatives", "بدائل الشراء / الاستئجار")],
  "purchase-order": [text("supplier_address", "عنوان المورد"), text("supplier_email", "البريد الإلكتروني للمورد"), text("currency", "العملة"), text("supplier_bank", "البنك / حساب المورد"), text("delivery_contact", "مسؤول الاستلام والتواصل"), text("acceptance_terms", "شروط الفحص وقبول التوريد"), text("delivery_milestones", "مراحل التوريد / الدفعات"), text("contract_reference", "مرجع العقد / الاتفاقية")],
  "price-quotation": [text("client_address", "عنوان العميل"), text("client_email", "البريد الإلكتروني للعميل"), text("currency", "العملة"), date("valid_until", "تاريخ انتهاء صلاحية العرض"), text("delivery_location", "موقع التسليم / التنفيذ"), text("installation", "اشتراطات التركيب والتشغيل"), text("price_basis", "أساس التسعير / الافتراضات"), text("commercial_contact", "مسؤول العرض والتواصل")],
  "leave-request": [text("job_title", "المسمى الوظيفي"), text("work_location", "موقع العمل"), date("balance_date", "تاريخ بيان رصيد الإجازة"), text("previous_leave", "آخر إجازة / تاريخ العودة"), text("handover_reference", "مرجع محضر تسليم المهام"), text("pending_tasks", "الأعمال المعلقة والمتابعات"), text("travel_destination", "وجهة السفر (إن وجدت)"), text("contact_alternative", "وسيلة التواصل البديلة")],
  "business-trip": [text("assignment_reference", "رقم خطاب التكليف / المرجع"), text("travel_booking", "مرجع حجز السفر"), text("hotel_booking", "مرجع حجز الإقامة"), text("daily_allowance", "البدل اليومي المطلوب (ر.س)"), number("advance_amount", "السلفة المطلوبة للمهمة (ر.س)"), date("settlement_deadline", "تاريخ تقديم تسوية المصروفات"), text("companions", "المرافقون / فريق المهمة"), text("report_recipient", "الجهة المستلمة لتقرير المهمة")],
  "internal-memo": [text("project", "المشروع / موقع العمل"), text("related_policy", "السياسة / القرار المرتبط"), text("coordination", "الجهات المطلوب التنسيق معها"), text("resources", "الموارد / التكلفة المتوقعة"), text("risks", "المخاطر والآثار المحتملة"), text("success_criteria", "معيار إتمام الإجراء"), text("followup_reference", "مرجع المتابعة / سجل الإجراء"), text("response_due", "الموعد المطلوب للرد")],
  "asset-disposal": [text("disposal_reference", "مرجع قرار الاستبعاد"), text("technical_report_ref", "مرجع تقرير الفحص"), text("disposal_cost", "التكاليف المتوقعة للاستبعاد"), text("register_status", "حالة الأصل في السجل")],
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
    id: "asset-disposal", code: "AST-DP-01", title: "طلب استبعاد أصل ثابت", category: "assets",
    description: "توثيق أسباب الاستبعاد وحالة الأصل والقيمة الدفترية وأسلوب التخلص منه قبل الاعتماد",
    sections: [requester,
      { title: "تعريف الأصل وموقعه", fields: [text("asset_number", "رقم الأصل / الملصق"), text("asset_name", "اسم الأصل"), text("asset_category", "فئة الأصل"), text("serial_number", "الرقم التسلسلي / لوحة المركبة"), text("location", "الموقع / المشروع"), text("custodian", "مسؤول العهدة"), date("purchase_date", "تاريخ الاقتناء"), date("in_service_date", "تاريخ بدء الاستخدام")] },
      { title: "التقييم المحاسبي للأصل", fields: [number("original_cost", "التكلفة التاريخية (ر.س)"), number("accumulated_depreciation", "مجمع الإهلاك (ر.س)"), number("impairment", "خسائر الهبوط المتراكمة (ر.س)"), number("book_value", "صافي القيمة الدفترية (ر.س)"), date("valuation_date", "تاريخ التقييم"), number("estimated_salvage", "القيمة التخريدية / البيعية المقدرة (ر.س)")] },
      { title: "مبررات الاستبعاد وطريقته", fields: [choice("reason", "سبب الاستبعاد", ["تلف كلي", "تقادم فني", "عدم الجدوى الاقتصادية للإصلاح", "فقد / سرقة", "انتهاء العمر النافع", "أخرى"]), choice("method", "الإجراء المقترح", ["بيع", "تخريد", "إتلاف", "تبرع", "شطب بعد التحقيق", "أخرى"]), area("condition_report", "الحالة الفنية وتقرير الفحص"), area("reason_details", "المبررات والتوصية")] },
      attachments(["سجل الأصل", "تقرير فني", "صور الأصل", "محضر جرد", "تقييم معتمد", "بلاغ فقد / تلف", "أخرى"]),
      approval("technical", "الإدارة الفنية / الأسطول — فحص الحالة"), approval("finance", "الإدارة المالية — مراجعة الأثر المحاسبي", undefined, true), approval("authorized", "صاحب الصلاحية — قرار الاستبعاد"),
    ], signatures: ["طالب الاستبعاد", "مسؤول عهدة الأصل"],
    notice: "هذا طلب موافقة فقط؛ لا يُشطب الأصل من السجلات ولا يُتصرف به قبل الاعتماد ومحضر التنفيذ والقيد المحاسبي المناسب.",
  },
  {
    id: "asset-sale", code: "AST-SL-02", title: "طلب بيع أصل ثابت", category: "assets",
    description: "طلب بيع أصل مع تقييم السعر والعروض والمراجعة المالية واعتماد البيع",
    sections: [requester,
      { title: "بيانات الأصل المعروض للبيع", fields: [text("asset_number", "رقم الأصل"), text("asset_name", "وصف الأصل / المركبة"), text("serial_number", "الرقم التسلسلي / لوحة المركبة"), text("location", "مكان الأصل"), text("custodian", "مسؤول العهدة"), date("purchase_date", "تاريخ الاقتناء")] },
      { title: "البيانات المالية والتقييم", fields: [number("original_cost", "تكلفة الأصل (ر.س)"), number("accumulated_depreciation", "مجمع الإهلاك (ر.س)"), number("impairment", "خسائر الهبوط (ر.س)"), number("book_value", "صافي القيمة الدفترية (ر.س)"), number("appraised_value", "القيمة المقدرة للبيع (ر.س)"), number("offer_value", "قيمة العرض المقترح (ر.س)"), date("valuation_date", "تاريخ التقييم"), text("valuation_reference", "مرجع التقييم")] },
      { title: "البيع والمشتري المحتمل", fields: [choice("sale_method", "طريقة البيع", ["منافسة / مزاد", "عروض أسعار", "بيع مباشر وفق السياسة"]), text("buyer", "اسم المشتري المقترح"), text("buyer_id", "هوية المشتري / سجله التجاري"), text("offers_reference", "مرجع عروض الأسعار"), choice("payment_method", "آلية التحصيل", ["تحويل بنكي", "شيك مصدق", "أخرى"]), area("sale_justification", "مبررات البيع وآلية المفاضلة بين العروض")] },
      attachments(["موافقة مبدئية على الاستبعاد", "تقييم الأصل", "عروض أسعار / محضر مزاد", "صور الأصل", "بيان القيمة الدفترية", "أخرى"]),
      approval("operations", "إدارة الأصول / الأسطول — التوصية"), approval("finance", "الإدارة المالية — التحقق من القيمة والتحصيل", undefined, true), approval("authorized", "صاحب الصلاحية — اعتماد البيع"),
    ], signatures: ["مقدم طلب البيع", "مسؤول الأصل"],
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

];

for (const form of forms) {
  const detailFields = additionalDetails[form.id] ?? [];
  const attachmentIndex = form.sections.findIndex((section) => section.page === 2);
  form.sections.splice(attachmentIndex, 0, { title: "البيانات التكميلية والتوثيق", fields: detailFields });
}

export const getForm = (id: string) => forms.find((f) => f.id === id);
