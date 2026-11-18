import { useEffect, useRef, useState } from "react";
import { Wordmark } from "./Brand";
import tyre from "@/assets/letterhead-tyre.png.asset.json";
import tyreLight from "@/assets/letterhead-tyre-light.png.asset.json";
import { paginatePayrollRows, type PayrollReportSection, type ReportCell } from "@/lib/payroll-report";

const money = (value: ReportCell,places=2) => typeof value === "number" ? value.toLocaleString("ar-SA-u-nu-latn",{minimumFractionDigits:places,maximumFractionDigits:places}) : value;
function Artwork({ footer = false }: { footer?: boolean }) {
  return <div className={`letterhead-artwork ${footer ? "letterhead-bottom" : "letterhead-top"}`} aria-hidden="true"><img src={(footer ? tyre : tyreLight).url} alt="" className="letterhead-tyre"
    onError={event => {event.currentTarget.style.display="none";event.currentTarget.parentElement?.classList.add("letterhead-artwork-fallback");}} /></div>;
}
// Isolate numeric policy dates from the surrounding Arabic text in screen and PDF.
const policyText=(value:string)=><>{value.split(/(\d{4}-\d{2}(?:-\d{2})?)/).map((part,index)=>/^\d{4}-/.test(part) ? <bdi key={index} dir="ltr">{part}</bdi> : part)}</>;
function Sheet({ section, indices, month, days, closed, policyNote, page, pages, last, measuring=false }: {
  section: PayrollReportSection; indices: number[]; month:string; days:string; closed:boolean; policyNote:string; page:number; pages:number; last:boolean; measuring?:boolean;
}) {
  return <article className="payroll-report-sheet" data-report-section={section.id} data-measuring={measuring || undefined} dir="rtl">
    <header className="document-header"><Artwork /><Wordmark className="document-logo" /></header>
    <div className="payroll-report-heading"><div><h2>{policyText(section.title)}</h2><p>شهر المسير: <b dir="ltr">{month}</b> · أيام احتساب الغياب: {days} · {closed ? "مسير مقفل" : "مسودة — مسير مفتوح"}</p><p>{policyText(policyNote)}</p></div><strong dir="ltr">FIN-PY-01</strong></div>
    <div className="payroll-report-content"><table><thead><tr>{section.labels.map((label,index) => <th key={index}>{label}</th>)}</tr></thead><tbody>
      {indices.map(index => <tr key={index} data-report-row={index}>{section.rows[index]!.map((value,column) => <td key={column}>{money(value,section.decimals?.[column])}</td>)}</tr>)}
    </tbody>{last && <tfoot><tr>{section.totals.map((value,index) => <td key={index}>{money(value,section.decimals?.[index])}</td>)}</tr></tfoot>}</table></div>
    <p className="payroll-report-note">{section.note}</p>
    <footer className="document-footer"><Artwork footer /><div className="letterhead-contact" dir="ltr"><p>P.O. BOX: 240162 RIYADH 11322, KSA</p><p>TEL: 920026556</p><p>FAX: +966112002525</p><p>E-MAIL: INFO@ALOSTOOL.COM.SA</p></div><span>صفحة {page} من {pages}</span></footer>
  </article>;
}
export function PayrollPrintReport({ sections, month, days, closed, policyNote, preview, onReady }: {
  sections: PayrollReportSection[]; month:string; days:string; closed:boolean; policyNote:string; preview:boolean; onReady:(ready:boolean)=>void;
}) {
  const measure = useRef<HTMLDivElement>(null);
  const [layout,setLayout] = useState<{signature:PayrollReportSection[];pages:{section:number;indices:number[]}[]}|null>(null);
  const [failed,setFailed]=useState(false);
  useEffect(() => {
    let canceled=false; onReady(false); setFailed(false);
    const run=async () => {
      await document.fonts.ready;
      await Promise.all([...measure.current!.querySelectorAll("img")].map(img => Promise.race([img.decode().catch(()=>{}),new Promise(resolve=>setTimeout(resolve,6000))])));
      if(canceled) return;
      const pages:{section:number;indices:number[]}[]=[];
      const sheets=measure.current!.querySelectorAll<HTMLElement>(".payroll-report-sheet");
      for(let index=0;index<sheets.length;index++) {
        const sheet=sheets[index]!, content=sheet.querySelector<HTMLElement>(".payroll-report-content")!;
        const head=sheet.querySelector("thead")!.getBoundingClientRect().height, foot=sheet.querySelector("tfoot")!.getBoundingClientRect().height;
        const heights=[...sheet.querySelectorAll("tbody tr")].map(row=>row.getBoundingClientRect().height);
        const chunks=paginatePayrollRows(heights,content.getBoundingClientRect().height-head-foot-4);
        if(!chunks) {setFailed(true);setLayout(null);onReady(false);return;}
        chunks.forEach(indices=>pages.push({section:index,indices}));
      }
      setLayout({signature:sections,pages});onReady(pages.length>0);
    };
    void run(); return ()=>{canceled=true;};
  },[sections,month,days,closed,policyNote,onReady]);
  const pages=layout?.signature===sections ? layout.pages : [];
  return <>
    <div className="payroll-report-measure no-print" aria-hidden="true" inert ref={measure}>{sections.map(section=><Sheet key={section.id} section={section} indices={section.rows.map((_,index)=>index)} month={month} days={days} closed={closed} policyNote={policyNote} page={1} pages={1} last measuring />)}</div>
    {failed && <p role="alert" className="payroll-info no-print">تعذر احتواء أحد أسطر التقرير في الورقة. راجع النص الطويل قبل الطباعة.</p>}
    <div className={`payroll-print-report ${preview ? "is-preview" : ""}`} aria-label="التقرير على أوراق الشركة الرسمية">
      {pages.map((item,index)=><Sheet key={index} section={sections[item.section]!} indices={item.indices} month={month} days={days} closed={closed} policyNote={policyNote} page={index+1} pages={pages.length} last={pages[index+1]?.section!==item.section} />)}
    </div>
  </>;
}
