import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { requireUser } from "@/server/auth/session";
import { listMyGroups } from "@/server/groups";
import { formatDateIST } from "@/lib/dates";
import { PendingInviteResume } from "@/components/PendingInviteResume";

export const metadata: Metadata = { title: "Your groups" };

export default async function GroupsPage({ searchParams }: PageProps<"/groups">) {
  const user = await requireUser();
  const groups = await listMyGroups(user.id);
  const params = await searchParams;
  const firstName = user.displayName?.trim().split(/\s+/)[0];
  return (
    <div className="flex flex-col gap-6">
      <PendingInviteResume />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageHeader
          title={firstName ? `Hi ${firstName}, your groups` : "Your groups"}
          lead="Each group is private to the people in it."
        />
        {groups.length > 0 && (
          <ButtonLink href="/groups/new" variant="secondary">
            Create another group
          </ButtonLink>
        )}
      </div>
      {params.left === "1" && <Notice tone="ok" live>You’ve left the group.</Notice>}
      {groups.length === 0 ? (
        <section className="relative overflow-hidden rounded-[var(--radius-card)] bg-night p-8 text-white sm:p-12">
          <div className="bg-grid absolute inset-0" aria-hidden="true" />
          <div className="glow absolute inset-0" aria-hidden="true" />
          <div className="relative flex max-w-xl flex-col gap-4">
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Start your first group</h2>
            <p className="text-base leading-7 text-night-muted">
              Create a group for the people you’re thinking of buying with, then invite them. If someone invited you, open the link they sent.
            </p>
            <ol className="flex flex-col gap-2 text-sm text-night-muted sm:flex-row sm:gap-6">
              {["Name your group", "Invite up to 5 people", "Plan together"].map((t, i) => (
                <li key={t} className="flex items-center gap-2">
                  <span className="tabular grid size-6 place-items-center rounded-full bg-mint/15 text-xs font-bold text-mint" aria-hidden="true">
                    {i + 1}
                  </span>
                  {t}
                </li>
              ))}
            </ol>
            <div className="pt-2">
              <Link
                href="/groups/new"
                className="inline-flex min-h-12 items-center rounded-[var(--radius-control)] bg-white px-6 font-semibold text-night hover:bg-brand-tint"
              >
                Create a group
              </Link>
            </div>
          </div>
        </section>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Your groups">
          {groups.map((g) => (
            <li key={g.id}>
              <Link
                href={`/groups/${g.id}`}
                className="group flex h-full flex-col gap-5 rounded-[var(--radius-card)] border border-line bg-paper p-6 shadow-[var(--shadow-card)] transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-[var(--shadow-lift)]"
              >
                <span className="flex items-start justify-between gap-3">
                  <span
                    className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand to-indigo-400 text-lg font-bold text-white"
                    aria-hidden="true"
                  >
                    {g.name.trim().charAt(0).toUpperCase() || "G"}
                  </span>
                  <span className="rounded-full bg-brand-tint px-2.5 py-1 text-xs font-semibold text-brand-ink">
                    {g.role === "owner" ? "Owner" : "Member"}
                  </span>
                </span>
                <span className="flex flex-col gap-1">
                  <span className="block text-lg font-bold text-ink group-hover:text-brand">{g.name}</span>
                  <span className="block text-sm text-ink-muted">
                    {g.city}, {g.stateName}
                  </span>
                </span>
                <span className="mt-auto flex items-center justify-between border-t border-line pt-4 text-sm text-ink-muted">
                  <span className="tabular font-semibold text-ink">
                    {g.memberCount} {g.memberCount === 1 ? "member" : "members"}
                  </span>
                  <span>Created {formatDateIST(g.createdAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
