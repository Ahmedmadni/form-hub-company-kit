import type { FormDef, FormField, FormSection } from "@/lib/forms";
import type { FormPolicy } from "@/lib/form-policies";

/** Standalone contractor jobsite records. These are not approval workflows. */
const text = (name: string, label: string): FormField => ({ name, label, type: "text" });
const number = (name: string, label: string, monetary = false): FormField => ({ name, label, type: "number", monetary });
const date = (name: string, label: string): FormField => ({ name, label, type: "date" });
const area = (name: string, label: string): FormField => ({ name, label, type: "textarea", rows: 3, full: true });
const choice = (name: string, label: string, options: string[]): FormField =>
  ({ name, label, options, type: "select", full: true });
const table = (columns: string[]): FormField =>
  ({ name: "items", label: "بنود التقرير", type: "table", columns, full: true, rows: 3 });
const section = (title: string, fields: FormField[], note?: string): FormSection =>
  ({ title, fields, ...(note ? { note } : {}) });

const attachments = (prefix: string, options: string[]): FormSection => ({
  title: "المستندات والمراجع الداعمة",
  supportingDocuments: true,
  fields: [
    { name: prefix + "_attachments", label: "نوع المستند المؤيد", type: "checkboxes", options, full: true },
    number(prefix + "_attachment_count", "عدد المرفقات"),
    text(prefix + "_attachment_reference", "أرقام المستندات/الروابط المرجعية"),
  ],
});

/** A single optional handwritten attestation in the PDF, never a routing chain. */
const acknowledgement = (prefix: string, title: string): FormSection => ({
  title,
  page: 2,
  approval: true,
  fields: [
    text(prefix + "_name", "اسم موثّق السجل"),
    { ...text(prefix + "_capacity", "الصفة / المسمى الوظيفي"), placeholder: title },
    text(prefix + "_signature", "التوقيع اليدوي أو كتابة الاسم"),
    date(prefix + "_date", "تاريخ التوثيق"),
  ],
});

