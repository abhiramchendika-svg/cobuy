import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHeader, PlanningToolNote } from "@/components/ui/Card";
import { requireUser } from "@/server/auth/session";
import { getGroup, listGroupActivity, listMembers } from "@/server/groups";
import { uuidSchema } from "@/lib/validation";
import { formatDateIST, formatDateTimeIST } from "@/lib/dates";

export const metadata: Metadata = { title: "Group" };

const ACTIVITY_LABELS: Record<string, string> = {
  "group.create": "created the group",
  "group.leave": "left the group",
};

export default async function GroupPage({ params }: PageProps<"/groups/[groupId]">) {
  const user = await requireUser();
  const { groupId } = await params;
  if (!uuidSchema.safeParse(groupId).success) notFound();
  const group = await getGroup(user.id, groupId);
  // Same response for "does not exist" and "not yours", so ids can’t be probed.
  if (!group) notFound();
  const [members, activity] = await Promise.all([listMembers(user.id, groupId), listGroupActivity(user.id, groupId)]);
  const active = (members ?? []).filter((m) => m.status === "active");

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title={group.name} lead={`${group.city}, ${group.stateName} · Private group`} />

      <Card>
        <h2 className="mb-3 text-lg font-semibold text-ink">Members</h2>
        <ul className="divide-y divide-line">
          {active.map((m) => (
            <li key={m.userId} className="flex flex-wrap items-baseline justify-between gap-2 py-3">
              <span className="text-base text-ink">
                {m.displayName ?? "Member"}
                {m.isYou && <span className="text-ink-muted"> (you)</span>}
              </span>
              <span className="text-sm text-ink-muted">
                {m.role === "owner" ? "Owner" : "Member"} · Joined {formatDateIST(m.joinedAt)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-ink-muted">Inviting members arrives in the next update.</p>
      </Card>

      <Card>
        <h2 className="mb-3 text-lg font-semibold text-ink">Recent activity</h2>
        {activity.length === 0 ? (
          <p className="text-base text-ink-muted">No activity yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {activity.map((a, i) => (
              <li key={i} className="text-base text-ink">
                {a.actorName ?? "Someone"} {ACTIVITY_LABELS[a.action] ?? a.action}{" "}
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
