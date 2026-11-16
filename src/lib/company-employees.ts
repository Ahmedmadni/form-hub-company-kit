import { parseRegister, type PayrollRegister } from "./payroll-register";
export async function unlockCompanyEmployees(payload: unknown, code: string): Promise<PayrollRegister> {
  if (!payload || typeof payload !== "object") throw new Error("ملف بيانات الشركة غير صالح");
  const value = payload as Record<string, unknown>;
  if (value["version"] !== 1 || !["salt", "iv", "ciphertext"].every(key => typeof value[key] === "string" && String(value[key]).length < 2_000_000))
    throw new Error("ملف بيانات الشركة غير صالح");
  const decode = (text: string) => Uint8Array.from(atob(text), char => char.charCodeAt(0));
  try {
    const salt = decode(value["salt"] as string), iv = decode(value["iv"] as string), encrypted = decode(value["ciphertext"] as string);
    if (salt.length !== 16 || iv.length !== 12 || !code.trim()) throw new Error("invalid");
    const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(code.trim()), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" },
      material, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv,
      additionalData: new TextEncoder().encode("form-hub-company-employees-v1") }, key, encrypted);
    return parseRegister(new TextDecoder().decode(plaintext));
  } catch { throw new Error("تعذر فتح البيانات. تحقق من رمز التهيئة الخاص بالشركة."); }
}
