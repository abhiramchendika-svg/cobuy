import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/app/actions/auth";
import { Logo } from "./Logo";
import { SiteFooter } from "./SiteFooter";

export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-paper focus:px-4 focus:py-2 focus:text-ink"
    >
      Skip to main content
    </a>
  );
}

const navLink = "rounded-lg px-3 py-2 text-[0.95rem] font-semibold text-ink-muted transition-colors hover:bg-canvas hover:text-ink";

/** Shared frame for signed-in pages and plain public pages: skip link, header, single main landmark, footer. */
export function AppShell({
  children,
  signedIn,
  admin = false,
  guest = false,
}: {
  children: ReactNode;
  signedIn: boolean;
  admin?: boolean;
  guest?: boolean;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href={signedIn ? "/groups" : "/"} aria-label="CoNest home" className="rounded-lg">
            <Logo />
          </Link>
          {signedIn ? (
            <nav aria-label="Main" className="flex flex-wrap items-center gap-1">
              {guest && (
                <span className="mr-1 rounded-full bg-mint/20 px-2.5 py-1 text-xs font-bold text-ok-ink">Guest</span>
              )}
              <Link href="/groups" className={navLink}>
                Groups
              </Link>
              <Link href="/account" className={navLink}>
                Account
              </Link>
              {admin && (
                <Link href="/admin" className={navLink}>
                  Staff
                </Link>
              )}
              <form action={signOut}>
                <button type="submit" className={navLink}>
                  Sign out
                </button>
              </form>
            </nav>
          ) : (
            <Link
              href="/sign-in"
              className="rounded-[var(--radius-control)] bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-night-2"
            >
              Try CoNest
            </Link>
          )}
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
