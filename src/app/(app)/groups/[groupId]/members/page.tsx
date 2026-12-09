import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/Button";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { listMembers } from "@/server/groups";
import { listInvitations } from "@/server/invitations";
import { formatDateIST } from "@/lib/dates";
import { MemberActions } from "./MemberActions";

export const metadata: Metadata = { title: "Members" };

const STATUS = { active: "Active", left: "Left", removed: "Removed" } as const;

export default async function MembersPage({ params, searchParams }: PageProps<"/groups/[groupId]/members">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const [members, invitations] = await Promise.all([listMembers(user.id, group.id), listInvitations(user.id, group.id)]);
  const pending = invitations.filter((i) => i.status === "pending");
  const isOwner = group.role === "owner";
  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/members" />
      <PageHeader title="Members" lead="Owners can invite people, change roles and remove members. Every group keeps at least one owner." />
      {sp.updated === "1" && <Notice tone="ok" live>Membership updated.</Notice>}
      <Card>
        <ul className="divide-y divide-line">
          {(members ?? []).map((m) => {
            const name = m.displayName ?? "Member";
            return (
              <li key={m.userId} className="flex flex-col gap-3 py-4">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-base font-medium text-ink">
                    {name}
                    {m.isYou && <span className="font-normal text-ink-muted"> (you)</span>}
                  </span>
                  <span className="text-sm text-ink-muted">
                    {m.role === "owner" ? "Owner" : "Member"} · {STATUS[m.status]}
                    {m.status === "active" ? ` · joined ${formatDateIST(m.joinedAt)}` : ""}
                  </span>
                </div>
                {isOwner && m.status === "active" && (
                  <MemberActions groupId={group.id} memberId={m.userId} name={name} role={m.role} isYou={m.isYou} />
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-ink">Invitations</h2>
            <p className="text-sm text-ink-muted">
              {pending.length === 0 ? "No invitations waiting." : `${pending.length} waiting for a reply.`}
            </p>
          </div>
          <ButtonLink href={`/groups/${group.id}/invite`} variant={isOwner ? "primary" : "secondary"}>
            {isOwner ? "Invite people" : "View invitations"}
          </ButtonLink>
        </div>
      </Card>
    </div>
  );
}
