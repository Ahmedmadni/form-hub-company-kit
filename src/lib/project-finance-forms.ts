import type { FormDef, FormField, FormSection } from "@/lib/forms";
import type { FormPolicy } from "@/lib/form-policies";

/** Independent cost, quantity and subcontractor statements. No workflow engine. */
const text = (name: string, label: string): FormField => ({ name, label, type: "text" });
const num = (name: string, label: string, monetary = false): FormField =>
  ({ name, label, type: "number", monetary });
const date = (name: string, label: string): FormField => ({ name, label, type: "date" });
const area = (name: string, label: string): FormField => ({ name, label, type: "textarea", rows: 3, full: true });
const choice = (name: string, label: string, options: string[]): FormField =>
  ({ name, label, type: "select", options, full: true });
const lines = (columns: string[]): FormField =>
  ({ name: "items", label: "بنود السجل", type: "table", full: true, columns, rows: 3 });
const references = (name: string, label: string, columns: string[]): FormField =>
  ({ name, label, type: "table", full: true, columns, rows: 1 });
const section = (title: string, fields: FormField[], note?: string): FormSection =>
  ({ title, fields, ...(note ? { note } : {}) });

const supporting = (prefix: string, options: string[]): FormSection => ({
  title: "مستندات التوثيق والإسناد",
  supportingDocuments: true,
  fields: [
    { name: prefix + "_attachments", label: "أنواع المستندات", type: "checkboxes", options, full: true },
    num(prefix + "_attachment_count", "عدد الملفات / المرفقات"),
    text(prefix + "_attachment_ref", "مرجع المرفقات أو الحفظ"),
  ],
});

/** Signature is voluntary documentation inside this form; no handoff or recipient. */
const attestation = (prefix: string, title: string): FormSection => ({
  title, approval: true, page: 2,
  fields: [
    text(prefix + "_name", "اسم مُوثق التقرير"),
    { ...text(prefix + "_capacity", "الصفة / المسمى الوظيفي"), placeholder: title },
    text(prefix + "_signature", "التوقيع"),
    date(prefix + "_date", "تاريخ التوثيق"),
  ],
});

