import Link from "next/link";
import { SkipLink } from "@/components/AppShell";
import { Logo } from "@/components/Logo";

const POINTS = [
  ["Private by default", "What you can put in stays private until you choose to share each item."],
  ["One plan, many people", "Compare prices, down payments and EMIs as a group, with every formula shown."],
  ["A clean record", "A shared ledger and deed shares that everyone confirms."],
] as const;

/** Sign-in, welcome and invitation pages: brand panel beside a focused form. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:grid-rows-1">
      <SkipLink />
      <aside className="relative overflow-hidden bg-night text-white print:hidden">
        <div className="bg-grid absolute inset-0" aria-hidden="true" />
        <div className="glow absolute inset-0" aria-hidden="true" />
        <div className="relative flex h-full flex-col gap-10 px-6 py-6 sm:px-10 lg:py-10">
          <Link href="/" aria-label="CoNest home" className="self-start rounded-lg">
            <Logo tone="light" />
          </Link>
          <div className="hidden flex-1 flex-col justify-center gap-8 lg:flex">
            <p className="max-w-md text-3xl font-extrabold leading-tight tracking-tight">
              Buying a home together starts with <span className="text-mint">one clear plan.</span>
            </p>
            <ul className="flex max-w-md flex-col gap-5">
              {POINTS.map(([title, body]) => (
                <li key={title} className="flex gap-3">
                  <span className="mt-1 grid size-6 shrink-0 place-items-center rounded-full bg-mint/15 text-mint" aria-hidden="true">
                    <svg viewBox="0 0 16 16" className="size-3.5 fill-none stroke-current stroke-[2.5]">
                      <path d="m3.5 8.5 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                  <span>
                    <span className="block font-semibold text-white">{title}</span>
                    <span className="block text-sm leading-6 text-night-muted">{body}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <p className="hidden text-xs text-night-muted lg:block">
            A planning and record-keeping tool. CoNest never holds or moves your money.
          </p>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="flex items-start justify-center px-4 py-10 sm:px-8 lg:items-center lg:py-16">
        <div className="w-full max-w-lg">{children}</div>
      </main>
    </div>
  );
}
