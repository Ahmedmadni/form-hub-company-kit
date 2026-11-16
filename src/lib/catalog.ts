import { categories, forms, type FormDef } from "@/lib/forms";
import { formPolicies } from "@/lib/form-policies";
import { localizedHRForm } from "@/lib/hr-localization";

/**
 * Curated functional taxonomy: departments own a category, but the topic
 * describes what the form actually does. Not a permissions or approval system.
 */
export interface CatalogTopic {
  id: string;
  category: string;
  label: string;
  keywords: string;
  formIds: readonly string[];
}

export const catalogTopics: readonly CatalogTopic[] = [
  { id: "hr-hiring", category: "hr", label: "التوظيف والمقابلات", keywords: "recruitment hiring interview offer onboarding probation تعيين مباشرة مقابلة", formIds: ["recruitment-requisition","interview-evaluation","job-offer","appointment-decision","employee-onboarding","probation-evaluation"] },
  { id: "hr-staff", category: "hr", label: "شؤون الموظفين", keywords: "leave business trip overtime salary اجازة انتداب راتب ساعات", formIds: ["leave-request","business-trip","overtime-request","salary-certificate"] },
  { id: "hr-development", category: "hr", label: "الأداء والتدريب وبيانات الموظفين", keywords: "performance appraisal training data change iban تقييم أداء تدريب تحديث بيانات", formIds: ["performance-appraisal","training-request","employee-data-change"] },
  { id: "hr-disciplinary", category: "hr", label: "الجزاءات والتحقيقات", keywords: "warning investigation dismissal discipline إنذار تحقيق فصل", formIds: ["written-warning","disciplinary-hearing","dismissal-review"] },
  { id: "hr-exit", category: "hr", label: "إنهاء الخدمة والمخالصة", keywords: "termination resignation settlement non renewal clearance exit تراضي انهاء استقالة مستحقات", formIds: ["mutual-termination","termination-notice","resignation-acknowledgement","final-settlement","exit-interview","clearance","nonrenewal-notice"] },

  { id: "finance-disbursement", category: "finance", label: "الصرف والسلف والتحويلات", keywords: "payments advance bank transfer cash صرف عهد سلفة بنكي", formIds: ["payment-request","cash-advance","petty-cash","bank-transfer"] },
  { id: "finance-reconcile", category: "finance", label: "التسويات والمطابقات", keywords: "reconciliation settlement تسوية مورد", formIds: ["expense-settlement","vendor-reconciliation"] },

  { id: "finance-budget", category: "finance", label: "الميزانيات والإشعارات", keywords: "budget transfer debit credit note vat ميزانية مناقلة إشعار مدين دائن", formIds: ["budget-request","debit-credit-note"] },
  { id: "finance-contractors", category: "finance", label: "مستخلصات مقاولي الباطن والتكاليف", keywords: "subcontractor interim certificate payment works claim مستخلص مقاول الباطن صرف مقاولي مقاولين", formIds: ["subcontractor-certificate"] },
  { id: "finance-project-costs", category: "finance", label: "مراقبة موازنة المشاريع والانحرافات", keywords: "cost variance forecast budget actual commitments estimate completion EAC مراقبة تكاليف مشروع موازنة انحراف", formIds: ["project-cost-variance"] },
  { id: "purchase-demand", category: "procurement", label: "طلبات وأوامر الشراء", keywords: "purchase request order طلب أمر", formIds: ["purchase-request","purchase-order"] },
  { id: "purchase-tenders", category: "procurement", label: "العروض والمنافسات", keywords: "quotation tender bid rfq comparison عروض موردين ترسية", formIds: ["price-quotation","rfq","bid-comparison"] },
  { id: "purchase-receipt", category: "procurement", label: "الاستلام ومطابقة فواتير الموردين", keywords: "goods receipt supplier invoice three way match PO GRN استلام مشتريات فاتورة مورد مطابقة ثلاثية", formIds: ["goods-receipt","supplier-evaluation","supplier-three-way-match"] },

  { id: "assets-check", category: "assets", label: "فحص وجرد الأصول", keywords: "asset inspection inventory technical جرد فحص", formIds: ["asset-inventory","asset-technical-report","asset-maintenance","asset-damage-loss"] },
  { id: "assets-sale", category: "assets", label: "الاستبعاد والبيع", keywords: "asset sale disposal approval buyer بيع استبعاد", formIds: ["asset-disposal","asset-disposal-recommendation","asset-financial-assessment","asset-sale","asset-sale-record","asset-sale-close"] },
  { id: "assets-movement", category: "assets", label: "الرسملة ونقل العهد", keywords: "capitalization transfer acquisition رسملة نقل", formIds: ["asset-transfer","asset-acquisition"] },

  { id: "warehouse-flow", category: "warehouse", label: "حركة المواد والمخزون", keywords: "stock warehouse material issue receipt transfer مخزن صرف", formIds: ["material-issue","material-receipt","stock-transfer"] },
  { id: "warehouse-count", category: "warehouse", label: "جرد المخزون وفروقات العد", keywords: "stock count inventory surplus shortage adjustment جرد مخزون فائض عجز تسوية فروقات", formIds: ["stock-count-adjustment"] },
  { id: "fleet-readiness", category: "fleet", label: "جاهزية المركبات والعهد", keywords: "vehicle inspection handover fuel شاحنة وقود", formIds: ["vehicle-handover","vehicle-inspection","fuel-request"] },
  { id: "fleet-equipment", category: "fleet", label: "تشغيل المعدات والحفارات اليومي", keywords: "excavator equipment daily log engine hours fuel حفار معدات عداد ساعات خمول تشغيل وقود", formIds: ["equipment-daily-log"] },
  { id: "operations-trips", category: "operations", label: "الرحلات والتسليم", keywords: "trip cargo dispatch delivery journey نقل شحنات", formIds: ["trip-order","cargo-delivery","trip-report"] },
  { id: "operations-hauling", category: "operations", label: "رحلات الترحيل وكميات القلابات", keywords: "haul truck trips disposal quarry load نقل ترحيل قلابات رحلات مرادم", formIds: ["hauling-daily-log"] },
  { id: "hse-incidents", category: "hse", label: "السلامة والبلاغات", keywords: "safety incident injury HSE إصابة حادث", formIds: ["incident-report"] },
  { id: "projects-delivery", category: "projects", label: "إنجاز المشاريع", keywords: "work completion project إنجاز", formIds: ["work-completion"] },
  { id: "projects-daily", category: "projects", label: "الحفر والإنتاجية والتقدم اليومي", keywords: "excavation measurement progress productivity geometric volume حفر قياس متر مكعب مستخلص كميات يومية انتاجية", formIds: ["excavation-daily-measurement","project-daily-progress"] },
  { id: "projects-quantities", category: "projects", label: "حصر الكميات ومستخلصات العملاء", keywords: "bill quantities measurement survey boq client interim certificate claim حصر كميات مستخلص عميل مطالبة دورية", formIds: ["boq-quantity-survey","client-interim-certificate"] },
  { id: "projects-changes", category: "projects", label: "طلبات وتقييم أوامر التغيير", keywords: "change order variation value duration proposed approved امر تغيير تقييم قيمة مدة مقترح معتمد", formIds: ["change-order-evaluation"] },
  { id: "it-access", category: "it", label: "صلاحيات تقنية المعلومات", keywords: "IT system access permission وصول حساب", formIds: ["it-access"] },
  { id: "legal-contracts", category: "legal", label: "العقود والمراجعات", keywords: "legal contracts review عقد", formIds: ["contract-review"] },
  { id: "admin-governance", category: "admin", label: "المراسلات والتفويضات", keywords: "memo meeting delegation decision قرار تكليف محضر مذكرة تفويض", formIds: ["internal-memo","meeting-minutes","delegation","administrative-decision"] },
  { id: "admin-services", category: "admin", label: "الخدمات الإدارية", keywords: "services administrative request خدمات", formIds: ["service-request"] },
];

