"use client";

import Link from "next/link";
import { useFormStatus } from "react-dom";
import { useActionFormPending } from "./ActionForm";
import type { ComponentProps, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "quiet";

const base =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-control)] px-5 py-2.5 text-base font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60";

const variants: Record<Variant, string> = {
  primary: "bg-brand text-white shadow-[0_1px_2px_rgb(67_56_202/0.3),0_8px_20px_-8px_rgb(67_56_202/0.6)] hover:bg-brand-hover hover:-translate-y-px",
  secondary: "border border-line bg-paper text-ink shadow-[var(--shadow-card)] hover:border-line-strong hover:bg-canvas",
  danger: "bg-danger text-white hover:brightness-95",
  quiet: "text-brand underline underline-offset-4 hover:text-brand-hover px-1",
};

export function buttonClass(variant: Variant = "primary", extra = "") {
  return `${base} ${variants[variant]} ${extra}`.trim();
}

export function Button({ variant = "primary", className = "", ...props }: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={buttonClass(variant, className)} {...props} />;
}

export function ButtonLink({ variant = "primary", className = "", ...props }: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={buttonClass(variant, className)} {...props} />;
}

/** Submit button that disables itself while the form is pending, so a double tap cannot submit twice. */
export function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
  className = "",
}: {
  children: ReactNode;
  pendingLabel: string;
  variant?: Variant;
  className?: string;
}) {
  const formStatus = useFormStatus();
  const actionFormPending = useActionFormPending();
  const pending = actionFormPending ?? formStatus.pending;
  return (
    <button type="submit" disabled={pending} aria-disabled={pending} className={buttonClass(variant, className)}>
      {pending ? pendingLabel : children}
    </button>
  );
}
