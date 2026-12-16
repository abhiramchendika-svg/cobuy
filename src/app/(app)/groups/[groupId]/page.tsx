import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader, PlanningToolNote } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { listGroupActivity, listMembers } from "@/server/groups";
import { getChecklist } from "@/server/checklist";
import { getMyProfile } from "@/server/profiles";
import { formatDateTimeIST } from "@/lib/dates";

export const metadata: Metadata = { title: "Group" };

const ACTIVITY_LABELS: Record<string, string> = {
  "group.create": "created the group",
  "group.leave": "left the group",
  "invitation.create": "created an invitation",
  "invitation.revoke": "cancelled an invitation",
  "invitation.accept": "joined the group",
  "member.make_owner": "made someone an owner",
  "member.make_member": "changed an owner to member",
  "member.remove": "removed a member",
  "profile.update": "updated their goals",
  "checklist.update": "updated the checklist",
  "consent.grant": "accepted the group notice",
  "scenario.create": "created a scenario",
  "scenario.update": "updated a scenario",
  "scenario.archive": "archived a scenario",
  "lender_confirmation.add": "noted what a lender said",
  "lender_confirmation.withdraw": "withdrew a lender note",
  "coownership.update": "updated a co-ownership topic",
  "coownership.agree": "agreed to co-ownership wording",
  "coownership.withdraw": "withdrew agreement on a co-ownership topic",
  "ledger.record": "added to the ledger",
  "ledger.correct": "corrected a ledger entry",
  "ledger.cancel": "cancelled a ledger entry",
  "ledger.export": "downloaded the ledger",
  "deed.record": "recorded the deed shares",
  "deed.correct": "corrected the deed shares",
  "deed.confirm": "confirmed the deed shares",
  "deed.unconfirm": "withdrew their deed confirmation",
};

export default async function GroupPage({ params, searchParams }: PageProps<"/groups/[groupId]">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const [members, activity, checklist, myProfile] = await Promise.all([
    listMembers(user.id, group.id),
    listGroupActivity(user.id, group.id, 10),
    getChecklist(user.id, group.id),
    getMyProfile(user.id, group.id),
  ]);
  const active = (members ?? []).filter((m) => m.status === "active");
  const agreed = (checklist ?? []).filter((i) => i.status === "agreed" || i.status === "not_applicable").length;
  const total = checklist?.length ?? 0;
  const hasGoals = !!myProfile && Object.entries(myProfile).some(([k, v]) => k !== "sharedFields" && v !== null);

  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="" />
      <PageHeader title={group.name} lead={`${group.city}, ${group.stateName} · Private group · ${active.length} of 6 people`} />
      {sp.joined === "1" && (
        <Notice tone="ok" live>
          You’ve joined {group.name}. Your goals start private; you choose what to share.
        </Notice>
      )}

      <Card>
        <h2 className="mb-2 text-lg font-semibold text-ink">Next steps</h2>
        <ol className="flex list-decimal flex-col gap-3 pl-5 text-base leading-7 text-ink">
          <li>
            <Link href={`/groups/${group.id}/goals`} className="font-medium text-brand underline underline-offset-4">
              {hasGoals ? "Review your goals" : "Add your goals"}
            </Link>{" "}
            <span className="text-ink-muted">— private until you choose to share each item.</span>
          </li>
          {group.role === "owner" && (
            <li>
              <Link href={`/groups/${group.id}/invite`} className="font-medium text-brand underline underline-offset-4">
                Invite people
              </Link>{" "}
              <span className="text-ink-muted">— up to 6 people in a group.</span>
            </li>
          )}
          <li>
            <Link href={`/groups/${group.id}/checklist`} className="font-medium text-brand underline underline-offset-4">
              Work through the checklist
            </Link>{" "}
            <span className="text-ink-muted">
              — {agreed} of {total} settled.
            </span>
          </li>
        </ol>
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold text-ink">Recent activity</h2>
        {activity.length === 0 ? (
          <p className="text-base text-ink-muted">No activity yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {activity.map((a, i) => (
              <li key={i} className="text-base text-ink">
                {a.actorName ?? "Someone"} {ACTIVITY_LABELS[a.action] ?? "made a change"}{" "}
                <span className="text-sm text-ink-muted">· {formatDateTimeIST(a.at)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <PlanningToolNote />

      <div>
        <Link href={`/groups/${group.id}/leave`} className="text-base text-danger underline underline-offset-4">
          Leave this group
        </Link>
      </div>
    </div>
  );
}
