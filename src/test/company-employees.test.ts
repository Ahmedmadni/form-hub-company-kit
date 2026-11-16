// @vitest-environment node
import { describe, expect, it } from "vitest";
import { webcrypto } from "node:crypto";
import { unlockCompanyEmployees } from "@/lib/company-employees";
const cryptoApi = webcrypto as unknown as Crypto;
describe("private company employee setup", () => {
  it("decrypts only with the correct setup code and rejects modified data", async () => {
    const original = globalThis.crypto;
    Object.defineProperty(globalThis, "crypto", { value: cryptoApi, configurable: true });
    try {
      const employee = Object.fromEntries(["id","name","jobTitle","department","project","basic","housing","transport",
        "otherAllowance","overtime","employeeInsurance","absenceDays","advances","penalties","otherDeduction",
        "eosAccrual","leaveAccrual","medical","employerInsurance","airfare"].map(key => [key, "0"]));
      employee.id = "TEST-01"; employee.name = "موظف تجريبي";
      const month = { month: "2026-08", daysInPeriod: "30", employees: [employee], residencyExpenses: [], allocations: [] };
      const register = { version: 2, roster: [{ active: true, employee }], months: { "2026-08": month }, lastMonth: "2026-08" };
      const salt = cryptoApi.getRandomValues(new Uint8Array(16)), iv = cryptoApi.getRandomValues(new Uint8Array(12));
      const material = await cryptoApi.subtle.importKey("raw", new TextEncoder().encode("test-code"), "PBKDF2", false, ["deriveKey"]);
      const key = await cryptoApi.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 310000, hash: "SHA-256" },
        material, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
      const encrypted = await cryptoApi.subtle.encrypt({ name: "AES-GCM", iv,
        additionalData: new TextEncoder().encode("form-hub-company-employees-v1") }, key, new TextEncoder().encode(JSON.stringify(register)));
      const payload = { version: 1, salt: Buffer.from(salt).toString("base64"), iv: Buffer.from(iv).toString("base64"),
        ciphertext: Buffer.from(encrypted).toString("base64") };
      expect((await unlockCompanyEmployees(payload, "test-code")).roster[0]?.employee.id).toBe("TEST-01");
      await expect(unlockCompanyEmployees(payload, "wrong-code")).rejects.toThrow("رمز التهيئة");
      const corrupted = Buffer.from(encrypted); corrupted[0] = (corrupted[0] ?? 0) ^ 1;
      await expect(unlockCompanyEmployees({ ...payload, ciphertext: corrupted.toString("base64") }, "test-code")).rejects.toThrow();
    } finally { Object.defineProperty(globalThis, "crypto", { value: original, configurable: true }); }
  });
});
