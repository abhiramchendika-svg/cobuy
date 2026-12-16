import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { randomBytes } from "node:crypto";
import { Card, PageHeader } from "@/components/ui/Card";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { getLedger } from "@/server/ledger";
import { todayIST } from "@/lib/dates";
import { ExpenseForm } from "../ExpenseForm";

export const metadata: Metadata = { title: "Add an expense" };

export default async function NewExpensePage({ params }: PageProps<"/groups/[groupId]/ledger/new">) {
  const { user, group } = await loadGroupPage(params);
  const view = await getLedger(user.id, group.id);
  if (!view) notFound();
  const people = view.activeMembers.map((p) => ({ userId: p.userId, name: p.name }));
  const today = todayIST();
  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/ledger" />
      <p className="text-sm">
        <Link href={`/groups/${group.id}/ledger`} className="underline underline-offset-4">
          Back to the ledger
        </Link>
      </p>
      <PageHeader title="Add an expense" lead="Record a shared cost someone has already paid, such as maintenance, property tax or a repair." />
      <Card>
        <ExpenseForm
          groupId={group.id}
          idempotencyKey={randomBytes(18).toString("base64url")}
          people={people}
          today={today}
          d={{
            occurredOn: today,
            description: "",
            category: "maintenance",
            amount: "",
            paidBy: user.id,
            method: "equal",
            included: people.map((p) => p.userId),
            exact: {},
            note: "",
          }}
        />
      </Card>
    </div>
  );
}
