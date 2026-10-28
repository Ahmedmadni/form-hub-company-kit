import type { FormDef, FormField, FormSection } from "@/lib/forms";

const text = (name: string, label: string, labelEn: string): FormField => ({ name, label, labelEn, type: "text" });
const date = (name: string, label: string, labelEn: string): FormField => ({ name, label, labelEn, type: "date" });
const money = (name: string, label: string, labelEn: string): FormField => ({ name, label, labelEn, type: "number", monetary: true });
const choice = (name: string, label: string, labelEn: string, options: string[], optionsEn: string[]): FormField => ({ name, label, labelEn, type: "select", options, optionsEn, full: true });
const section = (title: string, titleEn: string, fields: FormField[], note?: string, noteEn?: string): FormSection => ({ title, titleEn, fields, ...(note !== undefined ? { note } : {}), ...(noteEn !== undefined ? { noteEn } : {}) });
const entry = (label: string, labelEn: string, fields: FormField[]) => ({ label, labelEn, fields });

export const settlementLeadWorkingDays = 5;
export const settlementSubmissionNote = "ملاحظة هامة: تُسلم المعاملة إلى الإدارة المالية قبل موعد الاستحقاق بخمسة أيام عمل على الأقل، ويبدأ احتساب هذه المدد اعتبارًا من تاريخ استكمال جميع المتطلبات والمستندات المشار إليها أدناه، وذلك شريطة عدم وجود أي ملاحظات أو استفسارات أو نواقص تستدعي الاستكمال أو المراجعة.";
const submissionNoteEn = "Important: submit the transaction to Finance at least five working days before its due date. This period starts only after all requirements and documents are complete, provided no outstanding comments, questions or missing items require completion or review.";

const stages = [
  ["documents", "استكمال المستندات", "Document completion", "الموارد البشرية", "HR"],
  ["handover", "التسليم للمالية", "Submission to Finance", "الموارد البشرية", "HR"],
  ["review", "المراجعة", "Review", "الإدارة المالية", "Finance"],
  ["approval", "الاعتماد", "Approval", "الإدارة المالية", "Finance"],
  ["payment", "الصرف", "Payment", "الإدارة المالية", "Finance"],
] as const;

const documents = [
  ["صورة من عقد العمل", "Copy of employment contract"],
  ["مسير الرواتب لآخر شهر", "Last month's payroll"],
  ["قرارات التعيين والترقيات والزيادات (إن وجدت)", "Appointment, promotion and salary-increase decisions (if any)"],
  ["جدولة السلف تفصيليًا (إن وجدت)", "Detailed advance schedule (if any)"],
  ["نموذج إخلاء طرف موقع من كافة الإدارات المعنية", "Clearance signed by all relevant departments"],
  ["نموذج حسبة نهاية الخدمة", "End-of-service calculation form"],
  ["نماذج الجزاءات والإنذارات (إن وجدت)", "Penalty and warning forms (if any)"],
  ["النماذج والبيانات الشخصية الخاصة بالموظف", "Employee forms and personal information"],
  ["خطاب الاستقالة أو قرار إنهاء الخدمة", "Resignation letter or termination decision"],
  ["كشف رصيد الإجازات", "Leave balance statement"],
] as const;

const reviews = [
  ["مطابقة بيانات الراتب مع مسير الرواتب", "Match salary details to payroll"],
  ["التحقق من تاريخي الانضمام والإنهاء ومدة الخدمة", "Verify joining and termination dates and service duration"],
  ["مراجعة احتساب مكافأة نهاية الخدمة", "Review end-of-service benefit calculation"],
  ["مراجعة بدل رصيد الإجازات وباقي المستحقات", "Review leave allowance and other entitlements"],
  ["مراجعة السلف والاستقطاعات والجزاءات", "Review advances, deductions and penalties"],
  ["التحقق من إخلاء الطرف وتسليم العهد", "Verify clearance and return of entrusted items"],
  ["التأكد من توفر السيولة وإدراج المبلغ في جدول المدفوعات", "Confirm liquidity and inclusion in the payment schedule"],
] as const;

const ledgerEntry = (name: string, label: string, labelEn: string) => entry(label, labelEn, [money(name, "المبلغ (ر.س)", "Amount (SAR)"), text(`${name}_notes`, "الملاحظات", "Notes")]);
const signers = [
  ["hr_prepare", "إعداد / الموارد البشرية", "Preparation / Human Resources"],
  ["finance_review", "مراجعة / الإدارة المالية", "Review / Finance"],
  ["finance_approve", "اعتماد / مدير الإدارة المالية", "Approval / Finance Director"],
] as const;

