import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  Boxes, BriefcaseBusiness, Building2, ChevronLeft,
  ClipboardList, FileSearch, FileText, HardHat, Laptop2, LayoutGrid,
  Layers3, List, Search, ShieldCheck, SlidersHorizontal, Truck, UsersRound, Warehouse, X,
  type LucideIcon,
} from "lucide-react";
import { categories, forms, type FormDef } from "@/lib/forms";
import { departmentLabels, formPolicies } from "@/lib/form-policies";
import {
  catalogTopics, categoryCount, filterCatalog, topicCount, topicForForm,
  topicsForCategory, type CatalogSort,
} from "@/lib/catalog";
import { AppHeader } from "@/components/Brand";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "مكتبة النماذج الإدارية | الأسطول الآلي" },
      { name: "description", content: "مكتبة نماذج الأسطول الآلي: الموارد البشرية، المالية، المشتريات، الأصول، التشغيل، ومستندات PDF قابلة للتعبئة." },
      { property: "og:title", content: "مكتبة نماذج الأسطول الآلي" },
      { property: "og:description", content: "ابحث عن النموذج حسب الإدارة أو التخصص أو الاسم أو الرمز بالعربية والإنجليزية." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const departmentIcons: Record<string, LucideIcon> = {
  hr: UsersRound, finance: BriefcaseBusiness, procurement: ClipboardList,
  warehouse: Warehouse, fleet: Truck, operations: Truck, assets: Boxes,
  hse: ShieldCheck, projects: HardHat, it: Laptop2,
  legal: FileSearch, admin: Building2,
};

const departmentNames: Record<string, string> = {
  hr: "الموارد البشرية", finance: "المالية والحسابات",
  procurement: "المشتريات", warehouse: "المستودعات",
  fleet: "الأسطول والمركبات", operations: "النقل والتشغيل",
  assets: "الأصول الثابتة", hse: "السلامة والجودة",
  projects: "المشاريع", it: "تقنية المعلومات",
  legal: "الشؤون القانونية", admin: "الإدارة العامة",
};

function DepartmentIcon({ category, size = 19 }: { category: string; size?: number }) {
  const Icon = departmentIcons[category] ?? Layers3;
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" />;
}

function FormCard({ form, mode }: { form: FormDef; mode: "grid" | "list" }) {
  const topic = topicForForm(form.id);
  const owner = formPolicies[form.id]?.owner;
  return <Link
    to="/forms/$formId"
    params={{ formId: form.id }}
    className={`catalog-card group ${mode === "list" ? "catalog-card-list" : ""}`}
    aria-label={`فتح نموذج ${form.title}، الرمز ${form.code}`}
  >
    <div className="catalog-card-top">
      <span className="catalog-card-symbol"><DepartmentIcon category={form.category} size={21} /></span>
      <span className="catalog-form-code" dir="ltr">{form.code}</span>
    </div>
    <div className="catalog-card-content">
      <h3>{form.title}</h3>
      {form.category === "hr" && form.titleEn && <p className="catalog-card-english" dir="ltr">{form.titleEn}</p>}
      <p className="catalog-card-description">{form.description}</p>
    </div>
    <div className="catalog-card-bottom">
      <span>{topic?.label ?? departmentNames[form.category]}</span>
      <span className="catalog-card-action">فتح النموذج <ChevronLeft size={15} aria-hidden="true" /></span>
    </div>
    <span className="sr-only">{owner ? departmentLabels[owner] : ""}</span>
  </Link>;
}

function Index() {
  const [category, setCategory] = useState("all");
  const [topic, setTopic] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<CatalogSort>("recommended");
  const [mode, setMode] = useState<"grid" | "list">("grid");
  const [groupBy, setGroupBy] = useState<"department" | "topic">("department");

  const results = useMemo(() => filterCatalog({
    query: search, category, topic, sort,
  }), [search, category, topic, sort]);

  const grouped = useMemo(() => (groupBy === "department"
    ? categories.map((item) => ({ id: item.id, title: departmentNames[item.id] ?? item.title, description: item.description, category: item.id }))
    : catalogTopics.map((item) => ({ id: item.id, title: item.label, description: departmentNames[item.category] ?? "", category: item.category })))
    .filter((item) => category === "all" || item.category === category)
    .map((item) => ({
      category: item,
      items: results.filter((form) => groupBy === "department" ? form.category === item.id : topicForForm(form.id)?.id === item.id),
    }))
    .filter((group) => group.items.length > 0), [category, results, groupBy]);

  const selectedCategory = categories.find((item) => item.id === category);
  const topics = category === "all" ? [] : topicsForCategory(category);
  const isFiltered = Boolean(search.trim()) || category !== "all" || topic !== "all";

  const chooseCategory = (id: string) => {
    setCategory(id);
    setTopic("all");
  };
  const clearFilters = () => {
    setCategory("all");
    setTopic("all");
    setSearch("");
    setSort("recommended");
  };

  return <div className="min-h-screen bg-background">
    <AppHeader />
    <main className="catalog-page no-print" id="main-content">
      <header className="catalog-workspace-heading">
        <div><span className="catalog-section-eyebrow">الأسطول الآلي</span><h1 id="catalog-title">مكتبة النماذج الإدارية</h1></div>
        <div className="catalog-library-totals"><span><strong>{forms.length}</strong> نموذجًا</span><span><strong>{categories.length}</strong> إدارة</span>
          
        </div>
      </header>

      <section className="catalog-overview" aria-labelledby="workspace-overview">
        <div className="catalog-overview-copy">
          <span className="catalog-overview-kicker"><ShieldCheck size={15} aria-hidden="true" /> مساحة عمل مستندات الشركة</span>
          <h2 id="workspace-overview">كل النماذج.<br /><span>مسار عمل أوضح.</span></h2>
          <p>اختر النموذج المناسب، املأ بياناته بسهولة، وراجع ورقة A4 قبل تنزيلها أو طباعتها.
            قسم النماذج لا يتطلب تسجيل دخول أو نقل المستندات بين الموظفين. سجلات الموظفين والرواتب متاحة للحسابات المخولة فقط.</p>
          <a className="catalog-overview-action" href="#catalog-search"><Search size={17} aria-hidden="true" /> ابحث عن نموذج</a>
        </div>
        <div className="catalog-overview-steps" aria-label="طريقة الاستخدام">
          <div><span>01</span><div><strong>اختر النموذج</strong><small>ابحث بالاسم أو الرمز أو الإدارة</small></div><FileText size={20} aria-hidden="true" /></div>
          <div><span>02</span><div><strong>عبّئ وراجع</strong><small>حقول واضحة وحسابات مساعدة</small></div><ClipboardList size={20} aria-hidden="true" /></div>
          <div><span>03</span><div><strong>عاين وصدّر</strong><small>مستند PDF بتخطيط A4</small></div><ShieldCheck size={20} aria-hidden="true" /></div>
          <p>المراجعة الآلية مساعدة فقط؛ اعتماد المستند يتم وفق إجراءات المنشأة.</p>
        </div>
      </section>

      <section className="catalog-overview" aria-labelledby="payroll-link-title" style={{ marginBottom: "1.5rem" }}>
        <div className="catalog-overview-copy">
          <span className="catalog-overview-kicker"><UsersRound size={15} aria-hidden="true" /> قسم المالية والموارد البشرية</span>
          <h2 id="payroll-link-title">مسير الرواتب <span>ومراكز التكلفة</span></h2>
          <p>إعداد مسير شهري، ملخص للإدارات والمشاريع، وتوزيع رسوم الإقامة والمخصصات على فتراتها.</p>
          <Link to="/payroll" className="catalog-overview-action">افتح قسم الرواتب <ChevronLeft size={17} aria-hidden="true" /></Link>
        </div>
        <div className="catalog-overview-steps"><div><span>01</span><div><strong>الاستحقاقات والاستقطاعات</strong><small>صافي مستقل عن تكلفة الشركة</small></div></div>
          <div><span>02</span><div><strong>الإقامة ومراكز التكلفة</strong><small>توزيع موثق حسب الفترة والنسب</small></div></div>
          <div><span>03</span><div><strong>الملخص والتصدير</strong><small>إدارات، مشاريع، ومسير CSV</small></div></div></div>
      </section>

      <section className="catalog-search-panel" role="search" aria-label="البحث في مكتبة النماذج">
        <div className="catalog-search-box">
          <Search size={21} aria-hidden="true" />
          <label className="sr-only" htmlFor="catalog-search">ابحث عن نموذج أو رمز</label>
          <input id="catalog-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)}
            placeholder="ابحث باسم النموذج أو رمزه أو تخصصه... عربي / English"
            autoComplete="off" />
          {search && <Button variant="ghost" type="button" aria-label="مسح البحث" title="مسح البحث" onClick={() => setSearch("")}><X size={17} /></Button>}
        </div>
        <div className="catalog-search-meta"><Search size={15} aria-hidden="true" /> نتائج فورية بالعربية والإنجليزية</div>
      </section>

      <div id="catalog-browser" className="catalog-browser">
        <aside className="catalog-sidebar" aria-label="تصفية النماذج حسب الإدارة">
          <div className="catalog-sidebar-heading">
            <h2>التصنيفات</h2>
            <span>{categories.length} إدارة</span>
          </div>
          <nav className="catalog-department-list" aria-label="إدارات الشركة">
            <Button variant="ghost" type="button" className={`catalog-department ${category === "all" ? "is-active" : ""}`}
              onClick={() => chooseCategory("all")} aria-pressed={category === "all"}>
              <span className="catalog-department-icon"><LayoutGrid size={18} aria-hidden="true" /></span>
              <span>جميع النماذج</span><small>{categoryCount("all")}</small>
            </Button>
            {categories.map((item) => <Button variant="ghost" key={item.id} type="button"
              className={`catalog-department ${category === item.id ? "is-active" : ""}`}
              onClick={() => chooseCategory(item.id)} aria-pressed={category === item.id}>
              <span className="catalog-department-icon"><DepartmentIcon category={item.id} size={18} /></span>
              <span>{departmentNames[item.id] ?? item.title}</span>
              <small>{categoryCount(item.id)}</small>
            </Button>)}
          </nav>
          <div className="catalog-sidebar-footnote">
            <FileText size={17} aria-hidden="true" />
            <p>نماذج العمل والوثائق المولدة قابلة للتحرير حسب نوع الملف. المستندات الحساسة تتطلب مراجعة الجهة المختصة.</p>
          </div>
        </aside>

        <div className="catalog-content">
          <div className="catalog-results-header">
            <div>
              <span className="catalog-section-eyebrow"><SlidersHorizontal size={15} aria-hidden="true" /> تصفّح المكتبة</span>
              <h2>{selectedCategory ? departmentNames[selectedCategory.id] : "جميع نماذج الشركة"}</h2>
              <p>{selectedCategory?.description ?? "اختَر الإدارة أو التخصص للوصول إلى النموذج الذي تحتاجه."}</p>
            </div>
            <span className="catalog-count" aria-live="polite" aria-atomic="true"><strong>{results.length}</strong> نتيجة</span>
          </div>

          {topics.length > 0 && <div className="catalog-topics" aria-label="التخصصات الفرعية">
            <Button variant="ghost" type="button" onClick={() => setTopic("all")} aria-pressed={topic === "all"}
              className={topic === "all" ? "is-active" : ""}>كل التخصصات <small>{categoryCount(category)}</small></Button>
            {topics.map((item) => <Button variant="ghost" type="button" key={item.id} onClick={() => setTopic(item.id)}
              aria-pressed={topic === item.id} className={topic === item.id ? "is-active" : ""}>
              {item.label}<small>{topicCount(item.id)}</small>
            </Button>)}
          </div>}

          <div className="catalog-tools">
            <div className="catalog-filter-summary">
              {isFiltered ? <Button variant="ghost" type="button" onClick={clearFilters}><X size={14} /> مسح الفلاتر</Button> :
                <span>{selectedCategory ? departmentNames[selectedCategory.id] : "المكتبة الكاملة"}</span>}
            </div>
            <div className="catalog-tool-actions">
              <label htmlFor="catalog-group" className="sr-only">تجميع النماذج</label>
              <select id="catalog-group" value={groupBy} onChange={(event) => setGroupBy(event.target.value as "department" | "topic")}>
                <option value="department">تجميع حسب الإدارة</option><option value="topic">تجميع حسب التخصص</option>
              </select>
              <label htmlFor="catalog-sort" className="sr-only">ترتيب النماذج</label>
              <select id="catalog-sort" value={sort} onChange={(event) => setSort(event.target.value as CatalogSort)}>
                <option value="recommended">الترتيب الافتراضي</option>
                <option value="name">حسب الاسم</option>
                <option value="code">حسب الرمز</option>
              </select>
              <div className="catalog-view-switch" aria-label="طريقة عرض النماذج">
                <Button variant="ghost" type="button" aria-label="عرض البطاقات" title="عرض البطاقات" aria-pressed={mode === "grid"}
                  className={mode === "grid" ? "is-active" : ""} onClick={() => setMode("grid")}><LayoutGrid size={17} /></Button>
                <Button variant="ghost" type="button" aria-label="عرض القائمة" title="عرض القائمة" aria-pressed={mode === "list"}
                  className={mode === "list" ? "is-active" : ""} onClick={() => setMode("list")}><List size={17} /></Button>
              </div>
            </div>
          </div>

          {grouped.length > 0 ? <div className="catalog-groups">
            {grouped.map(({ category: item, items }) => <section key={item.id} className="catalog-group" aria-labelledby={`cat-${item.id}`}>
              <div className="catalog-group-heading">
                <span className="catalog-group-icon"><DepartmentIcon category={item.category} size={20} /></span>
                <div><h3 id={`cat-${item.id}`}>{item.title}</h3><p>{item.description}</p></div>
                <small>{items.length} نموذجًا</small>
              </div>
              <div className={`catalog-cards ${mode === "list" ? "catalog-cards-list" : ""}`}>
                {items.map((form) => <FormCard key={form.id} form={form} mode={mode} />)}
              </div>
            </section>)}
          </div> : <div className="catalog-empty" role="status">
            <span><Search size={27} /></span>
            <h3>لا توجد نماذج تطابق البحث</h3>
            <p>جرّب اسمًا آخر أو امسح الفلاتر للعودة إلى المكتبة الكاملة.</p>
            <Button variant="ghost" type="button" onClick={clearFilters}>عرض جميع النماذج</Button>
          </div>}
        </div>
      </div>
      <footer className="catalog-footer">
        <span>© الأسطول الآلي — مكتبة النماذج الإدارية</span>
        <span>التحرير والتصدير لا يغنيان عن إجراءات الاعتماد أو متطلبات الأنظمة ذات الصلة.</span>
      </footer>
    </main>
  </div>;
}
