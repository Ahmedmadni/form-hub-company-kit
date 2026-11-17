import { payrollPeriodClosed } from "@/lib/payroll-governance";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AppHeader } from "@/components/Brand";
import { PayrollCloudGate, type PayrollCloud } from "@/components/PayrollCloudGate";
import type { PayrollRegister } from "@/lib/payroll-register";
import { parseRegister } from "@/lib/payroll-register";
import { addAdvance, editAdvance, addAdvancePayment, advanceBalances, advanceMonthPlan, applyAdvanceMonth, removeAdvanceMonth, changeAdvance, advanceCents, voidAdvancePayment, advanceStatement, type EmployeeAdvance, type AdvancePayment } from "@/lib/payroll-advances";

export const Route = createFileRoute("/advances")({
  head: () => ({ meta: [{ title: "إدارة السلف | الأسطول الآلي" }] }),
  component: AdvancesPage,
});
const today = () => new Date().toISOString().slice(0, 10);
const money = (value: number) => value.toLocaleString("ar-SA-u-nu-latn", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const blankAdvance = (): EmployeeAdvance => ({ id: crypto.randomUUID(), employeeId: "", reference: "", issueDate: today(), startMonth: today().slice(0, 7), amount: "", installment: "", status: "active", kind: "advance" });
const blankPayment = (): AdvancePayment => ({ id: crypto.randomUUID(), advanceId: "", date: today(), reference: "", amount: "" });
function downloadCsv(filename: string, rows: (string | number)[][]) {
    const csv = "\uFEFF" + rows.map(row => row.map(value => {
      const text = String(value); return '"' + (/^[=+@\-\t\r]/.test(text) ? "'" + text : text).replaceAll('"', '""') + '"';
    }).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function AdvancesPage() { return <PayrollCloudGate>{cloud => <AdvancesWorkspace cloud={cloud} />}</PayrollCloudGate>; }
function AdvancesWorkspace({ cloud }: { cloud: PayrollCloud }) {
  const [register, setRegister] = useState(cloud.register);
  const [advance, setAdvance] = useState<EmployeeAdvance>(blankAdvance);
  const [editing, setEditing] = useState(false);
  const [payment, setPayment] = useState<AdvancePayment>(blankPayment);
  const [cancellation, setCancellation] = useState<{ id: string; date: string; reason: string } | null>(null);
  const [statementId, setStatementId] = useState("");
  const [month, setMonth] = useState(register.lastMonth);
  const closedMonth = payrollPeriodClosed(cloud.governance, month);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [manualReviewed, setManualReviewed] = useState(false);
  const [installments, setInstallments] = useState<Record<string, string>>({});
  const employees = useMemo(() => [...new Map([
    ...Object.values(register.months).flatMap(period => period.employees),
    ...register.roster.map(row => row.employee), ...(register.months[register.lastMonth]?.employees ?? []),
  ].map(row => [row.id.trim(), row])).values()].sort((a, b) => a.name.localeCompare(b.name, "ar")), [register]);
  const employeeName = (id: string) => employees.find(row => row.id.trim() === id.trim())?.name ?? id;
  const balances = advanceBalances(register);
  const selectedStatementId = statementId || balances[0]?.advance.id || "";
  const statement = advanceStatement(register, selectedStatementId);
  const statementBalance = balances.find(row => row.advance.id === selectedStatementId);
  const plan = advanceMonthPlan(register, month);
  const pending = plan.filter(row => row.amount > 0);
  const hasManual = pending.some(row => (advanceCents(register.months[month]?.employees.find(employee =>
    employee.id.trim() === row.advance.employeeId.trim())?.advances ?? "0") ?? 0) > 0);
  const commit = async (update: (current: PayrollRegister) => PayrollRegister, message: string) => {
    if (busy) return false;
    setBusy(true); setNotice("");
    try {
      const next = update(register);
      parseRegister(JSON.stringify(next));
      if (next !== register) await cloud.save(next);
      setRegister(next); setNotice(message); return true;
    } catch (error) { setNotice(error instanceof Error ? error.message : "تعذر حفظ سجل السلف"); return false; }
    finally { setBusy(false); }
  };
  const exportCsv = () => {
    const rows: (string | number)[][] = [["مرجع السلفة", "الرقم الوظيفي", "الموظف", "نوع الرصيد", "المبلغ المسجل", "القسط", "خصومات المسيرات", "سداد خارج المسير", "الرصيد المتبقي", "الحالة"],
      ...balances.map(row => [row.advance.reference, row.advance.employeeId, employeeName(row.advance.employeeId),
        row.advance.kind === "opening" ? "رصيد افتتاحي" : "سلفة", row.principal, (advanceCents(row.advance.installment) ?? 0) / 100,
        row.payroll, row.cash, row.remaining, row.remaining === 0 ? "مسددة" : row.advance.status === "paused" ? "موقوفة" : "نشطة"])];
    downloadCsv("employee-advances.csv", rows);
  };
  const total = (key: "principal" | "payroll" | "cash" | "remaining") => balances.reduce((sum, row) => sum + Math.round(row[key] * 100), 0) / 100;
  return <div dir="rtl" className="min-h-screen bg-background"><AppHeader /><main className="payroll-workspace advances-workspace">
    <div className="payroll-head no-print"><div><h1>إدارة السلف</h1><p>سلف الموظفين، الأقساط المرتبطة بالمسير، والسداد الموثق خارج المسير.</p></div>
      <Link to="/payroll" aria-disabled={busy} onClick={event => { if (busy) event.preventDefault(); }}>العودة إلى مسير الرواتب</Link></div>
    <h2 className="payroll-print-title">كشف متابعة السلف والأرصدة المسجلة</h2>
    <p className="payroll-info">خصومات المسيرات تعكس الأقساط المثبتة دفتريًا. متابعة دفع الرواتب البنكي مستقلة. عند تسجيل رصيد افتتاحي، أدخل المتبقي قبل أول شهر ستطبّق فيه الأقساط هنا.</p>
    {notice && <p role="status" className="payroll-notice">{notice}</p>}
    {busy && <p role="status" className="payroll-info">جارٍ الحفظ في قاعدة البيانات…</p>}
    <div className="payroll-metrics advances-metrics">
      <div>السلف والأرصدة المسجلة<strong data-advance-total="principal">{money(total("principal"))}</strong></div>
      <div>خصومات مثبتة بالمسيرات<strong data-advance-total="payroll">{money(total("payroll"))}</strong></div>
      <div>سداد خارج المسير<strong data-advance-total="cash">{money(total("cash"))}</strong></div>
      <div>الرصيد بعد الحركات المسجلة<strong data-advance-total="remaining">{money(total("remaining"))}</strong></div>
    </div>
    <section className="payroll-panel no-print"><h2>{editing ? "تعديل بيانات السلفة" : "تسجيل سلفة أو رصيد افتتاحي"}</h2>
      <form onSubmit={event => { event.preventDefault(); void commit(current => editing ? editAdvance(current, advance) : addAdvance(current, advance),
        editing ? "حُفظ تعديل السلفة." : "سُجلت السلفة؛ طبّق الأقساط من قسم ربط المسير عند إعداد الشهر.").then(saved => { if (saved) { setAdvance(blankAdvance()); setEditing(false); } }); }}>
        <fieldset disabled={busy}><div className="payroll-fields">
          <label>الموظف<select aria-label="موظف السلفة" required value={advance.employeeId} onChange={event => setAdvance(previous => ({ ...previous, employeeId: event.target.value }))}>
            <option value="">اختر الموظف</option>{employees.map(row => <option value={row.id.trim()} key={row.id}>{row.id} — {row.name}</option>)}</select></label>
          <label>نوع الرصيد<select aria-label="نوع رصيد السلفة" value={advance.kind} onChange={event => setAdvance(previous => ({ ...previous, kind: event.target.value as EmployeeAdvance["kind"] }))}>
            <option value="advance">سلفة مسجلة</option><option value="opening">رصيد افتتاحي متبقٍ</option></select></label>
          <label>مرجع السلفة / الرصيد<input aria-label="مرجع السلفة" required maxLength={200} value={advance.reference} onChange={event => setAdvance(previous => ({ ...previous, reference: event.target.value }))} /></label>
          <label>تاريخ التسجيل / الصرف<input aria-label="تاريخ السلفة" type="date" required value={advance.issueDate} onChange={event => setAdvance(previous => ({ ...previous, issueDate: event.target.value }))} /></label>
          <label>المبلغ المسجل<input aria-label="مبلغ السلفة" inputMode="decimal" required value={advance.amount} onChange={event => setAdvance(previous => ({ ...previous, amount: event.target.value }))} /></label>
          <label>القسط الشهري<input aria-label="قسط السلفة الشهري" inputMode="decimal" required value={advance.installment} onChange={event => setAdvance(previous => ({ ...previous, installment: event.target.value }))} /></label>
          <label>أول شهر للخصم<input aria-label="بداية خصم السلفة" type="month" required value={advance.startMonth} onChange={event => setAdvance(previous => ({ ...previous, startMonth: event.target.value }))} /></label>
        </div><div className="payroll-row-actions"><button type="submit" disabled={busy}>{editing ? "حفظ تعديل السلفة" : "حفظ السلفة"}</button>
          {editing && <button type="button" disabled={busy} onClick={() => { setAdvance(blankAdvance()); setEditing(false); }}>إلغاء تعديل السلفة</button>}</div>
      </fieldset></form></section>
    <section className="payroll-panel"><div className="payroll-summary-heading"><h2>أرصدة السلف</h2><div className="payroll-row-actions no-print">
      <button type="button" onClick={exportCsv}>تصدير السلف CSV</button><button type="button" onClick={() => window.print()}>طباعة</button></div></div>
      <label className="advances-search no-print">البحث في السلف<input type="search" aria-label="البحث في السلف" value={search} onChange={event => setSearch(event.target.value)} placeholder="الموظف أو الرقم الوظيفي أو مرجع السلفة" /></label>
      {!balances.length && <p className="payroll-empty">لا توجد سلف مسجلة. أضف السلفة أو الرصيد الافتتاحي الموثق.</p>}
      <div className="payroll-table-wrap advances-table"><table><thead><tr><th>المرجع والموظف</th><th>المبلغ</th><th>القسط</th><th>خصومات المسيرات</th><th>سداد خارج المسير</th><th>المتبقي</th><th>الحالة والإجراءات</th></tr></thead><tbody>
        {balances.filter(row => [row.advance.reference, row.advance.employeeId, employeeName(row.advance.employeeId)].join(" ").includes(search.trim())).map(row => <tr key={row.advance.id} data-advance-reference={row.advance.reference}>
          <td>{row.advance.reference}<br />{row.advance.employeeId} — {employeeName(row.advance.employeeId)}</td><td>{money(row.principal)}</td>
          <td><input aria-label={`قسط ${row.advance.reference}`} inputMode="decimal" value={installments[row.advance.id] ?? row.advance.installment}
            onChange={event => setInstallments(previous => ({ ...previous, [row.advance.id]: event.target.value }))} />
            <button className="no-print" type="button" disabled={busy} onClick={() => void commit(current => changeAdvance(current, row.advance.id, { installment: installments[row.advance.id] ?? row.advance.installment }), "حُفظ القسط للأشهر غير المطبقة؛ الأقساط السابقة محفوظة.")}>حفظ القسط</button></td>
          <td>{money(row.payroll)}</td><td>{money(row.cash)}</td><td className="advances-balance" data-advance-balance>{money(row.remaining)}</td>
          <td>{row.remaining === 0 ? "مسددة" : row.advance.status === "paused" ? "الاستقطاع موقوف" : "نشطة"}
            <div className="payroll-row-actions no-print"><button type="button" disabled={busy || row.remaining === 0} onClick={() => void commit(current => changeAdvance(current, row.advance.id, { status: row.advance.status === "active" ? "paused" : "active" }), "حُدّثت حالة الاستقطاع للأشهر القادمة.")}>{row.advance.status === "active" ? "إيقاف الاستقطاع" : "استئناف الاستقطاع"}</button>
              <button type="button" disabled={busy || row.payroll > 0 || row.cash > 0} onClick={() => { setAdvance({ ...row.advance }); setEditing(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}>تعديل البيانات</button></div></td>
        </tr>)}</tbody></table></div>
      <p className="payroll-info">المتبقي محسوب من جميع الحركات المسجلة. بعد وجود حركة على السلفة يمكن تعديل قسطها أو إيقافه، مع الاحتفاظ ببيانات أصل السلفة.</p>
    </section>
    <section className="payroll-panel no-print"><h2>ربط أقساط السلف بمسير الشهر</h2>
      {closedMonth && <p className="payroll-info" role="status">المسير المحدد مقفل. راجعه أو أعد فتحه بسبب موثق من صفحة الرواتب قبل تغيير أقساطه.</p>}
      <div className="payroll-toolbar"><label>شهر الأقساط<select aria-label="شهر أقساط السلف" value={month} onChange={event => { setMonth(event.target.value); setManualReviewed(false); }}>
        {Object.keys(register.months).sort().reverse().map(period => <option key={period} value={period}>{period}</option>)}</select></label></div>
      <p className="payroll-info">التطبيق يضيف الأقساط إلى المسير المحدد ويحدّث الرصيد الدفتري. إعادة التطبيق تحفظ القسط المسجل مرة واحدة لكل سلفة وشهر. القسط الأخير يُخفض إلى الرصيد المتبقي.</p>
      {hasManual && <label className="advances-manual-review"><input type="checkbox" aria-label="راجعت خصومات السلف اليدوية" checked={manualReviewed} onChange={event => setManualReviewed(event.target.checked)} />راجعت أن خصومات السلف اليدوية في الشهر مستقلة عن الأقساط المعروضة، منعًا لتكرار الخصم.</label>}
      <div className="payroll-table-wrap advances-table"><table><thead><tr><th>مرجع السلفة</th><th>الموظف</th><th>القسط الجديد</th><th>المطبّق بالفعل</th><th>الملاحظة</th></tr></thead><tbody>
        {plan.map(row => <tr key={row.advance.id}><td>{row.advance.reference}</td><td>{employeeName(row.advance.employeeId)}</td><td>{money(row.amount)}</td><td>{money(row.applied)}</td><td>{row.reason || "جاهز للتطبيق"}</td></tr>)}
      </tbody></table></div>
      <div className="payroll-row-actions"><button type="button" disabled={busy || closedMonth || !pending.length || hasManual && !manualReviewed}
        onClick={() => void commit(current => applyAdvanceMonth(current, month, manualReviewed), "طُبقت أقساط السلف على المسير مرة واحدة. راجع صافي الرواتب.").then(saved => { if (saved) setManualReviewed(false); })}>تطبيق أقساط الشهر</button>
        <button type="button" disabled={busy || closedMonth || !(register.months[month]?.advanceDeductions?.length)}
          onClick={() => void commit(current => removeAdvanceMonth(current, month), "أُلغي ربط أقساط الشهر وأُعيد احتساب الأرصدة وصافي الرواتب.")}>إلغاء ربط أقساط الشهر</button>
        <Link to="/payroll" aria-disabled={busy} onClick={event => { if (busy) event.preventDefault(); }}>عرض مسير الرواتب</Link></div>
    </section>
    <section className="payroll-panel no-print"><h2>تسجيل سداد خارج المسير</h2>
      <form onSubmit={event => { event.preventDefault(); void commit(current => addAdvancePayment(current, payment), "حُفظ سند السداد وخُفض الرصيد المتبقي.").then(saved => { if (saved) setPayment(blankPayment()); }); }}>
        <fieldset disabled={busy}><div className="payroll-fields"><label>السلفة<select aria-label="سلفة السداد" required value={payment.advanceId} onChange={event => setPayment(previous => ({ ...previous, advanceId: event.target.value }))}>
          <option value="">اختر السلفة</option>{balances.filter(row => row.remaining > 0).map(row => <option key={row.advance.id} value={row.advance.id}>{row.advance.reference} — {employeeName(row.advance.employeeId)}</option>)}</select></label>
          <label>مرجع السداد<input aria-label="مرجع سداد السلفة" required value={payment.reference} maxLength={200} onChange={event => setPayment(previous => ({ ...previous, reference: event.target.value }))} /></label>
          <label>تاريخ السداد<input aria-label="تاريخ سداد السلفة" type="date" required value={payment.date} onChange={event => setPayment(previous => ({ ...previous, date: event.target.value }))} /></label>
          <label>مبلغ السداد<input aria-label="مبلغ سداد السلفة" inputMode="decimal" required value={payment.amount} onChange={event => setPayment(previous => ({ ...previous, amount: event.target.value }))} /></label>
        </div><button type="submit" disabled={busy}>حفظ سند السداد</button></fieldset></form>
      <div className="payroll-table-wrap advances-table"><table><thead><tr><th>السلفة</th><th>مرجع السداد</th><th>التاريخ</th><th>المبلغ</th><th>الحالة</th><th>الإجراء</th></tr></thead><tbody>
        {(register.advancePayments ?? []).map(row => <tr key={row.id} data-receipt-reference={row.reference}><td>{register.advances?.find(item => item.id === row.advanceId)?.reference}</td><td>{row.reference}</td><td>{row.date}</td><td>{money((advanceCents(row.amount) ?? 0) / 100)}</td>
          <td>{row.voided ? "ملغى بتاريخ " + row.voided.date + " — " + row.voided.reason : "سداد مسجل"}</td>
          <td><button type="button" disabled={busy || !!row.voided} aria-label={`إلغاء سند ${row.reference}`} onClick={() =>
            setCancellation({ id: row.id, date: today() < row.date ? row.date : today(), reason: "" })}>إلغاء السند</button></td></tr>)}
      </tbody></table></div>
      {cancellation && <form className="payroll-panel" aria-label="إلغاء سند السداد" onSubmit={event => {
        event.preventDefault(); void commit(current => voidAdvancePayment(current, cancellation.id, cancellation.date, cancellation.reason),
          "أُلغي سند السداد مع الاحتفاظ ببياناته، وأُعيد احتساب الرصيد.").then(saved => { if (saved) setCancellation(null); });
      }}><fieldset disabled={busy}><h3>إلغاء سند {register.advancePayments?.find(row => row.id === cancellation.id)?.reference}</h3>
        <p className="payroll-info">استخدم الإلغاء لتصحيح سند سُجل بالخطأ. يبقى السند وسبب إلغائه ظاهرين، ولا تتغير أقساط المسيرات المثبتة. تسجيل رد مبلغ فعلي للموظف يحتاج مستنده المحاسبي المستقل.</p>
        <div className="payroll-fields"><label>تاريخ الإلغاء<input type="date" required aria-label="تاريخ إلغاء السداد" value={cancellation.date}
          min={register.advancePayments?.find(row => row.id === cancellation.id)?.date}
          onChange={event => setCancellation({ ...cancellation, date: event.target.value })} /></label>
          <label>سبب الإلغاء<input required maxLength={200} aria-label="سبب إلغاء السداد" value={cancellation.reason}
            onChange={event => setCancellation({ ...cancellation, reason: event.target.value })} /></label></div>
        <div className="payroll-row-actions"><button type="submit">تأكيد إلغاء السند</button><button type="button" onClick={() => setCancellation(null)}>الاحتفاظ بالسند</button></div>
      </fieldset></form>}
    </section>
    <section className="payroll-panel"><div className="payroll-summary-heading"><h2>كشف حركة السلفة</h2>
      <button type="button" className="no-print" disabled={!statement.length} onClick={() => downloadCsv("advance-statement.csv",
        [["الرقم الوظيفي", "الموظف", "مرجع السلفة", "التاريخ / شهر المسير", "نوع الحركة", "مرجع الحركة", "المبلغ", "الملاحظة"],
          ...statement.map(row => [statementBalance!.advance.employeeId, employeeName(statementBalance!.advance.employeeId),
            statementBalance!.advance.reference, row.date, row.type, row.reference, row.amount, row.note])])}>تصدير كشف الحركة CSV</button></div>
      <label className="no-print">السلفة المعروضة<select aria-label="السلفة لكشف الحركة" value={selectedStatementId} onChange={event => setStatementId(event.target.value)}>
        {!balances.length && <option value="">لا توجد سلف</option>}{balances.map(row => <option key={row.advance.id} value={row.advance.id}>{row.advance.reference} — {employeeName(row.advance.employeeId)}</option>)}</select></label>
      {statementBalance && <p className="payroll-info">السلفة: {statementBalance.advance.reference} — {employeeName(statementBalance.advance.employeeId)}. الرصيد الحالي بعد الحركات المسجلة: <strong data-statement-balance>{money(statementBalance.remaining)}</strong> ريال.</p>}
      <p className="payroll-info">السند الملغى يظهر للمراجعة ويُستبعد من السداد المحتسب. الشهر في حركة المسير هو شهر الخصم الدفتري. الكشف لا يثبت دفع الرواتب البنكي.</p>
      <div className="payroll-table-wrap advances-table"><table aria-label="حركات السلفة"><thead><tr><th>التاريخ / شهر المسير</th><th>نوع الحركة</th><th>المرجع</th><th>المبلغ</th><th>الملاحظة</th></tr></thead><tbody>
        {statement.map(row => <tr key={row.key}><td>{row.date}</td><td>{row.type}</td><td>{row.reference}</td><td>{money(row.amount)}</td><td>{row.note}</td></tr>)}
      </tbody></table></div>
    </section>
  </main></div>;
}
