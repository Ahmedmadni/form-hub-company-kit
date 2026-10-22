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
