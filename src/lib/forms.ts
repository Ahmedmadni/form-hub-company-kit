export type FieldType = "text" | "textarea" | "number" | "date" | "select" | "table";

export interface FormField {
  name: string;
  label: string;
  type: FieldType;
  options?: string[];
  columns?: string[];
  full?: boolean;
}

export interface FormSection {
  title: string;
  fields: FormField[];
}

export interface FormDef {
  id: string;
  code: string;
  title: string;
  description: string;
  category: string;
  sections: FormSection[];
  signatures: string[];
}

export interface Category {
  id: string;
  title: string;
  description: string;
}

export const categories: Category[] = [
  { id: "finance", title: "النماذج المالية", description: "طلبات الصرف والسلف والتسويات المالية" },
  { id: "procurement", title: "نماذج المشتريات", description: "طلبات وأوامر الشراء وعروض الأسعار" },
  { id: "hr", title: "نماذج الموارد البشرية", description: "الإجازات والانتدابات وشؤون الموظفين" },
  { id: "admin", title: "النماذج الإدارية", description: "المذكرات الداخلية وطلبات الخدمات العامة" },
];

const requester: FormSection = {
  title: "بيانات مقدم الطلب",
  fields: [
    { name: "employee_name", label: "اسم الموظف", type: "text" },
    { name: "employee_id", label: "الرقم الوظيفي", type: "text" },
    { name: "department", label: "الإدارة / القسم", type: "text" },
    { name: "request_date", label: "تاريخ الطلب", type: "date" },
  ],
};

