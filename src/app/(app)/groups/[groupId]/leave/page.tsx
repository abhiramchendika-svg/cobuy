import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { requireUser } from "@/server/auth/session";
import { getGroup } from "@/server/groups";
import { uuidSchema } from "@/lib/validation";
import { LeaveForm } from "./LeaveForm";

export const metadata: Metadata = { title: "Leave group" };

export default async function LeaveGroupPage({ params }: PageProps<"/groups/[groupId]/leave">) {
  const user = await requireUser();
  const { groupId } = await params;
  if (!uuidSchema.safeParse(groupId).success) notFound();
  const group = await getGroup(user.id, groupId);
  if (!group) notFound();
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Leave this group?" />
      <Card>
        <LeaveForm groupId={group.id} groupName={group.name} />
      </Card>
    </div>
  );
}
