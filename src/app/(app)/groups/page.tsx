import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/Button";
import { Card, PageHeader } from "@/components/ui/Card";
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
  return (
    <div className="flex flex-col gap-4">
      <PendingInviteResume />
      <PageHeader title="Your groups" lead="Each group is private to the people in it." />
      {params.left === "1" && <Notice tone="ok" live>You’ve left the group.</Notice>}
      {groups.length === 0 ? (
        <Card>
          <div className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold text-ink">Start your first group</h2>
            <p className="text-base leading-7 text-ink-muted">
              Create a group for the people you’re thinking of buying with, then invite them. If someone invited you, open the link they sent.
            </p>
            <div>
              <ButtonLink href="/groups/new">Create a group</ButtonLink>
            </div>
          </div>
        </Card>
      ) : (
        <>
          <ul className="flex flex-col gap-3" aria-label="Your groups">
            {groups.map((g) => (
              <li key={g.id}>
                <Link
                  href={`/groups/${g.id}`}
                  className="block rounded-[var(--radius-card)] border border-line bg-paper p-5 hover:border-brand"
                >
                  <span className="block text-lg font-semibold text-ink">{g.name}</span>
                  <span className="mt-1 block text-sm text-ink-muted">
                    {g.city}, {g.stateName} · {g.memberCount} {g.memberCount === 1 ? "member" : "members"} · You’re{" "}
                    {g.role === "owner" ? "an owner" : "a member"} · Created {formatDateIST(g.createdAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div>
            <ButtonLink href="/groups/new" variant="secondary">
              Create another group
            </ButtonLink>
          </div>
        </>
      )}
    </div>
  );
}
