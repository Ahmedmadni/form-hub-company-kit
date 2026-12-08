import type React from "react";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Layers3 } from "lucide-react";
import logo from "@/assets/alostool-logo.png.asset.json";

export function Wordmark({ className = "h-[30mm]" }: { className?: string }) {
  const [missingImage, setMissingImage] = useState(false);
  if (missingImage) return <span className={`brand-wordmark-fallback ${className}`}
    role="img" aria-label="الأسطول الآلي — هوية الشركة"><span>الأسطول</span><span>الآلي</span></span>;
  return <img src={logo.url} alt="شعار الأسطول الآلي"
    onError={() => setMissingImage(true)} className={`w-auto object-contain ${className}`} />;
}

export function AppHeader({ english = false }: { english?: boolean }) {
  const [logoLoaded, setLogoLoaded] = useState(false);
  return (
    <header className="no-print app-header">
      <div className="app-header-inner">
        <Link to="/" className="app-brand-link" aria-label={english ? "Alostool Alaali — Forms Library" : "الأسطول الآلي — مكتبة النماذج"}>
          <span className="app-brand-mark" aria-hidden="true">
            <Hub className="app-brand-icon" />
            <img src={logo.url} alt="" className={`app-brand-overlay ${logoLoaded ? "is-loaded" : ""}`}
              onLoad={() => setLogoLoaded(true)} onError={() => setLogoLoaded(false)} />
          </span>
          <span className="app-brand-name">
            <strong>{english ? "Alostool Alaali" : "الأسطول الآلي"}</strong>
            <small>{english ? "Administrative Forms Platform" : "منصة النماذج الإدارية"}</small>
          </span>
        </Link>
        <nav className="app-main-nav" aria-label={english ? "Main navigation" : "التنقل الرئيسي"}>
          <Link to="/" activeOptions={{ exact: true }} className="app-nav-link">
            <Layers3 size={17} aria-hidden="true" />
            <span>{english ? "Forms Library" : "مكتبة النماذج"}</span>
          </Link>
        </nav>
      </div>
    </header>
  );
}

/** Rounded triangle from the logo's three gold corners. */
export function Tri({ className = "", children }: { className?: string; children?: React.ReactNode }) {
  return (
    <span className={`relative inline-flex items-center justify-center ${className}`}>
      <svg viewBox="0 0 100 88" className="absolute inset-0 h-full w-full fill-current" aria-hidden>
        <path d="M43 6 Q50 -4 57 6 L97 76 Q101 86 90 86 L10 86 Q-1 86 3 76 Z" />
      </svg>
      {children && <span className="relative mt-[22%] font-heading text-[0.8em] font-bold leading-none text-charcoal">{children}</span>}
    </span>
  );
}

/** Wheel hub with three bolts, from the logo centre. */
export function Hub({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      <circle cx="50" cy="50" r="46" className="fill-charcoal" />
      <circle cx="50" cy="50" r="36" fill="none" strokeWidth="2.5" className="stroke-paper" />
      <circle cx="50" cy="50" r="19" className="fill-gold stroke-paper" strokeWidth="3" />
      {[[50, 40], [41, 56], [59, 56]].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="4" fill="none" strokeWidth="2" className="stroke-paper" />
      ))}
    </svg>
  );
}

/** Gold label tag as used for headings in the identity book. */
export function Tag({ children }: { children: React.ReactNode }) {
  return <span className="inline-block bg-gold px-3 py-0.5 font-heading text-xs font-semibold text-charcoal">{children}</span>;
}
