export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-gold bg-charcoal font-heading text-lg font-bold text-gold">
        أ
      </div>
      {!compact && (
        <div className="leading-tight">
          <div className="font-heading text-base font-bold text-charcoal">الأسـطول الآلي</div>
          <div className="text-[10px] tracking-widest text-muted-foreground" dir="ltr">
            ALOSTOOL ALAALI
          </div>
        </div>
      )}
    </div>
  );
}

export function AppHeader() {
  return (
    <header className="no-print border-b-2 border-gold bg-charcoal">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
        <a href="/" className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-gold font-heading text-lg font-bold text-gold">
            أ
          </div>
          <div className="leading-tight">
            <div className="font-heading font-bold text-charcoal-foreground">الأسـطول الآلي</div>
            <div className="text-[10px] tracking-widest text-gold-light" dir="ltr">ALOSTOOL ALAALI</div>
          </div>
        </a>
        <span className="font-heading text-sm text-charcoal-foreground/80">منصة النماذج الإدارية</span>
      </div>
    </header>
  );
}
