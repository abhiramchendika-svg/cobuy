import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { EstimateNote } from "@/components/EstimateNote";
import { loadGroupPage } from "@/server/group-page";
import { listScenarios } from "@/server/scenarios";
import { formatRupees } from "@/lib/money";
import { formatDateTimeIST } from "@/lib/dates";
import { NewScenarioForm } from "./NewScenarioForm";

export const metadata: Metadata = { title: "Scenarios" };

export default async function PlanPage({ params, searchParams }: PageProps<"/groups/[groupId]/plan">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const scenarios = await listScenarios(user.id, group.id);
  if (!scenarios) notFound();
  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/plan" />
      <PageHeader
        title="Scenarios"
        lead="Try out prices, down payments and loan terms together. Every member can see and edit these. Every figure is yours to enter: we don’t fill in prices or rates."
      />
      {sp.archived === "1" && (
        <Notice tone="ok" live>
          Scenario archived.
        </Notice>
      )}
      <EstimateNote />
      {scenarios.length === 0 ? (
        <Card>
          <h2 className="text-lg font-semibold text-ink">No scenarios yet</h2>
          <p className="mt-1 text-base text-ink-muted">Start with one you’re discussing now. You can add others to compare.</p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {scenarios.map((s) => (
            <li key={s.id}>
              <Card>
                <div className="flex flex-col gap-2">
                  <h2 className="text-lg font-semibold text-ink">
                    <Link href={`/groups/${group.id}/plan/${s.id}`} className="underline underline-offset-4">
                      {s.name}
                    </Link>
                  </h2>
                  {s.result.ok ? (
                    <dl className="grid gap-x-6 gap-y-1 text-base sm:grid-cols-2">
                      <div className="flex justify-between gap-3 sm:block">
                        <dt className="text-ink-muted">Loan amount</dt>
                        <dd className="font-semibold text-ink">{formatRupees(s.result.loanPaise)}</dd>
                      </div>
                      <div className="flex justify-between gap-3 sm:block">
                        <dt className="text-ink-muted">Illustrative EMI</dt>
                        <dd className="font-semibold text-ink">{formatRupees(s.result.emiPaise)} a month</dd>
                      </div>
                    </dl>
                  ) : (
                    <p className="text-sm text-ink-muted">Not finished: add the price, down payment, rate and tenure to see figures.</p>
                  )}
                  <p className="text-xs text-ink-muted">
                    Last changed by {s.updatedByName ?? "a member"} · {formatDateTimeIST(s.updatedAt)}
                  </p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Card>
        <h2 className="mb-3 text-lg font-semibold text-ink">New scenario</h2>
        <NewScenarioForm groupId={group.id} />
      </Card>
    </div>
  );
}
