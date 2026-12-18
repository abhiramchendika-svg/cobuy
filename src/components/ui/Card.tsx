import type { ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[var(--radius-card)] border border-line bg-paper p-5 shadow-[var(--shadow-card)] sm:p-7 ${className}`}>
      {children}
    </section>
  );
}

export function PageHeader({ title, lead, children }: { title: string; lead?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-2 flex flex-col gap-2">
      <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-ink sm:text-[2rem]">{title}</h1>
      {lead && <p className="max-w-prose text-base leading-7 text-ink-muted">{lead}</p>}
      {children}
    </header>
  );
}

/** Explains that the product is a planning tool, shown where it matters rather than as a banner everywhere. */
export function PlanningToolNote() {
  return (
    <p className="flex gap-2 text-sm leading-6 text-ink-muted">
      <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0 fill-current" aria-hidden="true">
        <path d="M10 1.5 3 4.5v5c0 4.1 3 7.6 7 9 4-1.4 7-4.9 7-9v-5zm0 2.2 5 2.1v3.7c0 3-2.1 5.6-5 6.8-2.9-1.2-5-3.8-5-6.8V5.8z" />
      </svg>
      <span>
      This is a planning and record-keeping tool. It is not a lender, broker, law firm or adviser, and it never holds or
      moves your money.
      </span>
    </p>
  );
}
