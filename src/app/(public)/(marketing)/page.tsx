import Link from "next/link";
import { redirect } from "next/navigation";
import { SkipLink } from "@/components/AppShell";
import { Logo } from "@/components/Logo";
import { SiteFooter } from "@/components/SiteFooter";
import { ProductPreview } from "@/components/marketing/ProductPreview";
import { getCurrentUser } from "@/server/auth/session";
import { flags } from "@/server/flags";

const primaryCta =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-brand px-6 text-base font-semibold text-white shadow-[0_8px_24px_-8px_rgb(99_102_241/0.8)] transition-all hover:-translate-y-px hover:bg-brand-hover";

const STEPS = [
  { title: "Start a private group", body: "Invite up to five people you already trust: parents, siblings, a partner or friends. Nobody else can see in." },
  { title: "Set goals, privately", body: "Each person adds what they can put in upfront and monthly, their timeline and where they want to live. Every item stays private until its owner shares it." },
  { title: "Plan scenarios together", body: "Try prices, down payments and tenures side by side. Every EMI shows its formula and your own inputs." },
  { title: "Arrive prepared", body: "Work through the lender and lawyer checklists, agree co-ownership topics and print a brief for your lawyer." },
  { title: "Keep a clean record", body: "After you buy, log shared costs and repayments, and record deed shares that every owner confirms." },
] as const;

const FEATURES = [
  {
    title: "Private goals",
    body: "Contribution ranges, timeline and constraints are encrypted and visible only to you, item by item, until you share.",
    icon: "M12 2a5 5 0 0 0-5 5v3H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-1V7a5 5 0 0 0-5-5Zm-3 8V7a3 3 0 1 1 6 0v3Z",
  },
  {
    title: "Scenario planner",
    body: "Compare up to twenty what-ifs. Price, down payment, rate, tenure, upfront and monthly costs in one view.",
    icon: "M4 20V10m6 10V4m6 16v-7m4 7H2",
  },
  {
    title: "Lender rules, with sources",
    body: "Co-applicant and co-owner rules quoted from each lender’s own page, with the date we checked. Never a blanket claim.",
    icon: "M3 10 12 4l9 6M5 10v9m14-9v9M9 10v9m6-9v9M3 21h18",
  },
  {
    title: "Co-ownership checklist",
    body: "Ten topics every co-owner should settle, from exits to who lives there. Each member marks their own agreement.",
    icon: "m5 12 4 4 10-10M5 20h14",
  },
  {
    title: "Shared ledger",
    body: "Record expenses and repayments, split equally or by amount, and see who owes whom. Append-only, with full history.",
    icon: "M4 5h16M4 12h16M4 19h10",
  },
  {
    title: "Deed shares",
    body: "Ownership comes only from the deed, confirmed by every owner. Spending in the ledger never changes it.",
    icon: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6",
  },
] as const;

const NEVER = [
  "Hold, collect or move your money",
  "Make loan offers or decide what you can borrow",
  "Give legal advice or ready-to-sign agreements",
  "Ask for PAN, Aadhaar, bank details or a credit score",
  "Share your details with lenders or lawyers for you",
] as const;

