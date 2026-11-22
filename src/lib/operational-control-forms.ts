import type { FormDef, FormField, FormSection } from "@/lib/forms";
import type { FormPolicy } from "@/lib/form-policies";

const text = (name: string, label: string): FormField => ({ name, label, type: "text" });
const num = (name: string, label: string, monetary = false): FormField => ({ name, label, type: "number", monetary });
const date = (name: string, label: string): FormField => ({ name, label, type: "date" });
const area = (name: string, label: string): FormField => ({ name, label, type: "textarea", rows: 3, full: true });
const choice = (name: string, label: string, options: string[]): FormField => ({ name, label, type: "select", options, full: true });
const table = (name: string, label: string, columns: string[], rows = 3): FormField => ({ name, label, type: "table", columns, rows, full: true });
const section = (title: string, fields: FormField[], note?: string): FormSection => ({ title, fields, ...(note ? { note } : {}) });
const supporting = (prefix: string, options: string[]): FormSection => ({
  title: "المستندات المؤيدة ومراجع الحفظ",
  supportingDocuments: true,
  fields: [
    { name: prefix + "_attachments", label: "أنواع المستندات المتاحة", type: "checkboxes", options, full: true },
    num(prefix + "_attachment_count", "عدد المرفقات"),
    text(prefix + "_attachment_ref", "مرجع المرفقات أو موقع حفظها"),
  ],
});
const attestation = (prefix: string, title: string): FormSection => ({
  title,
  approval: true,
  fields: [
    text(prefix + "_name", "اسم موثق المستند"),
    { ...text(prefix + "_capacity", "الصفة / المسمى الوظيفي"), placeholder: title },
    text(prefix + "_signature", "التوقيع"),
    date(prefix + "_date", "تاريخ التوثيق"),
  ],
});

