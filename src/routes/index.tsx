import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowUpLeft, Boxes, BriefcaseBusiness, Building2, CheckCheck, ChevronLeft,
  ClipboardList, FileSearch, FileText, HardHat, Laptop2, Layers3, LayoutGrid,
  List, Search, ShieldCheck, SlidersHorizontal, Truck, UsersRound, Warehouse, X,
  type LucideIcon,
} from "lucide-react";
import { categories, forms, type FormDef } from "@/lib/forms";
import { departmentLabels, formPolicies } from "@/lib/form-policies";
import {
  bilingualHRCount, categoryCount, filterCatalog, topicCount, topicForForm,
  topicsForCategory, type CatalogSort,
} from "@/lib/catalog";
import { AppHeader } from "@/components/Brand";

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

  const results = useMemo(() => filterCatalog({
    query: search, category, topic, sort,
  }), [search, category, topic, sort]);

  const grouped = useMemo(() => categories
    .filter((item) => category === "all" || item.id === category)
    .map((item) => ({
      category: item,
      items: results.filter((form) => form.category === item.id),
    }))
    .filter((group) => group.items.length > 0), [category, results]);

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
      <section className="catalog-hero" aria-labelledby="catalog-title">
        <div className="catalog-hero-pattern" aria-hidden="true" />
        <div className="catalog-hero-main">
          <div className="catalog-hero-copy">
            <span className="catalog-eyebrow"><span className="catalog-eyebrow-dot" /> مكتبة أعمال الأسطول الآلي</span>
            <h1 id="catalog-title">كل نماذج الشركة <span>في مكان واحد.</span></h1>
            <p>ابحث حسب الإدارة أو المعاملة، وابدأ بالنموذج المناسب ثم عبّئه إلكترونيًا أو صدّره بصيغة PDF قابلة للاستكمال.</p>
            <div className="catalog-hero-actions">
              <a href="#catalog-browser" className="catalog-primary-action">استعراض النماذج <ArrowUpLeft size={17} aria-hidden="true" /></a>
              <Link to="/workflows" className="catalog-secondary-action">استكشف مسارات المعاملات <ChevronLeft size={16} aria-hidden="true" /></Link>
            </div>
          </div>
          <div className="catalog-hero-feature" aria-label="أقسام سريعة">
            <div className="catalog-feature-caption"><Layers3 size={16} /> وصول سريع</div>
            {(["hr", "finance", "assets"] as const).map((id) => <button key={id} type="button" onClick={() => chooseCategory(id)}>
              <span className="catalog-feature-icon"><DepartmentIcon category={id} /></span>
              <span className="catalog-feature-name">{departmentNames[id]}<small>{categoryCount(id)} نموذجًا</small></span>
              <ArrowUpLeft size={16} aria-hidden="true" />
            </button>)}
          </div>
        </div>
        <div className="catalog-hero-stats" aria-label="ملخص المكتبة">
          <div><strong>{forms.length}</strong><span>نموذج إداري</span></div>
          <div><strong>{categories.length}</strong><span>إدارة وتصنيف</span></div>
          <div><strong>{bilingualHRCount()}</strong><span>نموذج موارد بشرية ثنائي اللغة</span></div>
          <div className="catalog-hero-status"><CheckCheck size={17} aria-hidden="true" /><span>قابل للتعبئة والطباعة</span></div>
        </div>
      </section>

      <section className="catalog-search-panel" role="search" aria-label="البحث في مكتبة النماذج">
        <div className="catalog-search-box">
          <Search size={21} aria-hidden="true" />
          <label className="sr-only" htmlFor="catalog-search">ابحث عن نموذج أو رمز</label>
          <input id="catalog-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)}
            placeholder="ابحث باسم النموذج أو رمزه أو تخصصه... عربي / English"
            autoComplete="off" />
          {search && <button type="button" aria-label="مسح البحث" title="مسح البحث" onClick={() => setSearch("")}><X size={17} /></button>}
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
            <button type="button" className={`catalog-department ${category === "all" ? "is-active" : ""}`}
              onClick={() => chooseCategory("all")} aria-pressed={category === "all"}>
              <span className="catalog-department-icon"><LayoutGrid size={18} aria-hidden="true" /></span>
              <span>جميع النماذج</span><small>{categoryCount("all")}</small>
            </button>
            {categories.map((item) => <button key={item.id} type="button"
              className={`catalog-department ${category === item.id ? "is-active" : ""}`}
              onClick={() => chooseCategory(item.id)} aria-pressed={category === item.id}>
              <span className="catalog-department-icon"><DepartmentIcon category={item.id} size={18} /></span>
              <span>{departmentNames[item.id] ?? item.title}</span>
              <small>{categoryCount(item.id)}</small>
            </button>)}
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
            <button type="button" onClick={() => setTopic("all")} aria-pressed={topic === "all"}
              className={topic === "all" ? "is-active" : ""}>كل التخصصات <small>{categoryCount(category)}</small></button>
            {topics.map((item) => <button type="button" key={item.id} onClick={() => setTopic(item.id)}
              aria-pressed={topic === item.id} className={topic === item.id ? "is-active" : ""}>
              {item.label}<small>{topicCount(item.id)}</small>
            </button>)}
          </div>}

          <div className="catalog-tools">
            <div className="catalog-filter-summary">
              {isFiltered ? <button type="button" onClick={clearFilters}><X size={14} /> مسح الفلاتر</button> :
                <span>استعرض حسب القسم أو اكتب اسم النموذج</span>}
            </div>
            <div className="catalog-tool-actions">
              <label htmlFor="catalog-sort" className="sr-only">ترتيب النماذج</label>
              <select id="catalog-sort" value={sort} onChange={(event) => setSort(event.target.value as CatalogSort)}>
                <option value="recommended">الترتيب الافتراضي</option>
                <option value="name">حسب الاسم</option>
                <option value="code">حسب الرمز</option>
              </select>
              <div className="catalog-view-switch" aria-label="طريقة عرض النماذج">
                <button type="button" aria-label="عرض البطاقات" title="عرض البطاقات" aria-pressed={mode === "grid"}
                  className={mode === "grid" ? "is-active" : ""} onClick={() => setMode("grid")}><LayoutGrid size={17} /></button>
                <button type="button" aria-label="عرض القائمة" title="عرض القائمة" aria-pressed={mode === "list"}
                  className={mode === "list" ? "is-active" : ""} onClick={() => setMode("list")}><List size={17} /></button>
              </div>
            </div>
          </div>

          {grouped.length > 0 ? <div className="catalog-groups">
            {grouped.map(({ category: item, items }) => <section key={item.id} className="catalog-group" aria-labelledby={`cat-${item.id}`}>
              <div className="catalog-group-heading">
                <span className="catalog-group-icon"><DepartmentIcon category={item.id} size={20} /></span>
                <div><h3 id={`cat-${item.id}`}>{departmentNames[item.id]}</h3><p>{item.description}</p></div>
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
            <button type="button" onClick={clearFilters}>عرض جميع النماذج</button>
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
