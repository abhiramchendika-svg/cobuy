import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { GroupNav } from "@/components/GroupNav";
import { PartnerDetails } from "@/components/PartnerDetails";
import { loadGroupPage } from "@/server/group-page";
import { getListedPartner, summaryAllowedFor } from "@/server/partners";
import { getMyProfile } from "@/server/profiles";
import { listScenarios } from "@/server/scenarios";
import { HANDOFF_NOTICE } from "@/server/consent";
import { profileLines } from "@/lib/handoff";
import { SHAREABLE_FIELDS, SHAREABLE_FIELD_KEYS } from "@/lib/profile";
import { uuidSchema } from "@/lib/validation";
import { HandoffForm } from "./HandoffForm";

export const metadata: Metadata = { title: "Get in touch" };

export default async function PartnerPage({ params }: PageProps<"/groups/[groupId]/professionals/[partnerId]">) {
  const { user, group } = await loadGroupPage(params);
  const { partnerId } = await params;
  if (!uuidSchema.safeParse(partnerId).success) notFound();
  const partner = await getListedPartner(user.id, partnerId);
  if (!partner || partner.stateCode !== group.stateCode) notFound();
  const [profile, scenarios] = await Promise.all([getMyProfile(user.id, group.id), listScenarios(user.id, group.id)]);
  if (!profile || !scenarios) notFound();
  const items = SHAREABLE_FIELD_KEYS.map((k) => {
    const line = profileLines(profile, [k])[0];
    return { key: k, label: SHAREABLE_FIELDS[k], preview: line ? line.slice(line.indexOf(": ") + 2) : null };
  });
  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/professionals" />
      <p className="text-sm">
        <Link href={`/groups/${group.id}/professionals`} className="underline underline-offset-4">
          All professionals
        </Link>
      </p>
      <PageHeader
        title={`Get in touch with ${partner.name}`}
        lead="Choose what goes into a summary you can send them yourself. Nothing is sent by us, and your group can’t see what you choose."
      />
      <Card>
        <PartnerDetails p={partner} />
      </Card>
      <Card>
        <HandoffForm
          groupId={group.id}
          partnerId={partner.id}
          partnerName={partner.name}
          summaryAllowed={summaryAllowedFor(partner.category)}
          items={items}
          scenarios={scenarios.map((s) => ({ id: s.id, name: s.name }))}
          notice={HANDOFF_NOTICE.points}
        />
      </Card>
    </div>
  );
}