export const operationalControlForms: FormDef[] = [
  {
    id: "client-interim-certificate",
    code: "PRJ-CC-12",
    title: "مستخلص العميل / المطالبة الدورية للمشروع",
    description: "مطالبة أعمال دورية ببنود BOQ وكميات سابقة وتراكمية وحسميات وضريبة مستندية، دون افتراض اعتماد العميل",
    category: "projects",
    signatures: [],
    sections: [
      section("بيانات المشروع والعميل والعقد", [
        text("project_name", "اسم المشروع"), text("project_id", "معرف المشروع الثابت"),
        text("client_name", "اسم العميل"), text("client_id", "السجل / الرقم الضريبي للعميل"),
        text("contract_reference", "رقم العقد / الإسناد"), text("contract_title", "عنوان العقد ونطاقه"),
        text("certificate_number", "رقم المستخلص الصادر للعميل"), text("prior_certificate_ref", "مرجع المستخلص السابق"),
        text("measurement_references", "مراجع محاضر القياس والحصر"), text("change_order_references", "مراجع أوامر التغيير النافذة"),
      ]),
      section("فترة المطالبة والمرجع السابق", [
        date("period_start", "بداية فترة المطالبة"), date("period_end", "نهاية فترة المطالبة"),
        date("prior_period_start", "بداية فترة المستخلص السابق"), date("prior_period_end", "نهاية فترة المستخلص السابق"),
        date("invoice_date", "تاريخ الفاتورة / المطالبة"), text("tax_invoice_ref", "مرجع الفاتورة الضريبية"),
      ], "لا يعني إعداد هذه المطالبة قبول العميل أو اعتماده للكميات أو المبالغ. تحقق من فترة المستخلص السابق وحدود الكميات قبل الإصدار."),
      section("بنود جدول الكميات وقيمة الفترة", [
        table("items", "بنود BOQ", ["رقم بند BOQ", "وصف البند", "الوحدة", "كمية العقد", "الكمية السابقة", "الكمية التراكمية", "سعر الوحدة (ر.س)", "قيمة الفترة (ر.س)", "قيمة الأعمال التراكمية (ر.س)"], 5),
        num("period_gross", "إجمالي أعمال الفترة قبل الحسميات والضريبة (ر.س)", true),
        num("cumulative_gross", "إجمالي الأعمال التراكمي قبل الحسميات والضريبة (ر.س)", true),
      ], "أدخل الكميات وسعر الوحدة بحد أقصى ثلاث منازل عشرية. قيمة بند الفترة = (التراكمي − السابق) × السعر، وتقرب إلى هللتين قبل الجمع. القيمة التراكمية تعرض منفصلة ولا تخصم قيمة المستخلص السابق مرة ثانية."),
      section("الحسميات والضريبة من المستندات", [
        num("current_deductions", "حسميات الفترة الحالية الموثقة (ر.س)", true),
        num("advance_recovery", "استرداد الدفعة المقدمة للفترة (ر.س)", true),
        num("retention_amount", "الاحتجاز / حجز الضمان للفترة (ر.س)", true),
        num("invoice_vat_amount", "ضريبة الفاتورة المثبتة بالمستند (ر.س)", true),
        num("net_period_claim", "صافي مطالبة الفترة مع ضريبة الفاتورة (ر.س)", true),
        text("deduction_references", "مراجع الحسميات والاسترداد والاحتجاز"),
        text("deduction_vat_reference", "مرجع المعالجة الضريبية للحسميات إن انطبقت"),
        area("financial_notes", "بيان الحسميات والضريبة والاستثناءات"),
      ], "أدخل الحسميات والضريبة كقيم غير سالبة حتى منزلتين عشريتين من مستنداتها. الصافي = أعمال الفترة − الحسميات − الاسترداد − الاحتجاز + ضريبة الفاتورة. لا يفترض النموذج نسبة 15% ولا يحسب ضريبة الحسميات أو يخلطها بالمبلغ المستندي."),
      section("حالة المطالبة والملاحظات", [
        choice("document_status", "الحالة التوثيقية", ["مسودة حسابية", "صادرة للعميل", "قيد مراجعة العميل", "معتمدة بمستند مرفق", "مرفوضة / معادة"]),
        text("client_response_ref", "مرجع رد أو اعتماد العميل إن وجد"),
        area("certificate_notes", "أسباب فروق الكميات والملاحظات التعاقدية"),
      ], "اختيار «معتمدة» توثيق لما تدخله فقط، ولا يتم إثبات اعتماد العميل دون مرجع مستقل ولا يعدل أي مستند آخر."),
      supporting("client_certificate", ["العقد وملاحقه", "محاضر القياس", "المستخلص السابق", "أوامر التغيير", "الفاتورة الضريبية", "كشف الحسميات", "رد العميل"]),
      attestation("client_certificate_record", "توثيق إعداد المطالبة — توقيع اختياري"),
    ],
    notice: "هذه مطالبة حسابية مستقلة وليست شهادة اعتماد من العميل أو أمر تحصيل أو قيدًا محاسبيًا. لا تنتقل بياناتها تلقائيًا إلى عقد أو مستخلص آخر.",
  },
  {
    id: "change-order-evaluation",
    code: "PRJ-CO-13",
    title: "طلب وتقييم أمر تغيير",
    description: "تقييم مستقل لأثر التغيير على كميات وأسعار ومدة العقد مع فصل المقترح عن المعتمد والمستند التوجيهي",
    category: "projects",
    signatures: [],
    sections: [
      section("هوية العقد وطلب التغيير", [
        text("project_name", "اسم المشروع"), text("project_id", "معرف المشروع الثابت"),
        text("contract_reference", "رقم العقد"), text("change_request_number", "رقم طلب التغيير"),
        text("requesting_party", "الجهة طالبة التغيير"), date("request_date_value", "تاريخ طلب التغيير"),
        text("instruction_reference", "مرجع التوجيه / التعليمات المستندية"), date("instruction_date", "تاريخ التوجيه"),
        text("change_basis", "أساس الطلب في العقد"), area("change_reason", "سبب التغيير والتعليمات ونطاق الأعمال"),
      ]),
      section("تقييم البنود المقترحة", [
        table("proposed_items", "الأثر المقترح للبنود", ["رقم بند BOQ", "وصف البند", "الوحدة", "الكمية قبل التغيير", "السعر قبل التغيير (ر.س)", "الكمية المقترحة بعد التغيير", "السعر المقترح بعد التغيير (ر.س)", "أثر القيمة المقترح (ر.س)"], 4),
        num("proposed_value_impact", "إجمالي أثر القيمة المقترح (ر.س)", true),
      ], "أثر البند المقترح = (الكمية المقترحة × السعر المقترح) − (الكمية قبل × السعر قبل)، ويقرب كل بند إلى هللتين. الموجب زيادة والسالب تخفيض."),
      section("الأثر المعتمد مستنديًا — إن وجد", [
        table("approved_items", "البنود المعتمدة بمستند", ["رقم بند BOQ", "الوحدة", "الكمية قبل التغيير", "السعر قبل التغيير (ر.س)", "الكمية المعتمدة بعد التغيير", "السعر المعتمد بعد التغيير (ر.س)", "أثر القيمة المعتمد (ر.س)", "مرجع الاعتماد"], 2),
        num("approved_value_impact", "إجمالي أثر القيمة المعتمد مستنديًا (ر.س)", true),
        text("approval_reference", "مرجع أمر التغيير المعتمد"), date("approval_date", "تاريخ الاعتماد المستندي"),
      ], "لا تنسخ القيم المقترحة إلى المعتمدة تلقائيًا. الأثر المعتمد يحسب فقط من القيم المدخلة هنا ومستند الاعتماد، ولا يعدل العقد أو المستخلصات آليًا."),
      section("تأثير المدة والحالة", [
        date("current_completion_date", "تاريخ الإكمال التعاقدي قبل التغيير"),
        date("proposed_completion_date", "تاريخ الإكمال المقترح بعد التغيير"),
        date("approved_completion_date", "تاريخ الإكمال المعتمد بعد التغيير"),
        num("proposed_duration_impact_days", "فرق المدة المقترح (يوم)"),
        num("approved_duration_impact_days", "فرق المدة المعتمد (يوم)"),
        choice("document_status", "الحالة التوثيقية", ["مسودة تقييم", "مقترح قيد الدراسة", "معتمد بمستند", "مرفوض", "ملغى"]),
        area("duration_justification", "أساس حساب المدة والتحليل الزمني"),
        area("evaluation_notes", "الافتراضات والاستثناءات والتوصية"),
      ], "فرق المدة = التاريخ اللاحق − تاريخ الإكمال قبل التغيير بالأيام التقويمية؛ الموجب امتداد والسالب تقديم. لا يحسب عند غياب تاريخ صالح."),
      supporting("change_order", ["التوجيه المستندي", "تحليل الأسعار", "جداول الكميات", "تحليل البرنامج الزمني", "أمر التغيير المعتمد", "مراسلات الأطراف"]),
      attestation("change_order_record", "توثيق تقييم أمر التغيير — توقيع اختياري"),
    ],
    notice: "التقييم لا ينشئ أمر تغيير نافذًا ولا يعدل كميات العقد أو أسعاره أو مستخلصاته. النفاذ والاعتماد يثبتان فقط بمستند مستقل وفق العقد.",
  },
  {
    id: "supplier-three-way-match",
    code: "PRC-TM-08",
    title: "مطابقة فاتورة مورد مع أمر الشراء ومحضر الاستلام",
    description: "مطابقة ثلاثية لكميات وأسعار الفاتورة وأمر الشراء والاستلام مع بيان المطابق والمعلق قبل الضريبة",
    category: "procurement",
    signatures: [],
    sections: [
      section("هوية المورد والوثائق الثلاث", [
        text("supplier_name", "اسم المورد"), text("supplier_id", "معرف المورد / سجله الثابت"),
        text("supplier_vat_id", "الرقم الضريبي للمورد"), text("invoice_number", "رقم فاتورة المورد"),
        date("invoice_date", "تاريخ الفاتورة"), text("purchase_order_ref", "رقم أمر الشراء PO"),
        text("goods_receipt_ref", "رقم محضر الاستلام GRN"), date("receipt_date", "تاريخ الاستلام / القطع"),
        text("project_cost_center", "المشروع / مركز التكلفة"), text("currency", "العملة"),
      ]),
      section("الاستلام الجزئي والفواتير المتعددة", [
        choice("receipt_coverage", "نطاق الاستلام", ["استلام كامل", "استلام جزئي", "استلام مجمع من عدة محاضر"]),
        text("additional_grn_refs", "مراجع محاضر الاستلام الإضافية"),
        text("prior_invoice_refs", "أرقام الفواتير السابقة على أمر الشراء نفسه"),
        text("invoice_sequence", "تسلسل الفاتورة على أمر الشراء"),
        area("coverage_notes", "بيان الكميات السابقة والمتبقية ونطاق هذه المطابقة"),
      ], "الكمية المطلوبة في الجدول يجب أن تمثل المتاح للمطابقة في هذا المستند بعد مراعاة الفواتير السابقة، لا إجمالي أمر الشراء المستهلك سابقًا. لا يستنتج النموذج أرصدة الفواتير الأخرى تلقائيًا."),
      section("بنود المطابقة قبل الضريبة", [
        table("items", "بنود الفاتورة وأمر الشراء والاستلام", ["كود الصنف", "الوحدة", "الكمية المطلوبة المتاحة PO", "سعر أمر الشراء (ر.س)", "الكمية المستلمة GRN", "الكمية المفوترة", "سعر الفاتورة (ر.س)", "فرق الكمية: مفوتر − مستلم", "فرق السعر: فاتورة − أمر", "قيمة الفاتورة قبل الضريبة (ر.س)", "قيمة المطابقة قبل الضريبة (ر.س)", "قيمة الفروق المعلقة قبل الضريبة (ر.س)"], 4),
        num("invoice_subtotal", "إجمالي الفاتورة قبل الضريبة (ر.س)", true),
        num("matched_subtotal", "إجمالي المطابق حسابيًا قبل الضريبة (ر.س)", true),
        num("held_subtotal", "إجمالي الفروق المعلقة قبل الضريبة (ر.س)", true),
      ], "الكميات والأسعار حتى ثلاث منازل عشرية؛ تقرب قيمة كل بند إلى هللتين قبل جمع الإجماليات. فروق الكمية والسعر تعرض حتى ثلاث منازل. الكمية المطابقة = الأقل من المتاح والمستلم والمفوتر، وقيمة المطابقة = تلك الكمية × أقل سعر من الأمر والفاتورة. قيمة التعليق = قيمة الفاتورة − قيمة المطابقة. المطابقة حسابية ولا تثبت عدم تكرار فاتورة سابقة أو اعتماد الصرف."),
      section("ضريبة الفاتورة ونتيجة المراجعة", [
        num("invoice_vat_amount", "ضريبة الفاتورة المدخلة من المستند (ر.س)", true),
        num("invoice_total_with_vat", "إجمالي الفاتورة شاملة ضريبتها المستندية (ر.س)", true),
        text("tax_invoice_evidence", "مرجع الفاتورة الضريبية وصورتها المحفوظة"),
        choice("match_status", "الحالة التوثيقية", ["مسودة مطابقة", "مطابقة جزئية معلقة", "مطابقة حسابية مكتملة", "فروق قيد المعالجة", "فاتورة مرتجعة للمورد"]),
        area("exceptions", "أسباب الفروق والتعليمات والمستندات المطلوبة"),
        text("resolution_reference", "مرجع معالجة الفروق إن وجد"),
      ], "إجمالي الفاتورة يشمل الضريبة المدخلة فقط ولا يستخدم كمبلغ معتمد للصرف. المطابق والمعلق قبل الضريبة؛ لا يوزع النموذج الضريبة تلقائيًا على الفروق."),
      supporting("supplier_match", ["فاتورة المورد", "أمر الشراء", "محضر الاستلام", "الفواتير السابقة", "إشعار فروق / إرجاع", "مراسلات المورد"]),
      attestation("supplier_match_record", "توثيق تقرير المطابقة — توقيع اختياري"),
    ],
    notice: "تقرير مطابقة مستقل لا يرحل قيدًا ولا ينفذ صرفًا ولا يعتمد الفاتورة. المبلغ المفوتر منفصل عن المطابق حسابيًا والمعلق للمراجعة.",
  },
  {
    id: "stock-count-adjustment",
    code: "WH-SC-04",
    title: "محضر جرد المخزون وتسوية الفروقات",
    description: "جرد فعلي ومقارنة بالرصيد الدفتري مع فصل قيم الفائض والعجز وتوثيق أسباب وقرار التسوية",
    category: "warehouse",
    signatures: [],
    sections: [
      section("الموقع وتاريخ القطع ولجنة الجرد", [
        text("warehouse_location", "الموقع / المستودع"), text("warehouse_zone", "المنطقة / الممر / الرفوف"),
        date("cutoff_date", "تاريخ ووقت قطع الحركة"), text("book_balance_source", "مصدر الرصيد الدفتري ونسخة التقرير"),
        text("book_balance_reference", "مرجع كشف الرصيد الدفتري"), text("count_reference", "مرجع خطة أو محضر الجرد"),
        text("committee_lead", "رئيس لجنة الجرد"), text("committee_members", "أعضاء لجنة الجرد"),
        text("movement_freeze_reference", "مرجع إيقاف / ضبط حركة المخزون أثناء العد"),
      ]),
      section("بنود العد والفروقات", [
        table("items", "بنود الجرد", ["رمز الصنف", "وصف الصنف", "الوحدة", "الكمية الدفترية", "الكمية الفعلية", "فرق الكمية: فعلي − دفتري", "تكلفة الوحدة المرجعية (ر.س)", "قيمة الفائض (ر.س)", "قيمة العجز (ر.س)", "سبب الفرق", "مرجع إعادة العد"], 5),
        num("surplus_value_total", "إجمالي قيمة الفائض (ر.س)", true),
        num("shortage_value_total", "إجمالي قيمة العجز (ر.س)", true),
        num("net_count_value_difference", "صافي فرق القيمة: فائض − عجز (ر.س)", true),
      ], "فرق الكمية = الفعلي − الدفتري؛ الموجب فائض والسالب عجز. قيم الفائض والعجز تعرض موجبة ومنفصلة، وصافي فرق القيمة = الفائض − العجز. التكلفة مرجع حسابي وليست تقييمًا نهائيًا."),
      section("إعادة العد وقرار التسوية التوثيقي", [
        choice("recount_status", "حالة إعادة العد", ["لم يطلب", "مطلوب", "أعيد العد وثبت الفرق", "أعيد العد وصحح الفرق"]),
        text("recount_reference", "مرجع محضر إعادة العد"),
        choice("adjustment_decision", "قرار التسوية التوثيقي", ["قيد الدراسة", "تسوية موصى بها", "تسوية معتمدة بمستند", "رفض التسوية", "إعادة جرد"]),
        text("adjustment_reference", "مرجع مستند قرار التسوية"),
        date("adjustment_date", "تاريخ قرار التسوية"),
        area("causes_and_actions", "الأسباب العامة والإجراءات التصحيحية والوقائية"),
        area("accounting_notes", "ملاحظات المعالجة المستندية دون إنشاء قيد"),
      ], "اختيار قرار معتمد يوثق المدخل فقط؛ لا ينشئ قيدًا ولا يغير رصيد المخزون. يلزم مستند مستقل لأي تسوية أو معالجة محاسبية."),
      supporting("stock_count", ["كشف الرصيد الدفتري", "كشوف العد الموقعة", "محضر إعادة العد", "مستندات حركة القطع", "قرار التسوية", "صور / محاضر الفروق"]),
      attestation("stock_count_record", "توثيق محضر الجرد — توقيع اختياري"),
    ],
    notice: "المحضر يوثق المقارنة والفروق فقط؛ لا يمثل قيدًا محاسبيًا أو تغييرًا فعليًا للمخزون، ولا يثبت سبب الفرق أو مسؤوليته دون تحقيق ومستندات.",
  },
];

