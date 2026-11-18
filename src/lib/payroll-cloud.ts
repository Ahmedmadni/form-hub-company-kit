import { parsePayrollGovernance } from "./payroll-governance";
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
  let response: Response;
  try {
    response = await fetch(endpoint + "/auth/v1/" + path, { method: "POST", headers: { apikey: publicKey, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch { throw new Error("تعذر الاتصال بخدمة الحسابات. تحقق من الإنترنت ثم أعد المحاولة؛ لم يصل تأكيد نجاح العملية."); }
  const value: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const payload = value && typeof value === "object" ? value as Record<string, unknown> : {};
    // GoTrue's legacy response uses a numeric HTTP `code` alongside `error_code`.
    // Select a valid symbolic code before considering legacy message patterns.
    const symbolicCode = [payload["error_code"], payload["code"]].find(candidate =>
      typeof candidate === "string" && /^[a-z][a-z0-9_]{0,63}$/.test(candidate));
    const providerMessage = [payload["msg"], payload["message"], payload["error_description"]]
      .find(candidate => typeof candidate === "string") as string | undefined;
    const legacyErrors: [RegExp, string][] = [
      [/^(signups? (not allowed|are disabled)|signup is disabled)/i, "signup_disabled"],
      [/^email (signups?|provider) (are |is )?disabled/i, "email_provider_disabled"],
      [/^email address .* (cannot be used|is not authorized)/i, "email_address_not_authorized"],
      [/^email rate limit exceeded/i, "over_email_send_rate_limit"],
      [/^(password should|password must|password is too weak|signup requires a valid password)/i, "weak_password"],
      [/^(unable to validate email address|invalid email)/i, "email_address_invalid"],
      [/^email not confirmed/i, "email_not_confirmed"],
      [/^invalid (login )?credentials/i, "invalid_credentials"],
      [/^error sending confirmation (email|mail)/i, "confirmation_delivery_failed"],
    ];
    const code = typeof symbolicCode === "string" ? symbolicCode :
      legacyErrors.find(([pattern]) => pattern.test(providerMessage ?? ""))?.[1] ?? "";
    const messages: Record<string, string> = {
      signup_disabled: "إنشاء الحسابات الجديدة معطّل من إعدادات المصادقة. يحتاج مسؤول المشروع إلى تفعيل التسجيل.",
      email_provider_disabled: "التسجيل بالبريد وكلمة المرور معطّل من إعدادات المصادقة.",
      email_address_not_authorized: "خدمة البريد الحالية لا تسمح بإرسال التأكيد لهذا العنوان. يحتاج مسؤول المشروع إلى إعداد SMTP يسمح ببريد الشركة.",
      over_email_send_rate_limit: "تم تجاوز حد إرسال رسائل التأكيد. انتظر قبل إعادة المحاولة أو اطلب مراجعة إعدادات إرسال البريد.",
      over_request_rate_limit: "طلبات كثيرة خلال فترة قصيرة. انتظر قليلًا ثم أعد المحاولة.",
      weak_password: "كلمة المرور لا تستوفي شروط الخدمة. استخدم كلمة مرور أقوى وفق إعدادات المشروع.",
      email_address_invalid: "صيغة البريد الإلكتروني غير مقبولة. راجع العنوان ثم أعد المحاولة.",
      validation_failed: "خدمة الحسابات رفضت البيانات. راجع البريد وشروط كلمة المرور.",
      email_not_confirmed: "لم يتم تأكيد البريد بعد. افتح رسالة التحقق ثم سجل الدخول.",
      invalid_credentials: "تعذر تسجيل الدخول بهذه البيانات. راجع البريد وكلمة المرور.",
      user_already_exists: "تعذر إنشاء الحساب بهذه البيانات. جرّب تسجيل الدخول إن كنت قد سجلت سابقًا.",
      email_exists: "تعذر إنشاء الحساب بهذه البيانات. جرّب تسجيل الدخول إن كنت قد سجلت سابقًا.",
      unexpected_failure: "حدث خطأ داخلي في خدمة الحسابات. يحتاج مسؤول المشروع إلى مراجعة سجلات المصادقة وإرسال البريد.",
      confirmation_delivery_failed: "تعذر إرسال رسالة تأكيد الحساب. يحتاج مسؤول المشروع إلى مراجعة إعدادات البريد وسجلات المصادقة.",
      captcha_failed: "تتطلب خدمة الحسابات تحققًا أمنيًا لم يكتمل. يحتاج مسؤول المشروع إلى مراجعة إعدادات CAPTCHA.",
    };
    const message = messages[code] ?? (response.status === 429 ? "طلبات كثيرة. انتظر قبل إعادة المحاولة." :
      response.status >= 500 ? "خدمة الحسابات لم تتمكن من إكمال العملية. يحتاج مسؤول المشروع إلى مراجعة سجلات المصادقة." :
      "لم تقبل خدمة الحسابات الطلب. أرسل رمز التشخيص لمسؤول المشروع.");
    throw new Error(message + " (HTTP " + response.status + (code ? " / " + code : "") + ")");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("وصل رد غير صالح من خدمة الحسابات؛ لم يصل تأكيد نجاح العملية.");
  return value as Record<string, unknown>;
}
export async function signInPayroll(email: string, password: string) {
  storeSession(await authRequest("token?grant_type=password", { email, password }));
}
export async function signUpPayroll(email: string, password: string) {
  const redirect = new URL("/payroll", window.location.origin).href;
  const value = await authRequest("signup?redirect_to=" + encodeURIComponent(redirect), { email, password });
  if (value["access_token"]) { storeSession(value); return "signed_in" as const; }
  return "confirmation_required" as const;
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
export class PayrollRequestError extends Error { constructor(message: string, readonly code: string) { super(message); } }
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
    const detail = value && typeof value === "object" && "message" in value ? String(value.message) : "";
    const messages: Record<string, string> = {
      payroll_invalid_cost_policy: "راجع سياسات التكلفة المؤرخة ونسخة السياسة السارية لهذا الشهر.",
      payroll_cost_policy_history: "لا تحذف تاريخ السياسات أو نسخة سياسة شهر محفوظ؛ استخدم التطبيق الصريح بسبب ومعاينة.",
      payroll_cost_policy_reason: "اكتب سبب تطبيق السياسة أو استثناء أيام الاحتساب قبل الإقفال.",
      payroll_invalid_insurance: "راجع أجر التأمينات ونسبتي الاشتراك ومطابقة المبالغ الآلية؛ الأجر بمنزلتين والنسب حتى أربع منازل عشرية.",
      payroll_invalid_employment: "راجع تواريخ العمل وبيانات سريان الموظفين ومراجع إعداد الشهر.",
      payroll_baseline_history: "لتغيير بيانات موظف موجود استخدم التغيير المؤرخ؛ لا تستبدل بياناته الأساسية بنسخة قديمة.",
      payroll_employment_review: "راجع المباشرة أو الانتهاء خلال الشهر وتغيير التوزيع، ثم أكد مراجعة إعداد الشهر قبل الإقفال.",
      payroll_period_locked: "المسير مقفل على الخادم. أعد تحميل الحالة، ثم أعد فتح الشهر بسبب موثق قبل تعديله.",
      payroll_receipt_history: "لا يمكن حذف سند سداد سابق أو تغيير أصله؛ استخدم إلغاء السند بسبب موثق.",
      payroll_advance_history: "بيانات أصل السلفة مرتبطة بحركات سابقة ولا يمكن استبدالها.",
      payroll_advance_overpaid: "إجمالي السداد والأقساط يتجاوز رصيد السلفة.",
      payroll_invalid_advance: "راجع سجل السلف والسداد والأقساط؛ رفض الخادم بيانات الربط أو المبالغ.",
      payroll_invalid_state: "رفض الخادم بنية بيانات المسير. راجع الملف المستورد.",
      payroll_requires_complete: "أكمل مراجعة المسير قبل الإقفال: الموظفون والمبالغ والغياب والجنسيات ونسب التوزيع ومراجع الإقامة.",
      payroll_center_reconciliation: "إجمالي الموظفين لا يطابق تكلفة مراكز التوزيع إلى هللتين أو يتجاوز الدقة الآمنة. راجع بنود التكاليف والتقريب في تبويب المراجعة قبل الإقفال.",
      payroll_reason_required: "أدخل سببًا من 3 إلى 200 حرف دون أسطر جديدة.",
      payroll_period_state_changed: "تغيرت حالة الشهر؛ أعد تحميل بيانات الإقفال.",
      payroll_snapshot_missing: "نسخة الإقفال المطلوبة غير متاحة.",
      payroll_month_missing: "احفظ مسير الشهر قبل تغيير حالته.",
    };
    const translated = messages[detail.split(":")[0] ?? ""];
    if (translated) throw new PayrollRequestError(translated, code);
    throw new PayrollRequestError(response.status === 403 ? "الحساب غير مخوّل لإدارة الرواتب" : "تعذر الحفظ أو التحميل من قاعدة البيانات. لم تُحفظ التعديلات سحابيًا.", code);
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

export async function loadCloudPayrollGovernance() {
  try { return parsePayrollGovernance(await payrollRequest("/rest/v1/rpc/get_payroll_governance", {})); }
  catch (error) {
    if (error instanceof PayrollRequestError && error.code === "PGRST202") return null;
    throw error;
  }
}
export async function setCloudPayrollPeriod(month: string, close: boolean, reason: string, version: number) {
  const value = await payrollRequest("/rest/v1/rpc/set_payroll_period_status", { p_month: month, p_close: close, p_reason: reason.trim(), p_expected_version: version });
  if (!value || typeof value !== "object" || !("version" in value) || !Number.isSafeInteger(value.version) || typeof value.version !== "number" || value.version < 1 || !("governance" in value))
    throw new Error("لم يصل تأكيد صحيح لحالة الشهر؛ أعد تحميل البيانات قبل المتابعة.");
  const governance = parsePayrollGovernance(value.governance);
  if (governance.version !== value.version) throw new Error("لم تتطابق نسخة حالة الشهر؛ أعد تحميل البيانات.");
  return { version: value.version, governance };
}
export async function loadCloudPayrollCloseSnapshot(id: number) {
  const value = await payrollRequest("/rest/v1/rpc/get_payroll_close_snapshot", { p_event_id: id });
  if (!value || typeof value !== "object" || !("register" in value)) throw new Error("نسخة الإقفال غير صالحة");
  return parseRegister(JSON.stringify(value.register));
}
export async function loadCloudPayrollAuditDetails(id: number) {
  const value = await payrollRequest("/rest/v1/rpc/get_payroll_audit_change", { p_event_id: id });
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("تفاصيل التعديل غير صالحة");
  return value as Record<string, unknown>;
}