export const projectFinanceForms: FormDef[] = [
  {
    id: "subcontractor-certificate",
    code: "FIN-SC-10",
    title: "كشف مستخلص مقاول باطن — حساب أعمال الفترة",
    description: "بنود الأعمال الموثقة، فروق الكميات التراكمية، الاستقطاعات والاستردادات مع فصل الضريبة المستندية عن الحساب التقديري",
    category: "finance",
    signatures: [],
    sections: [
      section("بيانات العقد والمقاول", [
        text("project_name", "اسم المشروع / مركز التكلفة"),
        text("project_id", "معرف المشروع الثابت"),
        text("subcontractor_name", "اسم مقاول الباطن"),
        text("subcontract_reference", "رقم عقد / أمر إسناد المقاول"),
        text("subcontractor_vat_id", "الرقم الضريبي للمقاول (إن وجد)"),
        text("certificate_period", "فترة الأعمال / رقم المستخلص"),
        date("period_start", "تاريخ بداية الفترة"),
        date("period_end", "تاريخ نهاية الفترة"),
        text("boq_measurement_ref", "محضر قياس الكميات / مرجع الإثبات"),
        text("prior_certificate_ref", "مرجع المستخلص السابق"),
        date("prior_period_start", "بداية فترة المستخلص السابق"),
        date("prior_period_end", "نهاية فترة المستخلص السابق"),
      ]),
      section("بيان كميات الأعمال وقيمة الفترة", [
        lines(["البند / وصف العمل", "الوحدة", "كمية العقد", "الكمية السابقة الموثقة", "الكمية التراكمية الموثقة", "سعر الوحدة (ر.س)", "قيمة أعمال الفترة (ر.س)", "رقم بند BOQ"]),
        num("period_gross", "قيمة أعمال الفترة قبل الحسميات (ر.س)", true),
      ], "قيمة السطر = (الكمية التراكمية الموثقة - الكمية السابقة الموثقة) × سعر الوحدة. تُقرب قيمة كل سطر إلى هللتين قبل جمع إجمالي الفترة؛ لا يُخصم المستخلص السابق مرة ثانية."),
      section("مراجع القياس والتغيير لكل بند", [
        references("item_references", "مراجع بنود المستخلص", ["رقم بند BOQ", "مرجع محضر القياس", "أمر التغيير", "كمية العقد المعدلة", "سعر التغيير (ر.س)"]),
      ], "القيم المعدلة مستندية اختيارية وليست إجماليات مشتقة؛ عند وجود تغيير أدخل كمية العقد وسعر الوحدة النافذين في جدول الأعمال أيضًا، وستظهر أي فروق في المراجعة."),
      section("الحسميات والاستردادات", [
        num("retention_rate", "نسبة حجز الضمان للفترة (%)"),
        num("retention_amount", "حجز الضمان الحالي (ر.س)", true),
        num("advance_recovery", "استرداد الدفعة المقدمة لهذه الفترة (ر.س)", true),
        num("other_deductions", "حسميات إضافية مثبتة للفترة (ر.س)", true),
        num("net_before_vat", "صافي الفترة قبل إضافة الضريبة (ر.س)", true),
        area("deduction_justification", "تفاصيل الحسميات وأسانيدها"),
        references("deduction_references", "أسانيد الحسميات", ["معرف الحسم الثابت", "مرجع المستند", "نوع الحسم", "مبلغ الحسم (ر.س)"]),
      ], "الاحتجاز والاسترداد هنا للفترة الحالية فقط. تأكد من عدم تكرار خصم مبالغ سبق إدراجها في مستخلصات سابقة."),
      section("الضريبة وصافي الدفع — بيانات مستندية", [
        num("invoice_vat_amount", "قيمة الضريبة المثبتة بالفاتورة (ر.س)", true),
        num("period_payable", "الصافي الحسابي مع الضريبة (ر.س)", true),
        text("tax_invoice_ref", "مرجع الفاتورة الضريبية"),
        text("contract_deduction_ref", "مرجع بنود الحسم في العقد"),
        text("payment_reference", "مرجع طلب الصرف (إن وجد)"),
        area("certificate_notes", "الملاحظات والاستثناءات والتعديلات التعاقدية"),
      ], "الضريبة تُدخل من المستند بعد مراجعة المعالجة الضريبية؛ لا يفترض النظام تلقائيًا أنها 15% من الصافي. صافي الدفع حساب استرشادي لا يثبت استحقاقًا نهائيًا."),
      supporting("subcontract", ["محضر الكميات", "نسخة العقد", "المستخلص السابق", "الفاتورة الضريبية", "كشف الحسميات", "أمر تغيير"]),
      attestation("subcontract_record", "توثيق كشف مستخلص المقاول — توقيع اختياري"),
    ],
    notice: "الكشف حساب لفترة محددة وليس شهادة اعتماد أو أمر صرف. يجب التحقق من المستندات والالتزامات والتغيرات التعاقدية وضريبة القيمة المضافة وفق السياسة والعقد.",
  },
  {
    id: "boq-quantity-survey",
    code: "PRJ-BQ-04",
    title: "كشف حصر الكميات لبند من جدول الكميات",
    description: "حصر قطاعات البند الواحد بوحدة قياس موحدة، مع مقارنة السابق بالفترة والتراكمي وكمية العقد",
    category: "projects",
    signatures: [],
    sections: [
      section("المشروع والبند محل الحصر", [
        text("project_name", "اسم المشروع"),
        text("project_id", "معرف المشروع الثابت"),
        text("contract_reference", "رقم العقد / الإسناد"),
        date("period_start", "تاريخ بداية فترة الحصر"),
        date("period_end", "تاريخ نهاية فترة الحصر"),
        date("measurement_date", "تاريخ الحصر"),
        text("boq_item_ref", "رقم بند جدول الكميات (BOQ)"),
        text("boq_item_description", "وصف البند حسب العقد"),
        choice("measurement_unit", "وحدة قياس واحدة لجميع القطاعات", ["م³", "م²", "م ط", "طن", "عدد"]),
        num("contract_quantity", "كمية العقد لهذا البند (بنفس الوحدة)"),
        num("unit_rate", "سعر الوحدة التعاقدي (ر.س)", true),
        text("change_order_ref", "مرجع أمر التغيير (إن وجد)"),
        num("amended_contract_quantity", "كمية العقد المعدلة المستندية"),
        num("change_unit_rate", "سعر أمر التغيير (ر.س)", true),
        text("survey_method", "طريقة القياس / مرجع المحضر المساحي"),
        text("site_location", "القطاع العام / موقع المشروع"),
      ]),
      section("تفصيل الحصر للقطاعات", [
        lines(["القطاع / الموقع", "الكمية السابقة الموثقة", "كمية الفترة المقاسة", "التراكمي المحسوب", "مرجع الرفع"]),
      ], "تُجمع القطاعات لنفس بند BOQ ووحدة القياس فقط. تُقرب كمية كل قطاع إلى ثلاث منازل قبل التجميع؛ راجع دقة القياس المقررة بالعقد، ولا تخلط الوحدات المختلفة."),
      section("الملخص والمقارنة", [
        num("prior_quantity_total", "مجموع الكمية السابقة للقطاعات"),
        num("period_quantity_total", "مجموع كمية الفترة المقاسة"),
        num("cumulative_quantity_total", "التراكمي المحسوب للقطاعات"),
        num("quantity_remaining", "الفرق بين كمية العقد والتراكمي"),
        text("approved_quantity_ref", "مرجع الحصر الموقع / اعتماد المساح (إن وجد)"),
        area("survey_notes", "ملحوظات الفروق والقطاعات المستحدثة وأوامر التغيير"),
      ], "الحصر نموذج توثيقي للحساب ولا يشكل اعتمادًا للمستخلص أو إثبات دفع. قيمة الفرق السالبة تعني تجاوز كمية العقد وتحتاج مراجعة."),
      supporting("boq", ["محضر الرفع المساحي", "صور الموقع", "اسكتش القطاعات", "جدول الكميات", "أمر تغيير"]),
      attestation("boq_record", "توثيق كشف الحصر — توقيع اختياري"),
    ],
    notice: "نقل الحصر إلى المستخلص اختياري وصريح من ملف مرجعي محلي بعد مراجعة المشروع والعقد والبند والوحدة؛ لا توجد إحالة أو موافقة إلكترونية.",
  },
  {
    id: "project-cost-variance",
    code: "FIN-CV-11",
    title: "تقرير انحراف التكاليف ومراقبة موازنة المشروع",
    description: "موازنة كل بند والتكلفة الفعلية والالتزامات القائمة وتكلفة الإقفال المتوقعة مع بيان الوفر أو التجاوز",
    category: "finance",
    signatures: [],
    sections: [
      section("المشروع وفترة التقرير", [
        text("project_name", "المشروع / مركز التكلفة"),
        text("project_id", "معرف المشروع الثابت"),
        text("contract_reference", "رقم المشروع / العقد"),
        date("report_date", "تاريخ التقرير"),
        date("cutoff_date", "تاريخ قطع بيانات التكاليف"),
        text("budget_version", "نسخة الموازنة / آخر تعديل معتمد"),
        text("actual_source", "مصدر الفعليات (دفتر الأستاذ / تقرير المصروفات)"),
        text("commitment_source", "مصدر الالتزامات القائمة (أوامر شراء / عقود)"),
        text("remaining_source", "مصدر تقدير المتبقي غير الملتزم به"),
      ]),
      section("تقرير البنود المالية للموازنة", [
        lines(["بند التكلفة", "الموازنة (ر.س)", "الفعلي (ر.س)", "التزامات غير مصروفة (ر.س)", "أعمال متبقية غير ملتزم بها (ر.س)", "التكلفة المتوقعة عند الإقفال (ر.س)", "انحراف الموازنة (ر.س)"]),
      ], "التكلفة المتوقعة عند الإقفال = الفعلي + الالتزامات غير المصروفة + تقدير المتبقي غير الملتزم به. تُقرب مبالغ كل بند إلى هللتين للحفاظ على اتساق الملخص مع البنود؛ تجنب تكرار الالتزامات ضمن الفعلي."),
      section("تفصيل مصادر التكلفة للمراجعة", [
        references("cost_references", "مصادر بنود التكلفة", ["بند التكلفة (كما في الجدول)", "التصنيف: فعلي / التزام / متبقي", "معرف المستند", "معرف بند المصدر", "معرف نطاق الأعمال", "المبلغ (ر.س)", "تاريخ المصدر"]),
      ], "استخدم معرفات مستندية ثابتة ونطاق أعمال محددًا؛ تشابه الوصف وحده لا يثبت الازدواج. التفصيل للمطابقة فقط ولا يُضاف مرة ثانية إلى إجماليات التقرير."),
      section("ملخص حالة المشروع", [
        num("budget_total", "إجمالي الموازنة (ر.س)", true),
        num("actual_total", "التكلفة الفعلية المتراكمة (ر.س)", true),
        num("open_commitments_total", "إجمالي الالتزامات غير المصروفة (ر.س)", true),
        num("uncommitted_remaining_total", "تقدير الأعمال المتبقية غير الملتزم بها (ر.س)", true),
        num("forecast_total", "التكلفة المتوقعة عند الإقفال (ر.س)", true),
        num("budget_variance", "الانحراف المتوقع: الموازنة ناقص الإقفال (ر.س)", true),
        num("budget_variance_pct", "نسبة الانحراف المتوقع من الموازنة (%)"),
        area("action_plan", "أسباب الانحراف وإجراءات التحكم في التكلفة"),
      ], "الانحراف الموجب وفر متوقع، والسالب تجاوز متوقع. لا يشمل الإيرادات أو الذمم أو التدفقات النقدية إلا بقدر انعكاسها على البنود المدخلة."),
      supporting("cost", ["نسخة الموازنة", "تقرير الأستاذ العام", "كشوف الالتزامات", "أوامر التغيير", "تحديث توقع الإقفال"]),
      attestation("cost_record", "توثيق تقرير مراقبة التكاليف — توقيع اختياري"),
    ],
    notice: "لا يؤثر هذا التقرير على أرصدة النظام المالي آليًا، ولا ينفذ قيودًا محاسبية، ولا يمثل موافقة بالصرف أو تعديلًا معتمدًا للموازنة.",
  },
];

