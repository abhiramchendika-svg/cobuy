import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { randomBytes } from "node:crypto";
import { Card, PageHeader } from "@/components/ui/Card";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { getLedger } from "@/server/ledger";
import { uuidSchema } from "@/lib/validation";
import { formatPaiseForInput } from "@/lib/money";
import { todayIST } from "@/lib/dates";
import { ExpenseForm } from "../ExpenseForm";
import { RepaymentForm } from "../RepaymentForm";
import { CancelEntryForm } from "../CancelEntryForm";
import { entryTitle } from "../names";

export const metadata: Metadata = { title: "Correct an entry" };

const newKey = () => randomBytes(18).toString("base64url");

export default async function EntryPage({ params }: PageProps<"/groups/[groupId]/ledger/[entryId]">) {
  const { user, group } = await loadGroupPage(params);
  const { entryId } = await params;
  if (!uuidSchema.safeParse(entryId).success) notFound();
  const view = await getLedger(user.id, group.id);
  if (!view) notFound();
  // Only the version in force can be corrected or cancelled.
  const item = view.items.find((i) => i.current.id === entryId && !i.current.isVoid);
  if (!item) notFound();
  const v = item.current;
  // Everyone in the group now, plus anyone named on this entry who has since left.
  const ids = [...view.activeMembers.map((p) => p.userId)];
  for (const id of [v.paidBy, v.paidTo, ...v.splits.map((s) => s.userId)]) if (id && !ids.includes(id)) ids.push(id);
  const people = ids.map((id) => {
    const p = view.people.get(id);
    return { userId: id, name: p ? (p.active ? p.name : `${p.name} (left the group)`) : "A former member" };
  });
  const today = todayIST();
  const shared = v.splits.filter((s) => s.sharePaise > 0n);
  const equalShares = shared.length > 0 && shared.every((s) => s.sharePaise - shared[shared.length - 1].sharePaise <= 1n && s.sharePaise >= shared[shared.length - 1].sharePaise);

  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/ledger" />
      <p className="text-sm">
        <Link href={`/groups/${group.id}/ledger`} className="underline underline-offset-4">
          Back to the ledger
        </Link>
      </p>
      <PageHeader
        title={`Correct “${entryTitle(v, view.people)}”`}
        lead="Corrections never overwrite anything: the earlier version stays in the history with your reason."
      />
      <Card>
        <h2 className="mb-4 text-lg font-semibold text-ink">Correct it</h2>
        {v.kind === "expense" ? (
          <ExpenseForm
            groupId={group.id}
            idempotencyKey={newKey()}
            people={people}
            today={today}
            correctsEntryId={v.id}
            d={{
              occurredOn: v.occurredOn,
              description: v.description,
              category: v.category ?? "other",
              amount: formatPaiseForInput(v.amountPaise),
              paidBy: v.paidBy,
              method: equalShares ? "equal" : "exact",
              included: shared.map((s) => s.userId),
              exact: Object.fromEntries(shared.map((s) => [s.userId, formatPaiseForInput(s.sharePaise)])),
              note: v.note ?? "",
            }}
          />
        ) : (
          <RepaymentForm
            groupId={group.id}
            idempotencyKey={newKey()}
            people={people}
            today={today}
            correctsEntryId={v.id}
            d={{ occurredOn: v.occurredOn, amount: formatPaiseForInput(v.amountPaise), paidBy: v.paidBy, paidTo: v.paidTo ?? "", note: v.note ?? "" }}
          />
        )}
      </Card>
      <Card>
        <h2 className="mb-4 text-lg font-semibold text-ink">Cancel it</h2>
        <CancelEntryForm groupId={group.id} entryId={v.id} idempotencyKey={newKey()} />
      </Card>
    </div>
  );
}