const FAQ = [
  {
    q: "Is CoNest free?",
    a: "Yes. CoNest is free while it is in its private test.",
  },
  {
    q: "Who can see what I can contribute?",
    a: "Only you. Your goals are encrypted, and each item stays private until you choose to share it with your group. You can unshare at any time.",
  },
  {
    q: "Will CoNest get us a home loan?",
    a: "No. CoNest is a planning tool, not a lender or broker. It helps you prepare the right questions, and shows each lender’s published rules with the source and date.",
  },
  {
    q: "Can we sign a co-ownership agreement here?",
    a: "No. CoNest helps your group agree the topics and prints a brief for an independent lawyer, who drafts anything you sign.",
  },
  {
    q: "Where is it available?",
    a: "We are starting with Hyderabad, Telangana. More cities will follow once local rules and costs are checked.",
  },
] as const;

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current stroke-2" aria-hidden="true">
      <path d={d} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default async function Home() {
  if (await getCurrentUser()) redirect("/groups");
  const signInLabel = flags().emailSignIn ? "Sign in" : "Try CoNest";
  return (
    <div className="relative flex min-h-dvh flex-col">
      <SkipLink />
      <header className="absolute inset-x-0 top-0 z-20 text-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <Link href="/" aria-label="CoNest home" className="rounded-lg">
              <Logo tone="light" />
            </Link>
            <nav aria-label="Main" className="flex items-center gap-1 text-sm font-semibold">
              <a href="#how" className="hidden rounded-lg px-3 py-2 text-night-muted hover:text-white md:inline-block">
                How it works
              </a>
              <a href="#features" className="hidden rounded-lg px-3 py-2 text-night-muted hover:text-white md:inline-block">
                Features
              </a>
              <a href="#faq" className="hidden rounded-lg px-3 py-2 text-night-muted hover:text-white md:inline-block">
                FAQ
              </a>
              <Link href="/sign-in" className="ml-2 rounded-[var(--radius-control)] bg-white px-4 py-2 text-night hover:bg-night-muted">
                {signInLabel}
              </Link>
            </nav>
          </div>
      </header>
      <main id="main" tabIndex={-1} className="flex-1">
      <div className="relative overflow-hidden bg-night pt-16 text-white">
        <div className="bg-grid absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent)]" aria-hidden="true" />
        <div className="glow absolute inset-0" aria-hidden="true" />


        <div className="relative">
          <section className="mx-auto grid max-w-6xl items-center gap-14 px-4 pb-20 pt-10 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pb-28 lg:pt-16">
            <div className="flex flex-col gap-7">
              <p className="inline-flex items-center gap-2 self-start rounded-full border border-night-line bg-night-2 px-3 py-1 text-xs font-semibold text-night-muted">
                <span className="size-1.5 rounded-full bg-mint" aria-hidden="true" />
                Private test · Hyderabad
              </p>
              <h1 className="text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                Buy a home together, <span className="bg-gradient-to-r from-indigo-300 to-mint bg-clip-text text-transparent">with clarity.</span>
              </h1>
              <p className="max-w-xl text-lg leading-8 text-night-muted">
                CoNest is the shared workspace for families and friends buying a home together in India. Plan the numbers,
                settle the hard questions early, and keep a record everyone trusts.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link href="/sign-in" className={primaryCta}>
                  Start planning, free
                  <svg viewBox="0 0 20 20" className="size-4 fill-none stroke-current stroke-2" aria-hidden="true">
                    <path d="M4 10h12m-5-5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </Link>
                <a href="#how" className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] border border-night-line px-6 font-semibold text-white hover:bg-night-2">
                  See how it works
                </a>
              </div>
              <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-night-muted">
                {["Invite-only groups", "Private details encrypted", "Never touches your money"].map((t) => (
                  <li key={t} className="flex items-center gap-2">
                    <svg viewBox="0 0 16 16" className="size-4 fill-none stroke-mint stroke-[2.5]" aria-hidden="true">
                      <path d="m3.5 8.5 3 3 6-7" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
            <ProductPreview />
          </section>
        </div>
      </div>

      <div className="bg-paper">
        <section aria-labelledby="who" className="border-b border-line">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-4 px-4 py-10 text-center sm:px-6">
            <h2 id="who" className="text-sm font-semibold uppercase tracking-widest text-ink-muted">
              Made for the way India buys homes together
            </h2>
            <ul className="flex flex-wrap justify-center gap-3">
              {["Parents and children", "Siblings", "Couples before marriage", "Friends", "Partners"].map((t) => (
                <li key={t} className="rounded-full border border-line bg-canvas px-4 py-2 text-sm font-semibold text-ink">
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="how" aria-labelledby="how-title" className="scroll-mt-6">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <p className="text-sm font-bold uppercase tracking-widest text-brand">How it works</p>
            <h2 id="how-title" className="mt-2 max-w-2xl text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              From the first “should we?” to the registered deed.
            </h2>
            <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative flex flex-col gap-3 rounded-[var(--radius-card)] border border-line bg-canvas p-5">
                  <span className="tabular grid size-9 place-items-center rounded-xl bg-ink text-sm font-bold text-white" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="font-bold text-ink">{s.title}</h3>
                  <p className="text-sm leading-6 text-ink-muted">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </div>

      <section id="features" aria-labelledby="features-title" className="scroll-mt-6 bg-canvas">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-bold uppercase tracking-widest text-brand">Features</p>
            <h2 id="features-title" className="max-w-2xl text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Everything your group needs, in one place.
            </h2>
            <p className="max-w-2xl text-lg leading-8 text-ink-muted">
              No more scattered WhatsApp threads and spreadsheets that only one person understands.
            </p>
          </div>
          <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li
                key={f.title}
                className="group flex flex-col gap-4 rounded-[var(--radius-card)] border border-line bg-paper p-6 shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-lift)]"
              >
                <span className="grid size-11 place-items-center rounded-xl bg-brand-tint text-brand">
                  <Icon d={f.icon} />
                </span>
                <h3 className="text-lg font-bold text-ink">{f.title}</h3>
                <p className="text-[0.95rem] leading-7 text-ink-muted">{f.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section aria-labelledby="trust-title" className="relative overflow-hidden bg-night text-white">
        <div className="bg-grid absolute inset-0 [mask-image:radial-gradient(circle_at_70%_50%,black,transparent_70%)]" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-6xl gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
            <p className="text-sm font-bold uppercase tracking-widest text-mint">Trust, by design</p>
            <h2 id="trust-title" className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              A planning tool. Nothing more, nothing hidden.
            </h2>
            <p className="text-lg leading-8 text-night-muted">
              Money between family members is personal. CoNest keeps you organised and leaves the decisions to your group,
              your lender and your independent lawyer.
            </p>
          </div>
          <div className="rounded-[var(--radius-card)] border border-night-line bg-night-2 p-6 sm:p-8">
            <h3 className="font-bold">CoNest will never:</h3>
            <ul className="mt-4 flex flex-col gap-3">
              {NEVER.map((t) => (
                <li key={t} className="flex gap-3 text-night-muted">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-red-400/15 text-red-300" aria-hidden="true">
                    <svg viewBox="0 0 16 16" className="size-3 fill-none stroke-current stroke-[2.5]">
                      <path d="m4 4 8 8m0-8-8 8" strokeLinecap="round" />
                    </svg>
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-title" className="scroll-mt-6 bg-paper">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <p className="text-sm font-bold uppercase tracking-widest text-brand">FAQ</p>
            <h2 id="faq-title" className="mt-2 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Questions co-buyers ask us
            </h2>
          </div>
          <div className="divide-y divide-line rounded-[var(--radius-card)] border border-line">
            {FAQ.map((f) => (
              <details key={f.q} className="group px-5 py-4 open:bg-canvas">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  {f.q}
                  <svg viewBox="0 0 20 20" className="size-5 shrink-0 fill-none stroke-current stroke-2 text-ink-muted transition-transform group-open:rotate-45" aria-hidden="true">
                    <path d="M10 4v12M4 10h12" strokeLinecap="round" />
                  </svg>
                </summary>
                <p className="mt-3 leading-7 text-ink-muted">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="cta-title" className="bg-paper px-4 pb-20 sm:px-6">
        <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[1.75rem] bg-brand px-6 py-14 text-center text-white sm:px-12">
          <div className="bg-grid absolute inset-0" aria-hidden="true" />
          <div className="relative flex flex-col items-center gap-5">
            <h2 id="cta-title" className="max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">
              Get everyone on the same page before you sign anything.
            </h2>
            <p className="max-w-xl text-lg text-white/90">It takes two minutes to start a group. No card, no documents.</p>
            <Link href="/sign-in" className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-white px-6 font-semibold text-brand-ink hover:bg-brand-tint">
              Create your group
            </Link>
          </div>
        </div>
      </section>

      </main>
      <SiteFooter tone="dark" />
    </div>
  );
}
