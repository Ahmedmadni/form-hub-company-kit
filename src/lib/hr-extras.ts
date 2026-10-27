/** HR form content is a reviewable administrative draft, NOT an approved government form. */
import type { FormDef } from "@/lib/forms";
import type { FormPolicy } from "@/lib/form-policies";
export const additionalHRForms: FormDef[] = [
  {
    "id": "recruitment-requisition",
    "code": "HR-RQ-07",
    "title": "طلب اعتماد شاغر وظيفي",
    "titleEn": "Recruitment Requisition",
    "category": "hr",
    "description": "طلب اعتماد شاغر وظيفي",
    "descriptionEn": "Recruitment Requisition",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Basic Information",
        "fields": [
          {
            "name": "hr_1_1",
            "label": "المسمى الوظيفي",
            "labelEn": "Position",
            "type": "text"
          },
          {
            "name": "hr_1_2",
            "label": "الإدارة الطالبة",
            "labelEn": "Department",
            "type": "text"
          },
          {
            "name": "hr_1_3",
            "label": "عدد الوظائف",
            "labelEn": "Headcount",
            "type": "text"
          }
        ]
      },
      {
        "title": "التفاصيل والمرفقات",
        "titleEn": "Details and Evidence",
        "fields": [
          {
            "name": "hr_1_4",
            "label": "مبررات الاحتياج",
            "labelEn": "Business justification",
            "type": "textarea"
          },
          {
            "name": "hr_1_5",
            "label": "المؤهلات المطلوبة",
            "labelEn": "Required qualifications",
            "type": "text"
          },
          {
            "name": "hr_1_6",
            "label": "موعد المباشرة",
            "labelEn": "Start date",
            "type": "date"
          }
        ]
      },
      {
        "title": "الإقرار والمراجعة",
        "titleEn": "Declaration and Review",
        "fields": [
          {
            "name": "hr_1_7",
            "label": "التكلفة التقديرية (ر.س)",
            "labelEn": "Budget (SAR)",
            "type": "number"
          },
          {
            "name": "hr_1_8",
            "label": "مرجع الموافقة",
            "labelEn": "Approval reference",
            "type": "text"
          }
        ]
      },
      {
        "title": "المستندات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المرفقات",
            "labelEn": "Attachments",
            "type": "checkboxes",
            "options": [
              "مستند أساسي",
              "إثبات أو إفادة",
              "مستند تكميلي"
            ],
            "optionsEn": [
              "Primary document",
              "Evidence or statement",
              "Additional document"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "الموظف / صاحب الطلب",
      "مسؤول الموارد البشرية"
    ],
    "signaturesEn": [
      "Employee / requester",
      "HR representative"
    ],
    "notice": "مسودة إدارية؛ تُراجع الشروط والسياسات المعتمدة قبل التوقيع.",
    "noticeEn": "Administrative draft. Verify current contract terms and applicable Saudi regulations before signature."
  },
  {
    "id": "interview-evaluation",
    "code": "HR-IN-08",
    "title": "تقييم مقابلة شخصية",
    "titleEn": "Interview Assessment",
    "category": "hr",
    "description": "تقييم مقابلة شخصية",
    "descriptionEn": "Interview Assessment",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Basic Information",
        "fields": [
          {
            "name": "hr_2_1",
            "label": "اسم المرشح",
            "labelEn": "Candidate",
            "type": "text"
          },
          {
            "name": "hr_2_2",
            "label": "المسمى الوظيفي",
            "labelEn": "Position",
            "type": "text"
          },
          {
            "name": "hr_2_3",
            "label": "تاريخ المقابلة",
            "labelEn": "Interview date",
            "type": "date"
          }
        ]
      },
      {
        "title": "التفاصيل والمرفقات",
        "titleEn": "Details and Evidence",
        "fields": [
          {
            "name": "hr_2_4",
            "label": "الفاحص",
            "labelEn": "Interviewer",
            "type": "text"
          },
          {
            "name": "hr_2_5",
            "label": "المؤهلات",
            "labelEn": "Qualifications",
            "type": "text"
          },
          {
            "name": "hr_2_6",
            "label": "الخبرة",
            "labelEn": "Experience",
            "type": "text"
          }
        ]
      },
      {
        "title": "الإقرار والمراجعة",
        "titleEn": "Declaration and Review",
        "fields": [
          {
            "name": "hr_2_7",
            "label": "التقييم الفني",
            "labelEn": "Technical rating",
            "type": "text"
          },
          {
            "name": "hr_2_8",
            "label": "التواصل",
            "labelEn": "Communication",
            "type": "text"
          },
          {
            "name": "hr_2_9",
            "label": "التوصية",
            "labelEn": "Recommendation",
            "type": "textarea"
          }
        ]
      },
      {
        "title": "المستندات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المرفقات",
            "labelEn": "Attachments",
            "type": "checkboxes",
            "options": [
              "مستند أساسي",
              "إثبات أو إفادة",
              "مستند تكميلي"
            ],
            "optionsEn": [
              "Primary document",
              "Evidence or statement",
              "Additional document"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "الموظف / صاحب الطلب",
      "مسؤول الموارد البشرية"
    ],
    "signaturesEn": [
      "Employee / requester",
      "HR representative"
    ],
    "notice": "مسودة إدارية؛ تُراجع الشروط والسياسات المعتمدة قبل التوقيع.",
    "noticeEn": "Administrative draft. Verify current contract terms and applicable Saudi regulations before signature."
  },
  {
    "id": "job-offer",
    "code": "HR-OF-09",
    "title": "خطاب عرض وظيفي",
    "titleEn": "Employment Offer",
    "category": "hr",
    "description": "خطاب عرض وظيفي",
    "descriptionEn": "Employment Offer",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Basic Information",
        "fields": [
          {
            "name": "hr_3_1",
            "label": "اسم المرشح",
            "labelEn": "Candidate",
            "type": "text"
          },
          {
            "name": "hr_3_2",
            "label": "المسمى الوظيفي",
            "labelEn": "Position",
            "type": "text"
          },
          {
            "name": "hr_3_3",
            "label": "موقع العمل",
            "labelEn": "Work location",
            "type": "text"
          }
        ]
      },
      {
        "title": "التفاصيل والمرفقات",
        "titleEn": "Details and Evidence",
        "fields": [
          {
            "name": "hr_3_4",
            "label": "تاريخ البدء المقترح",
            "labelEn": "Proposed joining date",
            "type": "date"
          },
          {
            "name": "hr_3_5",
            "label": "الراتب الأساسي (ر.س)",
            "labelEn": "Basic salary (SAR)",
            "type": "number"
          },
          {
            "name": "hr_3_6",
            "label": "بدل السكن (ر.س)",
            "labelEn": "Housing (SAR)",
            "type": "number"
          }
        ]
      },
      {
        "title": "الإقرار والمراجعة",
        "titleEn": "Declaration and Review",
        "fields": [
          {
            "name": "hr_3_7",
            "label": "بدل النقل (ر.س)",
            "labelEn": "Transport (SAR)",
            "type": "number"
          },
          {
            "name": "hr_3_8",
            "label": "إجمالي الراتب (ر.س)",
            "labelEn": "Total wage (SAR)",
            "type": "number"
          },
          {
            "name": "hr_3_9",
            "label": "نوع العقد",
            "labelEn": "Contract type",
            "type": "text"
          },
          {
            "name": "hr_3_10",
            "label": "مدة العقد",
            "labelEn": "Contract term",
            "type": "text"
          },
          {
            "name": "hr_3_11",
            "label": "صلاحية العرض",
            "labelEn": "Offer validity",
            "type": "text"
          }
        ]
      },
      {
        "title": "المستندات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المرفقات",
            "labelEn": "Attachments",
            "type": "checkboxes",
            "options": [
              "مستند أساسي",
              "إثبات أو إفادة",
              "مستند تكميلي"
            ],
            "optionsEn": [
              "Primary document",
              "Evidence or statement",
              "Additional document"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "الموظف / صاحب الطلب",
      "مسؤول الموارد البشرية"
    ],
    "signaturesEn": [
      "Employee / requester",
      "HR representative"
    ],
    "notice": "هذا العرض مسودة إدارية وليس عقد عمل موثقًا؛ تُراجع شروطه ويُوثق العقد وفق القنوات المعتمدة.",
    "noticeEn": "This is an administrative offer draft, not an officially documented employment contract."
  },
  {
    "id": "probation-evaluation",
    "code": "HR-PB-10",
    "title": "تقييم فترة التجربة",
    "titleEn": "Probation Review",
    "category": "hr",
    "description": "تقييم فترة التجربة",
    "descriptionEn": "Probation Review",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Basic Information",
        "fields": [
          {
            "name": "hr_4_1",
            "label": "اسم الموظف",
            "labelEn": "Employee name",
            "type": "text"
          },
          {
            "name": "hr_4_2",
            "label": "رقم الموظف",
            "labelEn": "Employee ID",
            "type": "text"
          },
          {
            "name": "hr_4_3",
            "label": "تاريخ المباشرة",
            "labelEn": "Joining date",
            "type": "date"
          }
        ]
      },
      {
        "title": "التفاصيل والمرفقات",
        "titleEn": "Details and Evidence",
        "fields": [
          {
            "name": "hr_4_4",
            "label": "مدة التجربة المتفق عليها",
            "labelEn": "Agreed probation",
            "type": "text"
          },
          {
            "name": "hr_4_5",
            "label": "تقييم الأداء",
            "labelEn": "Performance",
            "type": "text"
          },
          {
            "name": "hr_4_6",
            "label": "الانضباط",
            "labelEn": "Attendance",
            "type": "text"
          }
        ]
      },
      {
        "title": "الإقرار والمراجعة",
        "titleEn": "Declaration and Review",
        "fields": [
          {
            "name": "hr_4_7",
            "label": "أدلة التقييم",
            "labelEn": "Evidence",
            "type": "text"
          },
          {
            "name": "hr_4_8",
            "label": "توصية المدير",
            "labelEn": "Manager recommendation",
            "type": "text"
          },
          {
            "name": "hr_4_9",
            "label": "مراجعة العقد",
            "labelEn": "Contract review",
            "type": "text"
          }
        ]
      },
      {
        "title": "المستندات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المرفقات",
            "labelEn": "Attachments",
            "type": "checkboxes",
            "options": [
              "مستند أساسي",
              "إثبات أو إفادة",
              "مستند تكميلي"
            ],
            "optionsEn": [
              "Primary document",
              "Evidence or statement",
              "Additional document"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "الموظف / صاحب الطلب",
      "مسؤول الموارد البشرية"
    ],
    "signaturesEn": [
      "Employee / requester",
      "HR representative"
    ],
    "notice": "تحقق من النص الصريح لفترة التجربة في العقد ومدتها وأحكام المادتين 53 و54 قبل أي قرار.",
    "noticeEn": "Confirm written probation terms and Labor Law Articles 53–54 before any decision."
  },
  {
    "id": "written-warning",
    "code": "HR-WN-11",
    "title": "إشعار إنذار وظيفي",
    "titleEn": "Written Warning",
    "category": "hr",
    "description": "إشعار إنذار وظيفي",
    "descriptionEn": "Written Warning",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Basic Information",
        "fields": [
          {
            "name": "hr_5_1",
            "label": "اسم الموظف",
            "labelEn": "Employee name",
            "type": "text"
          },
          {
            "name": "hr_5_2",
            "label": "تاريخ الواقعة",
            "labelEn": "Incident date",
            "type": "date"
          },
          {
            "name": "hr_5_3",
            "label": "المخالفة المنسوبة",
            "labelEn": "Allegation",
            "type": "text"
          }
        ]
      },
      {
        "title": "التفاصيل والمرفقات",
        "titleEn": "Details and Evidence",
        "fields": [
          {
            "name": "hr_5_4",
            "label": "مرجع اللائحة",
            "labelEn": "Policy reference",
            "type": "text"
          },
          {
            "name": "hr_5_5",
            "label": "تاريخ التبليغ",
            "labelEn": "Notice date",
            "type": "date"
          },
          {
            "name": "hr_5_6",
            "label": "ملخص دفاع الموظف",
            "labelEn": "Employee response",
            "type": "textarea"
          }
        ]
      },
      {
        "title": "الإقرار والمراجعة",
        "titleEn": "Declaration and Review",
        "fields": [
          {
            "name": "hr_5_7",
            "label": "مرجع التحقيق",
            "labelEn": "Investigation",
            "type": "text"
          },
          {
            "name": "hr_5_8",
            "label": "نص الإنذار",
            "labelEn": "Warning text",
            "type": "textarea"
          },
          {
            "name": "hr_5_9",
            "label": "إثبات التسليم",
            "labelEn": "Proof of delivery",
            "type": "text"
          }
        ]
      },
      {
        "title": "المستندات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المرفقات",
            "labelEn": "Attachments",
            "type": "checkboxes",
            "options": [
              "مستند أساسي",
              "إثبات أو إفادة",
              "مستند تكميلي"
            ],
            "optionsEn": [
              "Primary document",
              "Evidence or statement",
              "Additional document"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "مسؤول الموارد البشرية",
      "العامل — إقرار الاستلام"
    ],
    "signaturesEn": [
      "HR representative",
      "Employee — acknowledgement of receipt"
    ],
    "notice": "الإنذار لا يصدر إلا بعد التبليغ والتحقيق وسماع دفاع العامل وفق المواد 66 و71 و72 ولائحة تنظيم العمل.",
    "noticeEn": "A warning requires written notice, employee defence, investigation and applicable disciplinary procedures."
  },
  {
    "id": "disciplinary-hearing",
    "code": "HR-DH-12",
    "title": "محضر تحقيق وظيفي",
    "titleEn": "Disciplinary Hearing",
    "category": "hr",
    "description": "محضر تحقيق وظيفي",
    "descriptionEn": "Disciplinary Hearing",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Basic Information",
        "fields": [
          {
            "name": "hr_6_1",
            "label": "اسم الموظف",
            "labelEn": "Employee name",
            "type": "text"
          },
          {
            "name": "hr_6_2",
            "label": "تاريخ الجلسة",
            "labelEn": "Hearing date",
            "type": "date"
          },
          {
            "name": "hr_6_3",
            "label": "محل الواقعة",
            "labelEn": "Incident details",
            "type": "textarea"
          }
        ]
      },
      {
        "title": "التفاصيل والمرفقات",
        "titleEn": "Details and Evidence",
        "fields": [
          {
            "name": "hr_6_4",
            "label": "الإخطار المكتوب",
            "labelEn": "Written notice",
            "type": "text"
          },
          {
            "name": "hr_6_5",
            "label": "إفادة العامل",
            "labelEn": "Employee statement",
            "type": "text"
          },
          {
            "name": "hr_6_6",
            "label": "الأدلة والشهود",
            "labelEn": "Evidence and witnesses",
            "type": "textarea"
          }
        ]
      },
      {
        "title": "الإقرار والمراجعة",
        "titleEn": "Declaration and Review",
        "fields": [
          {
            "name": "hr_6_7",
            "label": "رد الموظف",
            "labelEn": "Employee defence",
            "type": "text"
          },
          {
            "name": "hr_6_8",
            "label": "نتيجة التحقيق",
            "labelEn": "Findings",
            "type": "text"
          },
          {
            "name": "hr_6_9",
            "label": "التوصية",
            "labelEn": "Recommendation",
            "type": "textarea"
          }
        ]
      },
      {
        "title": "المستندات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المرفقات",
            "labelEn": "Attachments",
            "type": "checkboxes",
            "options": [
              "مستند أساسي",
              "إثبات أو إفادة",
              "مستند تكميلي"
            ],
            "optionsEn": [
              "Primary document",
              "Evidence or statement",
              "Additional document"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "الموظف / صاحب الطلب",
      "مسؤول الموارد البشرية"
    ],
    "signaturesEn": [
      "Employee / requester",
      "HR representative"
    ],
    "notice": "توثق أقوال العامل وأدلته دون افتراض ثبوت المخالفة؛ هذا المحضر ليس قرارًا بالفصل.",
    "noticeEn": "Record the employee's defence impartially. This hearing is not a dismissal decision."
  },
  {
    "id": "mutual-termination",
    "code": "HR-MT-13",
    "title": "اتفاق إنهاء بالتراضي",
    "titleEn": "Mutual Termination Agreement",
    "category": "hr",
    "description": "اتفاق إنهاء بالتراضي",
    "descriptionEn": "Mutual Termination Agreement",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Basic Information",
        "fields": [
          {
            "name": "hr_7_1",
            "label": "اسم العامل",
            "labelEn": "Employee name",
            "type": "text"
          },
          {
            "name": "hr_7_2",
            "label": "مرجع العقد",
            "labelEn": "Contract reference",
            "type": "text"
          },
          {
            "name": "hr_7_3",
            "label": "تاريخ الاتفاق",
            "labelEn": "Agreement date",
            "type": "date"
          }
        ]
      },
      {
        "title": "التفاصيل والمرفقات",
        "titleEn": "Details and Evidence",
        "fields": [
          {
            "name": "hr_7_4",
            "label": "آخر يوم عمل",
            "labelEn": "Final working day",
            "type": "text"
          },
          {
            "name": "hr_7_5",
            "label": "شروط الاتفاق",
            "labelEn": "Agreed terms",
            "type": "textarea"
          },
          {
            "name": "hr_7_6",
            "label": "الحقوق المالية",
            "labelEn": "Entitlements",
            "type": "textarea"
          }
        ]
      },
      {
        "title": "الإقرار والمراجعة",
        "titleEn": "Declaration and Review",
        "fields": [
          {
            "name": "hr_7_7",
            "label": "إقرار موافقة العامل كتابةً",
            "labelEn": "Employee written consent",
            "type": "text"
          },
          {
            "name": "hr_7_8",
            "label": "توقيع العامل",
            "labelEn": "Employee signature",
            "type": "text"
          },
          {
            "name": "hr_7_9",
            "label": "توقيع صاحب العمل",
            "labelEn": "Employer signature",
            "type": "text"
          }
        ]
      },
      {
        "title": "المستندات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المرفقات",
            "labelEn": "Attachments",
            "type": "checkboxes",
            "options": [
              "مستند أساسي",
              "إثبات أو إفادة",
              "مستند تكميلي"
            ],
            "optionsEn": [
              "Primary document",
              "Evidence or statement",
              "Additional document"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "العامل — الموافقة الخطية",
      "ممثل صاحب العمل"
    ],
    "signaturesEn": [
      "Employee — written agreement",
      "Employer representative"
    ],
    "notice": "إنهاء التراضي وفق المادة 74 يستلزم موافقة العامل كتابةً. لا يُسقط توقيع هذا النموذج الحقوق النظامية.",
    "noticeEn": "Mutual termination under Article 74 requires the employee's written consent. This form does not waive statutory rights."
  },
  {
    "id": "termination-notice",
    "code": "HR-TN-14",
    "title": "إشعار إنهاء عقد عمل",
    "titleEn": "Employment Termination Notice",
    "category": "hr",
    "description": "إشعار إنهاء عقد عمل",
    "descriptionEn": "Employment Termination Notice",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Basic Information",
        "fields": [
          {
            "name": "hr_8_1",
            "label": "اسم العامل",
            "labelEn": "Employee name",
            "type": "text"
          },
          {
            "name": "hr_8_2",
            "label": "رقم العقد",
            "labelEn": "Contract number",
            "type": "text"
          },
          {
            "name": "hr_8_3",
            "label": "نوع العقد",
            "labelEn": "Contract type",
            "type": "text"
          }
        ]
      },
      {
        "title": "التفاصيل والمرفقات",
        "titleEn": "Details and Evidence",
        "fields": [
          {
            "name": "hr_8_4",
            "label": "جهة المبادرة",
            "labelEn": "Initiating party",
            "type": "text"
          },
          {
            "name": "hr_8_5",
            "label": "السبب والسند",
            "labelEn": "Ground and legal basis",
            "type": "textarea"
          },
          {
            "name": "hr_8_6",
            "label": "تاريخ الإشعار",
            "labelEn": "Notice date",
            "type": "date"
          }
        ]
      },
      {
        "title": "الإقرار والمراجعة",
        "titleEn": "Declaration and Review",
        "fields": [
          {
            "name": "hr_8_7",
            "label": "مدة الإشعار النظامية",
            "labelEn": "Applicable notice period",
            "type": "text"
          },
          {
            "name": "hr_8_8",
            "label": "آخر يوم عمل",
            "labelEn": "Final day",
            "type": "text"
          },
          {
            "name": "hr_8_9",
            "label": "إثبات الاستلام",
            "labelEn": "Proof of delivery",
            "type": "text"
          }
        ]
      },
      {
        "title": "المستندات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المرفقات",
            "labelEn": "Attachments",
            "type": "checkboxes",
            "options": [
              "مستند أساسي",
              "إثبات أو إفادة",
              "مستند تكميلي"
            ],
            "optionsEn": [
              "Primary document",
              "Evidence or statement",
              "Additional document"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "ممثل صاحب العمل",
      "العامل — إثبات الاستلام"
    ],
    "signaturesEn": [
      "Employer representative",
      "Employee — acknowledgement of receipt"
    ],
    "notice": "تحدد مدة الإشعار والأساس القانوني حسب نوع العقد والجهة والسبب؛ راجع المواد 74–77 والعقد قبل الإرسال.",
    "noticeEn": "Notice periods depend on contract type, initiating party and legal grounds. Review Articles 74–77."
  },
  {
    "id": "dismissal-review",
    "code": "HR-DS-15",
    "title": "طلب مراجعة فصل موظف",
    "titleEn": "Proposed Dismissal Review",
    "category": "hr",
    "description": "طلب مراجعة فصل موظف",
    "descriptionEn": "Proposed Dismissal Review",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Basic Information",
        "fields": [
          {
            "name": "hr_9_1",
            "label": "اسم الموظف",
            "labelEn": "Employee name",
            "type": "text"
          },
          {
            "name": "hr_9_2",
            "label": "مرجع العقد",
            "labelEn": "Contract reference",
            "type": "text"
          },
          {
            "name": "hr_9_3",
            "label": "السبب المدعى",
            "labelEn": "Alleged ground",
            "type": "textarea"
          }
        ]
      },
      {
        "title": "التفاصيل والمرفقات",
        "titleEn": "Details and Evidence",
        "fields": [
          {
            "name": "hr_9_4",
            "label": "المادة محل الدراسة",
            "labelEn": "Legal article",
            "type": "text"
          },
          {
            "name": "hr_9_5",
            "label": "سجل الإنذارات",
            "labelEn": "Relevant warnings",
            "type": "textarea"
          },
          {
            "name": "hr_9_6",
            "label": "محضر التحقيق",
            "labelEn": "Investigation",
            "type": "text"
          }
        ]
      },
      {
        "title": "الإقرار والمراجعة",
        "titleEn": "Declaration and Review",
        "fields": [
          {
            "name": "hr_9_7",
            "label": "دفاع الموظف",
            "labelEn": "Defence",
            "type": "textarea"
          },
          {
            "name": "hr_9_8",
            "label": "المراجعة النظامية",
            "labelEn": "Legal review",
            "type": "textarea"
          },
          {
            "name": "hr_9_9",
            "label": "التعويضات المحتملة",
            "labelEn": "Potential compensation",
            "type": "text"
          }
        ]
      },
      {
        "title": "المستندات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المرفقات",
            "labelEn": "Attachments",
            "type": "checkboxes",
            "options": [
              "مستند أساسي",
              "إثبات أو إفادة",
              "مستند تكميلي"
            ],
            "optionsEn": [
              "Primary document",
              "Evidence or statement",
              "Additional document"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "الموارد البشرية",
      "الشؤون القانونية"
    ],
    "signaturesEn": [
      "Human Resources",
      "Legal review"
    ],
    "notice": "المادة 80 حالات استثنائية؛ يجب إثبات السبب وتمكين الموظف من الدفاع. هذا النموذج مراجعة وليس فصلًا نافذًا.",
    "noticeEn": "Article 80 dismissal is exceptional and subject to proof and employee defence. This form is not a final dismissal."
  },
  {
    "id": "resignation-acknowledgement",
    "code": "HR-RS-16",
    "title": "إقرار استلام استقالة",
    "titleEn": "Resignation Acknowledgement",
    "category": "hr",
    "description": "إقرار استلام استقالة",
    "descriptionEn": "Resignation Acknowledgement",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Basic Information",
        "fields": [
          {
            "name": "hr_10_1",
            "label": "اسم الموظف",
            "labelEn": "Employee name",
            "type": "text"
          },
          {
            "name": "hr_10_2",
            "label": "تاريخ تقديم الطلب",
            "labelEn": "Submission date",
            "type": "date"
          },
          {
            "name": "hr_10_3",
            "label": "نوع العقد",
            "labelEn": "Contract type",
            "type": "text"
          }
        ]
      },
      {
        "title": "التفاصيل والمرفقات",
        "titleEn": "Details and Evidence",
        "fields": [
          {
            "name": "hr_10_4",
            "label": "طلب الموظف",
            "labelEn": "Employee request",
            "type": "text"
          },
          {
            "name": "hr_10_5",
            "label": "آخر يوم عمل مقترح",
            "labelEn": "Proposed final day",
            "type": "text"
          },
          {
            "name": "hr_10_6",
            "label": "تاريخ استلام الطلب",
            "labelEn": "Acknowledgement date",
            "type": "date"
          }
        ]
      },
      {
        "title": "الإقرار والمراجعة",
        "titleEn": "Declaration and Review",
        "fields": [
          {
            "name": "hr_10_7",
            "label": "مرجع القناة الرسمية",
            "labelEn": "Platform reference",
            "type": "text"
          },
          {
            "name": "hr_10_8",
            "label": "خطة التسليم",
            "labelEn": "Handover plan",
            "type": "text"
          }
        ]
      },
      {
        "title": "المستندات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المرفقات",
            "labelEn": "Attachments",
            "type": "checkboxes",
            "options": [
              "مستند أساسي",
              "إثبات أو إفادة",
              "مستند تكميلي"
            ],
            "optionsEn": [
              "Primary document",
              "Evidence or statement",
              "Additional document"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "الموظف / صاحب الطلب",
      "مسؤول الموارد البشرية"
    ],
    "signaturesEn": [
      "Employee / requester",
      "HR representative"
    ],
    "notice": "إثبات استلام الاستقالة لا يعني بالضرورة انتهاء علاقة العمل؛ يلزم اتباع قواعد الاستقالة السارية.",
    "noticeEn": "Acknowledging receipt does not automatically terminate employment; apply the applicable resignation procedures."
  },
  {
    "id": "final-settlement",
    "code": "HR-FS-17",
    "title": "بيان مراجعة مستحقات نهائية",
    "titleEn": "Final Settlement Review",
    "category": "hr",
    "description": "بيان مراجعة مستحقات نهائية",
    "descriptionEn": "Final Settlement Review",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Basic Information",
        "fields": [
          {
            "name": "hr_11_1",
            "label": "اسم العامل",
            "labelEn": "Employee name",
            "type": "text"
          },
          {
            "name": "hr_11_2",
            "label": "تاريخ انتهاء العمل",
            "labelEn": "Last working day",
            "type": "date"
          },
          {
            "name": "hr_11_3",
            "label": "أجر متأخر (ر.س)",
            "labelEn": "Unpaid wages (SAR)",
            "type": "number"
          }
        ]
      },
      {
        "title": "التفاصيل والمرفقات",
        "titleEn": "Details and Evidence",
        "fields": [
          {
            "name": "hr_11_4",
            "label": "بدل إجازة مستحق (ر.س)",
            "labelEn": "Leave allowance (SAR)",
            "type": "number"
          },
          {
            "name": "hr_11_5",
            "label": "مكافأة نهاية خدمة مراجعَة (ر.س)",
            "labelEn": "Reviewed EOSB (SAR)",
            "type": "number"
          },
          {
            "name": "hr_11_6",
            "label": "تعويضات مستحقة (ر.س)",
            "labelEn": "Compensation (SAR)",
            "type": "number"
          }
        ]
      },
      {
        "title": "الإقرار والمراجعة",
        "titleEn": "Declaration and Review",
        "fields": [
          {
            "name": "hr_11_7",
            "label": "حسميات نظامية (ر.س)",
            "labelEn": "Lawful deductions (SAR)",
            "type": "number"
          },
          {
            "name": "hr_11_8",
            "label": "صافي المستحقات (ر.س)",
            "labelEn": "Net settlement (SAR)",
            "type": "number"
          },
          {
            "name": "hr_11_9",
            "label": "مرجع الصرف",
            "labelEn": "Payment reference",
            "type": "text"
          }
        ]
      },
      {
        "title": "المستندات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المرفقات",
            "labelEn": "Attachments",
            "type": "checkboxes",
            "options": [
              "مستند أساسي",
              "إثبات أو إفادة",
              "مستند تكميلي"
            ],
            "optionsEn": [
              "Primary document",
              "Evidence or statement",
              "Additional document"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "المراجع المالي",
      "الموظف — إقرار الاستلام دون تنازل"
    ],
    "signaturesEn": [
      "Finance reviewer",
      "Employee — receipt, not waiver"
    ],
    "notice": "الأرقام هنا عمليات جمع وطرح فقط بعد مراجعة الاستحقاقات؛ لا تحسب مكافأة نهاية الخدمة تلقائيًا دون فحص العقد والمواد 84–85.",
    "noticeEn": "Totals are arithmetic only after entitlements are verified; end-of-service rights require review of the contract and Articles 84–85."
  },
  {
    "id": "exit-interview",
    "code": "HR-EI-18",
    "title": "مقابلة مغادرة موظف",
    "titleEn": "Exit Interview",
    "category": "hr",
    "description": "مقابلة مغادرة موظف",
    "descriptionEn": "Exit Interview",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Basic Information",
        "fields": [
          {
            "name": "hr_12_1",
            "label": "اسم الموظف",
            "labelEn": "Employee name",
            "type": "text"
          },
          {
            "name": "hr_12_2",
            "label": "الإدارة",
            "labelEn": "Department",
            "type": "text"
          },
          {
            "name": "hr_12_3",
            "label": "تاريخ المقابلة",
            "labelEn": "Interview date",
            "type": "date"
          }
        ]
      },
      {
        "title": "التفاصيل والمرفقات",
        "titleEn": "Details and Evidence",
        "fields": [
          {
            "name": "hr_12_4",
            "label": "سبب المغادرة بحسب الموظف",
            "labelEn": "Employee-stated reason",
            "type": "text"
          },
          {
            "name": "hr_12_5",
            "label": "ملاحظات العمل",
            "labelEn": "Workplace feedback",
            "type": "textarea"
          },
          {
            "name": "hr_12_6",
            "label": "مقترحات التحسين",
            "labelEn": "Improvement ideas",
            "type": "text"
          }
        ]
      },
      {
        "title": "الإقرار والمراجعة",
        "titleEn": "Declaration and Review",
        "fields": [
          {
            "name": "hr_12_7",
            "label": "متابعة داخلية",
            "labelEn": "Internal follow-up",
            "type": "text"
          },
          {
            "name": "hr_12_8",
            "label": "ملاحظات سرية",
            "labelEn": "Confidential notes",
            "type": "textarea"
          }
        ]
      },
      {
        "title": "المستندات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المرفقات",
            "labelEn": "Attachments",
            "type": "checkboxes",
            "options": [
              "مستند أساسي",
              "إثبات أو إفادة",
              "مستند تكميلي"
            ],
            "optionsEn": [
              "Primary document",
              "Evidence or statement",
              "Additional document"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "الموظف / صاحب الطلب",
      "مسؤول الموارد البشرية"
    ],
    "signaturesEn": [
      "Employee / requester",
      "HR representative"
    ],
    "notice": "مسودة إدارية؛ تُراجع الشروط والسياسات المعتمدة قبل التوقيع.",
    "noticeEn": "Administrative draft. Verify current contract terms and applicable Saudi regulations before signature."
  },
  {
    "id": "appointment-decision",
    "code": "HR-AP-19",
    "title": "قرار تعيين ومباشرة",
    "titleEn": "Appointment and Joining Decision",
    "category": "hr",
    "description": "قرار تعيين إداري مرتبط بعقد موثق",
    "descriptionEn": "Administrative appointment, subject to a documented employment contract",
    "sections": [
      {
        "title": "البيانات الأساسية",
        "titleEn": "Employee Information",
        "fields": [
          {
            "name": "appointment_employee",
            "label": "اسم الموظف",
            "labelEn": "Employee name",
            "type": "text"
          },
          {
            "name": "appointment_position",
            "label": "المسمى الوظيفي",
            "labelEn": "Job title",
            "type": "text"
          },
          {
            "name": "appointment_department",
            "label": "الإدارة",
            "labelEn": "Department",
            "type": "text"
          },
          {
            "name": "appointment_start",
            "label": "تاريخ المباشرة",
            "labelEn": "Start date",
            "type": "date"
          }
        ]
      },
      {
        "title": "مرجع التعاقد",
        "titleEn": "Contract Documentation",
        "fields": [
          {
            "name": "appointment_contract",
            "label": "رقم العقد الموثق",
            "labelEn": "Documented contract reference",
            "type": "text"
          },
          {
            "name": "appointment_location",
            "label": "موقع العمل",
            "labelEn": "Work location",
            "type": "text"
          },
          {
            "name": "appointment_probation",
            "label": "فترة التجربة المنصوص عليها بالعقد",
            "labelEn": "Contractual probation period",
            "type": "text"
          }
        ]
      },
      {
        "title": "قرار التعيين",
        "titleEn": "Appointment Decision",
        "fields": [
          {
            "name": "appointment_salary",
            "label": "الأجر الشهري المتفق عليه (ر.س)",
            "labelEn": "Agreed monthly wage (SAR)",
            "type": "number"
          },
          {
            "name": "appointment_approval",
            "label": "مرجع اعتماد العرض",
            "labelEn": "Offer approval reference",
            "type": "text"
          },
          {
            "name": "appointment_notes",
            "label": "ملاحظات",
            "labelEn": "Notes",
            "type": "textarea"
          }
        ]
      },
      {
        "title": "المرفقات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المستندات",
            "labelEn": "Documents",
            "type": "checkboxes",
            "options": [
              "العقد الموثق",
              "إشعار المباشرة",
              "العرض"
            ],
            "optionsEn": [
              "Documented contract",
              "Joining acknowledgement",
              "Offer"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "مسؤول الموارد البشرية",
      "المدير المباشر"
    ],
    "signaturesEn": [
      "HR representative",
      "Line manager"
    ],
    "notice": "هذا قرار إداري لا يستبدل العقد الموثق في الجهة المختصة ولا يكفي منفردًا لإنشاء شروط عمل مخالفة للنظام.",
    "noticeEn": "This administrative appointment is not a substitute for an officially documented contract."
  },
  {
    "id": "nonrenewal-notice",
    "code": "HR-NR-20",
    "title": "إشعار بعدم تجديد عقد محدد المدة",
    "titleEn": "Fixed-Term Contract Non-Renewal Notice",
    "category": "hr",
    "description": "مسودة إشعار تتطلب مراجعة شرط التجديد",
    "descriptionEn": "Draft non-renewal notice subject to contract renewal terms",
    "sections": [
      {
        "title": "معلومات العقد",
        "titleEn": "Contract Information",
        "fields": [
          {
            "name": "nonrenew_employee",
            "label": "اسم الموظف",
            "labelEn": "Employee name",
            "type": "text"
          },
          {
            "name": "nonrenew_ref",
            "label": "رقم العقد",
            "labelEn": "Contract number",
            "type": "text"
          },
          {
            "name": "nonrenew_start",
            "label": "تاريخ بداية العقد",
            "labelEn": "Contract start date",
            "type": "date"
          },
          {
            "name": "nonrenew_expiry",
            "label": "تاريخ نهاية العقد",
            "labelEn": "Contract expiry date",
            "type": "date"
          }
        ]
      },
      {
        "title": "مراجعة شروط التجديد",
        "titleEn": "Renewal Terms Review",
        "fields": [
          {
            "name": "nonrenew_clause",
            "label": "شرط التجديد التلقائي والإشعار",
            "labelEn": "Automatic renewal and notice clause",
            "type": "textarea"
          },
          {
            "name": "nonrenew_limit",
            "label": "المهلة المتفق عليها للإشعار",
            "labelEn": "Contractual notice period",
            "type": "text"
          },
          {
            "name": "nonrenew_notice",
            "label": "تاريخ إشعار الطرف الآخر",
            "labelEn": "Notice served date",
            "type": "date"
          }
        ]
      },
      {
        "title": "التبليغ والإجراءات",
        "titleEn": "Service and Actions",
        "fields": [
          {
            "name": "nonrenew_reason",
            "label": "بيان عدم التجديد دون وصف فصل تأديبي",
            "labelEn": "Non-renewal statement (not disciplinary dismissal)",
            "type": "textarea"
          },
          {
            "name": "nonrenew_delivery",
            "label": "طريقة إثبات التبليغ",
            "labelEn": "Proof of delivery",
            "type": "text"
          },
          {
            "name": "nonrenew_review",
            "label": "مرجع المراجعة النظامية",
            "labelEn": "Legal review reference",
            "type": "text"
          }
        ]
      },
      {
        "title": "المرفقات المؤيدة",
        "titleEn": "Supporting Documents",
        "page": 2,
        "fields": [
          {
            "name": "attachments",
            "label": "المستندات",
            "labelEn": "Documents",
            "type": "checkboxes",
            "options": [
              "العقد",
              "شرط التجديد",
              "إثبات الإشعار"
            ],
            "optionsEn": [
              "Contract",
              "Renewal clause",
              "Notice delivery"
            ]
          }
        ]
      }
    ],
    "signatures": [
      "الموارد البشرية",
      "الجهة المخولة"
    ],
    "signaturesEn": [
      "HR representative",
      "Authorized official"
    ],
    "notice": "عدم التجديد يحتاج مراجعة الشرط التعاقدي والتجديد النظامي وإثبات الإشعار، وليس فصلًا تأديبيًا.",
    "noticeEn": "Non-renewal requires review of contractual renewal terms and service of notice. It is not disciplinary dismissal."
  }
];
export const additionalHRPolicies: FormPolicy[] = [
  {
    "id": "recruitment-requisition",
    "owner": "hr",
    "sensitivity": "internal",
    "evidence": [
      "طلب أو مستند أصل",
      "مرجع معاملة وإثبات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الموارد البشرية — تدقيق الطلب"
      },
      {
        "id": "stage_2",
        "title": "صاحب الصلاحية — اعتماد الشاغر"
      }
    ],
    "outcomes": [
      "اعتماد الشاغر",
      "استكمال",
      "رفض"
    ],
    "readers": [
      "hr",
      "management"
    ]
  },
  {
    "id": "interview-evaluation",
    "owner": "hr",
    "sensitivity": "personal",
    "evidence": [
      "طلب أو مستند أصل",
      "مرجع معاملة وإثبات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "لجنة المقابلة — إقرار التقييم"
      }
    ],
    "outcomes": [
      "ترشيح",
      "مقابلة إضافية",
      "عدم الترشيح"
    ],
    "readers": [
      "hr",
      "management"
    ]
  },
  {
    "id": "job-offer",
    "owner": "hr",
    "sensitivity": "personal",
    "evidence": [
      "طلب أو مستند أصل",
      "مرجع معاملة وإثبات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الموارد البشرية — مراجعة العرض"
      },
      {
        "id": "stage_2",
        "title": "صاحب الصلاحية — إصدار العرض"
      }
    ],
    "outcomes": [
      "إصدار",
      "تعديل",
      "إلغاء"
    ],
    "readers": [
      "hr",
      "management"
    ]
  },
  {
    "id": "probation-evaluation",
    "owner": "hr",
    "sensitivity": "personal",
    "evidence": [
      "طلب أو مستند أصل",
      "مرجع معاملة وإثبات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المدير المباشر — التقييم"
      },
      {
        "id": "stage_2",
        "title": "الموارد البشرية — مراجعة العقد"
      }
    ],
    "outcomes": [
      "اجتياز",
      "متابعة",
      "مراجعة نظامية"
    ],
    "readers": [
      "hr",
      "management"
    ]
  },
  {
    "id": "written-warning",
    "owner": "hr",
    "sensitivity": "restricted",
    "evidence": [
      "طلب أو مستند أصل",
      "مرجع معاملة وإثبات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الموارد البشرية — تدقيق الإجراءات"
      },
      {
        "id": "stage_2",
        "title": "المخول — إصدار الإنذار"
      }
    ],
    "outcomes": [
      "إنذار",
      "إعادة تحقيق",
      "حفظ"
    ],
    "readers": [
      "hr",
      "legal",
      "management"
    ]
  },
  {
    "id": "disciplinary-hearing",
    "owner": "hr",
    "sensitivity": "restricted",
    "evidence": [
      "طلب أو مستند أصل",
      "مرجع معاملة وإثبات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "المحقق — تحرير المحضر"
      },
      {
        "id": "stage_2",
        "title": "الموارد البشرية — مراجعة الإجراءات"
      }
    ],
    "outcomes": [
      "حفظ",
      "إنذار",
      "رفع للمخول"
    ],
    "readers": [
      "hr",
      "legal",
      "management"
    ]
  },
  {
    "id": "mutual-termination",
    "owner": "hr",
    "sensitivity": "restricted",
    "evidence": [
      "طلب أو مستند أصل",
      "مرجع معاملة وإثبات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الموارد البشرية — تدقيق الحقوق"
      },
      {
        "id": "stage_2",
        "title": "الشؤون القانونية — مراجعة"
      },
      {
        "id": "stage_3",
        "title": "المخول — اعتماد الاتفاق"
      }
    ],
    "outcomes": [
      "اتفاق موثق",
      "تعديل",
      "إلغاء"
    ],
    "readers": [
      "hr",
      "legal",
      "management"
    ]
  },
  {
    "id": "termination-notice",
    "owner": "hr",
    "sensitivity": "restricted",
    "evidence": [
      "طلب أو مستند أصل",
      "مرجع معاملة وإثبات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الموارد البشرية — مراجعة العقد والإشعار"
      },
      {
        "id": "stage_2",
        "title": "الشؤون القانونية — مراجعة النظام"
      },
      {
        "id": "stage_3",
        "title": "صاحب الصلاحية — الاعتماد"
      }
    ],
    "outcomes": [
      "إشعار معتمد",
      "تصحيح",
      "إلغاء"
    ],
    "readers": [
      "hr",
      "legal",
      "management"
    ]
  },
  {
    "id": "dismissal-review",
    "owner": "hr",
    "sensitivity": "restricted",
    "evidence": [
      "طلب أو مستند أصل",
      "مرجع معاملة وإثبات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الموارد البشرية — جمع الملف"
      },
      {
        "id": "stage_2",
        "title": "الشؤون القانونية — مراجعة"
      },
      {
        "id": "stage_3",
        "title": "صاحب الصلاحية — قرار"
      }
    ],
    "outcomes": [
      "اعتماد مشروط بالنظام",
      "إعادة للتحقيق",
      "رفض"
    ],
    "readers": [
      "hr",
      "legal",
      "management"
    ]
  },
  {
    "id": "resignation-acknowledgement",
    "owner": "hr",
    "sensitivity": "personal",
    "evidence": [
      "طلب أو مستند أصل",
      "مرجع معاملة وإثبات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الموارد البشرية — مراجعة"
      },
      {
        "id": "stage_2",
        "title": "صاحب الصلاحية — القرار عند اللزوم"
      }
    ],
    "outcomes": [
      "إحالة",
      "استكمال",
      "إغلاق"
    ],
    "readers": [
      "hr",
      "management"
    ]
  },
  {
    "id": "final-settlement",
    "owner": "hr",
    "sensitivity": "financial",
    "evidence": [
      "استكمال قائمة متطلبات مخالصة الموظف",
      "تسليم المعاملة للمالية قبل الاستحقاق بخمسة أيام عمل على الأقل بعد اكتمال المستندات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "إعداد / الموارد البشرية"
      },
      {
        "id": "stage_2",
        "title": "مراجعة / الإدارة المالية"
      },
      {
        "id": "stage_3",
        "title": "اعتماد / مدير الإدارة المالية"
      }
    ],
    "outcomes": [
      "اعتماد الصرف",
      "اعتماد بشروط",
      "إعادة للموارد البشرية للاستكمال"
    ],
    "readers": [
      "hr",
      "finance",
      "management"
    ]
  },
  {
    "id": "exit-interview",
    "owner": "hr",
    "sensitivity": "personal",
    "evidence": [
      "طلب أو مستند أصل",
      "مرجع معاملة وإثبات"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الموارد البشرية — إقفال الملاحظات"
      }
    ],
    "outcomes": [
      "إقفال",
      "متابعة"
    ],
    "readers": [
      "hr",
      "management"
    ]
  },
  {
    "id": "appointment-decision",
    "owner": "hr",
    "sensitivity": "personal",
    "evidence": [
      "عقد عمل موثق",
      "عرض معتمد"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الموارد البشرية — صحة العقد"
      },
      {
        "id": "stage_2",
        "title": "المدير المختص — قرار التعيين"
      }
    ],
    "outcomes": [
      "تعيين",
      "إعادة للتحقق",
      "إلغاء"
    ],
    "readers": [
      "hr",
      "management"
    ]
  },
  {
    "id": "nonrenewal-notice",
    "owner": "hr",
    "sensitivity": "restricted",
    "evidence": [
      "نسخة العقد",
      "بند التجديد والإشعار",
      "تحقق قانوني"
    ],
    "approvals": [
      {
        "id": "stage_1",
        "title": "الموارد البشرية — مراجعة المدة"
      },
      {
        "id": "stage_2",
        "title": "الشؤون القانونية — مراجعة نظامية"
      },
      {
        "id": "stage_3",
        "title": "المخول — إقرار الإشعار"
      }
    ],
    "outcomes": [
      "إشعار معتمد",
      "تصحيح",
      "إلغاء"
    ],
    "readers": [
      "hr",
      "legal",
      "management"
    ]
  }
];
