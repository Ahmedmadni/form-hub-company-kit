import type React from "react";
import logo from "@/assets/alostool-logo.png.asset.json";

export function Wordmark({ className = "h-[30mm]" }: { className?: string }) {
  return <img src={logo.url} alt="شعار الأسطول الآلي" className={`w-auto object-contain ${className}`} />;
}

export function AppHeader() {
  return (
    <header className="no-print border-b-2 border-gold bg-card">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-2">
        <a href="/" className="flex items-center gap-3">
          <img src={logo.url} alt="شعار الأسطول الآلي" className="h-14 w-auto" />
        </a>
        <span className="font-heading text-sm font-semibold text-charcoal">منصة النماذج الإدارية</span>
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
