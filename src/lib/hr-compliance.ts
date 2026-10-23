export type ContractType = "indefinite" | "fixed" | "other";
export type WageFrequency = "monthly" | "non_monthly";
export type TerminatingParty = "employee" | "employer";

export interface ComplianceIssue {
  field: string;
  message: string;
  severity: "error" | "warning";
}

/**
 * Current Saudi Labor Law guardrails used as form-level validation hints.
 * These are not a substitute for legal review or the company's approved
 * work-organization regulations, contracts and competent authority decisions.
 */
export function validateProbation(days: number | undefined): ComplianceIssue[] {
  if (days === undefined || Number.isNaN(days)) return [];
  if (days < 0) return [{ field: "probation_days", message: "مدة التجربة لا يمكن أن تكون سالبة.", severity: "error" }];
  if (days > 180) return [{ field: "probation_days", message: "إجمالي مدة التجربة لا يجوز أن يتجاوز 180 يومًا وفق النظام، مع مراعاة شروط التمديد الكتابي والاستثناءات النظامية.", severity: "error" }];
  if (days > 90) return [{ field: "probation_days", message: "المدة تتجاوز 90 يومًا؛ يجب أن يكون التمديد مستندًا إلى اتفاق كتابي مستوفٍ للشروط النظامية، وألا يتجاوز الإجمالي 180 يومًا.", severity: "warning" }];
  return [];
}

export function validateMutualTermination(writtenConsent: boolean | undefined): ComplianceIssue[] {
  if (writtenConsent === false) return [{ field: "employee_written_consent", message: "إنهاء العقد باتفاق الطرفين يتطلب موافقة العامل كتابةً.", severity: "error" }];
  return [];
}

export function statutoryNoticeDays(
  contractType: ContractType,
  wageFrequency: WageFrequency,
  terminatingParty: TerminatingParty,
): number | undefined {
  if (contractType !== "indefinite") return undefined;
  if (wageFrequency === "monthly") return terminatingParty === "employer" ? 60 : 30;
  return 30;
}

export function validateDisciplinaryProcess(input: {
  employeeNotified: boolean;
  investigated: boolean;
  defenseRecorded: boolean;
  writtenDecision: boolean;
  isMinorViolation?: boolean;
}): ComplianceIssue[] {
  const issues: ComplianceIssue[] = [];
  if (!input.employeeNotified) issues.push({ field: "employee_notified", message: "يجب توثيق إبلاغ العامل بما نُسب إليه قبل توقيع الجزاء، مع مراعاة استثناء المخالفات البسيطة الوارد في النظام.", severity: "error" });
  if (!input.investigated) issues.push({ field: "investigated", message: "يجب توثيق الاستجواب والتحقيق في الدفاع قبل توقيع الجزاء، مع مراعاة الاستثناء المحدود للمخالفات البسيطة.", severity: "error" });
  if (!input.defenseRecorded) issues.push({ field: "defense_record", message: "يجب حفظ ما يثبت تمكين العامل من إبداء دفاعه ضمن محضر الملف.", severity: "error" });
  if (!input.writtenDecision) issues.push({ field: "written_decision", message: "يجب توثيق وإبلاغ قرار الجزاء كتابةً.", severity: "error" });
  if (input.isMinorViolation && !input.investigated) return issues.filter((issue) => issue.field !== "investigated");
  return issues;
}

export const hrComplianceReferences = {
  probation: "نظام العمل — المادتان 53 و54",
  mutualTermination: "نظام العمل — المادة 74",
  notice: "نظام العمل — المادتان 75 و76",
  disciplinary: "نظام العمل — المواد 66 و70 و71 و72",
  resignation: "نظام العمل — المادة 79 مكرر",
} as const;
