import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader, PlanningToolNote } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { listGroupActivity, listMembers } from "@/server/groups";
import { getChecklist } from "@/server/checklist";
import { getMyProfile } from "@/server/profiles";
import { listScenarios } from "@/server/scenarios";
import { DEMO_GROUP_NAME } from "@/server/guest";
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

/** Static class names so Tailwind generates every progress width. */
const WIDTHS = ["w-0", "w-[10%]", "w-[20%]", "w-[30%]", "w-[40%]", "w-[50%]", "w-[60%]", "w-[70%]", "w-[80%]", "w-[90%]", "w-full"];

export default async function GroupPage({ params, searchParams }: PageProps<"/groups/[groupId]">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const [members, activity, checklist, myProfile, scenarios] = await Promise.all([
    listMembers(user.id, group.id),
    listGroupActivity(user.id, group.id, 10),
    getChecklist(user.id, group.id),
    getMyProfile(user.id, group.id),
    listScenarios(user.id, group.id),
  ]);
  const active = (members ?? []).filter((m) => m.status === "active");
  const agreed = (checklist ?? []).filter((i) => i.status === "agreed" || i.status === "not_applicable").length;
  const total = checklist?.length ?? 0;
  const hasGoals = !!myProfile && Object.entries(myProfile).some(([k, v]) => k !== "sharedFields" && v !== null);

  const base = `/groups/${group.id}`;
  const pct = total ? Math.round((agreed / total) * 100) : 0;
  const steps = [
    {
      href: `${base}/goals`,
      title: hasGoals ? "Review your goals" : "Add your goals",
      body: "Private until you choose to share each item.",
      done: hasGoals,
    },
    ...(group.role === "owner"
      ? [{ href: `${base}/invite`, title: "Invite people", body: "Up to 6 people in a group.", done: active.length > 1 }]
      : []),
    { href: `${base}/plan`, title: scenarios?.length ? "Compare scenarios" : "Build a scenario", body: "Try a price, down payment and loan term together.", done: !!scenarios?.length },
    { href: `${base}/checklist`, title: "Work through the checklist", body: `${agreed} of ${total} settled.`, done: total > 0 && agreed === total },
  ];

  return (
    <div className="flex flex-col gap-6">
      <GroupNav groupId={group.id} groupName={group.name} current="" />
      <PageHeader title={group.name} lead={`${group.city}, ${group.stateName} · Private group · ${active.length} of 6 people`} />
      {group.name === DEMO_GROUP_NAME && (
        <Notice tone="info" title={sp.demo === "1" ? "Welcome! This is your demo group" : "This is a demo group"}>
          Ravi and Meera are made-up people, and every figure is an example. Click around: open a scenario, the
          checklist or the ledger, and change anything you like. When you’re ready, create a real group from{" "}
          <Link href="/groups" className="font-semibold underline underline-offset-4">
            Your groups
          </Link>
          .
        </Notice>
      )}
      {sp.joined === "1" && (
        <Notice tone="ok" live>
          You’ve joined {group.name}. Your goals start private; you choose what to share.
        </Notice>
      )}

      <section aria-label="At a glance" className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="rounded-[var(--radius-card)] bg-night p-5 text-white">
          <p className="text-sm font-medium text-night-muted">Members</p>
          <p className="tabular mt-1 text-3xl font-extrabold">
            {active.length}
            <span className="text-base font-semibold text-night-muted"> / 6</span>
          </p>
          <div className="mt-3 flex -space-x-2" aria-hidden="true">
            {active.slice(0, 6).map((m) => (
              <span
                key={m.userId}
                className="grid size-8 place-items-center rounded-full border-2 border-night bg-indigo-300 text-xs font-bold text-night"
              >
                {(m.displayName ?? "?").trim().charAt(0).toUpperCase()}
              </span>
            ))}
          </div>
        </div>
        <div className="rounded-[var(--radius-card)] border border-line bg-paper p-5 shadow-[var(--shadow-card)]">
          <p className="text-sm font-medium text-ink-muted">Checklist</p>
          <p className="tabular mt-1 text-3xl font-extrabold text-ink">
            {pct}
            <span className="text-base font-semibold text-ink-muted">%</span>
          </p>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-canvas" aria-hidden="true">
            <div className={`h-full rounded-full bg-brand ${WIDTHS[Math.round(pct / 10)]}`} />
          </div>
        </div>
        <div className="col-span-2 rounded-[var(--radius-card)] border border-line bg-paper p-5 shadow-[var(--shadow-card)] sm:col-span-1">
          <p className="text-sm font-medium text-ink-muted">Your goals</p>
          <p className="mt-1 text-xl font-extrabold text-ink">{hasGoals ? "Added" : "Not added yet"}</p>
          <p className="mt-2 text-sm text-ink-muted">Private unless you share them.</p>
        </div>
      </section>

      <Card>
        <h2 className="mb-4 text-lg font-bold text-ink">Next steps</h2>
        <ol className="flex flex-col gap-2">
          {steps.map((step, i) => (
            <li key={step.href}>
              <Link
                href={step.href}
                className="group flex items-center gap-4 rounded-xl border border-line p-4 transition-colors hover:border-brand/40 hover:bg-brand-tint/40"
              >
                <span
                  className={`tabular grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold ${
                    step.done ? "bg-ok-tint text-ok-ink" : "bg-brand-tint text-brand-ink"
                  }`}
                  aria-hidden="true"
                >
                  {step.done ? "✓" : i + 1}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold text-ink group-hover:text-brand">{step.title}</span>
                  <span className="text-sm text-ink-muted">{step.body}</span>
                </span>
                <svg viewBox="0 0 20 20" className="size-5 shrink-0 fill-none stroke-current stroke-2 text-ink-muted" aria-hidden="true">
                  <path d="m8 5 5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </li>
          ))}
        </ol>
      </Card>

      <Card>
        <h2 className="mb-4 text-lg font-bold text-ink">Recent activity</h2>
        {activity.length === 0 ? (
          <p className="text-base text-ink-muted">No activity yet.</p>
        ) : (
          <ul className="relative flex flex-col gap-4 before:absolute before:inset-y-1 before:left-[0.3125rem] before:w-px before:bg-line">
            {activity.map((a, i) => (
              <li key={i} className="relative flex gap-4 pl-0 text-base text-ink">
                <span className="relative mt-2 size-2.5 shrink-0 rounded-full border-2 border-paper bg-brand ring-1 ring-brand/30" aria-hidden="true" />
                <span>
                  <span className="font-semibold">{a.actorName ?? "Someone"}</span> {ACTIVITY_LABELS[a.action] ?? "made a change"}
                  <span className="block text-sm text-ink-muted">{formatDateTimeIST(a.at)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <PlanningToolNote />

      <div>
        <Link href={`${base}/leave`} className="text-sm font-semibold text-danger underline underline-offset-4">
          Leave this group
        </Link>
      </div>
    </div>
  );
}
