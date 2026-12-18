import type { ComponentProps, ReactNode } from "react";

/**
 * Labelled text input with hint and error wired to aria-describedby.
 * Errors are announced because the form’s status region repeats them.
 */
export function TextField({
  id,
  label,
  hint,
  error,
  ...input
}: { id: string; label: string; hint?: ReactNode; error?: string } & Omit<ComponentProps<"input">, "id">) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
        className={`min-h-12 w-full min-w-0 rounded-[var(--radius-control)] border bg-paper px-3.5 py-2 text-base text-ink shadow-[inset_0_1px_2px_rgb(11_18_32/0.04)] transition-colors hover:border-ink-muted focus:border-brand ${
          error ? "border-danger" : "border-line-strong"
        }`}
        {...input}
      />
      {error && (
        <p id={errorId} className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function SelectField({
  id,
  label,
  hint,
  children,
  ...select
}: { id: string; label: string; hint?: ReactNode } & Omit<ComponentProps<"select">, "id">) {
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      <select
        id={id}
        aria-describedby={hintId}
        className="min-h-12 w-full min-w-0 rounded-[var(--radius-control)] border border-line-strong bg-paper px-3.5 py-2 text-base text-ink hover:border-ink-muted focus:border-brand"
        {...select}
      >
        {children}
      </select>
    </div>
  );
}

export function Checkbox({
  id,
  children,
  error,
  ...input
}: { id: string; children: ReactNode; error?: string } & Omit<ComponentProps<"input">, "id" | "type">) {
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          className="mt-1 size-5 shrink-0 accent-[var(--color-brand)]"
          {...input}
        />
        <label htmlFor={id} className="text-base text-ink">
          {children}
        </label>
      </div>
      {error && (
        <p id={errorId} className="pl-8 text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
