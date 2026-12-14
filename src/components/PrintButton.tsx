"use client";

export function PrintButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="min-h-11 rounded-[var(--radius-control)] bg-brand px-5 text-base font-semibold text-white hover:bg-brand-hover print:hidden"
    >
      {label}
    </button>
  );
}