export const settlementPaymentForm: FormDef = {
  id: "final-settlement", code: "HR-ES-01", category: "hr",
  title: "نموذج متابعة واعتماد صرف مخالصة نهاية الخدمة",
  titleEn: "End-of-Service Settlement Payment Follow-up and Approval",
  description: "متابعة مستندات مخالصة الموظف ومستحقاته واستقطاعاته، ومراجعتها واعتماد صرفها.",
  descriptionEn: "Employee settlement documents, entitlements, deductions, financial review and payment approval.",
  signatures: [],
  notice: settlementSubmissionNote, noticeEn: submissionNoteEn,
  sections: [
    section("بيانات المعاملة ومراحل المتابعة", "Transaction information and follow-up", [
      { ...text("transaction_type", "المعاملة", "Transaction"), defaultValue: "مخالصة نهاية خدمة موظف", defaultValueEn: "Employee end-of-service settlement" },
      text("request_number", "رقم المعاملة", "Transaction number"), date("request_date", "تاريخ الطلب", "Request date"), date("due_date", "تاريخ الاستحقاق", "Due date"),
      choice("transaction_status", "حالة المعاملة", "Transaction status", ["قيد الإعداد", "قيد المراجعة المالية", "معتمدة", "مصروفة", "معادة للاستكمال"], ["In preparation", "Finance review", "Approved", "Paid", "Returned for completion"]),
      { name: "followup_stages", label: "مراحل المتابعة", labelEn: "Follow-up stages", type: "panels", full: true,
        entries: stages.map(([id, label, labelEn, owner, ownerEn]) => entry(label, labelEn, [
          { name: `stage_${id}_complete`, label: `تم — ${owner}`, labelEn: `Completed — ${ownerEn}`, type: "checkboxes", options: ["تم"], optionsEn: ["Completed"] },
          date(`stage_${id}_date`, "التاريخ", "Date"),
        ])) },
    ], settlementSubmissionNote, submissionNoteEn),
    section("بيانات الموظف", "Employee information", [
      text("employee", "اسم الموظف", "Employee name"), text("employee_id", "الرقم الوظيفي", "Employee ID"), text("identity_number", "رقم الهوية / الإقامة", "ID / Iqama number"),
      text("nationality", "الجنسية", "Nationality"), text("position", "المسمى الوظيفي", "Job title"), text("department", "الإدارة / القسم", "Department"),
      text("location", "الموقع / المشروع", "Location / project"), text("line_manager", "المدير المباشر", "Line manager"), text("mobile", "رقم الجوال", "Mobile number"), { ...text("iban", "رقم الآيبان (IBAN)", "IBAN"), full: true },
    ]),
    section("بيانات الخدمة وتفاصيل إنهاء العقد", "Service information and contract termination", [
      date("joining_date", "تاريخ الانضمام", "Joining date"), date("termination_date", "تاريخ إنهاء الخدمة", "Termination date"), date("final_day", "آخر يوم عمل فعلي", "Last actual working day"),
      { name: "service_duration", label: "مدة الخدمة", labelEn: "Service duration", type: "panels", entries: [entry("مدة الخدمة", "Service duration", [
        { ...text("service_years", "سنة", "Years"), type: "number" }, { ...text("service_months", "شهر", "Months"), type: "number" }, { ...text("service_days", "يوم", "Days"), type: "number" },
      ])] },
      choice("contract_type", "نوع العقد", "Contract type", ["محدد المدة", "غير محدد المدة"], ["Fixed-term", "Indefinite"]), date("notice_date", "تاريخ إشعار الإنهاء", "Termination notice date"),
      choice("termination_reason", "سبب إنهاء الخدمة", "Termination reason", ["انتهاء مدة العقد", "استقالة الموظف", "إنهاء من الشركة", "اتفاق الطرفين", "نهاية فترة التجربة", "بلوغ سن التقاعد", "أخرى"], ["Contract expiry", "Employee resignation", "Employer termination", "Mutual agreement", "End of probation", "Retirement", "Other"]),
      text("termination_other", "سبب آخر", "Other reason"), { ...text("termination_details", "تفاصيل الإنهاء", "Termination details"), type: "textarea", full: true, rows: 2 },
    ]),
    section("بيانات الراتب", "Salary information", [
      money("basic_salary", "الراتب الأساسي", "Basic salary"), money("housing_allowance", "بدل السكن", "Housing allowance"), money("transport_allowance", "بدل النقل", "Transport allowance"),
      money("other_allowances", "بدلات أخرى", "Other allowances"), money("total_wage", "إجمالي الراتب الشهري", "Total monthly salary"), text("last_salary_paid", "آخر راتب مصروف", "Last salary paid"),
    ]),
    section("المستحقات والاستقطاعات", "Entitlements and deductions", [
      { name: "settlement_ledger", label: "المستحقات والاستقطاعات", labelEn: "Entitlements and deductions", type: "structured-table", full: true, columns: ["البند", "المبلغ (ر.س)", "الملاحظات"], columnsEn: ["Item", "Amount (SAR)", "Notes"], entries: [
        { label: "أولًا: المستحقات", labelEn: "First: entitlements", fields: [], heading: true },
        ledgerEntry("unpaid_wages", "أجر أيام العمل في شهر الإنهاء", "Wages for days worked in termination month"), ledgerEntry("eosb", "مكافأة نهاية الخدمة", "End-of-service benefit"),
        ledgerEntry("leave_due", "بدل رصيد الإجازات المستحق", "Accrued leave allowance"), ledgerEntry("other_entitlements", "مستحقات أخرى (عمولات / ساعات إضافية)", "Other entitlements (commissions / overtime)"),
        { ...entry("إجمالي المستحقات", "Total entitlements", [money("total_entitlements", "إجمالي المستحقات", "Total entitlements")]), total: true },
        { label: "ثانيًا: الاستقطاعات", labelEn: "Second: deductions", fields: [], heading: true },
        ledgerEntry("loans", "السلف والقروض المتبقية", "Outstanding advances and loans"), ledgerEntry("custody_due", "العهد والخسائر", "Entrusted items and losses"),
        ledgerEntry("lawful_deductions", "الجزاءات والغرامات", "Penalties and fines"), ledgerEntry("other_deductions", "استقطاعات أخرى", "Other deductions"),
        { ...entry("إجمالي الاستقطاعات", "Total deductions", [money("total_deductions", "إجمالي الاستقطاعات", "Total deductions")]), total: true },
        { ...entry("صافي مبلغ المخالصة = إجمالي المستحقات − إجمالي الاستقطاعات", "Net settlement = total entitlements − total deductions", [money("net_settlement", "صافي مبلغ المخالصة", "Net settlement")]), total: true },
      ] },
    ]),
    { ...section("قائمة متطلبات مخالصة الموظف", "Employee settlement requirements", [
      { name: "settlement_documents", label: "متطلبات المخالصة", labelEn: "Settlement requirements", type: "structured-table", full: true,
        columns: ["المتطلب / المستند", "متوفر / غير متوفر", "سبب عدم التوفر / ملاحظة"], columnsEn: ["Requirement / document", "Available / unavailable", "Reason / note"],
        entries: documents.map(([label, labelEn], i) => entry(label, labelEn, [choice(`document_${i + 1}_status`, "حالة المستند", "Document status", ["متوفر", "غير متوفر"], ["Available", "Unavailable"]), text(`document_${i + 1}_notes`, "سبب عدم التوفر / ملاحظة", "Reason / note")])) },
    ]), supportingDocuments: true },
    section("مراجعة الإدارة المالية", "Finance review", [
      { name: "settlement_review", label: "بنود المراجعة", labelEn: "Review checks", type: "structured-table", full: true,
        columns: ["بند المراجعة", "مطابق / غير مطابق", "ملاحظات المراجع"], columnsEn: ["Review item", "Matches / differs", "Reviewer notes"],
        entries: reviews.map(([label, labelEn], i) => entry(label, labelEn, [choice(`review_${i + 1}_status`, "نتيجة المراجعة", "Review result", ["مطابق", "غير مطابق"], ["Matches", "Differs"]), text(`review_${i + 1}_notes`, "ملاحظات المراجع", "Reviewer notes")])) },
      { ...text("finance_notes", "ملاحظات / استفسارات", "Comments / questions"), type: "textarea", full: true, rows: 2 },
      choice("finance_decision", "قرار الإدارة المالية", "Finance decision", ["اعتماد الصرف", "اعتماد بشروط", "إعادة للموارد البشرية للاستكمال"], ["Approve payment", "Approve with conditions", "Return to HR for completion"]),
    ]),
    section("بيانات الصرف", "Payment information", [
      { ...text("net_amount_words", "صافي المبلغ كتابة", "Net amount in words"), full: true },
      choice("payment_method", "طريقة الصرف", "Payment method", ["تحويل بنكي", "شيك", "نقدًا"], ["Bank transfer", "Cheque", "Cash"]),
      text("payment_reference", "رقم سند الصرف", "Payment voucher number"), date("payment_date", "تاريخ الصرف", "Payment date"), money("amount_paid", "المبلغ المصروف فعليًا (ر.س)", "Actual amount paid (SAR)"), date("employee_receipt_date", "تاريخ استلام الموظف", "Employee receipt date"),
    ]),
    section("الإعداد والمراجعة والاعتماد", "Preparation, review and approval", [
      { name: "settlement_signoffs", label: "التوقيعات", labelEn: "Signatures", type: "panels", full: true,
        entries: signers.map(([id, label, labelEn]) => entry(label, labelEn, [text(`${id}_name`, "الاسم", "Name"), { ...text(`${id}_capacity`, "صفة الموقّع / المسمى الوظيفي", "Signatory title / capacity"), placeholder: label }, date(`${id}_date`, "التاريخ", "Date"), { ...text(`${id}_signature`, "التوقيع والختم", "Signature and stamp"), type: "textarea", rows: 2 }])) },
    ]),
  ],
};