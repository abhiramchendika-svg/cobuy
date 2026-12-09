import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-16">
      <h1 className="text-2xl font-bold text-ink">Page not found</h1>
      <p className="text-base text-ink-muted">
        This page doesn’t exist, or you don’t have access to it.
      </p>
      <p>
        <Link href="/" className="text-brand underline underline-offset-4">
          Go to the start
        </Link>
      </p>
    </main>
  );
}