const policyById: Record<string, Pick<FormPolicy, "owner" | "sensitivity" | "readers">> = {
  "client-interim-certificate": { owner: "projects", sensitivity: "financial", readers: ["projects", "finance", "management"] },
  "change-order-evaluation": { owner: "projects", sensitivity: "commercial", readers: ["projects", "procurement", "finance", "management"] },
  "supplier-three-way-match": { owner: "procurement", sensitivity: "financial", readers: ["procurement", "finance", "warehouse"] },
  "stock-count-adjustment": { owner: "warehouse", sensitivity: "financial", readers: ["warehouse", "finance", "management"] },
};

export const operationalControlPolicies: FormPolicy[] = operationalControlForms.map((form) => ({
  id: form.id,
  ...policyById[form.id]!,
  evidence: ["المستندات الأصلية والمراجع المثبتة داخل النموذج"],
  approvals: [{ id: "stage_1", title: form.sections.find((item) => item.approval)!.title }],
  outcomes: ["تقرير موثق", "يحتاج استكمال بيانات"],
}));

export const operationalControlNumbering = {
  "client-interim-certificate": { prefix: "PRJ-CC", label: "رقم مستخلص العميل", labelEn: "Client Interim Certificate No." },
  "change-order-evaluation": { prefix: "PRJ-CO", label: "رقم تقييم أمر التغيير", labelEn: "Change Order Evaluation No." },
  "supplier-three-way-match": { prefix: "PRC-TM", label: "رقم مطابقة فاتورة المورد", labelEn: "Supplier Three-way Match No." },
  "stock-count-adjustment": { prefix: "WH-SC", label: "رقم محضر جرد المخزون", labelEn: "Stock Count Adjustment No." },
} as const;