export const constructionForms: FormDef[] = [
  {
    id: "equipment-daily-log",
    code: "FLT-EQ-04",
    title: "تقرير التشغيل اليومي للمعدات والحفارات",
    description: "قراءة عداد الساعات، التوقف والخمول، استهلاك الوقود، إنتاجية المعدة والتكلفة المباشرة التقديرية",
    category: "fleet",
    signatures: [],
    sections: [
      section("بيانات المشروع والمعدة", [
        text("project_name", "اسم المشروع / مركز التكلفة"),
        text("site_location", "موقع العمل"),
        date("work_date", "تاريخ التشغيل"),
        text("equipment_id", "رقم المعدة / الأصل"),
        choice("equipment_type", "نوع المعدة", ["حفار", "شيول", "قلاب", "بلدوزر", "مدحلة", "جريدر", "أخرى"]),
        text("operator_name", "اسم المشغل"),
        text("shift", "الوردية / فترة التشغيل"),
        text("work_activity", "وصف المهمة المنفذة"),
      ]),
      section("ساعات التشغيل والتوقف", [
        number("hour_meter_start", "قراءة عداد الساعات بداية الوردية"),
        number("hour_meter_end", "قراءة عداد الساعات نهاية الوردية"),
        number("engine_hours", "ساعات تشغيل المحرك المحسوبة"),
        number("idle_hours", "ساعات خمول المحرك ضمن ساعات التشغيل"),
        number("productive_hours", "ساعات العمل المنتج المحسوبة"),
        number("scheduled_hours", "الساعات المجدولة للوردية"),
        number("downtime_hours", "ساعات توقف العمل خلال الوردية"),
        number("available_hours", "الساعات المتاحة حسب جدول الوردية"),
        area("downtime_reason", "أسباب التوقف / الأعطال / انتظار التحميل"),
      ], "الخمول يُخصم من ساعات تشغيل المحرك؛ ساعات توقف العمل تُخصم من مدة الوردية ولا تُخصم مرتين من قراءة عداد المحرك."),
      section("الوقود والتكاليف المباشرة", [
        number("fuel_liters", "الوقود المستهلك (لتر)"),
        number("fuel_price_per_liter", "سعر لتر الوقود (ر.س)", true),
        number("fuel_cost", "تكلفة الوقود (ر.س)", true),
        number("hourly_rate_ex_fuel", "تكلفة ساعة المحرك باستثناء الوقود (ر.س)", true),
        number("operating_cost", "التكلفة المباشرة المحسوبة (ر.س)", true),
        text("fuel_ticket_ref", "مرجع إذن / فاتورة الوقود"),
      ], "يجب أن تستبعد تكلفة الساعة المُدخلة بند الوقود حتى لا يتكرر احتسابه. لا تشمل هذه التكلفة المصروفات الإدارية أو جميع التكاليف غير المباشرة."),
      section("الإنتاجية ومراجعة الموقع", [
        number("output_quantity_m3", "كمية العمل المنفذة تقديريًا (م³)"),
        number("productivity_m3_per_hour", "الإنتاجية (م³ لكل ساعة منتجة)"),
        number("unit_cost", "التكلفة المباشرة لكل م³ (ر.س)", true),
        text("measurement_reference", "مرجع قياس الكمية / المحضر المساحي"),
        area("supervisor_notes", "ملاحظات المشرف وحالة المعدة بنهاية الوردية"),
      ], "الكمية تقديرية تشغيلية ولا تعد كمية معتمدة للمستخلص ما لم تدعمها مستندات القياس والاستلام."),
      attachments("equipment", ["صور عداد الساعات", "تقرير الوقود", "كشف حضور المشغل", "محضر الصيانة", "تقرير كميات"]),
      acknowledgement("equipment_log", "توثيق تقرير تشغيل المعدة — توقيع اختياري"),
    ],
    notice: "التقرير سجل تشغيلي مستقل. لا يلزم إحالته عبر سلسلة موافقات لإعداده أو طباعته. لا يُستخدم وحده لإثبات استحقاق مستخلص.",
  },
  {
    id: "excavation-daily-measurement",
    code: "PRJ-EX-02",
    title: "سجل قياس كميات الحفر اليومية",
    description: "حساب الحجم الهندسي للطول والعرض والعمق مع فصل الكميات المُقاسة عن الكميات المعتمدة في المستخلص",
    category: "projects",
    signatures: [],
    sections: [
      section("بيانات الموقع والقياس", [
        text("project_name", "اسم المشروع / رقم العقد"),
        date("work_date", "تاريخ العمل"),
        text("site_location", "الموقع / القطاع"),
        text("boq_item_ref", "بند جدول الكميات (BOQ)"),
        text("survey_method", "أساس القياس / مرجع الرفع المساحي"),
        choice("material_type", "نوع التربة / المادة", ["تربة طبيعية", "رمل", "صخر", "ردميات", "مختلط", "أخرى"]),
      ]),
      section("أبعاد قطاعات الحفر (بالمتر)", [
        table(["القطاع / وصف الجزء", "الطول (م)", "العرض (م)", "العمق (م)", "الحجم الهندسي (م³)"]),
        number("geometric_volume_m3", "إجمالي الحجم الهندسي المحسوب (م³)"),
      ], "الحجم الهندسي = الطول × العرض × العمق؛ يلزم تعديل القياس عند اختلاف القطاع أو وجود ميول أو شكل غير منتظم."),
      section("المستخلص والتكلفة التقديرية", [
        number("contract_unit_rate", "سعر البند التعاقدي لكل م³ (ر.س)", true),
        number("estimated_work_value", "القيمة التعاقدية التقديرية للكمية (ر.س)", true),
        number("survey_verified_m3", "الكمية المثبتة بالرفع المساحي (م³)"),
        text("survey_verified_ref", "مرجع محضر الرفع / الاعتماد"),
        text("equipment_log_ref", "مرجع تشغيل المعدات ذات الصلة"),
        area("measurement_notes", "الفروقات وخصائص الحفر والردم والملاحظات"),
      ], "القيمة المحتسبة ليست مستخلصًا مستحق الدفع؛ الكميات المعتمدة تحددها شروط العقد والقياس المساحي."),
      attachments("excavation", ["اسكتش الرفع المساحي", "صور القطاعات", "محضر قياس", "جدول الكميات", "ملاحظات الاستشاري"]),
      acknowledgement("excavation_log", "توثيق قياس الحفر — توقيع اختياري"),
    ],
    notice: "الكمية الهندسية في الموقع تختلف عن حجم التربة المفككة بعد التحميل؛ لا يُستنتج معامل الانتفاش أو حجم النقل تلقائيًا.",
  },
  {
    id: "hauling-daily-log",
    code: "OPS-HL-04",
    title: "سجل رحلات الترحيل اليومي",
    description: "رحلات القلابات والحمولة التقديرية والتذاكر؛ مع تمييز الكميات المنقولة عن قياسات الحفر المعتمدة",
    category: "operations",
    signatures: [],
    sections: [
      section("بيانات المشروع ومسار النقل", [
        text("project_name", "المشروع / مركز التكلفة"),
        date("work_date", "تاريخ الرحلات"),
        text("source_location", "موقع التحميل"),
        text("destination_location", "موقع التفريغ / المرادم"),
        text("material_type", "نوع المادة المنقولة"),
        text("shift", "الوردية"),
        text("daily_dispatch_ref", "رقم أمر التشغيل أو أمر النقل"),
      ]),
      section("الرحلات والحمولات التقديرية", [
        table(["رقم القلاب / الشاحنة", "عدد الرحلات", "حمولة الرحلة التقديرية (م³)", "الكمية التقديرية (م³)", "مراجع التذاكر"]),
        number("total_trips", "إجمالي عدد الرحلات"),
        number("estimated_haul_volume_m3", "إجمالي كمية الترحيل التقديرية (م³)"),
      ], "الكمية هنا = عدد الرحلات × الحمولة التقديرية للرحلة. لا تمثل وزنًا فعليًا أو كمية معتمدة أو حجم حفر في موضعه."),
      section("التحقق وتقدير التكلفة", [
        number("haul_rate_per_m3", "تكلفة نقل م³ تقديرية (ر.س)", true),
        number("estimated_haul_cost", "تكلفة النقل التقديرية (ر.س)", true),
        number("ticket_verified_m3", "كمية مثبتة بالتذاكر / الوزن (م³) عند التوفر"),
        text("ticket_summary_ref", "مرجع كشف التذاكر / الميزان"),
        text("disposal_permit_ref", "مرجع تصريح المرادم / وجهة التفريغ"),
        text("excavation_log_ref", "مرجع سجل الحفر المستقل"),
        area("haul_notes", "فروقات الحمولة أو رفض الشحنات أو الانتظار والملاحظات"),
      ], "أي تحويل من أوزان التذاكر إلى م³ يتطلب كثافة/معاملًا موثقًا؛ لا يجري التحويل تلقائيًا."),
      attachments("hauling", ["تذاكر النقل", "سجل الميزان", "إذن دخول المرادم", "أوامر التشغيل", "صور الشحن"]),
      acknowledgement("hauling_log", "توثيق سجل رحلات الترحيل — توقيع اختياري"),
    ],
    notice: "هذا سجل تشغيلي مستقل، والكميات المصرح بها للمستخلص تخضع لمستندات القياس والعقد؛ لا يوجد ربط تلقائي بتقرير الحفر.",
  },
  {
    id: "project-daily-progress",
    code: "PRJ-DP-03",
    title: "تقرير الإنتاجية والتقدم اليومي للمشروع",
    description: "مقارنة المخطط والمنفذ والكمية التراكمية، مع مؤشرات نسبة الإنجاز وتكلفة الوحدة المباشرة",
    category: "projects",
    signatures: [],
    sections: [
      section("هوية المشروع وبند العمل", [
        text("project_name", "اسم المشروع / رقم العقد"),
        date("work_date", "تاريخ التقرير"),
        text("site_location", "الموقع / منطقة العمل"),
        text("boq_item_ref", "بند العقد / جدول الكميات"),
        text("activity", "نوع النشاط"),
        choice("unit", "وحدة القياس", ["م³", "م²", "م ط", "طن", "رحلة", "عدد"]),
        text("supervisor_name", "المشرف / معد التقرير"),
      ]),
      section("المخطط والمنفذ", [
        number("contract_quantity", "إجمالي كمية العقد لهذا البند"),
        number("completed_before", "الكمية المنجزة قبل اليوم"),
        number("planned_today", "الكمية المخططة لليوم"),
        number("actual_today", "الكمية المنفذة اليوم"),
        number("cumulative_completed", "إجمالي المنجز حتى اليوم"),
        number("remaining_quantity", "الكمية المتبقية من العقد"),
        number("daily_variance_quantity", "انحراف اليوم: المنفذ ناقص المخطط"),
        number("completion_percent", "نسبة إنجاز البند (%)"),
        text("daily_measurement_ref", "مرجع محضر القياس / اليوميات"),
      ], "قياس الإنجاز هنا للأغراض التشغيلية. لا يفسر التغييرات التعاقدية أو الأوامر التغييرية تلقائيًا."),
      section("الأسعار والتكاليف", [
        number("unit_rate", "السعر التعاقدي للوحدة (ر.س)", true),
        number("estimated_completed_value", "قيمة المنجز التقديرية قبل الضريبة (ر.س)", true),
        number("daily_direct_cost", "التكاليف المباشرة الفعلية لليوم (ر.س)", true),
        number("daily_cost_per_unit", "التكلفة المباشرة للوحدة المنفذة اليوم (ر.س)", true),
        text("equipment_log_ref", "مرجع سجلات تشغيل المعدات"),
        text("haul_log_ref", "مرجع الترحيل"),
        area("progress_notes", "أسباب الانحراف والتحديات والالتزامات المقبلة"),
      ], "القيمة التعاقدية المقدرة ليست إيرادًا معترفًا به ولا مستخلصًا معتمدًا. تكلفة الوحدة لا تشمل التكاليف غير المباشرة إلا إذا أُدرجت صراحةً."),
      attachments("progress", ["التقرير المساحي", "يومية الموقع", "كشف إنتاج المعدات", "محضر الاستلام", "برنامج العمل"]),
      acknowledgement("progress_log", "توثيق تقرير التقدم اليومي — توقيع اختياري"),
    ],
    notice: "ينشأ ويُطبع التقرير مباشرة دون إحالة تلقائية إلى موظفين أو إنشاء اعتماد إلكتروني؛ جميع الروابط إلى تقارير أخرى مراجع نصية اختيارية.",
  },
];

