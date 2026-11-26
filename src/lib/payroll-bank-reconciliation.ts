import type { PayrollResult } from "./payroll-costs";
import type { PayrollReportSection } from "./payroll-report";

export type BankLine = { month: string; employeeId: string; cents: number; reference: string; line: number };
export type BankSource = { filename: string; sha256: string; lineCount: number };
export type BankStatus = "matched" | "difference" | "missing" | "duplicate" | "unexpected";
export type BankRow = { employeeId: string; name: string; expected: number; supplied: number; difference: number; status: BankStatus; lines: number[] };
export type BankReconciliation = { month: string; rows: BankRow[]; expected: number; supplied: number; difference: number; matched: number; exceptions: number };

export async function bankFileFingerprint(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, "0")).join("");
}

const integerCents = (value: number) => {
  const cents = Math.round(value * 100);
  if (!Number.isFinite(value) || !Number.isSafeInteger(cents) || Math.abs(cents / 100 - value) > 0.000001) throw new Error("صافي المسير غير صالح للمطابقة بدقة هللتين.");
  return cents;
};
const decimalCents = (value: string) => {
  if (!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(value)) throw new Error("مبلغ التحويل يجب أن يكون موجبًا وبمنزلتين عشريتين كحد أقصى.");
  const [units, fraction = ""] = value.split(".");
  const cents = Number(units) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents) || cents <= 0) throw new Error("مبلغ التحويل يجب أن يكون موجبًا وضمن نطاق آمن.");
  return cents;
};
const safeAdd = (a: number, b: number) => {
  const result = a + b;
  if (!Number.isSafeInteger(result)) throw new Error("تجاوز إجمالي ملف التحويل نطاق الحساب الآمن.");
  return result;
};

function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", quoted = false, afterQuote = false, atStart = true;
  const finishCell = () => { row.push(cell); cell = ""; afterQuote = false; atStart = true; };
  const finishRow = () => { finishCell(); if (row.some(value => value !== "")) rows.push(row); row = []; };
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') { quoted = false; afterQuote = true; }
      else cell += char;
    } else if (char === ',' || char === '\n' || char === '\r') {
      if (char === ',') finishCell();
      else { if (char === '\r' && text[i + 1] === '\n') i++; finishRow(); }
    } else if (char === '"' && atStart) { quoted = true; atStart = false; }
    else if (char === '"' || afterQuote) throw new Error("صيغة CSV غير صحيحة: نص بعد علامة اقتباس.");
    else { cell += char; atStart = false; }
  }
  if (quoted) throw new Error("صيغة CSV غير صحيحة: علامة اقتباس غير مغلقة.");
  if (cell !== "" || row.length) finishRow();
  return rows;
}

/** Import only a manually prepared CSV, in memory. Never treat its contents as bank confirmation. */
export function parseBankCsv(text: string, month: string): BankLine[] {
  if (text.length > 2_000_000) throw new Error("حجم ملف المطابقة يتجاوز 2 ميجابايت.");
  const rows = parseCsv(text.replace(/^\uFEFF/, ""));
  if (rows[0]?.map(value => value.trim()).join(",") !== "month,employee_id,amount,reference")
    throw new Error("ترتيب أعمدة CSV المطلوب: month,employee_id,amount,reference");
  if (rows.length < 2 || rows.length > 5001) throw new Error("أدخل من سطر إلى 5000 سطر تحويل.");
  return rows.slice(1).map((row, index) => {
    if (row.length !== 4) throw new Error(`السطر ${index + 2}: عدد الأعمدة غير صحيح.`);
    const period = row[0]!.trim(), id = row[1]!.trim(), amount = row[2]!.trim(), reference = row[3]!.trim();
    if (period !== month) throw new Error(`السطر ${index + 2}: شهر التحويل لا يطابق شهر المسير ${month}.`);
    if (!id || id.length > 100 || !reference || reference.length > 200) throw new Error(`السطر ${index + 2}: الرقم الوظيفي ومرجع التحويل مطلوبان.`);
    if ([...(id + reference)].some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127)) throw new Error(`السطر ${index + 2}: توجد محارف غير صالحة.`);
    let cents: number;
    try { cents = decimalCents(amount); } catch (error) { throw new Error(`السطر ${index + 2}: ${(error as Error).message}`); }
    return { month: period, employeeId: id, cents, reference, line: index + 2 };
  });
}

export const bankPayrollSignature = (month: string, rows: PayrollResult[]) => JSON.stringify([month, rows.map(row => [row.id, row.name, row.net])]);

