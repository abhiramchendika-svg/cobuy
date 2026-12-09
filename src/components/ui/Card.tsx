import type { ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[var(--radius-card)] border border-line bg-paper p-5 sm:p-6 ${className}`}>
      {children}
    </section>
  );
}

export function PageHeader({ title, lead, children }: { title: string; lead?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-col gap-2">
      <h1 className="text-2xl font-bold leading-tight text-ink sm:text-3xl">{title}</h1>
      {lead && <p className="max-w-prose text-base leading-7 text-ink-muted">{lead}</p>}
      {children}
    </header>
  );
}

/** Explains that the product is a planning tool, shown where it matters rather than as a banner everywhere. */
export function PlanningToolNote() {
  return (
    <p className="text-sm leading-6 text-ink-muted">
      This is a planning and record-keeping tool. It is not a lender, broker, law firm or adviser, and it never holds or
      moves your money.
    </p>
  );
}
