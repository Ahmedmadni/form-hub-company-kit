import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Search } from "lucide-react";
import { categories, forms } from "@/lib/forms";
import { AppHeader, Hub, Tri, Tag } from "@/components/Brand";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "منصة النماذج الإدارية | الأسطول الآلي" },
      { name: "description", content: "نظام داخلي لموظفي شركة الأسطول الآلي لتعبئة وطباعة النماذج الإدارية والمالية." },
      { property: "og:title", content: "منصة النماذج الإدارية | الأسطول الآلي" },
      { property: "og:description", content: "نماذج مالية ومشتريات وموارد بشرية بهوية الشركة الرسمية." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [cat, setCat] = useState<string>("all");
  const [q, setQ] = useState("");
  const list = forms.filter(
    (f) => (cat === "all" || f.category === cat) && (f.title.includes(q) || f.code.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <div className="min-h-screen">
      <AppHeader />
      <section className="border-b border-border bg-card">
        <div className="mx-auto max-w-6xl px-6 py-10">
          <Tag>منصة داخلية للموظفين</Tag>
          <h1 className="text-3xl font-bold text-charcoal">النماذج الإدارية للشركة</h1>
          <p className="mt-2 text-muted-foreground">اختر النموذج، عبّئ بياناته، ثم اطبعه أو احفظه PDF على الورقة الرسمية.</p>
          <Link to="/workflows" className="mt-4 inline-flex items-center rounded-md border border-gold bg-secondary px-4 py-2 text-sm font-semibold text-charcoal transition hover:bg-muted">استعراض ومحاكاة مسارات المعاملات المختلفة (تجريبي)</Link>
          <div className="relative mt-6 max-w-md">
            <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ابحث باسم النموذج أو رمزه..."
              className="w-full rounded-sm border border-input bg-secondary py-2.5 pl-3 pr-10 text-sm outline-none focus:border-gold"
            />
          </div>
        </div>
      </section>

      <main className="mx-auto grid max-w-6xl gap-8 px-6 py-8 md:grid-cols-[240px_1fr]">
        <aside className="space-y-1">
          <h2 className="mb-3 text-sm font-semibold text-muted-foreground">التصنيفات</h2>
          {[{ id: "all", title: "جميع النماذج" }, ...categories].map((c) => (
            <button
              key={c.id}
              onClick={() => setCat(c.id)}
              className={`flex w-full items-center justify-between rounded-sm border-r-4 px-3 py-2.5 text-right text-sm transition ${
                cat === c.id ? "border-gold bg-charcoal font-semibold text-charcoal-foreground" : "border-transparent hover:bg-muted"
              }`}
            >
              <span>{c.title}</span>
              <span className={cat === c.id ? "text-gold-light" : "text-muted-foreground"}>
                {c.id === "all" ? forms.length : forms.filter((f) => f.category === c.id).length}
              </span>
            </button>
          ))}
        </aside>

        <div className="space-y-8">
          {categories
            .filter((c) => cat === "all" || c.id === cat)
            .map((c, i) => {
              const items = list.filter((f) => f.category === c.id);
              if (!items.length) return null;
              return (
                <section key={c.id}>
                  <div className="mb-4 flex items-center gap-3 bg-charcoal px-4 py-2.5">
                    <Tri className="h-7 w-8 text-gold">{i + 1}</Tri>
                    <h2 className="font-bold text-charcoal-foreground">{c.title}</h2>
                    <span className="mr-auto hidden text-xs text-charcoal-foreground/70 sm:block">{c.description}</span>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    {items.map((f) => (
                      <Link
                        key={f.id}
                        to="/forms/$formId"
                        params={{ formId: f.id }}
                        className="group flex gap-4 border border-border bg-card p-5 transition hover:border-gold hover:shadow-md"
                      >
                        <Hub className="h-10 w-10 shrink-0 transition group-hover:rotate-45" />
                        <div className="flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-bold text-charcoal">{f.title}</h3>
                            <span className="shrink-0 border border-border bg-secondary px-2 py-0.5 text-[11px] text-muted-foreground" dir="ltr">
                              {f.code}
                            </span>
                          </div>
                          <p className="mt-1 text-sm text-muted-foreground">{f.description}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              );
            })}
          {!list.length && <p className="text-center text-muted-foreground">لا توجد نماذج مطابقة.</p>}
        </div>
      </main>
    </div>
  );
}