export const forms: FormDef[] = [
  {
    id: "payment-request",
    code: "FIN-PR-01",
    title: "طلب صرف واعتماد مالي",
    description: "طلب صرف مبلغ مالي مع بيان الغرض وطريقة الدفع",
    category: "finance",
    sections: [
      requester,
      {
        title: "تفاصيل الصرف",
        fields: [
          { name: "beneficiary", label: "اسم المستفيد", type: "text" },
          { name: "amount", label: "المبلغ (ريال)", type: "number" },
          { name: "amount_words", label: "المبلغ كتابةً", type: "text", full: true },
          { name: "payment_method", label: "طريقة الدفع", type: "select", options: ["تحويل بنكي", "شيك", "نقدي"] },
          { name: "iban", label: "رقم الآيبان", type: "text" },
          { name: "purpose", label: "الغرض من الصرف", type: "textarea", full: true },
        ],
      },
    ],
    signatures: ["مقدم الطلب", "مدير الإدارة", "المدير المالي", "المدير العام"],
  },
  {
    id: "cash-advance",
    code: "FIN-CA-02",
    title: "طلب سلفة مالية",
    description: "طلب سلفة مؤقتة أو على الراتب مع خطة السداد",
    category: "finance",
    sections: [
      requester,
      {
        title: "تفاصيل السلفة",
        fields: [
          { name: "advance_type", label: "نوع السلفة", type: "select", options: ["سلفة عهدة", "سلفة على الراتب"] },
          { name: "amount", label: "المبلغ (ريال)", type: "number" },
          { name: "installments", label: "عدد الأقساط", type: "number" },
          { name: "start_month", label: "بداية الاستقطاع", type: "date" },
          { name: "reason", label: "سبب الطلب", type: "textarea", full: true },
        ],
      },
    ],
    signatures: ["مقدم الطلب", "مدير الإدارة", "الموارد البشرية", "المدير المالي"],
  },
  {
    id: "purchase-request",
    code: "PRC-PR-01",
    title: "طلب شراء",
    description: "طلب داخلي لشراء مواد أو خدمات",
    category: "procurement",
    sections: [
      requester,
      {
        title: "الأصناف المطلوبة",
        fields: [
          { name: "items", label: "الأصناف", type: "table", columns: ["الصنف / الوصف", "الوحدة", "الكمية", "السعر التقديري"], full: true },
          { name: "priority", label: "الأولوية", type: "select", options: ["عادي", "عاجل", "عاجل جداً"] },
          { name: "needed_by", label: "تاريخ الاحتياج", type: "date" },
          { name: "justification", label: "مبررات الشراء", type: "textarea", full: true },
        ],
      },
    ],
    signatures: ["مقدم الطلب", "مدير الإدارة", "إدارة المشتريات", "المدير المالي"],
  },
  {
    id: "purchase-order",
    code: "PRC-PO-02",
    title: "أمر شراء",
    description: "أمر شراء رسمي يصدر للمورد المعتمد",
    category: "procurement",
    sections: [
      {
        title: "بيانات المورد",
        fields: [
          { name: "po_number", label: "رقم أمر الشراء", type: "text" },
          { name: "po_date", label: "التاريخ", type: "date" },
          { name: "supplier", label: "اسم المورد", type: "text" },
          { name: "supplier_vat", label: "الرقم الضريبي للمورد", type: "text" },
          { name: "pr_ref", label: "رقم طلب الشراء المرجعي", type: "text" },
          { name: "delivery_location", label: "مكان التسليم", type: "text" },
        ],
      },
      {
        title: "الأصناف",
        fields: [
          { name: "items", label: "الأصناف", type: "table", columns: ["الصنف / الوصف", "الكمية", "سعر الوحدة", "الإجمالي"], full: true },
          { name: "total", label: "الإجمالي شامل الضريبة (ريال)", type: "number" },
          { name: "payment_terms", label: "شروط الدفع", type: "text" },
          { name: "notes", label: "الشروط والملاحظات", type: "textarea", full: true },
        ],
      },
    ],
    signatures: ["إدارة المشتريات", "المدير المالي", "المدير العام"],
  },
  {
    id: "price-quotation",
    code: "PRC-QT-03",
    title: "عرض سعر",
    description: "عرض سعر رسمي مقدم من الشركة للعميل",
    category: "procurement",
    sections: [
      {
        title: "بيانات العميل",
        fields: [
          { name: "quote_number", label: "رقم العرض", type: "text" },
          { name: "quote_date", label: "التاريخ", type: "date" },
          { name: "client", label: "اسم العميل", type: "text" },
          { name: "contact", label: "الشخص المسؤول", type: "text" },
          { name: "validity", label: "صلاحية العرض (يوم)", type: "number" },
          { name: "subject", label: "الموضوع", type: "text" },
        ],
      },
      {
        title: "بنود العرض",
        fields: [
          { name: "items", label: "البنود", type: "table", columns: ["البند / الوصف", "الكمية", "سعر الوحدة", "الإجمالي"], full: true },
          { name: "total", label: "الإجمالي شامل الضريبة (ريال)", type: "number" },
          { name: "terms", label: "الشروط والأحكام", type: "textarea", full: true },
        ],
      },
    ],
    signatures: ["مُعد العرض", "المدير التجاري"],
  },
  {
    id: "leave-request",
    code: "HR-LV-01",
    title: "طلب إجازة",
    description: "طلب إجازة سنوية أو اضطرارية أو مرضية",
    category: "hr",
    sections: [
      requester,
      {
        title: "تفاصيل الإجازة",
        fields: [
          { name: "leave_type", label: "نوع الإجازة", type: "select", options: ["سنوية", "اضطرارية", "مرضية", "بدون راتب"] },
          { name: "days", label: "عدد الأيام", type: "number" },
          { name: "from", label: "من تاريخ", type: "date" },
          { name: "to", label: "إلى تاريخ", type: "date" },
          { name: "substitute", label: "الموظف البديل", type: "text" },
          { name: "phone", label: "رقم التواصل أثناء الإجازة", type: "text" },
        ],
      },
    ],
    signatures: ["مقدم الطلب", "المدير المباشر", "الموارد البشرية"],
  },
  {
    id: "business-trip",
    code: "HR-BT-02",
    title: "طلب انتداب / مهمة عمل",
    description: "طلب انتداب داخلي أو خارجي مع بيان المهمة",
    category: "hr",
    sections: [
      requester,
      {
        title: "تفاصيل المهمة",
        fields: [
          { name: "destination", label: "جهة الانتداب", type: "text" },
          { name: "days", label: "عدد الأيام", type: "number" },
          { name: "from", label: "من تاريخ", type: "date" },
          { name: "to", label: "إلى تاريخ", type: "date" },
          { name: "transport", label: "وسيلة النقل", type: "select", options: ["طيران", "سيارة الشركة", "سيارة خاصة"] },
          { name: "mission", label: "وصف المهمة", type: "textarea", full: true },
        ],
      },
    ],
    signatures: ["مقدم الطلب", "المدير المباشر", "الموارد البشرية", "المدير العام"],
  },
  {
    id: "internal-memo",
    code: "ADM-MM-01",
    title: "مذكرة داخلية",
    description: "مذكرة رسمية بين الإدارات",
    category: "admin",
    sections: [
      {
        title: "بيانات المذكرة",
        fields: [
          { name: "memo_number", label: "رقم المذكرة", type: "text" },
          { name: "memo_date", label: "التاريخ", type: "date" },
          { name: "from", label: "من", type: "text" },
          { name: "to", label: "إلى", type: "text" },
          { name: "subject", label: "الموضوع", type: "text", full: true },
          { name: "body", label: "نص المذكرة", type: "textarea", full: true },
        ],
      },
    ],
    signatures: ["المُرسل", "المعتمد"],
  },
];

export const getForm = (id: string) => forms.find((f) => f.id === id);
