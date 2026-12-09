import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { getMyProfile } from "@/server/profiles";
import { formatPaiseForInput } from "@/lib/money";
import { GoalsForm } from "./GoalsForm";

export const metadata: Metadata = { title: "Your goals" };

export default async function GoalsPage({ params, searchParams }: PageProps<"/groups/[groupId]/goals">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const p = await getMyProfile(user.id, group.id);
  if (!p) notFound();
  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/goals" />
      <PageHeader
        title="Your goals"
        lead="Answer only what you’re comfortable with. Everything here is private to you unless you switch sharing on for that item."
      />
      {sp.saved === "1" && (
        <Notice tone="ok" live>
          Saved. {p.sharedFields.length === 0 ? "Nothing is shared with the group." : `${p.sharedFields.length} item(s) shared with the group.`}
        </Notice>
      )}
      <Notice tone="info">
        We never ask for your salary, bank balance, PAN, Aadhaar or credit score. Ranges are enough for planning.
      </Notice>
      <Card>
        <GoalsForm
          key={`${p.sharedFields.join()}|${p.contributionMinPaise}|${p.contributionMaxPaise}|${p.monthlyMinPaise}|${p.monthlyMaxPaise}|${p.targetLocality}|${p.timeline}|${p.intendedUse}|${p.occupancyPlan}|${p.constraintsNote}|${p.shareApproachNote}|${p.intendedUseNote}`}
          groupId={group.id}
          d={{
            intendedUse: p.intendedUse ?? "",
            intendedUseNote: p.intendedUseNote ?? "",
            targetLocality: p.targetLocality ?? "",
            timeline: p.timeline ?? "",
            contributionMin: formatPaiseForInput(p.contributionMinPaise),
            contributionMax: formatPaiseForInput(p.contributionMaxPaise),
            monthlyMin: formatPaiseForInput(p.monthlyMinPaise),
            monthlyMax: formatPaiseForInput(p.monthlyMaxPaise),
            occupancyPlan: p.occupancyPlan ?? "",
            constraintsNote: p.constraintsNote ?? "",
            shareApproachNote: p.shareApproachNote ?? "",
            shared: p.sharedFields,
          }}
        />
      </Card>
    </div>
  );
}
