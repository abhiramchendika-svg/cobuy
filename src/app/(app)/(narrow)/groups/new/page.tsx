import type { Metadata } from "next";
import { randomBytes } from "node:crypto";
import { Card, PageHeader } from "@/components/ui/Card";
import { requireUser } from "@/server/auth/session";
import { listActiveMarkets } from "@/server/groups";
import { NewGroupForm } from "./NewGroupForm";

export const metadata: Metadata = { title: "Create a group" };

export default async function NewGroupPage() {
  const user = await requireUser();
  const markets = await listActiveMarkets(user.id);
  // A fresh key per form render: resubmitting the same form returns the same group.
  const idempotencyKey = randomBytes(18).toString("base64url");
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Create a group" lead="You’ll be the group’s owner. Only people you invite can see it." />
      <Card>
        <NewGroupForm markets={markets} idempotencyKey={idempotencyKey} />
      </Card>
    </div>
  );
}
