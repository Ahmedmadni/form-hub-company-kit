import { afterEach, describe, expect, it, vi } from "vitest";
import { parsePayrollGovernance, payrollPeriodClosed, payrollAuditDifferences } from "@/lib/payroll-governance";
import type { PayrollRegister } from "@/lib/payroll-register";
const control = { month: "2027-01", status: "closed", revision: 1, changed_at: "2027-01-18T12:00:00Z", reason: "إقفال تجريبي" };
const governance = { version: 7, controls: [control], events: [{ id: 1, created_at: control.changed_at, actor_email: "tester@example.test", action: "close", month: "2027-01", version: 7, reason: control.reason, months: [], sections: [] }] };
const register: PayrollRegister = { version: 2, roster: [], lastMonth: "2027-01", months: { "2027-01": { month: "2027-01", daysInPeriod: "30", employees: [], residencyExpenses: [], allocations: [] } } };
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); localStorage.clear(); vi.resetModules(); });
const reply = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
async function client(response: Response) {
 vi.stubEnv("VITE_SUPABASE_URL", "https://database.example.invalid"); vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "synthetic-key");
 const api = await import("@/lib/payroll-cloud");
 const fetcher = vi.fn().mockResolvedValueOnce(reply({ access_token: "fixture-token", refresh_token: "fixture-refresh", expires_in: 3600 })).mockResolvedValueOnce(response);
 vi.stubGlobal("fetch", fetcher); await api.signInPayroll("tester@example.test", "fixture-password"); return { api, fetcher };
}
describe("server-owned payroll governance", () => {
 it("derives locks only from validated server controls", () => {
  const parsed = parsePayrollGovernance(governance);
  expect(payrollPeriodClosed(parsed, "2027-01")).toBe(true);
  expect(payrollPeriodClosed(parsed, "2027-02")).toBe(false);
  expect(payrollPeriodClosed(null, "2027-01")).toBe(false);
  expect(parsePayrollGovernance({ ...governance, controls: [{ ...control, status: "draft" }] }).controls[0]!.status).toBe("draft");
 });
 it("rejects malformed or duplicated controls and missing versions", () => {
  for (const value of [{ ...governance, version: "7" }, { ...governance, controls: [control, control] },
   { ...governance, controls: [{ ...control, status: ["closed"] }] }, { ...governance, events: [{ ...governance.events[0], months: ["bad"] }] }])
   expect(() => parsePayrollGovernance(value)).toThrow();
 });
 it("matches audit employees by stable ID instead of creating false salary changes on reorder", () => {
  const before = { employees: [{ id: "E1", name: "أول", basic: "3000" }, { id: "E2", name: "ثان", basic: "2000" }] };
  const after = { employees: [{ id: "E2", name: "ثان", basic: "2000" }, { id: "E1", name: "أول", basic: "3100" }] };
  expect(payrollAuditDifferences({ months: { "2027-01": { before, after } } })).toEqual([{ field: "المسير / 2027-01 / الموظفون / E1 / الراتب الأساسي", before: "3000", after: "3100" }]);
  const receipt = { id: "R1", amount: "100" };
  expect(payrollAuditDifferences({ advancePayments: { before: [receipt], after: [{ ...receipt, voided: { reason: "خطأ", date: "2027-01-18" } }] } })).toHaveLength(2);
 });
 it("allows missing migration fallback only for a missing RPC, not a permission or network error", async () => {
  const { api } = await client(reply({ code: "PGRST202" }, 404));
  await expect(api.loadCloudPayrollGovernance()).resolves.toBeNull();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({ code: "42501" }, 403)));
  await expect(api.loadCloudPayrollGovernance()).rejects.toThrow("غير مخوّل");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
  await expect(api.loadCloudPayrollGovernance()).rejects.toThrow("offline");
 });
 it("sends the current version and reason and validates the closure acknowledgement", async () => {
  const { api, fetcher } = await client(reply({ version: 7, governance }));
  await expect(api.setCloudPayrollPeriod("2027-01", true, "  إقفال تجريبي  ", 6)).resolves.toEqual({ version: 7, governance });
  const options = fetcher.mock.calls[1]![1] as RequestInit;
  expect(JSON.parse(String(options.body))).toEqual({ p_month: "2027-01", p_close: true, p_reason: "إقفال تجريبي", p_expected_version: 6 });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({ version: 8, governance })));
  await expect(api.setCloudPayrollPeriod("2027-01", true, "إقفال تجريبي", 6)).rejects.toThrow("لم تتطابق");
 });
 it("reports server lock and receipt-history failures in Arabic", async () => {
  const { api } = await client(reply({ code: "P0001", message: "payroll_period_locked:2027-01" }, 400));
  await expect(api.saveCloudPayroll(register, 6)).rejects.toThrow("مقفل على الخادم");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({ code: "P0001", message: "payroll_receipt_history" }, 400)));
  await expect(api.saveCloudPayroll(register, 6)).rejects.toThrow("إلغاء السند");
 });
 it("validates snapshots rather than trusting downloaded JSON", async () => {
  const { api } = await client(reply({ register }));
  await expect(api.loadCloudPayrollCloseSnapshot(1)).resolves.toEqual(register);
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({ register: { ...register, version: 1 } })));
  await expect(api.loadCloudPayrollCloseSnapshot(1)).rejects.toThrow("غير صالحة");
 });
});
