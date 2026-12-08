import type { FormDef, FormField, FormSection } from "@/lib/forms";
import { applyDomainSpec } from "@/lib/form-domain-specs";
import { ensureSupportingDocuments } from "@/lib/form-documentation";
import { deepenInterviewEvaluation } from "@/lib/hr-interview-spec";
import { englishFormTitles, englishText } from "@/lib/form-english-text";
export type HRLanguage = "ar" | "en";
const common: Record<string,string> = {
...englishText,
"تعديل المدة": "Adjust leave dates",
"اعتماد وانتداب": "Approve assignment",
"مباشرة": "Joined duty",
"تأجيل": "Postpone",
"اعتماد ساعات": "Approve hours",
"إخلاء": "Clearance approved",
"التزامات متبقية": "Outstanding obligations",
"إصدار تعريف": "Issue certificate",
"طلب تحديث": "Request update",
"إقفال": "Close",
"تعيين": "Appoint",
"إعادة للتحقق": "Return for verification",
"المدير المباشر — تنظيم العمل": "Line manager — Work coverage",
"الموارد البشرية — اعتماد الرصيد": "HR — Leave balance check",
"الموارد البشرية — مراجعة الشاغر": "HR — Vacancy review",
"المواد الرئيسية": "Main materials",
"التوثيق": "Acknowledgement",
"مُعد النموذج": "Prepared by",
  "بيانات الطلب": "Requester Information",
  "البيانات الأساسية": "Basic Information",
  "التفاصيل التشغيلية": "Operational Details",
  "المبررات والملاحظات": "Justification and Notes",
  "البيانات التكميلية والتوثيق": "Additional Documentation",
  "المستندات المؤيدة والإقرار": "Supporting Documents and Declaration",
  "المستندات المؤيدة": "Supporting Documents",
  "المرفقات": "Attachments",
  "المراجعة والاعتماد": "Review and Approval",
  "نوع الإجازة ومدتها": "Leave Type and Duration",
  "تسليم المهام والتواصل": "Handover and Contact",
  "سبب الطلب والملاحظات": "Reason and Notes",
  "بيانات المهمة ومدتها": "Assignment and Dates",
  "ترتيبات السفر والتكاليف": "Travel Costs",
  "الغرض والمخرجات المتوقعة": "Objectives and Deliverables",
  "تفاصيل السلفة": "Advance Details",
  "المرفقات المطلوبة": "Required Attachments",
  "البنود": "Line Items",
  "الوصف": "Description",
  "الوحدة / المرجع": "Unit / Reference",
  "الكمية / الحالة": "Quantity / Status",
  "الملاحظات": "Notes",
  "اسم مقدم الطلب": "Requester name",
  "المشروع / مركز التكلفة": "Project / Cost center",
  "الرقم الوظيفي": "Employee ID",
  "المرجع (عقد / أمر شراء / مستخلص)": "Reference",
  "الإدارة / القسم الطالب": "Requesting department",
  "إدارة أخرى / تفاصيل القسم": "Other department",
  "عدد المرفقات": "Number of attachments",
  "مرفقات أخرى": "Other attachments",
  "المرجع التكميلي": "Additional reference",
  "مسؤول المتابعة": "Follow-up contact",
  "الموعد المتوقع": "Expected date",
  "ملاحظات التوثيق": "Documentation notes",
  "صفة الموقّع / المسمى الوظيفي": "Signatory title / capacity",
  "اسم الموقّع": "Signatory name",
  "التوقيع": "Signature",
  "التاريخ": "Date",
  "الملاحظات والتوجيهات": "Notes and instructions",
  "القرار / التوصية": "Decision / Recommendation",
  "تقرير طبي": "Medical report",
  "مستند مؤيد": "Supporting document",
  "تسليم مهام": "Handover evidence",
  "أخرى": "Other",
  "مستند مرجعي": "Reference document",
  "تقرير مؤيد": "Supporting report",
  "مراسلات / صور": "Correspondence / photos",
  "سنوية": "Annual",
  "اضطرارية": "Emergency",
  "مرضية": "Sick",
  "بدون راتب": "Unpaid",
  "زواج": "Marriage",
  "وفاة": "Bereavement",
  "أمومة": "Maternity",
  "داخلي": "Domestic",
  "خارجي": "International",
  "طيران": "Air travel",
  "سيارة الشركة": "Company vehicle",
  "سيارة خاصة": "Private vehicle",
  "قطار": "Train",
  "موافقة": "Approve",
  "موافقة مشروطة / معدلة": "Conditional approval",
  "إعادة": "Return",
  "رفض": "Reject",
  "مستوفٍ للإحالة": "Ready for referral",
  "يحتاج استكمال": "Needs completion",
  "غير موصى به": "Not recommended",
  "استلام وتوجيه": "Receive and route",
  "استكمال": "Complete",
  "إغلاق": "Close",
  "اعتماد": "Approve",
  "تعديل": "Amend",
  "إلغاء": "Cancel",
  "إصدار": "Issue",
  "قبول": "Accept",
  "مستحق": "Eligible",
  "مستحق جزئيًا": "Partially eligible",
  "غير مستحق": "Not eligible",
  "عادي": "Normal",
  "عاجل": "Urgent",
  "اعتماد الشاغر": "Approve requisition",
  "ترشيح": "Shortlist",
  "مقابلة إضافية": "Further interview",
  "عدم الترشيح": "Do not shortlist",
  "اجتياز": "Pass",
  "متابعة": "Follow-up",
  "مراجعة نظامية": "Legal review",
  "إنذار": "Written warning",
  "إعادة تحقيق": "Further investigation",
  "حفظ": "Close without action",
  "رفع للمخول": "Escalate for authorized decision",
  "اتفاق موثق": "Documented agreement",
  "إشعار معتمد": "Approved notice",
  "تصحيح": "Correction",
  "اعتماد مشروط بالنظام": "Approve subject to legal compliance",
  "إعادة للتحقيق": "Return for investigation",
  "إحالة": "Refer",
  "اعتماد مبلغ": "Approve amount",
  "مراجعة": "Review",
  "تعليق": "Hold",
  "متابعة تحسين": "Improvement follow-up",
  "إقفال مقابلة": "Close interview",
  "الموظف / صاحب الطلب": "Employee / requester",
  "مسؤول الموارد البشرية": "HR representative",
  "مقدم الطلب": "Requester",
  "مسؤول الاستلام": "Receiving officer",
  "المدير المباشر": "Line manager",
  "الموظف البديل": "Covering employee",
  "عدد الأيام المطلوبة": "Requested leave days"
};
const existing: Record<string, { title: string; fields: Record<string,string> }> = {
  "leave-request": { "title": "Leave Request", "fields": { "leave_type": "Leave type", "from": "Start date", "to": "End date", "days": "Requested days", "return_date": "Return-to-work date", "leave_other": "Other leave details", "substitute": "Covering employee", "substitute_id": "Covering employee ID", "phone": "Contact phone", "address": "Contact address", "handover": "Handed-over duties", "reason": "Leave justification" } },
  "business-trip": { "title": "Business Trip Request", "fields": { "trip_type": "Assignment type", "destination": "Destination", "host": "Host contact", "from": "Start date", "to": "End date", "days": "Trip days", "return_date": "Expected return", "transport": "Transport method", "accommodation": "Accommodation", "equipment": "Assigned vehicle or equipment", "travel_cost": "Estimated travel cost", "housing_cost": "Estimated accommodation cost", "allowance": "Allowances", "total": "Estimated total", "mission": "Assignment objectives", "deliverables": "Required deliverables" } },
  "employee-onboarding": { "title": "Employee Joining Confirmation", "fields": { "detail_1": "Employee name", "detail_2": "Employee ID", "detail_3": "Job title", "detail_4": "Joining date", "detail_10": "Work location", "detail_11": "Line manager", "detail_20": "Devices and assets received", "detail_21": "Onboarding notes" } },
  "overtime-request": { "title": "Overtime Request", "fields": { "detail_1": "Employee name", "detail_2": "Work date", "detail_3": "Hours worked", "detail_4": "Work location", "detail_10": "Justification for overtime", "detail_11": "Assigned duties", "detail_20": "Eligibility review", "detail_21": "Work authorization reference" } },
  "clearance": { "title": "Employee Clearance", "fields": { "detail_1": "Employee name", "detail_2": "Employee ID", "detail_3": "Last working day", "detail_4": "Department", "detail_10": "Returned assets and devices", "detail_20": "Outstanding obligations", "detail_21": "Reason for clearance" } },
  "salary-certificate": { "title": "Salary Certificate Request", "fields": { "detail_1": "Employee name", "detail_2": "Employee ID", "detail_3": "Addressee organization", "detail_4": "Request date", "detail_10": "Purpose of certificate", "detail_11": "Letter language", "detail_20": "Request notes", "detail_21": "Delivery method" } }
};
const englishSection = (section: FormSection) => {
  const known = section.titleEn ?? common[section.title];
  if (known) return known;
  if (/الشؤون القانونية/.test(section.title)) return "Legal review";
  if (/المالية|المحاسبة/.test(section.title)) return "Finance review";
  if (/الموارد البشرية/.test(section.title)) return "HR review";
  if (/المدير المباشر|مدير الإدارة|صاحب الصلاحية|المخول/.test(section.title)) return "Manager / authorized approval";
  return section.approval ? "Review and Approval" : "Details";
};
function humanizeFieldName(name: string, arabicLabel: string): string {
  const words = name
    .replace(/^route_[a-z0-9]+_/, "")
    .replace(/_/g, " ")
    .replace(/\b(boq|id|ref|vat|grn|po|hse|it)\b/gi, (word) => word.toUpperCase())
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .replace(/\bM3\b/g, "m³")
    .replace(/\bPct\b/g, "%");
  const unit = /ر\.س/.test(arabicLabel) ? " (SAR)" :
    /\(يوم\)/.test(arabicLabel) ? " (days)" :
    /م³/.test(arabicLabel) ? " (m³)" : "";
  return (words || "Additional information") + unit;
}
function enLabel(formId: string, field: FormField): string {
  return field.labelEn || existing[formId]?.fields[field.name] || common[field.label] ||
    (field.name.startsWith("route_") ? (
      field.name.endsWith("_decision") ? "Decision" :
      field.name.endsWith("_name") ? "Reviewer name" :
      field.name.endsWith("_capacity") ? "Reviewer capacity" :
      field.name.endsWith("_signature") ? "Signature" :
      field.name.endsWith("_date") ? "Approval date" :
      field.name.endsWith("_notes") ? "Review notes" : "Approved amount") : humanizeFieldName(field.name, field.label));
}
function englishField(formId: string, field: FormField): FormField {
  return {
    ...field, label: enLabel(formId, field),
    ...(field.defaultValueEn ? { defaultValue: field.defaultValueEn } : {}),
    ...(field.options ? { optionsEn: field.options.map((value, i) => field.optionsEn?.[i] || common[value] || "Other / Requires translation") } : {}),
    ...(field.columns ? { columns: field.columns.map((value, i) => field.columnsEn?.[i] || common[value] || value) } : {}),
    ...(field.placeholder ? { placeholder: common[field.placeholder] || "Authorized reviewer" } : {}),
    ...(field.entries ? { entries: field.entries.map((item) => ({ ...item, label: item.labelEn, fields: item.fields.map((child) => englishField(formId, child)) })) } : {}),
  };
}
export function localizedHRForm(baseForm: FormDef, language: HRLanguage): FormDef {
  let domainForm = ensureSupportingDocuments(applyDomainSpec(baseForm));
  domainForm = deepenInterviewEvaluation(domainForm);
  if (language === "ar") return domainForm;
  const title = domainForm.titleEn || existing[domainForm.id]?.title || englishFormTitles[domainForm.id] || common[domainForm.title] || "Administrative Form";
  return {
    ...domainForm,
    title,
    description: domainForm.descriptionEn || common[domainForm.description] || `${title} — independent administrative document`,
    notice: domainForm.noticeEn || common[domainForm.notice ?? ""] || "Administrative document: review current Saudi rules, contract terms and internal approvals before using.",
    signatures: domainForm.signaturesEn || domainForm.signatures.map((x) => common[x] || "Authorized signatory"),
    sections: domainForm.sections.map((section) => {
      const note = section.noteEn ?? section.note;
      return {
        ...section, title: englishSection(section), ...(note !== undefined ? { note } : {}),
        fields: section.fields.map((field) => englishField(domainForm.id, field)),
      };
    }),
  };
}
