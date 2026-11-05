import type { FormDef, FormField, FormSection } from "@/lib/forms";
import type { FormPolicy } from "@/lib/form-policies";

/** Complete bilingual definitions for forms added after the base catalogue. Browser-safe. */
const text = (name: string, label: string, labelEn: string, full = false): FormField => ({ name, label, labelEn, type: "text", full });
const num = (name: string, label: string, labelEn: string, monetary = false): FormField => ({ name, label, labelEn, type: "number", monetary });
const date = (name: string, label: string, labelEn: string): FormField => ({ name, label, labelEn, type: "date" });
const area = (name: string, label: string, labelEn: string, rows = 3): FormField => ({ name, label, labelEn, type: "textarea", full: true, rows });
const select = (name: string, label: string, labelEn: string, options: string[], optionsEn: string[]): FormField => ({ name, label, labelEn, type: "select", full: true, options, optionsEn });
const table = (name: string, label: string, labelEn: string, columns: string[], columnsEn: string[], rows = 5, monetary = false): FormField => ({ name, label, labelEn, type: "table", columns, columnsEn, rows, full: true, monetary });
const sec = (title: string, titleEn: string, fields: FormField[]): FormSection => ({ title, titleEn, fields });
const docs = (name: string, options: string[], optionsEn: string[]): FormSection => ({
  title: "المستندات المؤيدة والإقرار", titleEn: "Supporting documents and declaration", supportingDocuments: true, fields: [
    { name: `${name}_attachments`, label: "المرفقات", labelEn: "Attachments", type: "checkboxes", full: true, options, optionsEn },
    num(`${name}_attachment_count`, "عدد المرفقات", "Number of attachments"),
    text(`${name}_attachment_other`, "مرفقات أخرى", "Other attachments"),
    area(`${name}_declaration`, "إقرار مقدم النموذج بصحة البيانات", "Submitter declaration of accuracy", 2),
  ],
});
const signoff = (name: string, title: string, titleEn: string, options = ["اعتماد", "اعتماد مشروط", "إعادة للاستكمال", "رفض"], optionsEn = ["Approve", "Conditional approval", "Return for completion", "Reject"]): FormSection => ({
  title, titleEn, page: 2, approval: true, fields: [
    select(`${name}_decision`, "القرار / التوصية", "Decision / recommendation", options, optionsEn),
    area(`${name}_notes`, "الملاحظات والتوجيهات", "Notes and instructions", 2),
    text(`${name}_name`, "اسم الموقّع", "Signer name"),
    { ...text(`${name}_capacity`, "صفة الموقّع / المسمى الوظيفي", "Signer capacity / title"), placeholder: title },
    text(`${name}_signature`, "التوقيع", "Signature"),
    date(`${name}_date`, "التاريخ", "Date"),
  ],
});
const employee = (prefix = ""): FormSection => sec("بيانات الموظف", "Employee details", [
  text(`${prefix}employee_name`, "اسم الموظف", "Employee name"), text(`${prefix}employee_id`, "الرقم الوظيفي", "Employee ID"),
  text(`${prefix}job_title`, "المسمى الوظيفي", "Job title"), text(`${prefix}department`, "الإدارة / القسم", "Department"),
  text(`${prefix}direct_manager`, "المدير المباشر", "Direct manager"), date(`${prefix}hire_date`, "تاريخ الالتحاق", "Joining date"),
]);
const rating = ["ممتاز", "جيد جدًا", "جيد", "مقبول", "ضعيف"];
const ratingEn = ["Excellent", "Very good", "Good", "Acceptable", "Weak"];

