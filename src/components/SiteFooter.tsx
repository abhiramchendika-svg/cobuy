import Link from "next/link";
import { LogoMark } from "./Logo";

export function SiteFooter({ tone = "light" }: { tone?: "light" | "dark" }) {
  const dark = tone === "dark";
  return (
    <footer className={`border-t print:hidden ${dark ? "border-night-line bg-night text-night-muted" : "border-line bg-paper text-ink-muted"}`}>
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="flex items-center gap-2">
          <LogoMark className="size-5" />
          <span>© 2026 CoNest · Made for co-buyers in India</span>
        </p>
        <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/legal/terms" className="underline underline-offset-4">
            Terms (draft)
          </Link>
          <Link href="/legal/privacy" className="underline underline-offset-4">
            Privacy notice (draft)
          </Link>
          <span>Times shown in IST.</span>
        </nav>
      </div>
    </footer>
  );
}
