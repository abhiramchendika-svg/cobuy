import type { Metadata } from "next";
import Link from "next/link";
import { Card, PageHeader } from "@/components/ui/Card";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { listGroupProfiles, type GroupProfileView } from "@/server/profiles";
import { formatRupees } from "@/lib/money";
import { INTENDED_USE, OCCUPANCY, SHAREABLE_FIELD_KEYS, SHAREABLE_FIELDS, TIMELINE, type ShareableField } from "@/lib/profile";

export const metadata: Metadata = { title: "Shared with group" };

function range(min: bigint | null, max: bigint | null, suffix = "") {
  if (min === null && max === null) return null;
  if (min !== null && max !== null) return `${formatRupees(min)} to ${formatRupees(max)}${suffix}`;
  return min !== null ? `From ${formatRupees(min)}${suffix}` : `Up to ${formatRupees(max!)}${suffix}`;
}

function valueOf(p: GroupProfileView, f: ShareableField): string | null {
  switch (f) {
    case "intended_use":
      return p.intendedUse ? `${INTENDED_USE[p.intendedUse]}${p.intendedUseNote ? `. ${p.intendedUseNote}` : ""}` : null;
    case "target_locality":
      return p.targetLocality;
    case "timeline":
      return p.timeline ? TIMELINE[p.timeline] : null;
    case "contribution_range":
      return range(p.contributionMinPaise, p.contributionMaxPaise);
    case "monthly_range":
      return range(p.monthlyMinPaise, p.monthlyMaxPaise, " a month");
    case "occupancy_plan":
      return p.occupancyPlan ? OCCUPANCY[p.occupancyPlan] : null;
    case "constraints_note":
      return p.constraintsNote;
    case "share_approach_note":
      return p.shareApproachNote;
  }
}

export default async function SharedPage({ params }: PageProps<"/groups/[groupId]/shared">) {
  const { user, group } = await loadGroupPage(params);
  const profiles = await listGroupProfiles(user.id, group.id);
  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/shared" />
      <PageHeader
        title="Shared with group"
        lead="What each person has chosen to share. Amounts are each member’s own rough ranges, not verified figures and not a lender’s view."
      />
      {profiles.map((p) => {
        const name = p.displayName ?? "Member";
        return (
          <Card key={p.userId}>
            <h2 className="mb-3 text-lg font-semibold text-ink">
              {name}
              {p.isYou && <span className="font-normal text-ink-muted"> (you)</span>}
            </h2>
            {!p.hasProfile ? (
              <p className="text-base text-ink-muted">
                {p.isYou ? (
                  <>
                    You haven’t added your goals yet.{" "}
                    <Link href={`/groups/${group.id}/goals`} className="text-brand underline underline-offset-4">
                      Add them
                    </Link>
                  </>
                ) : (
                  "Hasn’t added goals yet."
                )}
              </p>
            ) : (
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-[14rem_1fr]">
                {SHAREABLE_FIELD_KEYS.map((f) => {
                  const isShared = p.sharedFields.includes(f);
                  const v = valueOf(p, f);
                  if (!p.isYou && !isShared) {
                    return (
                      <div key={f} className="contents">
                        <dt className="text-sm text-ink-muted">{SHAREABLE_FIELDS[f]}</dt>
                        <dd className="text-sm italic text-ink-muted">Not shared</dd>
                      </div>
                    );
                  }
                  return (
                    <div key={f} className="contents">
                      <dt className="text-sm text-ink-muted">{SHAREABLE_FIELDS[f]}</dt>
                      <dd className="text-base text-ink">
                        {v ?? <span className="text-ink-muted">Not answered</span>}
                        {p.isYou && (
                          <span className="ml-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                            {isShared ? "Shared" : "Only you"}
                          </span>
                        )}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            )}
          </Card>
        );
      })}
      <p className="text-sm leading-6 text-ink-muted">
        Combined amounts are not shown on purpose: what a lender will lend depends on its own rules for co-applicants, which you
        should confirm directly with each lender.
      </p>
    </div>
  );
}
