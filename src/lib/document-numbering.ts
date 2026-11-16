import { additionalNumbering } from "@/lib/additional-forms";
import { constructionNumbering } from "@/lib/construction-forms";
import { projectFinanceNumbering } from "@/lib/project-finance-forms";
import { operationalControlNumbering } from "@/lib/operational-control-forms";
export type AutoNumberedFormId = string;

type NumberingConfig = {
  prefix: string;
  label: string;
  labelEn: string;
};

/**
 * Every operational document receives a system-generated number.
 * The prefix identifies the document type; the sequence is independent per
 * document type and calendar year.
 */
const configs: Record<string, NumberingConfig> = {
  "recruitment-requisition": { prefix: "HR-RQ", label: "رقم طلب التوظيف", labelEn: "Recruitment Requisition No." },
  "interview-evaluation": { prefix: "HR-IE", label: "رقم تقييم المقابلة", labelEn: "Interview Evaluation No." },
  "job-offer": { prefix: "HR-OF", label: "رقم العرض الوظيفي", labelEn: "Job Offer No." },
  "appointment-decision": { prefix: "HR-AP", label: "رقم قرار التعيين", labelEn: "Appointment Decision No." },
  "employee-onboarding": { prefix: "HR-ON", label: "رقم مباشرة العمل", labelEn: "Onboarding No." },
  "probation-evaluation": { prefix: "HR-PE", label: "رقم تقييم فترة التجربة", labelEn: "Probation Evaluation No." },
  "leave-request": { prefix: "HR-LV", label: "رقم طلب الإجازة", labelEn: "Leave Request No." },
  "business-trip": { prefix: "HR-BT", label: "رقم طلب الانتداب", labelEn: "Business Trip No." },
  "overtime-request": { prefix: "HR-OT", label: "رقم طلب العمل الإضافي", labelEn: "Overtime Request No." },
  "salary-certificate": { prefix: "HR-SC", label: "رقم طلب التعريف", labelEn: "Salary Certificate No." },
  "written-warning": { prefix: "HR-WN", label: "رقم الإنذار", labelEn: "Warning No." },
  "disciplinary-hearing": { prefix: "HR-DH", label: "رقم محضر التحقيق", labelEn: "Disciplinary Hearing No." },
  "dismissal-review": { prefix: "HR-DR", label: "رقم مراجعة الفصل", labelEn: "Dismissal Review No." },
  "mutual-termination": { prefix: "HR-MT", label: "رقم إنهاء العلاقة بالتراضي", labelEn: "Mutual Termination No." },
  "termination-notice": { prefix: "HR-TN", label: "رقم إشعار الإنهاء", labelEn: "Termination Notice No." },
  "resignation-acknowledgement": { prefix: "HR-RA", label: "رقم إقرار الاستقالة", labelEn: "Resignation Acknowledgement No." },
  "final-settlement": { prefix: "HR-FS", label: "رقم المخالصة النهائية", labelEn: "Final Settlement No." },
  "exit-interview": { prefix: "HR-EI", label: "رقم مقابلة الخروج", labelEn: "Exit Interview No." },
  "clearance": { prefix: "HR-CL", label: "رقم إخلاء الطرف", labelEn: "Clearance No." },
  "nonrenewal-notice": { prefix: "HR-NR", label: "رقم إشعار عدم التجديد", labelEn: "Non-Renewal Notice No." },
  "payment-request": { prefix: "FIN-PY", label: "رقم طلب الصرف", labelEn: "Payment Request No." },
  "cash-advance": { prefix: "FIN-CA", label: "رقم طلب السلفة", labelEn: "Cash Advance No." },
  "petty-cash": { prefix: "FIN-PC", label: "رقم طلب العهدة النقدية", labelEn: "Petty Cash No." },
  "bank-transfer": { prefix: "FIN-BT", label: "رقم طلب التحويل البنكي", labelEn: "Bank Transfer No." },
  "expense-settlement": { prefix: "FIN-ES", label: "رقم تسوية العهدة", labelEn: "Expense Settlement No." },
  "vendor-reconciliation": { prefix: "FIN-VR", label: "رقم مطابقة المورد", labelEn: "Vendor Reconciliation No." },
  "purchase-request": { prefix: "PR", label: "رقم طلب الشراء", labelEn: "Purchase Requisition No." },
  "purchase-order": { prefix: "PO", label: "رقم أمر الشراء", labelEn: "Purchase Order No." },
  "price-quotation": { prefix: "QT", label: "رقم عرض السعر", labelEn: "Quotation No." },
  "rfq": { prefix: "RFQ", label: "رقم طلب عروض الأسعار", labelEn: "RFQ No." },
  "bid-comparison": { prefix: "BC", label: "رقم محضر مقارنة العروض", labelEn: "Bid Comparison No." },
  "goods-receipt": { prefix: "GR", label: "رقم محضر الاستلام", labelEn: "Goods Receipt No." },
  "asset-inventory": { prefix: "AST-IV", label: "رقم محضر جرد الأصول", labelEn: "Asset Inventory No." },
  "asset-technical-report": { prefix: "AST-TR", label: "رقم التقرير الفني للأصل", labelEn: "Asset Technical Report No." },
  "asset-maintenance": { prefix: "AST-MT", label: "رقم طلب صيانة الأصل", labelEn: "Asset Maintenance No." },
  "asset-damage-loss": { prefix: "AST-DL", label: "رقم بلاغ تلف أو فقد الأصل", labelEn: "Asset Damage/Loss No." },
  "asset-disposal": { prefix: "AST-DP", label: "رقم طلب استبعاد الأصل", labelEn: "Asset Disposal Request No." },
  "asset-disposal-recommendation": { prefix: "AST-RC", label: "رقم توصية التصرف في الأصل", labelEn: "Asset Disposition Recommendation No." },
  "asset-financial-assessment": { prefix: "AST-FA", label: "رقم التقييم المالي للأصل", labelEn: "Asset Financial Assessment No." },
  "asset-sale": { prefix: "AST-SL", label: "رقم اعتماد بيع الأصل", labelEn: "Asset Sale Approval No." },
  "asset-sale-record": { prefix: "AST-SR", label: "رقم محضر بيع وتسليم الأصل", labelEn: "Asset Sale Record No." },
  "asset-sale-close": { prefix: "AST-CL", label: "رقم إقفال بيع الأصل", labelEn: "Asset Sale Closeout No." },
  "asset-transfer": { prefix: "AST-TF", label: "رقم محضر نقل الأصل", labelEn: "Asset Transfer No." },
  "asset-acquisition": { prefix: "AST-AC", label: "رقم محضر استلام ورسملة الأصل", labelEn: "Asset Acquisition No." },
  "material-issue": { prefix: "WH-IS", label: "رقم إذن صرف المواد", labelEn: "Material Issue No." },
  "material-receipt": { prefix: "WH-RC", label: "رقم إذن استلام المواد", labelEn: "Material Receipt No." },
  "stock-transfer": { prefix: "WH-TF", label: "رقم تحويل المواد", labelEn: "Stock Transfer No." },
  "vehicle-handover": { prefix: "FLT-HO", label: "رقم محضر تسليم المركبة", labelEn: "Vehicle Handover No." },
  "vehicle-inspection": { prefix: "FLT-IN", label: "رقم فحص المركبة", labelEn: "Vehicle Inspection No." },
  "fuel-request": { prefix: "FLT-FU", label: "رقم طلب الوقود", labelEn: "Fuel Request No." },
  "trip-order": { prefix: "OPS-TO", label: "رقم أمر تشغيل الرحلة", labelEn: "Trip Order No." },
  "cargo-delivery": { prefix: "OPS-CD", label: "رقم محضر تسليم الشحنة", labelEn: "Cargo Delivery No." },
  "trip-report": { prefix: "OPS-TR", label: "رقم تقرير الرحلة", labelEn: "Trip Report No." },
  "incident-report": { prefix: "HSE-IR", label: "رقم بلاغ الحادث", labelEn: "Incident Report No." },
  "work-completion": { prefix: "PRJ-WC", label: "رقم محضر إنجاز المشروع", labelEn: "Work Completion No." },
  "it-access": { prefix: "IT-AC", label: "رقم طلب صلاحية النظام", labelEn: "IT Access Request No." },
  "contract-review": { prefix: "LEG-CR", label: "رقم طلب مراجعة العقد", labelEn: "Contract Review No." },
  "internal-memo": { prefix: "ADM-MM", label: "رقم المذكرة", labelEn: "Memo Reference No." },
  "meeting-minutes": { prefix: "ADM-MN", label: "رقم محضر الاجتماع", labelEn: "Meeting Minutes No." },
  "delegation": { prefix: "ADM-DG", label: "رقم التفويض", labelEn: "Delegation No." },
  ...additionalNumbering,
  ...constructionNumbering,
  ...projectFinanceNumbering,
  ...operationalControlNumbering,
  "service-request": { prefix: "ADM-SR", label: "رقم طلب الخدمة", labelEn: "Service Request No." },
};

