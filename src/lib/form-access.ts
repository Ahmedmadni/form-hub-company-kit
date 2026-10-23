import type { DepartmentRole } from "@/lib/form-policies";

export type FormViewerRole = DepartmentRole | "requester";

export const viewerRoleLabels: Record<FormViewerRole, string> = {
  requester: "مقدم المعاملة",
  assets: "إدارة الأصول",
  technical: "الإدارة الفنية",
  finance: "الإدارة المالية",
  management: "الإدارة العليا / صاحب الصلاحية",
  procurement: "المشتريات",
  sales: "المبيعات",
  warehouse: "المخازن",
  operations: "العمليات",
  legal: "الشؤون القانونية",
  hr: "الموارد البشرية",
  it: "تقنية المعلومات",
  hse: "السلامة والجودة",
  projects: "المشاريع",
  fleet: "الأسطول",
  admin: "الشؤون الإدارية",
};

/**
 * Field-level confidentiality rules. These are UX/data-minimisation rules;
 * real authorization must also be enforced on the server before persistence
 * or distribution of a sensitive record.
 */
const visibleTo: Record<string, Record<string, readonly FormViewerRole[]>> = {
  "asset-financial-assessment": {
    original_cost: ["finance", "management"],
    accumulated_depreciation: ["finance", "management"],
    impairment: ["finance", "management"],
    book_value: ["finance", "management"],
    estimated_value: ["finance", "management"],
    expected_gain_loss: ["finance", "management"],
    accounting_effect: ["finance", "management"],
  },
  "asset-sale": {
    buyer: ["management", "sales"],
    buyer_id: ["management", "sales", "legal"],
    offers: ["management", "sales", "procurement"],
    approved_price: ["management", "finance"],
    financial_assessment: ["management", "finance"],
  },
  "asset-sale-record": {
    buyer: ["management", "sales", "legal"],
    buyer_id: ["management", "sales", "legal"],
    sale_price: ["management", "sales", "finance"],
    vat: ["management", "finance"],
    collected: ["management", "finance"],
    payment_reference: ["management", "finance"],
  },
  "asset-sale-close": {
    original_cost: ["finance", "management"],
    accumulated_depreciation: ["finance", "management"],
    impairment: ["finance", "management"],
    book_value: ["finance", "management"],
    net_proceeds: ["finance", "management"],
    gain_loss: ["finance", "management"],
    journal_reference: ["finance", "management"],
  },
  "payment-request": {
    amount: ["finance", "management"],
    subtotal: ["finance", "management"],
    discount: ["finance", "management"],
    vat_amount: ["finance", "management"],
    total: ["finance", "management"],
    beneficiary_id: ["finance", "management"],
    iban: ["finance", "management"],
  },
  "cash-advance": {
    amount: ["hr", "finance", "management", "requester"],
    outstanding: ["hr", "finance", "management"],
    salary: ["hr", "finance", "management"],
    installment_amount: ["hr", "finance", "management"],
  },
  "final-settlement": {
    unpaid_wages: ["hr", "finance", "management"],
    leave_due: ["hr", "finance", "management"],
    eosb: ["hr", "finance", "management"],
    loans: ["finance", "management"],
    custody_due: ["finance", "management"],
    lawful_deductions: ["finance", "management"],
    net_settlement: ["hr", "finance", "management"],
  },
  "job-offer": {
    basic_salary: ["hr", "management"],
    housing_allowance: ["hr", "management"],
    transport_allowance: ["hr", "management"],
    other_allowances: ["hr", "management"],
    total_wage: ["hr", "management"],
  },
};

const approvalRoleMatchers: readonly [DepartmentRole, readonly string[]][] = [
  ["finance", ["المالية", "المحاسبة", "الخزينة", "finance"]],
  ["technical", ["الفنية", "الصيانة", "technical"]],
  ["procurement", ["المشتريات", "procurement"]],
  ["warehouse", ["المخازن", "warehouse"]],
  ["operations", ["العمليات", "التشغيل", "operations"]],
  ["legal", ["القانونية", "legal"]],
  ["hr", ["الموارد البشرية", "HR"]],
  ["assets", ["الأصول", "assets"]],
  ["hse", ["السلامة", "الجودة", "HSE"]],
  ["it", ["تقنية المعلومات", "IT"]],
  ["projects", ["المشاريع", "project"]],
  ["fleet", ["الأسطول", "fleet"]],
];

export function canViewField(formId: string, fieldName: string, role: FormViewerRole): boolean {
  const allowed = visibleTo[formId]?.[fieldName];
  return !allowed || allowed.includes(role);
}

export function canViewApproval(title: string, role: FormViewerRole): boolean {
  if (role === "management") return true;
  if (role === "requester") return false;
  const normalized = title.toLocaleLowerCase();
  const matcher = approvalRoleMatchers.find(([, terms]) => terms.some((term) => normalized.includes(term.toLocaleLowerCase())));
  return matcher ? matcher[0] === role : false;
}

export function defaultViewerRole(owner?: DepartmentRole): FormViewerRole {
  return owner ?? "requester";
}