const topicsByForm = new Map(catalogTopics.flatMap((topic) => topic.formIds.map((id) => [id, topic] as const)));
export const topicForForm = (formId: string): CatalogTopic | undefined => topicsByForm.get(formId);
export const topicsForCategory = (categoryId: string) =>
  catalogTopics.filter((topic) => topic.category === categoryId);

/** Arabic-normalized, diacritic-insensitive and digit-insensitive search. */
export function normalizeCatalogText(value: string): string {
  const western = value
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - 0x06f0));
  return western.normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const categoryById = new Map(categories.map((item) => [item.id, item]));

export type CatalogSort = "recommended" | "name" | "code";
export interface CatalogFilters {
  query?: string;
  category?: string;
  topic?: string;
  sort?: CatalogSort;
}

export function filterCatalog(filters: CatalogFilters, source: readonly FormDef[] = forms): FormDef[] {
  const { query = "", category = "all", topic = "all", sort = "recommended" } = filters;
  const terms = normalizeCatalogText(query).split(/\s+/).filter(Boolean);
  const matching = source.filter((form) => {
    if (category !== "all" && form.category !== category) return false;
    const formTopic = topicForForm(form.id);
    if (topic !== "all" && formTopic?.id !== topic) return false;
    if (!terms.length) return true;
    const index = normalizeCatalogText([
      form.title, form.titleEn, form.description, form.descriptionEn,
      form.code, formTopic?.label, formTopic?.keywords,
      categoryById.get(form.category)?.title,
    ].filter(Boolean).join(" "));
    return terms.every((term) => index.includes(term));
  });
  if (sort === "name") return matching.sort((a, b) => a.title.localeCompare(b.title, "ar"));
  if (sort === "code") return matching.sort((a, b) => a.code.localeCompare(b.code, "en"));
  // Curated catalogue order, within the actual department/topic.
  return matching;
}

/** Counts are based on live library data, not hardcoded marketing numbers. */
export function categoryCount(id: string): number {
  return id === "all" ? forms.length : forms.filter((form) => form.category === id).length;
}
export function topicCount(topicId: string): number {
  return forms.filter((form) => topicForForm(form.id)?.id === topicId).length;
}
export function bilingualHRCount(): number {
  return forms.filter((form) => form.category === "hr" && /[A-Za-z]/.test(localizedHRForm(form, "en").title)).length;
}
export function departmentForForm(id: string): string {
  return formPolicies[id]?.owner ?? "admin";
}
