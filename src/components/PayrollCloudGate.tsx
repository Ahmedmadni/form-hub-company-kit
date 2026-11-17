import type { PayrollGovernance } from "@/lib/payroll-governance";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppHeader } from "./Brand";
import { cloudConfigured, loadCloudPayroll, saveCloudPayroll, signInPayroll, signUpPayroll, signOutPayroll, clearPayrollSession, microsoftProviderEnabled, microsoftSignInUrl, completeMicrosoftSignIn, loadCloudPayrollGovernance, setCloudPayrollPeriod } from "@/lib/payroll-cloud";
import type { PayrollRegister } from "@/lib/payroll-register";
export type PayrollCloud = { register: PayrollRegister; save: (register: PayrollRegister) => Promise<void>; logout: () => void; governance: PayrollGovernance | null; refreshGovernance: () => Promise<void>; setPeriodState: (month: string, close: boolean, reason: string) => Promise<void> };
export function PayrollCloudGate({ children }: { children: (cloud: PayrollCloud) => ReactNode }) {
  const [record, setRecord] = useState<Awaited<ReturnType<typeof loadCloudPayroll>> | null>(null);
  const [governance, setGovernance] = useState<PayrollGovernance | null>(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("a.elmadin@alostool.com.sa");
  const [signupMode, setSignupMode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [microsoftStatus, setMicrosoftStatus] = useState<"checking" | "enabled" | "disabled" | "unavailable">("checking");
  const [password, setPassword] = useState("");
  const version = useRef(0);
  const blocked = useRef(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const load = useCallback(async () => {
    setBusy(true);
    try { const value = await loadCloudPayroll(); const controls = await loadCloudPayrollGovernance();
      if (controls && controls.version !== value.version) throw new Error("تغيرت بيانات المسير أثناء التحميل؛ أعد تحميلها قبل المتابعة.");
      version.current = value.version; blocked.current = false; setGovernance(controls); setRecord(value); setMessage(""); }
    catch (error) { setRecord(null); setMessage(error instanceof Error ? error.message : "تعذر تحميل البيانات"); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => {
    if (!cloudConfigured) { setBusy(false); setMicrosoftStatus("disabled"); return; }
    void microsoftProviderEnabled().then(enabled => setMicrosoftStatus(enabled ? "enabled" : "disabled"))
      .catch(() => setMicrosoftStatus("unavailable"));
    void completeMicrosoftSignIn().then(() => load()).catch(error => {
      setBusy(false); setMessage(error instanceof Error ? error.message : "تعذر إكمال الدخول عبر Microsoft");
    });
  }, [load]);
  const save = useCallback((register: PayrollRegister) => {
    const work = queue.current.catch(() => {}).then(async () => {
      if (blocked.current) throw new Error("أعد تحميل البيانات السحابية قبل متابعة الحفظ؛ توجد نسخة أحدث.");
      try { version.current = await saveCloudPayroll(register, version.current); setGovernance(previous => previous ? { ...previous, version: version.current } : null); }
      catch (error) { if (error instanceof Error && error.message.includes("تعارض")) blocked.current = true; throw error; }
    });
    queue.current = work; return work;
  }, []);
  const refreshGovernance = useCallback(() => {
    const work = queue.current.catch(() => {}).then(async () => {
      const value = await loadCloudPayrollGovernance();
      if (value && value.version !== version.current) { blocked.current = true; throw new Error("تعارض: توجد بيانات أحدث على الخادم. احفظ نسخة JSON لتعديلاتك ثم أعد تحميل البيانات."); }
      setGovernance(value);
    });
    queue.current = work; return work;
  }, []);
  const setPeriodState = useCallback((month: string, close: boolean, reason: string) => {
    const work = queue.current.catch(() => {}).then(async () => {
      if (blocked.current) throw new Error("أعد تحميل البيانات السحابية قبل تغيير حالة الشهر؛ توجد نسخة أحدث.");
      try {
        const result = await setCloudPayrollPeriod(month, close, reason, version.current);
        version.current = result.version; setGovernance(result.governance);
      } catch (error) { if (error instanceof Error && error.message.includes("تعارض")) blocked.current = true; throw error; }
    });
    queue.current = work; return work;
  }, []);
  const logout = () => { void signOutPayroll().catch(() => {}); clearPayrollSession(); setRecord(null); };
  const authenticate = async (signup: boolean) => {
    setBusy(true); setMessage("");
    try {
      if (signup) { const result = await signUpPayroll(email.trim(), password); setPassword("");
        if (result === "signed_in") await load();
        else setMessage("راجع بريدك لإكمال تأكيد الحساب، ثم سجل الدخول. إن لم تصلك رسالة، راجع مسؤول المشروع. الوصول للرواتب يحتاج صلاحية مستقلة."); }
      else { await signInPayroll(email.trim(), password); setPassword(""); await load(); }
    } catch (error) { setMessage(error instanceof Error ? error.message : "تعذر الدخول"); }
    finally { setBusy(false); }
  };
  if (record) return <>{children({ register: record.register, save, logout, governance, refreshGovernance, setPeriodState })}</>;
  return <div dir="rtl" className="payroll-auth-page"><AppHeader />
    <main className="payroll-login-layout">
      <aside className="payroll-login-intro">
        <span className="payroll-login-eyebrow">الأسطول الآلي · المالية والموارد البشرية</span>
        <h2>مسير الرواتب<br />ومراكز التكلفة</h2>
        <p>بيانات موظفين موحدة، ومسيرات شهرية محفوظة، وتوزيع واضح للتكلفة على الإدارات والمشاريع.</p>
        <ul><li>جدول أفقي بجميع بنود الموظف</li><li>حفظ سحابي للحسابات المخوّلة</li><li>مراجعة الاستحقاقات والاستقطاعات والتكلفة</li></ul>
      </aside>
      <section className="payroll-login-card">
        <span className="payroll-login-eyebrow">دخول الموظفين المخوّلين</span>
        <h1>الدخول إلى بيانات الموظفين والرواتب</h1>
        <p className="payroll-login-description">{signupMode ? "أنشئ حسابك بالبريد أو تابع باستخدام حساب Microsoft." : "سجل الدخول للوصول إلى سجلات الشركة المحفوظة."}</p>
        {!cloudConfigured && <p className="payroll-info" role="alert">اتصال الواجهة بقاعدة البيانات يحتاج استكمال إعدادات المشروع.</p>}
        <button className="payroll-microsoft-button" type="button" disabled={busy || microsoftStatus !== "enabled"} onClick={() => {
          setBusy(true); setMessage("");
          void microsoftSignInUrl().then(url => window.location.assign(url)).catch(error => {
            setBusy(false); setMessage(error instanceof Error ? error.message : "تعذر بدء الدخول عبر Microsoft");
          });
        }}>
          <svg viewBox="0 0 24 24" aria-hidden="true" width="21" height="21"><path fill="#f25022" d="M1 1h10v10H1z" /><path fill="#7fba00" d="M13 1h10v10H13z" /><path fill="#00a4ef" d="M1 13h10v10H1z" /><path fill="#ffb900" d="M13 13h10v10H13z" /></svg>
          {signupMode ? "التسجيل باستخدام Microsoft" : "تسجيل الدخول باستخدام Microsoft"}
        </button>
        {microsoftStatus !== "enabled" && <p className="payroll-login-provider-note" role="status">
          {microsoftStatus === "checking" ? "جارٍ التحقق من Microsoft…" : microsoftStatus === "disabled" ?
            "الدخول عبر Microsoft ينتظر تفعيل المزوّد من إعدادات المصادقة." : "تعذر التحقق من اتصال Microsoft؛ يمكنك استخدام البريد وكلمة المرور."}
        </p>}
        <div className="payroll-login-divider"><span>أو بالبريد الإلكتروني</span></div>
        <form onSubmit={event => { event.preventDefault(); void authenticate(signupMode); }}>
          <label>البريد الإلكتروني<input aria-label="البريد الإلكتروني" type="email" autoComplete="username" required dir="ltr" value={email} onChange={event => setEmail(event.target.value)} /></label>
          <label>كلمة المرور<span className="payroll-password-field"><input aria-label="كلمة المرور" type={showPassword ? "text" : "password"} autoComplete={signupMode ? "new-password" : "current-password"} required minLength={8} dir="ltr"
            value={password} onChange={event => setPassword(event.target.value)} /><button type="button" aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} onClick={() => setShowPassword(value => !value)}>{showPassword ? "إخفاء" : "إظهار"}</button></span></label>
          {signupMode && <p className="payroll-login-provider-note">استخدم 8 أحرف على الأقل، وأكّد البريد من رسالة التحقق.</p>}
          <button className="payroll-login-submit" type="submit" disabled={busy || !cloudConfigured}>{signupMode ? "إنشاء حساب" : "تسجيل الدخول"}</button>
        </form>
        <button className="payroll-login-mode" type="button" disabled={busy} onClick={() => { setSignupMode(value => !value); setPassword(""); setMessage(""); }}>
          {signupMode ? "لدي حساب بالفعل — تسجيل الدخول" : "حساب جديد؟ إنشاء حساب"}
        </button>
        <p className="payroll-login-admin">بريد الإدارة المعتمد: <b dir="ltr">a.elmadin@alostool.com.sa</b><br />تُفعّل الصلاحيات بعد التحقق من الحساب. الحسابات الأخرى تحتاج تصريحًا.</p>
        {busy && <p role="status">جارٍ الاتصال…</p>}{message && <p className="payroll-notice" role="status">{message}</p>}
      </section>
    </main></div>;
}