export const additionalForms: FormDef[] = [
  {
    id: "performance-appraisal", code: "HR-PA-21", category: "hr",
    title: "تقييم الأداء الوظيفي", titleEn: "Employee Performance Appraisal",
    description: "تقييم دوري لأداء الموظف بالأهداف والكفاءات وخطة التطوير", descriptionEn: "Periodic appraisal of objectives, competencies and development plan",
    notice: "يُناقش التقييم مع الموظف قبل اعتماده، ويحق له تدوين ملاحظاته.", noticeEn: "The appraisal is discussed with the employee before approval; the employee may record comments.",
    signatures: ["الموظف", "المدير المباشر", "الموارد البشرية"], signaturesEn: ["Employee", "Direct manager", "Human Resources"],
    sections: [
      employee(),
      sec("فترة التقييم", "Appraisal period", [
        select("appraisal_type", "نوع التقييم", "Appraisal type", ["سنوي", "نصف سنوي", "نهاية مشروع", "استثنائي"], ["Annual", "Semi-annual", "Project end", "Exceptional"]),
        date("period_from", "من تاريخ", "Period from"), date("period_to", "إلى تاريخ", "Period to"), date("meeting_date", "تاريخ جلسة التقييم", "Review meeting date"),
      ]),
      sec("الأهداف ونسبة الإنجاز", "Objectives and achievement", [
        table("objectives", "الأهداف المعتمدة", "Agreed objectives", ["الهدف", "الوزن %", "المستهدف", "المحقق", "التقدير"], ["Objective", "Weight %", "Target", "Achieved", "Rating"], 5),
      ]),
      sec("الكفاءات السلوكية والمهنية", "Behavioural and professional competencies", [
        select("competency_quality", "جودة العمل ودقته", "Quality and accuracy", rating, ratingEn),
        select("competency_discipline", "الانضباط والالتزام بالمواعيد", "Discipline and punctuality", rating, ratingEn),
        select("competency_teamwork", "العمل الجماعي والتعاون", "Teamwork and cooperation", rating, ratingEn),
        select("competency_safety", "الالتزام بالسلامة والإجراءات", "Safety and procedure compliance", rating, ratingEn),
        select("overall_rating", "التقدير العام", "Overall rating", rating, ratingEn),
      ]),
      sec("خطة التطوير والتوصية", "Development plan and recommendation", [
        area("strengths", "نقاط القوة", "Strengths", 2), area("improvement_areas", "مجالات التحسين", "Areas for improvement", 2),
        area("training_needs", "الاحتياجات التدريبية", "Training needs", 2),
        select("appraisal_recommendation", "التوصية", "Recommendation", ["استمرار", "ترقية / علاوة", "خطة تحسين أداء", "نقل / إعادة تكليف"], ["Continue", "Promotion / increment", "Performance improvement plan", "Transfer / reassignment"]),
        area("employee_comments", "ملاحظات الموظف", "Employee comments", 2),
      ]),
      docs("appraisal", ["بطاقة الأهداف", "تقارير الإنجاز", "سجل الحضور", "شهادات تدريب"], ["Objectives card", "Achievement reports", "Attendance record", "Training certificates"]),
      signoff("appraisal_manager", "المدير المباشر — إعداد التقييم", "Direct manager — appraisal preparation"),
      signoff("appraisal_hr", "الموارد البشرية — المراجعة والاعتماد", "Human Resources — review and approval"),
    ],
  },
  {
    id: "training-request", code: "HR-TR-22", category: "hr",
    title: "طلب تدريب وتطوير", titleEn: "Training and Development Request",
    description: "طلب التحاق ببرنامج تدريبي مع التكلفة والأثر المتوقع", descriptionEn: "Request to attend a training programme with cost and expected impact",
    notice: "يلتزم المتدرب بتقديم شهادة الحضور وتقرير نقل المعرفة بعد انتهاء البرنامج.", noticeEn: "The trainee must submit the attendance certificate and a knowledge-transfer report after the programme.",
    signatures: ["الموظف", "المدير المباشر", "الموارد البشرية"], signaturesEn: ["Employee", "Direct manager", "Human Resources"],
    sections: [
      employee("trainee_"),
      sec("بيانات البرنامج التدريبي", "Training programme", [
        text("program_name", "اسم البرنامج", "Programme name", true), text("provider", "الجهة المقدمة", "Training provider"),
        select("delivery_mode", "طريقة التدريب", "Delivery mode", ["حضوري", "عن بُعد", "داخل الشركة", "خارج المملكة"], ["In person", "Remote", "In-house", "Abroad"]),
        date("training_from", "تاريخ البداية", "Start date"), date("training_to", "تاريخ النهاية", "End date"), num("training_hours", "عدد الساعات", "Training hours"),
      ]),
      sec("المبررات والأثر المتوقع", "Justification and expected impact", [
        area("training_reason", "مبرر الاحتياج التدريبي", "Training need justification", 2),
        area("expected_outcome", "المهارات والنتائج المتوقعة", "Expected skills and outcomes", 2),
        text("linked_appraisal", "مرجع تقييم الأداء المرتبط", "Linked appraisal reference"),
      ]),
      sec("التكلفة والتمويل", "Cost and funding", [
        num("course_fee", "رسوم البرنامج", "Programme fee", true), num("travel_cost", "تكاليف السفر والإقامة", "Travel and accommodation", true),
        num("training_total", "إجمالي التكلفة", "Total cost", true), text("training_budget", "بند ميزانية التدريب", "Training budget line"),
        select("bond_required", "اتفاقية التزام بالخدمة", "Service commitment agreement", ["مطلوبة", "غير مطلوبة"], ["Required", "Not required"]),
      ]),
      docs("training", ["كتيب البرنامج", "عرض السعر", "خطة التطوير", "اتفاقية الالتزام"], ["Programme brochure", "Price quotation", "Development plan", "Commitment agreement"]),
      signoff("training_manager", "المدير المباشر — التوصية", "Direct manager — recommendation"),
      signoff("training_hr", "الموارد البشرية — التدريب والتطوير", "Human Resources — training and development"),
      signoff("training_finance", "الإدارة المالية — تأكيد الميزانية", "Finance — budget confirmation"),
    ],
  },
  {
    id: "employee-data-change", code: "HR-DC-23", category: "hr",
    title: "طلب تحديث بيانات موظف", titleEn: "Employee Data Change Request",
    description: "تحديث البيانات الشخصية أو البنكية أو الوظيفية في سجل الموظف", descriptionEn: "Update personal, bank or job details in the employee record",
    notice: "لا يُعتمد تغيير الحساب البنكي إلا بخطاب أو شهادة آيبان صادرة من البنك.", noticeEn: "Bank account changes require an IBAN letter or certificate issued by the bank.",
    signatures: ["الموظف", "الموارد البشرية"], signaturesEn: ["Employee", "Human Resources"],
    sections: [
      employee("change_"),
      sec("نوع التحديث", "Change type", [
        select("change_type", "البيانات المطلوب تحديثها", "Data to update", ["بيانات شخصية", "عنوان وتواصل", "حساب بنكي", "مرافقون / عائلة", "بيانات وظيفية"], ["Personal details", "Address and contact", "Bank account", "Dependants / family", "Job details"]),
        date("effective_date", "تاريخ السريان", "Effective date"),
      ]),
      sec("البيانات الحالية والجديدة", "Current and new details", [
        table("data_changes", "تفاصيل التعديل", "Change details", ["الحقل", "البيان الحالي", "البيان الجديد", "المستند المؤيد"], ["Field", "Current value", "New value", "Supporting document"], 5),
      ]),
      sec("البيانات البنكية الجديدة", "New bank details", [
        text("bank_name", "اسم البنك", "Bank name"), text("iban", "رقم الآيبان", "IBAN"), text("account_holder", "اسم صاحب الحساب", "Account holder"),
        area("change_reason", "سبب التحديث", "Reason for change", 2),
      ]),
      docs("change", ["صورة الهوية / الإقامة", "شهادة الآيبان", "عقد / مستند رسمي", "سجل الأسرة"], ["ID / Iqama copy", "IBAN certificate", "Contract / official document", "Family record"]),
      signoff("change_hr", "الموارد البشرية — التحقق والتحديث", "Human Resources — verification and update", ["تم التحديث", "إعادة للاستكمال", "رفض"], ["Updated", "Return for completion", "Reject"]),
    ],
  },
  {
    id: "budget-request", code: "FIN-BR-07", category: "finance",
    title: "طلب اعتماد ميزانية / مناقلة", titleEn: "Budget Approval / Transfer Request",
    description: "طلب ميزانية جديدة أو مناقلة بين بنود الميزانية مع المبررات", descriptionEn: "New budget or transfer between budget lines with justification",
    notice: "لا يُلتزم بأي مصروف قبل اعتماد الميزانية أو المناقلة.", noticeEn: "No expense may be committed before the budget or transfer is approved.",
    signatures: ["مدير الإدارة الطالبة", "التخطيط وضبط التكاليف", "الإدارة المالية", "الرئيس التنفيذي"], signaturesEn: ["Requesting manager", "Cost control", "Finance", "CEO"],
    sections: [
      sec("بيانات الطلب", "Request details", [
        text("budget_department", "الإدارة الطالبة", "Requesting department"), text("budget_cost_center", "مركز التكلفة / المشروع", "Cost centre / project"),
        select("budget_request_type", "نوع الطلب", "Request type", ["ميزانية جديدة", "زيادة بند", "مناقلة بين بنود", "تخفيض"], ["New budget", "Line increase", "Transfer between lines", "Reduction"]),
        text("fiscal_year", "السنة المالية", "Fiscal year"),
      ]),
      sec("بنود الميزانية", "Budget lines", [
        table("budget_lines", "البنود المطلوبة", "Requested lines", ["البند", "المعتمد الحالي", "المصروف حتى تاريخه", "المطلوب", "الرصيد بعد الطلب"], ["Line", "Current approved", "Spent to date", "Requested", "Balance after"], 5, true),
        num("budget_total", "إجمالي المبلغ المطلوب", "Total requested", true),
      ]),
      sec("مصدر التمويل في المناقلة", "Transfer funding source", [
        text("source_line", "البند المنقول منه", "Source line"), num("source_available", "الرصيد المتاح بالبند", "Available in source line", true),
        num("transfer_amount", "مبلغ المناقلة", "Transfer amount", true),
      ]),
      sec("المبررات والأثر", "Justification and impact", [
        area("budget_reason", "مبررات الطلب", "Justification", 3), area("budget_impact", "أثر عدم الاعتماد على الأعمال", "Impact if not approved", 2),
      ]),
      docs("budget", ["تقرير المصروف الفعلي", "عروض أسعار", "خطة المشروع", "مراسلات"], ["Actual spending report", "Quotations", "Project plan", "Correspondence"]),
      signoff("budget_control", "التخطيط وضبط التكاليف — المراجعة", "Cost control — review"),
      signoff("budget_finance", "الإدارة المالية — التحقق", "Finance — verification"),
      signoff("budget_ceo", "الرئيس التنفيذي — الاعتماد", "CEO — approval"),
    ],
  },
  {
    id: "debit-credit-note", code: "FIN-DN-08", category: "finance",
    title: "إشعار مدين / دائن", titleEn: "Debit / Credit Note",
    description: "إصدار إشعار مدين أو دائن لعميل أو مورد مع أثر الضريبة", descriptionEn: "Issue a debit or credit note to a customer or supplier with VAT impact",
    notice: "يُربط الإشعار بالفاتورة الأصلية ويُصدر إلكترونيًا وفق متطلبات الفوترة.", noticeEn: "The note must reference the original invoice and be issued electronically per e-invoicing rules.",
    signatures: ["المحاسب", "رئيس الحسابات", "المدير المالي"], signaturesEn: ["Accountant", "Chief accountant", "Finance manager"],
    sections: [
      sec("بيانات الإشعار", "Note details", [
        select("note_type", "نوع الإشعار", "Note type", ["إشعار مدين", "إشعار دائن"], ["Debit note", "Credit note"]),
        select("party_type", "الطرف", "Party", ["عميل", "مورد"], ["Customer", "Supplier"]),
        text("party_name", "اسم الطرف", "Party name"), text("party_vat", "الرقم الضريبي", "VAT number"), date("note_date", "تاريخ الإشعار", "Note date"),
      ]),
      sec("الفاتورة الأصلية", "Original invoice", [
        text("original_invoice", "رقم الفاتورة الأصلية", "Original invoice no."), date("original_invoice_date", "تاريخ الفاتورة", "Invoice date"),
        num("original_invoice_amount", "قيمة الفاتورة", "Invoice amount", true),
      ]),
      sec("البنود والقيم", "Lines and values", [
        table("note_lines", "بنود الإشعار", "Note lines", ["الوصف", "الكمية", "سعر الوحدة", "القيمة"], ["Description", "Quantity", "Unit price", "Amount"], 4, true),
        num("note_net", "الصافي قبل الضريبة", "Net before VAT", true), num("note_vat_rate", "نسبة الضريبة %", "VAT rate %"),
        num("note_vat", "ضريبة القيمة المضافة", "VAT", true), num("note_total", "الإجمالي", "Total", true),
      ]),
      sec("السبب والمعالجة", "Reason and treatment", [
        select("note_reason", "سبب الإشعار", "Reason", ["مرتجع", "خصم لاحق", "تصحيح سعر / كمية", "غرامة / مطالبة"], ["Return", "Subsequent discount", "Price / quantity correction", "Penalty / claim"]),
        area("note_explanation", "شرح السبب", "Explanation", 2), text("ledger_account", "الحساب المحاسبي", "Ledger account"),
      ]),
      docs("note", ["الفاتورة الأصلية", "محضر المرتجع", "مراسلات الطرف", "اتفاقية الخصم"], ["Original invoice", "Return note", "Party correspondence", "Discount agreement"]),
      signoff("note_chief", "رئيس الحسابات — المراجعة", "Chief accountant — review"),
      signoff("note_finance", "المدير المالي — الاعتماد", "Finance manager — approval"),
    ],
  },
  {
    id: "supplier-evaluation", code: "PRC-SE-07", category: "procurement",
    title: "تقييم أداء مورد", titleEn: "Supplier Performance Evaluation",
    description: "تقييم دوري للمورد في الجودة والالتزام والسعر والخدمة", descriptionEn: "Periodic supplier evaluation for quality, delivery, price and service",
    notice: "يُستخدم التقييم لتحديث قائمة الموردين المعتمدين.", noticeEn: "The evaluation updates the approved supplier list.",
    signatures: ["المشتريات", "الجهة المستفيدة", "مدير المشتريات"], signaturesEn: ["Procurement", "User department", "Procurement manager"],
    sections: [
      sec("بيانات المورد", "Supplier details", [
        text("supplier_name", "اسم المورد", "Supplier name"), text("supplier_cr", "السجل التجاري", "CR number"),
        text("supply_category", "فئة التوريد", "Supply category"), date("evaluation_from", "فترة التقييم من", "Period from"), date("evaluation_to", "إلى", "To"),
      ]),
      sec("حجم التعامل", "Business volume", [
        num("orders_count", "عدد أوامر الشراء", "Purchase orders"), num("orders_value", "قيمة التعامل", "Business value", true),
        num("late_deliveries", "عدد التوريدات المتأخرة", "Late deliveries"), num("rejected_deliveries", "عدد التوريدات المرفوضة", "Rejected deliveries"),
      ]),
      sec("معايير التقييم", "Evaluation criteria", [
        select("score_quality", "جودة المنتج / الخدمة", "Product / service quality", rating, ratingEn),
        select("score_delivery", "الالتزام بمواعيد التوريد", "On-time delivery", rating, ratingEn),
        select("score_price", "تنافسية الأسعار", "Price competitiveness", rating, ratingEn),
        select("score_service", "خدمة ما بعد البيع والتجاوب", "After-sales and responsiveness", rating, ratingEn),
        select("score_compliance", "الالتزام بالسلامة والمستندات", "Safety and documentation compliance", rating, ratingEn),
      ]),
      sec("النتيجة والتوصية", "Result and recommendation", [
        select("supplier_decision", "التوصية", "Recommendation", ["معتمد", "معتمد بشروط تحسين", "تحت المراقبة", "إيقاف التعامل"], ["Approved", "Approved with improvement", "Under watch", "Suspend"]),
        area("supplier_notes", "الملاحظات والإجراءات التصحيحية", "Notes and corrective actions", 2),
      ]),
      docs("supplier", ["تقارير الاستلام", "شكاوى الجودة", "شهادات المورد", "سجل الأوامر"], ["Receipt reports", "Quality complaints", "Supplier certificates", "Order log"]),
      signoff("supplier_user", "الجهة المستفيدة — تقييم الأداء", "User department — performance review"),
      signoff("supplier_manager", "مدير المشتريات — الاعتماد", "Procurement manager — approval"),
    ],
  },
  {
    id: "administrative-decision", code: "ADM-AD-04", category: "admin",
    title: "قرار إداري", titleEn: "Administrative Decision",
    description: "قرار إداري ثنائي اللغة للتكليف أو التعيين في منصب مع جهة الإشراف وتاريخ السريان", descriptionEn: "Bilingual administrative decision for assignment with supervision and effective date",
    notice: "يُعمَّم القرار بعد اعتماده من الرئيس التنفيذي.", noticeEn: "The decision is circulated after CEO approval.",
    signatures: [], signaturesEn: [],
    sections: [
      sec("بيانات المكلَّف", "Appointee details", [
        text("employee_name", "اسم الموظف", "Employee name"), text("employee_name_en", "الاسم بالإنجليزية", "Name in English"),
        text("employee_id", "الرقم الوظيفي", "Employee ID"),
      ]),
      sec("المنصب المكلَّف به", "Assigned position", [
        text("assigned_position", "المنصب / التكليف", "Assigned position"), text("assigned_position_en", "المنصب بالإنجليزية", "Position in English"),
      ]),
      sec("الإشراف والسريان", "Supervision and effect", [
        text("supervisor", "جهة الإشراف المباشر", "Direct supervisor"), text("supervisor_en", "جهة الإشراف بالإنجليزية", "Supervisor in English"),
        date("effective_date", "تاريخ السريان", "Effective date"),
      ]),
      sec("التعميم", "Circulation", [area("decision_notes", "ملاحظات إضافية", "Additional notes", 2)]),
      docs("decision", ["صورة الهوية", "السيرة الذاتية", "الهيكل التنظيمي", "مذكرة الترشيح"], ["ID copy", "CV", "Organization chart", "Nomination memo"]),
      { ...signoff("decision_ceo", "يعتمد — الرئيس التنفيذي", "Approved — CEO"), page: 1 },
    ],
  },
];

