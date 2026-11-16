import { additionalPolicies } from "@/lib/additional-forms";
import { constructionPolicies } from "@/lib/construction-forms";
import { projectFinancePolicies } from "@/lib/project-finance-forms";
import { operationalControlPolicies } from "@/lib/operational-control-forms";
import { additionalHRPolicies } from "@/lib/hr-extras";
/**
 * Individual routes for every company form.
 * Each form defines its own evidence, decisions and signoffs; there is
 * deliberately NO global "technical → finance → manager" approval rule.
 *
 * These are process design definitions, not server-enforced authorization.
 */
export type DepartmentRole = "assets" | "technical" | "finance" | "management" | "procurement" | "sales" | "warehouse" | "operations" | "legal" | "hr" | "admin" | "fleet" | "hse" | "projects" | "it";
export type InformationClass = "internal" | "financial" | "commercial" | "personal" | "restricted";
export const departmentLabels: Readonly<Record<DepartmentRole, string>> = {
  assets: "إدارة الأصول", technical: "الإدارة الفنية والصيانة", finance: "الإدارة المالية",
  management: "الإدارة العليا / صاحب الصلاحية", procurement: "المشتريات", sales: "المبيعات",
  warehouse: "المخازن", operations: "العمليات", legal: "الشؤون القانونية",
  hr: "الموارد البشرية", admin: "الشؤون الإدارية", fleet: "الأسطول",
  hse: "السلامة والجودة", projects: "المشاريع", it: "تقنية المعلومات",
};
export const informationClassLabels: Readonly<Record<InformationClass, string>> = {
  internal: "تشغيلي داخلي", financial: "مالي مقيد", commercial: "تجاري",
  personal: "بيانات موظفين", restricted: "مقيد / حساس",
};
export interface FormApprovalRoute { id: string; title: string }
export interface FormPolicy {
  id: string;
  owner: DepartmentRole;
  sensitivity: InformationClass;
  evidence: readonly string[];
  approvals: readonly FormApprovalRoute[];
  outcomes: readonly string[];
  readers: readonly DepartmentRole[];
}
export const formPolicies: Readonly<Record<string, FormPolicy>> = Object.fromEntries(
  ([
  {
    "id": "payment-request",
    "owner": "finance",
    "sensitivity": "financial",
    "evidence": [
      "مستند استحقاق",
      "سند مؤيد",
      "مطابقة الجهة الطالبة"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الإدارة المالية"
      },
      {
        "id": "stage_2",
        "title": "الرئيس التنفيذي"
      },
      {
        "id": "stage_3",
        "title": "العضو المنتدب — القرار النهائي"
      }
    ],
    "outcomes": [
      "اعتماد الصرف",
      "إعادة للمستندات",
      "رفض الصرف"
    ],
    "readers": [
      "finance",
      "management"
    ]
  },
  {
    "id": "cash-advance",
    "owner": "hr",
    "sensitivity": "financial",
    "evidence": [
      "طلب سلفة موقع",
      "الحد المتاح",
      "مدة الاستقطاع"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الموارد البشرية — تحقق الأهلية"
      },
      {
        "id": "stage_2",
        "title": "الإدارة المالية — مراجعة الالتزامات"
      },
      {
        "id": "stage_3",
        "title": "صاحب الصلاحية — القرار"
      }
    ],
    "outcomes": [
      "اعتماد",
      "إعادة",
      "رفض"
    ],
    "readers": [
      "hr",
      "finance",
      "management"
    ]
  },
  {
    "id": "purchase-request",
    "owner": "operations",
    "sensitivity": "internal",
    "evidence": [
      "وصف الاحتياج",
      "تحقق المخزون",
      "مركز تكلفة"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المخازن — التوفر"
      },
      {
        "id": "stage_2",
        "title": "المدير المختص — اعتماد الاحتياج"
      },
      {
        "id": "stage_3",
        "title": "المشتريات — بدء الإجراء"
      }
    ],
    "outcomes": [
      "تغطية من المخزن",
      "طرح طلب عروض",
      "إعادة",
      "رفض"
    ],
    "readers": [
      "operations",
      "warehouse",
      "procurement"
    ]
  },
  {
    "id": "purchase-order",
    "owner": "procurement",
    "sensitivity": "commercial",
    "evidence": [
      "ترسية معتمدة",
      "مرجع المورد",
      "ميزانية"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المشتريات — مطابقة الترسية"
      },
      {
        "id": "stage_2",
        "title": "صاحب الصلاحية — إصدار الأمر"
      }
    ],
    "outcomes": [
      "إصدار أمر شراء",
      "إعادة للمقارنة",
      "إلغاء"
    ],
    "readers": [
      "procurement",
      "management",
      "finance"
    ]
  },
  {
    "id": "price-quotation",
    "owner": "sales",
    "sensitivity": "commercial",
    "evidence": [
      "مواصفات العميل",
      "تكلفة معتمدة عند الحاجة",
      "صلاحية العرض"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "مسؤول التسعير — مراجعة العرض"
      },
      {
        "id": "stage_2",
        "title": "المخول بالتسعير — اعتماد الإرسال"
      }
    ],
    "outcomes": [
      "إرسال عرض",
      "تعديل",
      "اعتذار"
    ],
    "readers": [
      "sales",
      "management"
    ]
  },
  {
    "id": "leave-request",
    "owner": "hr",
    "sensitivity": "personal",
    "evidence": [
      "رصيد إجازات",
      "تواريخ الطلب",
      "بديل العمل"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المدير المباشر — تنظيم العمل"
      },
      {
        "id": "stage_2",
        "title": "الموارد البشرية — اعتماد الرصيد"
      }
    ],
    "outcomes": [
      "موافقة",
      "تعديل المدة",
      "رفض"
    ],
    "readers": [
      "hr",
      "management"
    ]
  },
  {
    "id": "business-trip",
    "owner": "hr",
    "sensitivity": "personal",
    "evidence": [
      "التكليف",
      "وجهة ومدة المهمة",
      "موازنة عند الحاجة"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المدير المباشر — اعتماد المهمة"
      },
      {
        "id": "stage_2",
        "title": "صاحب الصلاحية — التكليف"
      }
    ],
    "outcomes": [
      "اعتماد وانتداب",
      "تعديل",
      "رفض"
    ],
    "readers": [
      "hr",
      "management"
    ]
  },
  {
    "id": "internal-memo",
    "owner": "admin",
    "sensitivity": "internal",
    "evidence": [
      "موضوع المذكرة",
      "المرجع والمرفقات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الجهة المستلمة — الاطلاع والتوجيه"
      }
    ],
    "outcomes": [
      "إحالة",
      "حفظ",
      "طلب إيضاح"
    ],
    "readers": [
      "admin",
      "management"
    ]
  },
  {
    "id": "asset-disposal",
    "owner": "assets",
    "sensitivity": "internal",
    "evidence": [
      "رقم الأصل",
      "مبرر الدراسة",
      "حالة العهدة"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "إدارة الأصول — إحالة للفحص"
      }
    ],
    "outcomes": [
      "طلب فحص",
      "استكمال",
      "إغلاق"
    ],
    "readers": [
      "assets",
      "technical"
    ]
  },
  {
    "id": "asset-sale",
    "owner": "management",
    "sensitivity": "financial",
    "evidence": [
      "توصية فنية",
      "تقييم مالي",
      "عروض بيع",
      "صلاحية التصرف"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الإدارة المالية — مراجعة السعر"
      },
      {
        "id": "stage_2",
        "title": "صاحب الصلاحية — اعتماد البيع"
      }
    ],
    "outcomes": [
      "اعتماد بيع",
      "إعادة تقييم",
      "رفض"
    ],
    "readers": [
      "finance",
      "management"
    ]
  },
  {
    "id": "asset-transfer",
    "owner": "assets",
    "sensitivity": "internal",
    "evidence": [
      "بطاقة أصل",
      "سبب النقل",
      "فحص الحالة"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "مسؤول العهدة المصدر — تسليم"
      },
      {
        "id": "stage_2",
        "title": "مسؤول العهدة المستلم — استلام"
      },
      {
        "id": "stage_3",
        "title": "إدارة الأصول — تحديث العهدة"
      }
    ],
    "outcomes": [
      "تسليم ونقل",
      "إعادة",
      "رفض"
    ],
    "readers": [
      "assets",
      "operations"
    ]
  },
  {
    "id": "asset-inventory",
    "owner": "assets",
    "sensitivity": "internal",
    "evidence": [
      "قرار لجنة جرد",
      "كشف أصول",
      "بيان فروقات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "لجنة الجرد — اعتماد النتائج"
      },
      {
        "id": "stage_2",
        "title": "المالية — مراجعة الفروقات"
      }
    ],
    "outcomes": [
      "مطابقة",
      "تحقيق في الفرق",
      "إقفال"
    ],
    "readers": [
      "assets",
      "finance",
      "management"
    ]
  },
  {
    "id": "asset-acquisition",
    "owner": "assets",
    "sensitivity": "financial",
    "evidence": [
      "أمر شراء",
      "فاتورة",
      "محضر استلام",
      "جاهزية تشغيل"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الجهة الفنية — قبول التشغيل"
      },
      {
        "id": "stage_2",
        "title": "الإدارة المالية — اعتماد الرسملة"
      }
    ],
    "outcomes": [
      "رسملة",
      "مصروف بدل أصل",
      "إعادة"
    ],
    "readers": [
      "assets",
      "technical",
      "finance"
    ]
  },
  {
    "id": "asset-maintenance",
    "owner": "technical",
    "sensitivity": "internal",
    "evidence": [
      "بلاغ عطل",
      "فحص الحالة",
      "نطاق إصلاح"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "مشرف الصيانة — قبول التشخيص"
      },
      {
        "id": "stage_2",
        "title": "صاحب الصلاحية — اعتماد التنفيذ"
      }
    ],
    "outcomes": [
      "إصلاح",
      "تحويل إلى استبعاد",
      "إعادة تقدير"
    ],
    "readers": [
      "technical",
      "operations",
      "management"
    ]
  },
  {
    "id": "asset-damage-loss",
    "owner": "hse",
    "sensitivity": "restricted",
    "evidence": [
      "بلاغ الواقعة",
      "صور",
      "سلامة الموقع"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "السلامة — توثيق الواقعة"
      },
      {
        "id": "stage_2",
        "title": "لجنة التحقيق — استنتاجات"
      }
    ],
    "outcomes": [
      "تحقيق",
      "طلب إصلاح",
      "إحالة استبعاد"
    ],
    "readers": [
      "hse",
      "technical",
      "assets",
      "management"
    ]
  },
  {
    "id": "expense-settlement",
    "owner": "finance",
    "sensitivity": "financial",
    "evidence": [
      "سندات مصروف",
      "مرجع العهدة",
      "كشف فروقات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المحاسبة — فحص المستندات"
      },
      {
        "id": "stage_2",
        "title": "الخزينة — تسوية العهدة"
      }
    ],
    "outcomes": [
      "تسوية",
      "استرداد فرق",
      "إعادة"
    ],
    "readers": [
      "finance"
    ]
  },
  {
    "id": "petty-cash",
    "owner": "finance",
    "sensitivity": "financial",
    "evidence": [
      "احتياج العهدة",
      "أمين عهدة",
      "حدود الصرف"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الإدارة المالية — مسؤول الموازنة / مراجعة التغطية"
      },
      {
        "id": "stage_2",
        "title": "الإدارة المالية / صاحب الصلاحية — اعتماد العهدة"
      }
    ],
    "outcomes": [
      "صرف عهدة",
      "تعديل",
      "رفض"
    ],
    "readers": [
      "finance",
      "management"
    ]
  },
  {
    "id": "bank-transfer",
    "owner": "finance",
    "sensitivity": "financial",
    "evidence": [
      "فواتير معتمدة",
      "الآيبان موثق",
      "تاريخ الاستحقاق"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المحاسبة — مطابقة الاستحقاق"
      },
      {
        "id": "stage_2",
        "title": "المخول بنكيًا — اعتماد التحويل"
      }
    ],
    "outcomes": [
      "تنفيذ تحويل",
      "إيقاف",
      "إعادة"
    ],
    "readers": [
      "finance",
      "management"
    ]
  },
  {
    "id": "vendor-reconciliation",
    "owner": "finance",
    "sensitivity": "financial",
    "evidence": [
      "كشف حساب المورد",
      "دفتر الأستاذ",
      "مستندات الفروق"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "محاسب الموردين — مطابقة"
      },
      {
        "id": "stage_2",
        "title": "رئيس الحسابات — إقرار الفروق"
      }
    ],
    "outcomes": [
      "تطابق",
      "معالجة فرق",
      "طلب مستند"
    ],
    "readers": [
      "finance",
      "procurement"
    ]
  },
  {
    "id": "rfq",
    "owner": "procurement",
    "sensitivity": "commercial",
    "evidence": [
      "طلب شراء معتمد",
      "مواصفات محايدة",
      "قائمة موردين"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المشتريات — إطلاق المنافسة"
      }
    ],
    "outcomes": [
      "استقبال عروض",
      "إعادة طرح",
      "إلغاء"
    ],
    "readers": [
      "procurement",
      "operations"
    ]
  },
  {
    "id": "bid-comparison",
    "owner": "procurement",
    "sensitivity": "commercial",
    "evidence": [
      "عروض مستلمة",
      "تقييم فني مستقل عند الحاجة",
      "معايير المقارنة"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "اللجنة الفنية — مطابقة المواصفات"
      },
      {
        "id": "stage_2",
        "title": "لجنة الترسية — التوصية"
      }
    ],
    "outcomes": [
      "ترسية",
      "إعادة منافسة",
      "رفض العروض"
    ],
    "readers": [
      "procurement",
      "technical",
      "management"
    ]
  },
  {
    "id": "goods-receipt",
    "owner": "warehouse",
    "sensitivity": "internal",
    "evidence": [
      "أمر شراء",
      "فاتورة أو إذن توريد",
      "فحص الكميات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "أمين المستودع — الاستلام"
      },
      {
        "id": "stage_2",
        "title": "الفحص الفني — قبول النوعية عند الحاجة"
      }
    ],
    "outcomes": [
      "استلام كامل",
      "استلام جزئي",
      "رفض"
    ],
    "readers": [
      "warehouse",
      "procurement",
      "technical"
    ]
  },
  {
    "id": "employee-onboarding",
    "owner": "hr",
    "sensitivity": "personal",
    "evidence": [
      "عقد عمل",
      "تاريخ مباشرة",
      "الملف الوظيفي"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المدير المباشر — إثبات المباشرة"
      },
      {
        "id": "stage_2",
        "title": "الموارد البشرية — التسجيل"
      }
    ],
    "outcomes": [
      "مباشرة",
      "تأجيل",
      "إعادة"
    ],
    "readers": [
      "hr",
      "management"
    ]
  },
  {
    "id": "overtime-request",
    "owner": "hr",
    "sensitivity": "personal",
    "evidence": [
      "تكليف مسبق",
      "ساعات فعلية",
      "مقتضى التشغيل"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المدير المباشر — إثبات العمل"
      },
      {
        "id": "stage_2",
        "title": "الموارد البشرية — تحقق النظام"
      }
    ],
    "outcomes": [
      "اعتماد ساعات",
      "تعديل",
      "رفض"
    ],
    "readers": [
      "hr",
      "operations"
    ]
  },
  {
    "id": "clearance",
    "owner": "hr",
    "sensitivity": "personal",
    "evidence": [
      "قرار انتهاء علاقة",
      "جرد العهد",
      "مخالصة الإدارات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المستودعات/تقنية المعلومات — تسليم العهد"
      },
      {
        "id": "stage_2",
        "title": "الإدارة المالية — إقرار المستحقات"
      },
      {
        "id": "stage_3",
        "title": "الموارد البشرية — إغلاق الملف"
      }
    ],
    "outcomes": [
      "إخلاء",
      "التزامات متبقية",
      "إعادة"
    ],
    "readers": [
      "hr",
      "finance",
      "warehouse",
      "it"
    ]
  },
  {
    "id": "salary-certificate",
    "owner": "hr",
    "sensitivity": "personal",
    "evidence": [
      "طلب الموظف",
      "بيانات وظيفة وراتب معتمدة"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الموارد البشرية — صحة البيانات"
      }
    ],
    "outcomes": [
      "إصدار تعريف",
      "طلب تحديث",
      "رفض"
    ],
    "readers": [
      "hr"
    ]
  },
  {
    "id": "meeting-minutes",
    "owner": "admin",
    "sensitivity": "internal",
    "evidence": [
      "جدول الأعمال",
      "قائمة الحضور",
      "ملخص القرارات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "رئيس الاجتماع — إقرار المحضر"
      }
    ],
    "outcomes": [
      "اعتماد المحضر",
      "تصحيح",
      "إرجاع"
    ],
    "readers": [
      "admin",
      "management"
    ]
  },
  {
    "id": "delegation",
    "owner": "legal",
    "sensitivity": "restricted",
    "evidence": [
      "حدود التفويض",
      "مدة النفاذ",
      "أصل الصلاحية"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الشؤون القانونية — مراجعة الصيغة"
      },
      {
        "id": "stage_2",
        "title": "صاحب الصلاحية — توقيع التفويض"
      }
    ],
    "outcomes": [
      "تفعيل تفويض",
      "تعديل",
      "رفض"
    ],
    "readers": [
      "legal",
      "management"
    ]
  },
  {
    "id": "service-request",
    "owner": "admin",
    "sensitivity": "internal",
    "evidence": [
      "وصف الخدمة",
      "الموقع",
      "موعد الحاجة"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الشؤون الإدارية — جدولة الخدمة"
      }
    ],
    "outcomes": [
      "تنفيذ",
      "إحالة",
      "عدم توفر"
    ],
    "readers": [
      "admin"
    ]
  },
  {
    "id": "material-issue",
    "owner": "warehouse",
    "sensitivity": "internal",
    "evidence": [
      "إذن معتمد",
      "كود صنف",
      "رصيد متاح"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "أمين المستودع — التسليم"
      },
      {
        "id": "stage_2",
        "title": "المستلم — الإقرار"
      }
    ],
    "outcomes": [
      "صرف كامل",
      "صرف جزئي",
      "لا يوجد رصيد"
    ],
    "readers": [
      "warehouse",
      "operations"
    ]
  },
  {
    "id": "material-receipt",
    "owner": "warehouse",
    "sensitivity": "internal",
    "evidence": [
      "بيان مصدر",
      "فحص الكمية",
      "مرجع توريد"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "أمين المستودع — المطابقة"
      },
      {
        "id": "stage_2",
        "title": "الجهة المستلمة — الإقرار"
      }
    ],
    "outcomes": [
      "استلام",
      "تحفظ",
      "رفض"
    ],
    "readers": [
      "warehouse"
    ]
  },
  {
    "id": "stock-transfer",
    "owner": "warehouse",
    "sensitivity": "internal",
    "evidence": [
      "طلب موقع مستلم",
      "رصيد متاح",
      "مرجع التحويل"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المستودع المصدر — صرف"
      },
      {
        "id": "stage_2",
        "title": "المستودع المستلم — إثبات الاستلام"
      }
    ],
    "outcomes": [
      "نقل",
      "عجز",
      "رفض"
    ],
    "readers": [
      "warehouse"
    ]
  },
  {
    "id": "vehicle-handover",
    "owner": "fleet",
    "sensitivity": "internal",
    "evidence": [
      "تفويض سائق",
      "فحص مركبة",
      "قراءة عداد"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المسلّم — إقرار الحالة"
      },
      {
        "id": "stage_2",
        "title": "المستلم — إقرار العهدة"
      }
    ],
    "outcomes": [
      "تسليم",
      "تحفظ",
      "إعادة فحص"
    ],
    "readers": [
      "fleet",
      "operations"
    ]
  },
  {
    "id": "vehicle-inspection",
    "owner": "technical",
    "sensitivity": "internal",
    "evidence": [
      "قائمة نقاط فحص",
      "ترخيص وسلامة",
      "قراءة عداد"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الفاحص — تصنيف الجاهزية"
      }
    ],
    "outcomes": [
      "جاهزة",
      "صيانة مطلوبة",
      "إيقاف"
    ],
    "readers": [
      "technical",
      "fleet",
      "operations"
    ]
  },
  {
    "id": "fuel-request",
    "owner": "fleet",
    "sensitivity": "internal",
    "evidence": [
      "مركبة معتمدة",
      "قراءة عداد",
      "سياسة وقود"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "مشرف الأسطول — استحقاق الكمية"
      }
    ],
    "outcomes": [
      "تعبئة",
      "تعديل كمية",
      "رفض"
    ],
    "readers": [
      "fleet",
      "operations"
    ]
  },
  {
    "id": "trip-order",
    "owner": "operations",
    "sensitivity": "internal",
    "evidence": [
      "مهمة نقل",
      "مركبة صالحة",
      "بيانات السائق"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "مشرف التشغيل — صلاحية المهمة"
      }
    ],
    "outcomes": [
      "إصدار رحلة",
      "إعادة جدولة",
      "إلغاء"
    ],
    "readers": [
      "operations",
      "fleet"
    ]
  },
  {
    "id": "cargo-delivery",
    "owner": "operations",
    "sensitivity": "internal",
    "evidence": [
      "أمر رحلة",
      "مستند شحنة",
      "إقرار جهة الاستلام"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "مسؤول الاستلام — إثبات الكمية"
      }
    ],
    "outcomes": [
      "تسليم",
      "نقص/تلف",
      "إعادة"
    ],
    "readers": [
      "operations"
    ]
  },
  {
    "id": "trip-report",
    "owner": "operations",
    "sensitivity": "internal",
    "evidence": [
      "أمر رحلة",
      "محضر تسليم",
      "بيان المسافات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "مشرف التشغيل — إقفال الرحلة"
      }
    ],
    "outcomes": [
      "إقفال",
      "تقرير مخالفة",
      "إعادة"
    ],
    "readers": [
      "operations",
      "finance"
    ]
  },
  {
    "id": "incident-report",
    "owner": "hse",
    "sensitivity": "restricted",
    "evidence": [
      "مكان وتاريخ",
      "إجراءات عاجلة",
      "شهادات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "مسؤول السلامة — التحقيق الأولي"
      },
      {
        "id": "stage_2",
        "title": "مدير الموقع — خطة المعالجة"
      }
    ],
    "outcomes": [
      "تصحيح",
      "تصعيد",
      "متابعة"
    ],
    "readers": [
      "hse",
      "management"
    ]
  },
  {
    "id": "work-completion",
    "owner": "projects",
    "sensitivity": "internal",
    "evidence": [
      "مخطط معتمد",
      "كشف كميات",
      "فحص جودة"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "مهندس الموقع — قياس الإنجاز"
      },
      {
        "id": "stage_2",
        "title": "مدير المشروع — اعتماد الأعمال"
      }
    ],
    "outcomes": [
      "إنجاز",
      "تحفظ",
      "إعادة تنفيذ"
    ],
    "readers": [
      "projects",
      "operations"
    ]
  },
  {
    "id": "it-access",
    "owner": "it",
    "sensitivity": "restricted",
    "evidence": [
      "تكليف وظيفة",
      "مبرر حاجة",
      "حدود صلاحية"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "مدير الموظف — تبرير الحاجة"
      },
      {
        "id": "stage_2",
        "title": "تقنية المعلومات — فحص الصلاحية"
      }
    ],
    "outcomes": [
      "منح صلاحية",
      "تقييد",
      "رفض"
    ],
    "readers": [
      "it",
      "management"
    ]
  },
  {
    "id": "contract-review",
    "owner": "legal",
    "sensitivity": "restricted",
    "evidence": [
      "مسودة عقد",
      "تفويض المفاوض",
      "مرفقات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الشؤون القانونية — المراجعة"
      },
      {
        "id": "stage_2",
        "title": "الجهة الطالبة — استلام التعليقات"
      }
    ],
    "outcomes": [
      "اعتماد صياغة",
      "تعديل بنود",
      "رفض"
    ],
    "readers": [
      "legal",
      "management"
    ]
  },
  {
    "id": "asset-technical-report",
    "owner": "technical",
    "sensitivity": "internal",
    "evidence": [
      "طلب فحص",
      "فحص وتوثيق أعطال",
      "صور"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "مشرف الصيانة — اعتماد الرأي الفني"
      }
    ],
    "outcomes": [
      "إصلاح",
      "استمرار تشغيل",
      "ترشيح للاستبعاد"
    ],
    "readers": [
      "technical",
      "assets"
    ]
  },
  {
    "id": "asset-disposal-recommendation",
    "owner": "assets",
    "sensitivity": "internal",
    "evidence": [
      "تقرير فني",
      "بدائل الإصلاح",
      "توصية معللة"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "لجنة الأصول — اعتماد التوصية"
      }
    ],
    "outcomes": [
      "بيع",
      "إصلاح",
      "إبقاء",
      "تخريد"
    ],
    "readers": [
      "assets",
      "technical",
      "management"
    ]
  },
  {
    "id": "asset-financial-assessment",
    "owner": "finance",
    "sensitivity": "financial",
    "evidence": [
      "توصية أصل",
      "كشف إهلاك",
      "تقييم السوق"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "رئيس الحسابات — اعتماد التقييم"
      }
    ],
    "outcomes": [
      "إحالة لاعتماد البيع",
      "إعادة احتساب",
      "تعليق"
    ],
    "readers": [
      "finance",
      "management"
    ]
  },
  {
    "id": "asset-sale-record",
    "owner": "sales",
    "sensitivity": "commercial",
    "evidence": [
      "موافقة بيع",
      "سعر نهائي",
      "مستند تحصيل",
      "تسليم"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "مسؤول التسليم — إثبات الواقع"
      },
      {
        "id": "stage_2",
        "title": "الإدارة المالية — تأكيد التحصيل"
      }
    ],
    "outcomes": [
      "إتمام بيع",
      "تعليق حتى السداد",
      "إلغاء"
    ],
    "readers": [
      "sales",
      "finance",
      "legal"
    ]
  },
  {
    "id": "asset-sale-close",
    "owner": "finance",
    "sensitivity": "financial",
    "evidence": [
      "محضر بيع",
      "إثبات تحصيل",
      "قيد استبعاد"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "محاسب الأصول — إعداد القيود"
      },
      {
        "id": "stage_2",
        "title": "رئيس الحسابات — اعتماد الإقفال"
      }
    ],
    "outcomes": [
      "إقفال",
      "إعادة قيد",
      "تعليق"
    ],
    "readers": [
      "finance",
      "management"
    ]
  }
] as FormPolicy[]).concat(additionalHRPolicies, additionalPolicies, constructionPolicies, projectFinancePolicies, operationalControlPolicies).map((policy) => [policy.id, policy]),
);
export function policyForForm(id: string): FormPolicy | undefined { return formPolicies[id]; }

