import Link from "next/link";
import type { ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";
import { signOut } from "@/app/actions/auth";

/** Shared frame: skip link, header with primary navigation, single main landmark. */
export function AppShell({ children, signedIn, admin = false }: { children: ReactNode; signedIn: boolean; admin?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-paper focus:px-4 focus:py-2 focus:text-ink"
      >
        Skip to main content
      </a>
      <header className="border-b border-line bg-paper print:hidden">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Link href={signedIn ? "/groups" : "/"} className="text-lg font-bold text-brand">
            {APP_NAME}
          </Link>
          {signedIn && (
            <nav aria-label="Main" className="flex items-center gap-1 text-base">
              <Link href="/groups" className="rounded px-3 py-2 font-medium text-ink hover:bg-canvas">
                Groups
              </Link>
              <Link href="/account" className="rounded px-3 py-2 font-medium text-ink hover:bg-canvas">
                Account
              </Link>
              {admin && (
                <Link href="/admin" className="rounded px-3 py-2 font-medium text-ink hover:bg-canvas">
                  Staff
                </Link>
              )}
              <form action={signOut}>
                <button type="submit" className="rounded px-3 py-2 font-medium text-ink-muted hover:bg-canvas">
                  Sign out
                </button>
              </form>
            </nav>
          )}
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:py-10">
        {children}
      </main>
      <footer className="border-t border-line bg-paper print:hidden">
        <div className="mx-auto flex max-w-3xl flex-wrap gap-x-5 gap-y-2 px-4 py-4 text-sm text-ink-muted">
          <Link href="/legal/terms" className="underline underline-offset-4">
            Terms (draft)
          </Link>
          <Link href="/legal/privacy" className="underline underline-offset-4">
            Privacy notice (draft)
          </Link>
          <span>Times shown in IST.</span>
        </div>
      </footer>
    </div>
  );
}
