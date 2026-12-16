import Link from "next/link";

const TABS = [
  { href: "", label: "Overview" },
  { href: "/goals", label: "Your goals" },
  { href: "/shared", label: "Shared with group" },
  { href: "/plan", label: "Scenarios" },
  { href: "/lenders", label: "Lender rules" },
  { href: "/checklist", label: "Checklist" },
  { href: "/coownership", label: "Co-ownership" },
  { href: "/professionals", label: "Professionals" },
  { href: "/ledger", label: "Ledger" },
  { href: "/deed", label: "Deed shares" },
  { href: "/members", label: "Members" },
] as const;

export function GroupNav({ groupId, groupName, current }: { groupId: string; groupName: string; current: (typeof TABS)[number]["href"] }) {
  return (
    <div className="mb-6 flex flex-col gap-3">
      <p className="text-sm text-ink-muted">
        <Link href="/groups" className="underline underline-offset-4">
          Your groups
        </Link>{" "}
        / <span className="text-ink">{groupName}</span>
      </p>
      <nav aria-label="Group sections" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex min-w-max gap-1 border-b border-line">
          {TABS.map((t) => {
            const active = t.href === current;
            return (
              <li key={t.href}>
                <Link
                  href={`/groups/${groupId}${t.href}`}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center border-b-2 px-3 text-base ${
                    active ? "border-brand font-semibold text-brand" : "border-transparent text-ink-muted hover:text-ink"
                  }`}
                >
                  {t.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
