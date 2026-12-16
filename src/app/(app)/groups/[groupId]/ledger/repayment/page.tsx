import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { randomBytes } from "node:crypto";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { getLedger } from "@/server/ledger";
import { todayIST } from "@/lib/dates";
import { RepaymentForm } from "../RepaymentForm";

export const metadata: Metadata = { title: "Record a repayment" };

export default async function RepaymentPage({ params }: PageProps<"/groups/[groupId]/ledger/repayment">) {
  const { user, group } = await loadGroupPage(params);
  const view = await getLedger(user.id, group.id);
  if (!view) notFound();
  const people = view.activeMembers.map((p) => ({ userId: p.userId, name: p.name }));
  const other = people.find((p) => p.userId !== user.id);
  const today = todayIST();
  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/ledger" />
      <p className="text-sm">
        <Link href={`/groups/${group.id}/ledger`} className="underline underline-offset-4">
          Back to the ledger
        </Link>
      </p>
      <PageHeader title="Record a repayment" lead="When one of you pays another back, record it here so the balances stay right." />
      {people.length < 2 ? (
        <Notice tone="info">You need at least two people in the group to record a repayment.</Notice>
      ) : (
        <Card>
          <RepaymentForm
            groupId={group.id}
            idempotencyKey={randomBytes(18).toString("base64url")}
            people={people}
            today={today}
            d={{ occurredOn: today, amount: "", paidBy: user.id, paidTo: other!.userId, note: "" }}
          />
        </Card>
      )}
    </div>
  );
}
