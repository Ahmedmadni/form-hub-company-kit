import { afterEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
const month = { month: "2026-11", daysInPeriod: "30", employees: [], residencyExpenses: [], allocations: [] };
const register = { version: 2, roster: [], months: { "2026-11": month }, lastMonth: "2026-11" };
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); localStorage.clear(); sessionStorage.clear(); window.history.replaceState(null, "", "/"); vi.resetModules(); });
const reply = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
async function client() {
 vi.stubEnv("VITE_SUPABASE_URL", "https://database.example.invalid"); vi.stubEnv("VITE_SUPABASE_PUBLISHABLE_KEY", "synthetic-key");
 return import("@/lib/payroll-cloud");
}
describe("cloud payroll storage", () => {
 it("requires a session before accessing payroll records", async () => {
  const api = await client(); const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  await expect(api.loadCloudPayroll()).rejects.toThrow("سجل الدخول"); expect(fetcher).not.toHaveBeenCalled();
 });
 it("loads authenticated data and prevents silent conflict overwrites", async () => {
  const api = await client();
  const fetcher = vi.fn().mockResolvedValueOnce(reply({ access_token: "fixture-token", refresh_token: "fixture-refresh", expires_in: 3600 }))
   .mockResolvedValueOnce(reply([{ state: register, version: 7 }])).mockResolvedValueOnce(reply({ code: "40001" }, 409));
  vi.stubGlobal("fetch", fetcher);
  await api.signInPayroll("synthetic@example.invalid", "fixture-password");
  const loaded = await api.loadCloudPayroll(); expect(loaded.version).toBe(7);
  await expect(api.saveCloudPayroll(loaded.register, loaded.version)).rejects.toThrow("تعارض");
  const options = fetcher.mock.calls[2]?.[1] as RequestInit;
  expect(JSON.parse(String(options.body)).p_expected_version).toBe(7);
  expect((options.headers as Record<string,string>)["Authorization"]).toBe("Bearer fixture-token");
 });
 it("does not expose records to an authenticated but unapproved account", async () => {
  const api = await client();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(reply({ access_token: "fixture-token", refresh_token: "fixture-refresh", expires_in: 3600 })).mockResolvedValueOnce(reply([])));
  await api.signInPayroll("pending@example.invalid", "fixture-password");
  await expect(api.loadCloudPayroll()).rejects.toThrow("غير مخوّل");
 });
});

describe("Microsoft payroll PKCE", () => {
 it("checks provider settings and exchanges a matching callback only once", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const api = await client();
  const fetcher = vi.fn().mockResolvedValueOnce(reply({ external: { azure: true } }))
    .mockResolvedValueOnce(reply({ access_token: "fixture-token", refresh_token: "fixture-refresh", expires_in: 3600 }));
  vi.stubGlobal("fetch", fetcher);
  expect(await api.microsoftProviderEnabled()).toBe(true);
  const url = new URL(await api.microsoftSignInUrl());
  expect(url.searchParams.get("provider")).toBe("azure");
  expect(url.searchParams.get("scopes")).toBe("email");
  expect(url.searchParams.get("code_challenge_method")).toBe("s256");
  expect(url.searchParams.get("code_challenge")?.length).toBe(43);
  const redirect = new URL(url.searchParams.get("redirect_to")!);
  expect(redirect.origin).toBe(window.location.origin);
  window.history.replaceState(null, "", redirect.pathname + redirect.search + "&code=synthetic-code");
  expect(await api.completeMicrosoftSignIn()).toBe(true);
  expect(await api.completeMicrosoftSignIn()).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(window.location.search).toBe("");
  expect(sessionStorage.getItem("form-hub-microsoft-pkce")).toBeNull();
  const options = fetcher.mock.calls[1]?.[1] as RequestInit;
  const payload = JSON.parse(String(options.body));
  expect(payload.auth_code).toBe("synthetic-code");
  expect(payload.code_verifier.length).toBe(43);
 });
 it("rejects callback state tampering without creating a session", async () => {
  vi.stubGlobal("crypto", webcrypto);
  const api = await client(); const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  await api.microsoftSignInUrl();
  window.history.replaceState(null, "", "/payroll?ms_state=wrong&code=synthetic-code");
  await expect(api.completeMicrosoftSignIn()).rejects.toThrow("لم يكتمل");
  expect(fetcher).not.toHaveBeenCalled();
  expect(localStorage.getItem("form-hub-payroll-auth")).toBeNull();
 });
});
