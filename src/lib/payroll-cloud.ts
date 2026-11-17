import { parseRegister, type PayrollRegister } from "./payroll-register";
const endpoint = (import.meta.env["VITE_SUPABASE_URL"] ?? "").replace(/\/$/, "");
const publicKey = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? import.meta.env["VITE_SUPABASE_ANON_KEY"] ?? "";
export const cloudConfigured = Boolean(endpoint && publicKey);
const sessionKey = "form-hub-payroll-auth";
type Session = { access_token: string; refresh_token: string; expires_at: number };
let session: Session | null = null;
let refreshWork: Promise<void> | null = null;
const storeSession = (value: Record<string, unknown>) => {
  if (typeof value["access_token"] !== "string" || typeof value["refresh_token"] !== "string") throw new Error("لم تكتمل جلسة الدخول");
  session = { access_token: value["access_token"], refresh_token: value["refresh_token"], expires_at: Date.now() + Number(value["expires_in"] ?? 3600) * 1000 };
  localStorage.setItem(sessionKey, JSON.stringify(session));
};
export function clearPayrollSession() { session = null; localStorage.removeItem(sessionKey); }
async function authRequest(path: string, body: unknown) {
  if (!cloudConfigured) throw new Error("اتصال قاعدة البيانات يحتاج استكمال الإعداد من إدارة المشروع");
  const response = await fetch(endpoint + "/auth/v1/" + path, { method: "POST", headers: { apikey: publicKey, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const value = await response.json();
  if (!response.ok) throw new Error("تعذر إكمال الدخول. تحقق من بيانات الحساب وتأكيد البريد الإلكتروني.");
  return value as Record<string, unknown>;
}
export async function signInPayroll(email: string, password: string) {
  storeSession(await authRequest("token?grant_type=password", { email, password }));
}
export async function signUpPayroll(email: string, password: string) {
  const value = await authRequest("signup", { email, password });
  if (value["access_token"]) storeSession(value);
}
async function ensureSession() {
  if (!session) {
    const raw = localStorage.getItem(sessionKey);
    if (raw) { try { const value = JSON.parse(raw) as Session;
      if (typeof value.access_token === "string" && typeof value.refresh_token === "string" && Number.isFinite(value.expires_at)) session = value;
    } catch { clearPayrollSession(); } }
  }
  if (!session) throw new Error("سجل الدخول لعرض بيانات الموظفين");
  if (session.expires_at < Date.now() + 60000) {
    if (!refreshWork) refreshWork = authRequest("token?grant_type=refresh_token", { refresh_token: session.refresh_token })
      .then(storeSession).catch(error => { clearPayrollSession(); throw error; }).finally(() => { refreshWork = null; });
    await refreshWork;
  }
  return session!;
}
export async function payrollRequest(path: string, body?: unknown): Promise<unknown> {
  const current = await ensureSession();
  const response = await fetch(endpoint + path, { method: body === undefined ? "GET" : "POST",
    headers: { apikey: publicKey, Authorization: "Bearer " + current.access_token, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const value: unknown = response.status === 204 ? null : await response.json();
  if (!response.ok) {
    const code = value && typeof value === "object" && "code" in value ? String(value.code) : "";
    if (code === "40001") throw new Error("تعارض حفظ: توجد نسخة أحدث على جهاز آخر. نزّل نسخة JSON لتعديلاتك ثم أعد تحميل البيانات السحابية.");
    if (response.status === 401) { clearPayrollSession(); throw new Error("انتهت جلسة الدخول؛ سجل الدخول مجددًا"); }
    throw new Error(response.status === 403 ? "الحساب غير مخوّل لإدارة الرواتب" : "تعذر الحفظ أو التحميل من قاعدة البيانات. لم تُحفظ التعديلات سحابيًا.");
  }
  return value;
}
export async function loadCloudPayroll() {
  const rows = await payrollRequest("/rest/v1/payroll_store?id=eq.1&select=state,version");
  if (!Array.isArray(rows) || !rows.length) throw new Error("الحساب غير مخوّل بعد. اطلب تفعيل صلاحية إدارة الرواتب من مسؤول النظام.");
  const record = rows[0] as { state: unknown; version: number };
  return { register: parseRegister(JSON.stringify(record.state)), version: Number(record.version) };
}
export async function saveCloudPayroll(register: PayrollRegister, version: number): Promise<number> {
  parseRegister(JSON.stringify(register));
  const value = await payrollRequest("/rest/v1/rpc/save_payroll_register", { p_state: register, p_expected_version: version });
  if (typeof value !== "number" || !Number.isSafeInteger(value)) throw new Error("لم يصل تأكيد حفظ صحيح من قاعدة البيانات");
  return value;
}
export async function signOutPayroll() {
  try { await payrollRequest("/auth/v1/logout", {}); } finally { clearPayrollSession(); }
}

const microsoftFlowKey = "form-hub-microsoft-pkce";
let callbackWork: Promise<boolean> | null = null;
const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
export async function microsoftProviderEnabled(): Promise<boolean> {
  if (!cloudConfigured) return false;
  const response = await fetch(endpoint + "/auth/v1/settings", { headers: { apikey: publicKey } });
  if (!response.ok) throw new Error("تعذر التحقق من إعدادات Microsoft");
  const settings = await response.json() as { external?: { azure?: boolean } };
  return settings.external?.azure === true;
}
export async function microsoftSignInUrl(): Promise<string> {
  if (!cloudConfigured) throw new Error("أكمل اتصال قاعدة البيانات أولًا");
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const state = base64url(crypto.getRandomValues(new Uint8Array(24)));
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const redirect = new URL("/payroll", window.location.origin);
  redirect.searchParams.set("ms_state", state);
  sessionStorage.setItem(microsoftFlowKey, JSON.stringify({ verifier, state, origin: window.location.origin, createdAt: Date.now() }));
  const url = new URL(endpoint + "/auth/v1/authorize");
  url.searchParams.set("provider", "azure");
  url.searchParams.set("scopes", "email");
  url.searchParams.set("redirect_to", redirect.href);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "s256");
  return url.href;
}
export function completeMicrosoftSignIn(): Promise<boolean> {
  if (callbackWork) return callbackWork;
  const current = new URL(window.location.href);
  const code = current.searchParams.get("code"), state = current.searchParams.get("ms_state");
  if (!state) return Promise.resolve(false);
  const raw = sessionStorage.getItem(microsoftFlowKey);
  sessionStorage.removeItem(microsoftFlowKey);
  current.searchParams.delete("code"); current.searchParams.delete("ms_state");
  const providerError = current.searchParams.has("error") || current.searchParams.has("error_description");
  current.searchParams.delete("error"); current.searchParams.delete("error_description");
  window.history.replaceState(null, "", current.pathname + current.search + current.hash);
  callbackWork = (async () => {
    try {
      if (!raw || !code || providerError) throw new Error("invalid");
      const flow = JSON.parse(raw) as { verifier: string; state: string; origin: string; createdAt: number };
      if (flow.state !== state || flow.origin !== window.location.origin || typeof flow.verifier !== "string" ||
        !Number.isFinite(flow.createdAt) || Date.now() - flow.createdAt > 600000 || flow.createdAt > Date.now()) throw new Error("invalid");
      storeSession(await authRequest("token?grant_type=pkce", { auth_code: code, code_verifier: flow.verifier }));
      return true;
    } catch { throw new Error("لم يكتمل الدخول عبر Microsoft. ابدأ تسجيل الدخول مرة أخرى من هذه الصفحة."); }
  })();
  return callbackWork;
}