/** The one documented attestation is optional and does not route a task to anyone. */
const owner: Record<string, { owner: FormPolicy["owner"]; sensitivity: FormPolicy["sensitivity"]; readers: FormPolicy["readers"] }> = {
  "equipment-daily-log": { owner: "fleet", sensitivity: "internal", readers: ["fleet", "operations", "projects"] },
  "excavation-daily-measurement": { owner: "projects", sensitivity: "internal", readers: ["projects", "operations"] },
  "hauling-daily-log": { owner: "operations", sensitivity: "internal", readers: ["operations", "projects"] },
  "project-daily-progress": { owner: "projects", sensitivity: "financial", readers: ["projects", "finance", "operations"] },
};

export const constructionPolicies: FormPolicy[] = constructionForms.map((form) => ({
  id: form.id,
  ...owner[form.id]!,
  evidence: ["يومية الموقع", "مراجع القياس والتوثيق حسب الحاجة"],
  approvals: [{ id: "stage_1", title: form.sections.find((item) => item.approval)!.title }],
  outcomes: ["سجل موثق", "سجل يحتاج تصحيحًا"],
}));

export const constructionNumbering = {
  "equipment-daily-log": { prefix: "FLT-EQ", label: "رقم سجل تشغيل المعدة", labelEn: "Equipment Daily Log No." },
  "excavation-daily-measurement": { prefix: "PRJ-EX", label: "رقم سجل قياس الحفر", labelEn: "Excavation Measurement No." },
  "hauling-daily-log": { prefix: "OPS-HL", label: "رقم سجل رحلات الترحيل", labelEn: "Daily Haul Log No." },
  "project-daily-progress": { prefix: "PRJ-DP", label: "رقم تقرير الإنتاجية اليومي", labelEn: "Project Progress No." },
} as const;
