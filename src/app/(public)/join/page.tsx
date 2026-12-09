import type { Metadata } from "next";
import { Card, PageHeader } from "@/components/ui/Card";
import { GROUP_NOTICE } from "@/server/consent";
import { JoinFlow } from "./JoinFlow";

export const metadata: Metadata = { title: "Invitation", referrer: "no-referrer" };

export default function JoinPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="You’re invited" />
      <Card>
        <JoinFlow notice={GROUP_NOTICE.points} />
      </Card>
    </div>
  );
}