export function reconcileBankLines(month: string, payroll: PayrollResult[], lines: BankLine[]): BankReconciliation {
  const ids = new Set<string>();
  for (const row of payroll) {
    if (!row.id.trim() || ids.has(row.id.trim())) throw new Error("أرقام الموظفين في المسير غير فريدة.");
    ids.add(row.id.trim()); integerCents(row.net);
  }
  const byId = new Map<string, BankLine[]>();
  const referenceCounts = new Map<string, number>();
  for (const line of lines) {
    if (line.month !== month || !line.employeeId || !Number.isSafeInteger(line.cents) || line.cents <= 0) throw new Error("ملف التحويل لا يطابق الشهر أو يحتوي مبلغًا غير صالح.");
    byId.set(line.employeeId, [...(byId.get(line.employeeId) ?? []), line]);
    referenceCounts.set(line.reference, (referenceCounts.get(line.reference) ?? 0) + 1);
  }
  let expected = 0, supplied = 0, matched = 0;
  const rows: BankRow[] = payroll.map(person => {
    const id = person.id.trim(), source = byId.get(id) ?? [];
    byId.delete(id);
    const due = integerCents(person.net);
    expected = safeAdd(expected, due);
    const received = source.reduce((sum, line) => safeAdd(sum, line.cents), 0);
    supplied = safeAdd(supplied, received);
    const status: BankStatus = source.length > 1 || source.some(line => (referenceCounts.get(line.reference) ?? 0) > 1) ? "duplicate" : !source.length ? (due === 0 ? "matched" : "missing") : received === due ? "matched" : "difference";
    if (status === "matched") matched++;
    return { employeeId: id, name: person.name, expected: due / 100, supplied: received / 100, difference: (received - due) / 100, status, lines: source.map(line => line.line) };
  });
  for (const [employeeId, source] of byId) {
    const received = source.reduce((sum, line) => safeAdd(sum, line.cents), 0);
    supplied = safeAdd(supplied, received);
    rows.push({ employeeId, name: "غير مدرج في المسير", expected: 0, supplied: received / 100, difference: received / 100, status: source.length > 1 || source.some(line => (referenceCounts.get(line.reference) ?? 0) > 1) ? "duplicate" : "unexpected", lines: source.map(line => line.line) });
  }
  return { month, rows, expected: expected / 100, supplied: supplied / 100, difference: (supplied - expected) / 100, matched, exceptions: rows.length - matched };
}

export const bankStatusLabel = (status: BankStatus) => ({ matched: "مطابق للملف", difference: "فرق مبلغ", missing: "غير وارد في الملف", duplicate: "مرجع أو أسطر مكررة", unexpected: "رقم غير مدرج في المسير" })[status];
const csvCell = (value: string | number) => `"${(typeof value === "number" ? value.toFixed(2) : value.replace(/^[\s]*[=+@\-\t\r]/, "'String(value).replace(/^[\s]*[=+@\-\t\r]/, "'$&")")).replace(/"/g, '""')}"`;
export function bankReconciliationCsv(value: BankReconciliation, source?: BankSource): string {
  const rows = [["الشهر", "الرقم الوظيفي", "الموظف", "صافي المسير", "مبلغ الملف", "الفرق (الملف − المسير)", "الحالة", "أسطر المصدر", "اسم ملف الجلسة", "بصمة SHA-256"],
    ...value.rows.map(row => [value.month, row.employeeId, row.name, row.expected, row.supplied, row.difference, bankStatusLabel(row.status), row.lines.join("، "), source?.filename ?? "", source?.sha256 ?? ""]),
    [value.month, "الإجمالي", "", value.expected, value.supplied, value.difference, `${value.exceptions} استثناء`, "", source?.filename ?? "", source?.sha256 ?? ""]];
  return "\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

export function buildBankReport(value: BankReconciliation, source?: BankSource): PayrollReportSection[] {
  return [{ id: "bank-reconciliation", title: "مطابقة صافي المسير مع ملف تحويل مقدم", labels: ["الرقم", "الموظف", "صافي المسير", "مبلغ الملف", "الفرق", "الحالة", "أسطر الملف"],
    rows: value.rows.map(row => [row.employeeId, row.name, row.expected, row.supplied, row.difference, bankStatusLabel(row.status), row.lines.join("، ") || "—"]),
    totals: ["الإجمالي", "", value.expected, value.supplied, value.difference, `${value.exceptions} استثناء`, ""],
    note: `مصدر الجلسة: ${source?.filename.slice(0, 80) ?? "غير محدد"} · عدد الأسطر: ${source?.lineCount ?? "—"} · SHA-256: ${source?.sha256 ?? "—"}. البصمة تعين نسخة الملف فقط؛ مطابقة الملف المقدم لا تثبت تنفيذ التحويل أو وصول الراتب، ويلزم تأكيد بنكي مستقل.` }];
}