const policyById: Record<string, { owner: FormPolicy["owner"]; sensitivity: FormPolicy["sensitivity"]; readers: FormPolicy["readers"] }> = {
  "subcontractor-certificate": { owner: "finance", sensitivity: "financial", readers: ["finance", "projects"] },
  "boq-quantity-survey": { owner: "projects", sensitivity: "internal", readers: ["projects", "finance"] },
  "project-cost-variance": { owner: "finance", sensitivity: "financial", readers: ["finance", "projects", "management"] },
};

export const projectFinancePolicies: FormPolicy[] = projectFinanceForms.map((form) => ({
  id: form.id, ...policyById[form.id]!,
  evidence: ["المستندات الأصلية والحصر/الموازنة حسب النموذج"],
  approvals: [{ id: "stage_1", title: form.sections.find((item) => item.approval)!.title }],
  outcomes: ["تقرير موثق", "يحتاج إلى استكمال بيانات"],
}));

export const projectFinanceNumbering = {
  "subcontractor-certificate": { prefix: "FIN-SC", label: "رقم كشف مستخلص مقاول الباطن", labelEn: "Subcontractor Certificate No." },
  "boq-quantity-survey": { prefix: "PRJ-BQ", label: "رقم كشف حصر الكميات", labelEn: "BOQ Quantity Survey No." },
  "project-cost-variance": { prefix: "FIN-CV", label: "رقم تقرير انحراف التكاليف", labelEn: "Cost Variance No." },
} as const;