/** Exceptional reviews apply only when the stated business condition occurs.
 * They are advisory rules until implemented and verified by the backend.
 */
export interface ConditionalReview {
  trigger: string;
  owner: DepartmentRole;
  action: string;
}
export const conditionalReviews: Readonly<Record<string, readonly ConditionalReview[]>> = {
  "purchase-request": [{ trigger: "المخزون يغطي الاحتياج", owner: "warehouse", action: "صرف من المخزن دون بدء منافسة شراء" }],
  "purchase-order": [{ trigger: "القيمة تتجاوز سقف تفويض الشراء المعتمد", owner: "finance", action: "مراجعة الموازنة ورفع الاعتماد لصاحب الصلاحية الأعلى" }],
  "asset-maintenance": [{ trigger: "الإصلاح يتجاوز الحد المالي المفوض أو يمثل تحسينًا رأسماليًا", owner: "finance", action: "فحص الرسملة والموازنة قبل الموافقة النهائية" }],
  "asset-inventory": [{ trigger: "وجود فرق جرد غير مفسر", owner: "finance", action: "فتح تسوية أو تحقيق منفصل بدل إقفال الجرد تلقائيًا" }],
  "asset-damage-loss": [{ trigger: "وجود مطالبة تأمين أو شبهة مسؤولية قانونية", owner: "legal", action: "مراجعة المسؤولية والتأمين بصورة منفصلة عن تقرير الحادث الفني" }],
  "bank-transfer": [{ trigger: "تغير الآيبان أو المستفيد عن البيانات المعتمدة", owner: "finance", action: "تحقق مستقل قبل تنفيذ التحويل" }],
  "bid-comparison": [{ trigger: "المواصفات تتطلب تقييمًا فنيًا تخصصيًا", owner: "technical", action: "تقييم فني مستقل دون اطلاع المقيم على الأسعار قبل اعتماد النتيجة" }],
  "goods-receipt": [{ trigger: "وجود عجز أو تلف أو عدم تطابق", owner: "warehouse", action: "محضر تحفظ أو رفض واستكمال مطالبة المورد" }],
  "clearance": [{ trigger: "وجود عهد أو مستحقات أو التزامات معلقة", owner: "finance", action: "إيقاف إخلاء الطرف النهائي حتى تسوية الالتزامات" }],
  "it-access": [{ trigger: "الصلاحية مرتفعة أو تمنح قدرة على اعتماد أو تعديل بيانات حساسة", owner: "it", action: "مراجعة فصل الواجبات والموافقة الإضافية وتحديد تاريخ انتهاء" }],
  "contract-review": [{ trigger: "العقد عالي القيمة أو يتضمن مخاطر غير اعتيادية", owner: "management", action: "رفع الاستثناء لجهة التفويض المناسبة" }],
  "vehicle-inspection": [{ trigger: "المركبة غير آمنة أو بها عطل يؤثر في السلامة", owner: "technical", action: "إيقاف التشغيل وفتح طلب صيانة قبل أي أمر رحلة" }],
  "incident-report": [{ trigger: "حادث جسيم أو إصابة تتطلب تبليغًا نظاميًا", owner: "hse", action: "اتباع مسار البلاغ النظامي والتحقيق بدل إغلاق البلاغ إداريًا" }],
  "asset-disposal-recommendation": [{ trigger: "التوصية بالإصلاح أو الاستمرار بدل البيع", owner: "assets", action: "إنهاء مسار البيع وتحويل المعاملة للصيانة أو إبقاء الأصل" }],
};
