/** CoNest mark: two roofs sharing one home. Decorative; the wordmark carries the name. */
export function LogoMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" fill="#4338ca" />
      <path d="M7 16.5 14 10l7 6.5V24H7z" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M15.5 13.2 19 10l6 5.6V24h-6.5" fill="none" stroke="#34d399" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ tone = "dark", className = "" }: { tone?: "dark" | "light"; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className={`text-xl font-extrabold tracking-tight ${tone === "light" ? "text-white" : "text-ink"}`}>
        Co<span className={tone === "light" ? "text-mint" : "text-brand"}>Nest</span>
      </span>
    </span>
  );
}
