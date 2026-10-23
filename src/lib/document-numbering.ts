export type AutoNumberedFormId = "purchase-request" | "price-quotation" | "purchase-order" | "payment-request";

type NumberingConfig = {
  prefix: string;
  label: string;
  labelEn: string;
};

const configs: Record<AutoNumberedFormId, NumberingConfig> = {
  "purchase-request": { prefix: "PR", label: "رقم طلب الشراء", labelEn: "Purchase Requisition No." },
  "price-quotation": { prefix: "QT", label: "رقم عرض السعر", labelEn: "Quotation No." },
  "purchase-order": { prefix: "PO", label: "رقم أمر الشراء", labelEn: "Purchase Order No." },
  "payment-request": { prefix: "PAY", label: "رقم طلب الصرف", labelEn: "Payment Request No." },
};

const storagePrefix = "form-hub-company-kit:document-sequence:";

export function isAutoNumberedForm(formId: string): formId is AutoNumberedFormId {
  return formId in configs;
}

export function numberingConfig(formId: string): NumberingConfig | undefined {
  return isAutoNumberedForm(formId) ? configs[formId] : undefined;
}

function storageKey(formId: AutoNumberedFormId, year: number): string {
  return `${storagePrefix}${formId}:${year}`;
}

/**
 * Reserves the next number in the current browser's sequence.
 * The UI is deliberately the only place that can request the next value;
 * users never type or edit the generated number.
 *
 * This is a client-side sequence because the current project has no shared
 * persistence service. A company-wide sequence should later move this exact
 * contract to a server/database atomic counter.
 */
export function reserveDocumentNumber(formId: AutoNumberedFormId, date = new Date()): string {
  const config = configs[formId];
  const year = date.getFullYear();
  if (typeof window === "undefined") return `${config.prefix}-${year}-000001`;

  const key = storageKey(formId, year);
  const current = Number.parseInt(window.localStorage.getItem(key) ?? "0", 10);
  const next = Number.isFinite(current) && current >= 0 ? current + 1 : 1;
  window.localStorage.setItem(key, String(next));
  return `${config.prefix}-${year}-${String(next).padStart(6, "0")}`;
}

export function formatDocumentNumber(formId: AutoNumberedFormId, sequence: number, year = new Date().getFullYear()): string {
  return `${configs[formId].prefix}-${year}-${String(Math.max(1, Math.floor(sequence))).padStart(6, "0")}`;
}

export const autoNumberedForms = Object.keys(configs) as AutoNumberedFormId[];
