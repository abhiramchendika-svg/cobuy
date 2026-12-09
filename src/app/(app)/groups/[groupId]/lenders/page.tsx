import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { listConfirmations, listLenderPolicies, type LenderPolicy } from "@/server/lenders";
import { withdrawConfirmationAction } from "@/app/actions/planning";
import { CONFIRMATION_HOW, POLICY_SCOPE, POLICY_TOPICS } from "@/lib/lenders";
import { formatCalendarDate, todayIST } from "@/lib/dates";
import { ConfirmationForm } from "./ConfirmationForm";

export const metadata: Metadata = { title: "Lender rules" };

export default async function LendersPage({ params, searchParams }: PageProps<"/groups/[groupId]/lenders">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const [policies, confirmations] = await Promise.all([listLenderPolicies(user.id, group.marketId), listConfirmations(user.id, group.id)]);
  if (!confirmations) notFound();
  const byLender = new Map<string, LenderPolicy[]>();
  for (const p of policies) byLender.set(p.lenderName, [...(byLender.get(p.lenderName) ?? []), p]);

  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/lenders" />
      <PageHeader
        title="Lender rules"
        lead="Who can borrow together depends on the lender and the product. Nothing here is a rule for every lender in India, and none of it is a decision about your group."
      />
      {sp.added === "1" && (
        <Notice tone="ok" live>
          Added to the group’s record.
        </Notice>
      )}
      {sp.withdrawn === "1" && (
        <Notice tone="ok" live>
          Note withdrawn.
        </Notice>
      )}

      <section className="flex flex-col gap-3" aria-labelledby="published-heading">
        <h2 id="published-heading" className="text-xl font-semibold text-ink">
          What some lenders publish
        </h2>
        <p className="text-base text-ink-muted">
          Quoted from each lender’s own website on the date shown. Lenders change their rules; check the source and ask
          the lender about your case. We don’t rank or recommend lenders.
        </p>
        {byLender.size === 0 && <p className="text-base text-ink-muted">No lender records yet.</p>}
        {[...byLender.entries()].map(([lender, list]) => (
          <Card key={lender}>
            <h3 className="text-lg font-semibold text-ink">{lender}</h3>
            <ul className="mt-2 flex flex-col divide-y divide-line">
              {list.map((p) => (
                <li key={p.id} className="flex flex-col gap-1 py-3">
                  <p className="text-sm font-semibold text-ink">{POLICY_TOPICS[p.topic]}</p>
                  <blockquote className="border-l-4 border-line-strong pl-3 text-base leading-7 text-ink">“{p.ruleText}”</blockquote>
                  <dl className="grid gap-x-4 text-sm text-ink-muted sm:grid-cols-[auto_1fr]">
                    <dt className="font-medium">Product</dt>
                    <dd>{p.product}</dd>
                    <dt className="font-medium">Applies to</dt>
                    <dd>{p.marketLabel ?? "Not limited to one city by the lender"}</dd>
                    <dt className="font-medium">Type</dt>
                    <dd>{POLICY_SCOPE[p.scope]}</dd>
                    <dt className="font-medium">Last checked</dt>
                    <dd>{formatCalendarDate(p.verifiedOn)}</dd>
                    <dt className="font-medium">Source</dt>
                    <dd>
                      <a href={p.sourceUrl} rel="noopener noreferrer" target="_blank" className="break-words text-brand underline underline-offset-4">
                        {p.sourceTitle}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    </dd>
                  </dl>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </section>

      <section className="flex flex-col gap-3" aria-labelledby="confirmations">
        <h2 id="confirmations" className="scroll-mt-6 text-xl font-semibold text-ink">
          What lenders have told your group
        </h2>
        <p className="text-base text-ink-muted">
          Your group’s own notes, so everyone knows who confirmed what and when. They are a record of a conversation, not
          a loan approval.
        </p>
        {confirmations.length === 0 ? (
          <Card>
            <p className="text-base text-ink-muted">Nothing recorded yet.</p>
          </Card>
        ) : (
          <ul className="flex flex-col gap-3">
            {confirmations.map((c) => (
              <li key={c.id}>
                <Card>
                  <div className="flex flex-col gap-2">
                    <h3 className="text-base font-semibold text-ink">
                      {c.lenderName}
                      {c.product ? ` · ${c.product}` : ""}
                    </h3>
                    <p className="text-base leading-7 text-ink">{c.whatConfirmed}</p>
                    <p className="text-sm text-ink-muted">
                      {CONFIRMATION_HOW[c.how]} on {formatCalendarDate(c.confirmedOn)} · noted by {c.recordedByYou ? "you" : (c.recordedByName ?? "a member")}
                    </p>
                    {c.recordedByYou && (
                      <form action={withdrawConfirmationAction}>
                        <input type="hidden" name="groupId" value={group.id} />
                        <input type="hidden" name="confirmationId" value={c.id} />
                        <button type="submit" className="min-h-11 text-sm font-semibold text-brand underline underline-offset-4">
                          Withdraw this note<span className="sr-only"> about {c.lenderName}</span>
                        </button>
                      </form>
                    )}
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
        <Card>
          <h3 className="mb-3 text-lg font-semibold text-ink">Add what a lender told you</h3>
          <ConfirmationForm groupId={group.id} today={todayIST()} />
        </Card>
      </section>
    </div>
  );
}
