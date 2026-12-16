"use client";

import Link from "next/link";

/**
 * Errors inside the signed-in area keep the app's header and navigation. Nothing the person
 * typed into a form is lost: forms keep their values on validation errors, and an unexpected
 * error here offers a retry of the same page.
 */
function digestOf(error: unknown): string | undefined {
  const d = error instanceof Error ? (error as Error & { digest?: unknown }).digest : undefined;
  return typeof d === "string" ? d : undefined;
}

export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="flex flex-col gap-4 py-6">
      <h1 className="text-2xl font-bold text-ink">Something went wrong</h1>
      <p className="text-base text-ink-muted" role="alert">
        We couldn’t load this page or finish that request. Nothing was saved twice: if you were saving something, check
        whether it appears before trying again.
      </p>
      {digestOf(error) && <p className="text-sm text-ink-muted">If you contact support, quote reference {digestOf(error)}.</p>}
      <div className="flex flex-wrap gap-3">
        <button type="button" onClick={() => retry()} className="min-h-11 rounded-[var(--radius-control)] bg-brand px-5 py-2.5 font-semibold text-white">
          Try again
        </button>
        <Link href="/groups" className="inline-flex min-h-11 items-center px-2 text-base font-semibold text-brand underline underline-offset-4">
          Go to your groups
        </Link>
      </div>
    </div>
  );
}
