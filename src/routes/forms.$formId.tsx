import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { ArrowRight, FileDown, Printer, RotateCcw } from "lucide-react";
import { getForm, type FormField } from "@/lib/forms";
import { AppHeader, Wordmark, Tri, Hub } from "@/components/Brand";

export const Route = createFileRoute("/forms/$formId")({
  loader: ({ params }) => {
    const form = getForm(params.formId);
    if (!form) throw notFound();
    return { form };
  },
  head: ({ loaderData }) => {
    const t = loaderData ? `${loaderData.form.title} (${loaderData.form.code}) | الأسطول الآلي` : "نموذج | الأسطول الآلي";
    const d = loaderData?.form.description ?? "نموذج إداري";
    return {
      meta: [
        { title: t },
        { name: "description", content: d },
        { property: "og:title", content: t },
        { property: "og:description", content: d },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: FormPage,
});

const input = "w-full border border-input bg-secondary px-2 py-1.5 text-sm outline-none focus:border-gold print:border-border";

function TableField({ field, value, onChange }: { field: FormField; value: string[][]; onChange: (v: string[][]) => void }) {
  const cols = field.columns ?? [];
  const rows = value.length ? value : Array.from({ length: 5 }, () => cols.map(() => ""));
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr className="bg-charcoal text-charcoal-foreground">
          <th className="w-10 border border-charcoal p-1.5 font-heading">م</th>
          {cols.map((c) => (
            <th key={c} className="border border-charcoal p-1.5 font-heading font-semibold">{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className={i % 2 ? "bg-secondary" : "bg-card"}>
            <td className="border border-border p-1 text-center">{i + 1}</td>
            {r.map((cell, j) => (
              <td key={j} className="border border-border p-0">
                <input
                  value={cell}
                  onChange={(e) => {
                    const next = rows.map((row) => [...row]);
                    next[i]![j] = e.target.value;
                    onChange(next);
                  }}
                  data-field={`${field.name}_r${i + 1}_c${j + 1}`}
                  className="w-full bg-transparent px-2 py-1.5 outline-none focus:bg-muted"
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function FormPage() {
  const { form } = Route.useLoaderData();
  const [values, setValues] = useState<Record<string, unknown>>({});
  const sheetRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: unknown) => setValues((s) => ({ ...s, [k]: v }));

  return (
    <div className="min-h-screen bg-muted print:bg-paper">
      <AppHeader />
      <div className="no-print mx-auto flex max-w-[210mm] items-center justify-between px-2 py-4">
        <Link to="/" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-charcoal">
          <ArrowRight className="h-4 w-4" /> العودة للنماذج
        </Link>
        <div className="flex gap-2">
          <button onClick={() => setValues({})} className="flex items-center gap-1 border border-border bg-card px-3 py-2 text-sm hover:border-gold">
            <RotateCcw className="h-4 w-4" /> مسح
          </button>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const { exportFillablePdf } = await import("@/lib/fillable-pdf");
                await exportFillablePdf(sheetRef.current!, `${form.title}_${form.code}.pdf`);
              } catch (e) {
                console.error(e);
                alert("تعذّر إنشاء ملف PDF، حاول مرة أخرى.");
              } finally {
                setBusy(false);
              }
            }}
            className="flex items-center gap-1 border border-gold bg-card px-3 py-2 text-sm font-semibold text-charcoal hover:bg-secondary disabled:opacity-60"
          >
            <FileDown className="h-4 w-4" /> {busy ? "جارٍ التجهيز..." : "تنزيل PDF قابل للتعبئة"}
          </button>
          <button onClick={() => window.print()} className="flex items-center gap-1 border-b-2 border-gold bg-charcoal px-4 py-2 text-sm font-semibold text-charcoal-foreground">
            <Printer className="h-4 w-4" /> طباعة
          </button>
        </div>
      </div>

      {/* A4 sheet with official letterhead */}
      <div ref={sheetRef} className="print-sheet relative mx-auto mb-10 flex min-h-[297mm] w-[210mm] max-w-full flex-col bg-paper shadow-xl">
        <div className="tyre-band pointer-events-none absolute inset-x-0 top-0 h-[32mm]" />
        <div className="absolute right-[12mm] top-[4.9mm]"><Wordmark className="h-[34mm]" /></div>

        <Hub className="pointer-events-none absolute left-1/2 top-1/2 h-[120mm] w-[120mm] -translate-x-1/2 -translate-y-1/2 opacity-[0.04]" />
        <div className="relative flex-1 px-[14mm] pb-[30mm] pt-[41.5mm]">
          <div className="relative mb-6 text-center">
            <h1 className="text-2xl font-bold text-charcoal">{form.title}</h1>
            <div className="absolute left-0 top-0 border border-border px-2 py-1 text-[10px] leading-tight text-muted-foreground" dir="ltr">
              <div className="font-semibold text-charcoal">{form.code}</div>
              <div>الإصدار 01</div>
            </div>
            <div className="mx-auto mt-2 h-0.5 w-40 bg-gold" />
          </div>

          {form.sections.map((s, si) => (
            <section key={s.title} className="mb-5">
              <div className="mb-3 flex items-center gap-2 bg-charcoal px-3 py-1.5">
                <Tri className="h-5 w-6 text-gold">{si + 1}</Tri>
                <h2 className="text-sm font-bold text-charcoal-foreground">{s.title}</h2>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                {s.fields.map((f) => (
                  <label key={f.name} className={f.full || f.type === "table" ? "col-span-2" : ""}>
                    {f.type !== "table" && <span className="mb-1 block text-xs font-semibold text-charcoal">{f.label}</span>}
                    {f.type === "textarea" ? (
                      <textarea rows={3} data-field={f.name} data-multiline="1" className={input} value={(values[f.name] as string) ?? ""} onChange={(e) => set(f.name, e.target.value)} />
                    ) : f.type === "select" ? (
                      <div className="flex flex-wrap gap-4 py-1 text-sm">
                        {f.options!.map((o) => (
                          <span key={o} className="flex items-center gap-1.5">
                            <input type="radio" data-radio={f.name} data-option={o} name={f.name} checked={values[f.name] === o} onChange={() => set(f.name, o)} className="accent-gold" />
                            {o}
                          </span>
                        ))}
                      </div>
                    ) : f.type === "table" ? (
                      <TableField field={f} value={(values[f.name] as string[][]) ?? []} onChange={(v) => set(f.name, v)} />
                    ) : (
                      <input
                        type={f.type === "number" ? "text" : f.type}
                        inputMode={f.type === "number" ? "decimal" : undefined}
                        dir={f.type === "number" || f.type === "date" ? "ltr" : undefined}
                        data-field={f.name}
                        className={input + (f.type === "number" || f.type === "date" ? " text-right" : "")}
                        value={(values[f.name] as string) ?? ""}
                        onChange={(e) => set(f.name, f.type === "number" ? e.target.value.replace(/[^0-9.,]/g, "") : e.target.value)}
                      />
                    )}
                  </label>
                ))}
              </div>
            </section>
          ))}

          <section className="mt-6">
            <div className="mb-3 flex items-center gap-2 bg-charcoal px-3 py-1.5">
              <Tri className="h-5 w-6 text-gold">{form.sections.length + 1}</Tri>
              <h2 className="text-sm font-bold text-charcoal-foreground">الاعتمادات</h2>
            </div>
            <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${form.signatures.length}, 1fr)` }}>
              {form.signatures.map((sig, k) => (
                <div key={sig} className="border border-border text-center text-xs">
                  <div className="bg-secondary py-1.5 font-semibold text-charcoal">{sig}</div>
                  <div data-field={`signature_${k + 1}`} data-multiline="1" className="h-14 border-t border-border" />
                  <div className="border-t border-border py-1 text-muted-foreground">الاسم / التوقيع / التاريخ</div>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="tyre-band-dark pointer-events-none absolute bottom-0 left-0 h-[25mm] w-[150mm]" />
        <div className="absolute bottom-[5mm] right-[10mm] text-left text-[9px] font-bold uppercase leading-snug text-charcoal" dir="ltr" style={{ fontFamily: "Calibri, Carlito, sans-serif" }}>
          <div>P.O BOX: 240162 RIYADH 11322, KSA</div>
          <div>TEL&nbsp;&nbsp;&nbsp;&nbsp;: 920026556</div>
          <div>FAX&nbsp;&nbsp;&nbsp;&nbsp;: +966112002525</div>
          <div>E-MAIL : INFO@ALOSTOOL.COM.SA</div>
        </div>
      </div>
    </div>
  );
}
