import Link from "next/link";

const SECTIONS = [
  {
    heading: "Plan",
    tabs: [
      { href: "", label: "Overview", icon: "M3 11 12 4l9 7v9H3z" },
      { href: "/goals", label: "Your goals", icon: "M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4m-4 0 8-8" },
      { href: "/shared", label: "Shared with group", icon: "M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm8 2a3 3 0 1 0 0-6M2 21a6 6 0 0 1 12 0m2 0h6a5 5 0 0 0-6-5" },
      { href: "/plan", label: "Scenarios", icon: "M4 20V10m6 10V4m6 16v-7m4 7H2" },
      { href: "/lenders", label: "Lender rules", icon: "M3 10 12 4l9 6M5 10v9m14-9v9M9 10v9m6-9v9M3 21h18" },
    ],
  },
  {
    heading: "Agree",
    tabs: [
      { href: "/checklist", label: "Checklist", icon: "m5 12 4 4 10-10M5 20h14" },
      { href: "/coownership", label: "Co-ownership", icon: "M7 3h7l5 5v13H7zM14 3v5h5M10 14l2 2 4-4" },
      { href: "/professionals", label: "Professionals", icon: "M4 8h16v12H4zM9 8V5h6v3M4 13h16" },
    ],
  },
  {
    heading: "Own",
    tabs: [
      { href: "/ledger", label: "Ledger", icon: "M4 5h16M4 12h16M4 19h10" },
      { href: "/deed", label: "Deed shares", icon: "M12 3a9 9 0 1 0 9 9h-9z M15 3.5A9 9 0 0 1 20.5 9H15z" },
      { href: "/members", label: "Members", icon: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM3 21a6 6 0 0 1 12 0m3-10v6m3-3h-6" },
    ],
  },
] as const;

type Current = (typeof SECTIONS)[number]["tabs"][number]["href"];

/**
 * Group navigation. On large screens it sits in the left column that the group layout reserves
 * (absolutely positioned, so pages keep a single flow); on small screens it is a scrolling row of pills.
 */
export function GroupNav({ groupId, groupName, current }: { groupId: string; groupName: string; current: Current }) {
  return (
    <div className="flex min-w-0 flex-col gap-4 print:hidden lg:absolute lg:inset-y-0 lg:left-0 lg:w-56">
      <div className="flex flex-col gap-4 lg:sticky lg:top-24">
        <div className="flex flex-col gap-3">
          <Link href="/groups" className="inline-flex items-center gap-1 self-start text-sm font-semibold text-ink-muted hover:text-ink">
            <svg viewBox="0 0 20 20" className="size-4 fill-none stroke-current stroke-2" aria-hidden="true">
              <path d="M12 5 7 10l5 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Your groups
          </Link>
          <div className="flex items-center gap-3">
            <span
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand to-indigo-400 text-base font-bold text-white"
              aria-hidden="true"
            >
              {groupName.trim().charAt(0).toUpperCase() || "G"}
            </span>
            <p className="min-w-0 truncate font-bold text-ink">{groupName}</p>
          </div>
        </div>
        <nav aria-label="Group sections" className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:overflow-visible lg:px-0">
          <ul className="flex min-w-max gap-2 lg:min-w-0 lg:flex-col lg:gap-5">
            {SECTIONS.map((section) => (
              <li key={section.heading} className="contents lg:block">
                <p className="mb-1.5 hidden px-3 text-xs font-bold uppercase tracking-widest text-ink-muted lg:block" aria-hidden="true">
                  {section.heading}
                </p>
                <ul className="contents lg:flex lg:flex-col lg:gap-0.5">
                  {section.tabs.map((t) => {
                    const active = t.href === current;
                    return (
                      <li key={t.href}>
                        <Link
                          href={`/groups/${groupId}${t.href}`}
                          aria-current={active ? "page" : undefined}
                          className={`flex min-h-10 items-center gap-2.5 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition-colors lg:rounded-xl lg:border-0 ${
                            active
                              ? "border-brand bg-brand text-white lg:bg-brand-tint lg:text-brand-ink"
                              : "border-line bg-paper text-ink-muted hover:text-ink lg:bg-transparent lg:hover:bg-paper"
                          }`}
                        >
                          <svg viewBox="0 0 24 24" className="hidden size-[1.125rem] shrink-0 fill-none stroke-current stroke-2 lg:block" aria-hidden="true">
                            <path d={t.icon} strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                          {t.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
