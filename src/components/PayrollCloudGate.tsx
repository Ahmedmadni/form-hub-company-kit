import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AppHeader } from "./Brand";
import { cloudConfigured, loadCloudPayroll, saveCloudPayroll, signInPayroll, signUpPayroll, signOutPayroll, clearPayrollSession } from "@/lib/payroll-cloud";
import type { PayrollRegister } from "@/lib/payroll-register";
export type PayrollCloud = { register: PayrollRegister; save: (register: PayrollRegister) => Promise<void>; logout: () => void };
export function PayrollCloudGate({ children }: { children: (cloud: PayrollCloud) => ReactNode }) {
  const [record, setRecord] = useState<Awaited<ReturnType<typeof loadCloudPayroll>> | null>(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const version = useRef(0);
  const blocked = useRef(false);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const load = useCallback(async () => {
    setBusy(true);
    try { const value = await loadCloudPayroll(); version.current = value.version; blocked.current = false; setRecord(value); setMessage(""); }
    catch (error) { setRecord(null); setMessage(error instanceof Error ? error.message : "تعذر تحميل البيانات"); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { if (cloudConfigured) void load(); else setBusy(false); }, [load]);
  const save = useCallback((register: PayrollRegister) => {
    const work = queue.current.catch(() => {}).then(async () => {
      if (blocked.current) throw new Error("أعد تحميل البيانات السحابية قبل متابعة الحفظ؛ توجد نسخة أحدث.");
      try { version.current = await saveCloudPayroll(register, version.current); }
      catch (error) { if (error instanceof Error && error.message.includes("تعارض")) blocked.current = true; throw error; }
    });
    queue.current = work; return work;
  }, []);
  const logout = () => { void signOutPayroll().catch(() => {}); clearPayrollSession(); setRecord(null); };
  const authenticate = async (signup: boolean) => {
    setBusy(true); setMessage("");
    try {
      if (signup) { await signUpPayroll(email.trim(), password); setPassword(""); setMessage("أُنشئ طلب الحساب. أكّد بريدك ثم سجل الدخول. الوصول للرواتب يحتاج صلاحية من مسؤول النظام."); }
      else { await signInPayroll(email.trim(), password); setPassword(""); await load(); }
    } catch (error) { setMessage(error instanceof Error ? error.message : "تعذر الدخول"); }
    finally { setBusy(false); }
  };
  if (record) return <>{children({ register: record.register, save, logout })}</>;
  return <div dir="rtl"><AppHeader /><main className="payroll-workspace"><section className="payroll-panel">
    <h1 className="text-2xl font-bold">الدخول إلى بيانات الموظفين والرواتب</h1>
    <p className="payroll-info">بيانات الموظفين محفوظة في قاعدة بيانات النظام. الدخول مخصص للحسابات المخوّلة، ولا يحتاج رمز تهيئة.</p>
    {!cloudConfigured ? <p role="alert">البيانات محفوظة، ويحتاج اتصال الواجهة بقاعدة البيانات استكمال إعدادات المشروع.</p> : <form onSubmit={event => { event.preventDefault(); void authenticate(false); }}>
      <div className="payroll-fields"><label>البريد الإلكتروني<input type="email" autoComplete="username" required value={email} onChange={event => setEmail(event.target.value)} /></label>
      <label>كلمة المرور<input type="password" autoComplete="current-password" required minLength={8} value={password} onChange={event => setPassword(event.target.value)} /></label></div>
      <div className="payroll-row-actions"><button type="submit" disabled={busy}>تسجيل الدخول</button>
      <button type="button" disabled={busy || !email.trim() || password.length < 8} onClick={() => void authenticate(true)}>إنشاء حساب</button>
      <button type="button" disabled={busy} onClick={() => { clearPayrollSession(); setMessage("يمكنك الدخول بحساب آخر"); }}>تغيير الحساب</button></div>
    </form>}
    {busy && <p role="status">جارٍ الاتصال…</p>}{message && <p className="payroll-notice" role="status">{message}</p>}
  </section></main></div>;
}
