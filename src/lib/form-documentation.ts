import type { FormDef, FormField, FormSection } from "@/lib/forms";

const optionsByCategory: Record<string, [string[], string[]]> = {
  hr: [["العقد/العرض", "الهوية/الملف الوظيفي", "مستندات المؤهل", "مراسلات HR", "أخرى"], ["Contract/offer", "Identity/personnel file", "Qualification documents", "HR correspondence", "Other"]],
  finance: [["فاتورة/مطالبة", "عقد/أمر شراء", "سند قبض/دفع", "مطابقة", "أخرى"], ["Invoice/claim", "Contract/PO", "Receipt/payment evidence", "Reconciliation", "Other"]],
  procurement: [["طلب شراء", "مواصفات", "عروض أسعار", "مقارنة/ترسية", "أخرى"], ["Purchase requisition", "Specifications", "Quotations", "Comparison/award", "Other"]],
  assets: [["بطاقة الأصل", "تقرير فني", "تقييم مالي", "صور", "موافقة/محضر", "أخرى"], ["Asset card", "Technical report", "Financial assessment", "Photos", "Approval/minutes", "Other"]],
  warehouse: [["إذن/طلب معتمد", "كشف صنف", "محضر استلام/تسليم", "صور", "أخرى"], ["Approved request", "Item record", "Receipt/issue evidence", "Photos", "Other"]],
  fleet: [["فحص مركبة", "تفويض/رخصة", "أمر رحلة", "صور", "أخرى"], ["Vehicle inspection", "Authorization/license", "Trip order", "Photos", "Other"]],
  operations: [["أمر رحلة", "مستند شحنة", "إثبات تسليم", "تقرير تشغيل", "أخرى"], ["Trip order", "Shipment document", "Proof of delivery", "Operations report", "Other"]],
  hse: [["بلاغ رسمي", "صور", "إفادات شهود", "تقرير فني", "خطة إجراء تصحيحي", "أخرى"], ["Official report", "Photos", "Witness statements", "Technical report", "Corrective action plan", "Other"]],
  projects: [["العقد/أمر العمل", "مخططات", "كشف كميات", "تقارير فحص الجودة", "صور", "أخرى"], ["Contract/work order", "Drawings", "Quantity schedule", "Quality inspection reports", "Photos", "Other"]],
  it: [["تكليف وظيفي", "طلب المدير", "موافقة الصلاحية", "تذكرة تقنية", "أخرى"], ["Job assignment", "Manager request", "Access approval", "IT ticket", "Other"]],
  legal: [["مسودة العقد", "الملاحق", "التفويض", "مراسلات التفاوض", "أخرى"], ["Draft contract", "Annexes", "Authority", "Negotiation correspondence", "Other"]],
  admin: [["مراسلة/مرجع", "محضر", "قرار/تكليف", "مرفقات الموضوع", "أخرى"], ["Correspondence/reference", "Minutes", "Decision/assignment", "Subject attachments", "Other"]],
};

export function ensureSupportingDocuments(form: FormDef): FormDef {
  if (form.sections.some((section) => section.supportingDocuments || section.fields.some((field) => field.type === "checkboxes"))) return form;
  const [options, optionsEn] = optionsByCategory[form.category] ?? [[], []];
  const attachments: FormField = { name: "attachments", label: "المستندات المؤيدة", labelEn: "Supporting documents", type: "checkboxes", options, optionsEn, full: true };
  const section: FormSection = { title: "المستندات المؤيدة", titleEn: "Supporting Documents", fields: [attachments], page: 2 };
  return { ...form, sections: [...form.sections, section] };
}
