"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main" className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-16">
      <h1 className="text-2xl font-bold text-ink">Something went wrong</h1>
      <p className="text-base text-ink-muted" role="alert">
        We couldn’t finish that request. Please try again. If it keeps happening, reload the page.
      </p>
      <div>
        <button
          type="button"
          onClick={reset}
          className="min-h-11 rounded-[var(--radius-control)] bg-brand px-5 py-2.5 font-semibold text-white"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
