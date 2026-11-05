type Values = Record<string, unknown>;
type Props = { values: Values; set: (name: string, value: unknown) => void };

/** Bilingual letter layout of the supplied administrative decision; inputs export as PDF fields. */
export function AdministrativeDecision({ values, set }: Props) {
  const inp = (name: string, placeholder: string, opts: { type?: string; dir?: "ltr" | "rtl"; wide?: boolean } = {}) => (
    <input
      className={`decision-input ${opts.wide ? "decision-input-wide" : ""}`}
      type={opts.type ?? "text"} dir={opts.dir} data-field={name} placeholder={placeholder} aria-label={placeholder}
      value={typeof values[name] === "string" ? (values[name] as string) : ""}
      onChange={(e) => set(name, e.target.value)}
    />
  );
  return (
    <section className="decision-letter" data-section-title="نص القرار">
      <div className="decision-columns">
        <div className="decision-col" dir="rtl" lang="ar">
          <p>استمراراً لجهودنا في شركة الأسطول الآلي لتعزيز أداء منظومة الأعمال وتحقيق التكامل الفعال بين مختلف المكونات التنظيمية في الشركة، وانطلاقاً من متطلبات مصلحة العمل، فقد تقرر تكليف:</p>
          <p className="decision-line"><b>الأستاذ:</b> {inp("employee_name", "اسم الموظف", { wide: true })}</p>
          <p className="decision-line"><b>الرقم الوظيفي:</b> {inp("employee_id", "الرقم", { dir: "ltr" })}</p>
          <p className="decision-line">{inp("assigned_position", "المنصب / التكليف", { wide: true })}</p>
          <p className="decision-line">وذلك تحت الإشراف المباشر لـ {inp("supervisor", "الرئيس التنفيذي", { wide: true })}</p>
          <p className="decision-line"><b>وذلك اعتباراً من</b> {inp("effective_date", "تاريخ السريان", { type: "date", dir: "ltr" })}</p>
          <p>وعليه، نرجو من الجميع تقديم كامل التعاون والدعم اللازم للزملاء المكلفين، وتمكينهم من أداء مهامهم ومسؤولياتهم بما يضمن حسن سير العمل وتحقيق الأهداف المنشودة.</p>
        </div>
        <div className="decision-col" dir="ltr" lang="en">
          <p>In continuation of our efforts at Automated Fleet Company to enhance business performance and achieve effective integration among the company's various organizational components, and based on the requirements of the best interests of the business, it has been decided to appoint:</p>
          <p className="decision-line"><b>Mr./Ms.</b> {inp("employee_name_en", "Employee name", { wide: true })}</p>
          <p className="decision-line"><b>Employee ID:</b> {inp("employee_id", "ID")}</p>
          <p className="decision-line">{inp("assigned_position_en", "Assigned position", { wide: true })}</p>
          <p className="decision-line">Under the direct supervision of the {inp("supervisor_en", "CEO", { wide: true })}</p>
          <p className="decision-line"><b>Effective</b> {inp("effective_date", "Effective date", { type: "date" })}</p>
          <p>Therefore, we request everyone to provide full cooperation and support to the appointed colleagues, enabling them to perform their duties and responsibilities in a way that ensures the smooth operation of work and the achievement of the desired goals.</p>
        </div>
      </div>
      <div className="decision-columns decision-closing">
        <p dir="rtl">مع أطيب تمنياتنا للجميع بالتوفيق والنجاح المستمر.</p>
        <p dir="ltr">With our best wishes for continued success.</p>
      </div>
      <div className="decision-approval" data-section-title="يعتمد — الرئيس التنفيذي">
        <h3>يعتمد</h3>
        {inp("decision_ceo_capacity", "يعتمد — الرئيس التنفيذي", { wide: true })}
        {inp("decision_ceo_name", "اسم الموقّع", { wide: true })}
        {inp("decision_ceo_signature", "التوقيع ....................", { wide: true })}
      </div>
    </section>
  );
}