const approvals = (form: FormDef) => form.sections.filter((s) => s.approval).map((s, i) => ({ id: `stage_${i + 1}`, title: s.title }));
const byId = new Map(additionalForms.map((f) => [f.id, f]));
const policy = (id: string, owner: FormPolicy["owner"], sensitivity: FormPolicy["sensitivity"], evidence: string[], outcomes: string[], readers: FormPolicy["readers"]): FormPolicy =>
  ({ id, owner, sensitivity, evidence, approvals: approvals(byId.get(id)!), outcomes, readers });

export const additionalPolicies: FormPolicy[] = [
  policy("performance-appraisal", "hr", "personal", ["بطاقة الأهداف", "تقارير الإنجاز"], ["اعتماد التقييم", "إعادة للمراجعة"], ["hr", "management"]),
  policy("training-request", "hr", "internal", ["كتيب البرنامج", "عرض السعر"], ["اعتماد التدريب", "تأجيل", "رفض"], ["hr", "finance", "management"]),
  policy("employee-data-change", "hr", "personal", ["مستند رسمي مؤيد"], ["تحديث السجل", "إعادة للاستكمال", "رفض"], ["hr"]),
  policy("budget-request", "finance", "financial", ["تقرير المصروف الفعلي", "مبررات الطلب"], ["اعتماد الميزانية", "اعتماد جزئي", "رفض"], ["finance", "management", "projects"]),
  policy("debit-credit-note", "finance", "financial", ["الفاتورة الأصلية", "مستند السبب"], ["إصدار الإشعار", "إعادة للتصحيح"], ["finance"]),
  policy("supplier-evaluation", "procurement", "commercial", ["تقارير الاستلام", "سجل الأوامر"], ["تحديث قائمة الموردين", "إجراء تصحيحي"], ["procurement", "management"]),
  policy("administrative-decision", "admin", "internal", ["مذكرة الترشيح"], ["إصدار القرار", "إعادة للمراجعة"], ["admin", "management", "hr"]),
];

export const additionalNumbering = {
  "performance-appraisal": { prefix: "HR-PA", label: "رقم التقييم", labelEn: "Appraisal No." },
  "training-request": { prefix: "HR-TR", label: "رقم طلب التدريب", labelEn: "Training Request No." },
  "employee-data-change": { prefix: "HR-DC", label: "رقم طلب التحديث", labelEn: "Data Change No." },
  "budget-request": { prefix: "FIN-BR", label: "رقم طلب الميزانية", labelEn: "Budget Request No." },
  "debit-credit-note": { prefix: "FIN-DN", label: "رقم الإشعار", labelEn: "Note No." },
  "supplier-evaluation": { prefix: "PRC-SE", label: "رقم التقييم", labelEn: "Evaluation No." },
  "administrative-decision": { prefix: "ADM-AD", label: "رقم القرار", labelEn: "Decision No." },
} as const;

export const additionalFormIds = additionalForms.map((form) => form.id);
