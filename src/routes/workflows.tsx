import { createFileRoute, Link } from "@tanstack/react-router";
import { AppHeader } from "@/components/Brand";

export const Route = createFileRoute("/workflows")({
  head: () => ({
    meta: [
      { title: "النماذج المستقلة | الأسطول الآلي" },
      { name: "description", content: "ابدأ من مكتبة نماذج الأسطول الآلي المستقلة." },
    ],
  }),
  component: LegacyWorkflowNotice,
});

function LegacyWorkflowNotice() {
  return (
    <div className="min-h-screen bg-muted" dir="rtl">
      <AppHeader />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
        <div className="rounded-lg border border-border bg-card p-6 shadow-sm sm:p-8">
          <p className="text-sm font-semibold text-muted-foreground">مكتبة النماذج الإدارية</p>
          <h1 className="mt-3 text-2xl font-bold text-charcoal">ابدأ من النموذج المناسب</h1>
          <p className="mt-4 leading-8 text-muted-foreground">
            صفحة محاكاة مسارات المعاملات السابقة لم تعد جزءًا من استخدام النظام.
            كل نموذج مستقل: عبّئه، راجع بياناته، ثم عاين ورقة A4 وصدّرها أو اطبعها مباشرة.
          </p>
          <p className="mt-3 leading-8 text-muted-foreground">
            خانات المراجعة والتوقيع داخل المستند للتوثيق وفق إجراءات المنشأة،
            ولا تنفذ إحالة إلكترونية بين الموظفين.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 py-2 font-semibold text-primary-foreground hover:bg-primary/90"
          >
            فتح مكتبة النماذج
          </Link>
        </div>
      </main>
    </div>
  );
}