const storagePrefix = "form-hub-company-kit:document-sequence:";

export function isAutoNumberedForm(formId: string): formId is AutoNumberedFormId {
  return Object.prototype.hasOwnProperty.call(configs, formId);
}

export function numberingConfig(formId: string): NumberingConfig | undefined {
  return configs[formId];
}

function storageKey(formId: AutoNumberedFormId, year: number): string {
  return `${storagePrefix}${formId}:${year}`;
}

/**
 * Reserves the next number in the current browser's sequence.
 * The field is always read-only in the form UI; users never type the number.
 * For multi-user deployment this contract should be backed by an atomic
 * database sequence so all devices share one company-wide counter.
 */
export function reserveDocumentNumber(formId: AutoNumberedFormId, date = new Date()): string {
  const config = configs[formId];
  if (!config) throw new Error(`Unknown numbered form: ${formId}`);
  const year = date.getFullYear();
  if (typeof window === "undefined") return `${config.prefix}-${year}-000001`;

  const key = storageKey(formId, year);
  const current = Number.parseInt(window.localStorage.getItem(key) ?? "0", 10);
  const next = Number.isFinite(current) && current >= 0 ? current + 1 : 1;
  window.localStorage.setItem(key, String(next));
  return `${config.prefix}-${year}-${String(next).padStart(6, "0")}`;
}

export function formatDocumentNumber(formId: AutoNumberedFormId, sequence: number, year = new Date().getFullYear()): string {
  const config = configs[formId];
  if (!config) throw new Error(`Unknown numbered form: ${formId}`);
  return `${config.prefix}-${year}-${String(Math.max(1, Math.floor(sequence))).padStart(6, "0")}`;
}

export const autoNumberedForms = Object.keys(configs) as AutoNumberedFormId[];
