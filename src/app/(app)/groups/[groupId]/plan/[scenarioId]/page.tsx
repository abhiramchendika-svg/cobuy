import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { EstimateNote } from "@/components/EstimateNote";
import { loadGroupPage } from "@/server/group-page";
import { getScenario } from "@/server/scenarios";
import { listGroupProfiles } from "@/server/profiles";
import { uuidSchema } from "@/lib/validation";
import { formatPaiseForInput, formatRupees } from "@/lib/money";
import { formatDateTimeIST } from "@/lib/dates";
import { INPUT_LABEL, PROVENANCE, SCENARIO_INPUTS, sumRanges } from "@/lib/scenario";
import type { ScenarioDetail } from "@/server/scenarios";
import { ScenarioForm, type ScenarioDefaults } from "./ScenarioForm";
import { ArchiveScenarioForm } from "./ArchiveScenarioForm";

export const metadata: Metadata = { title: "Scenario" };

function defaultsFor(s: ScenarioDetail): ScenarioDefaults {
  const inputs = {} as ScenarioDefaults["inputs"];
  for (const def of SCENARIO_INPUTS) {
    const v = s.values[def.key];
    const value =
      v === null ? "" : def.unit === "rupees" ? formatPaiseForInput(v as bigint) : def.unit === "years" ? String((v as number) / 12) : String(v);
    const m = s.meta[def.key];
    inputs[def.key] = { value, provenance: m?.provenance ?? "estimate", note: m?.sourceNote ?? "" };
  }
  return { name: s.name, inputs };
}

export default async function ScenarioPage({ params, searchParams }: PageProps<"/groups/[groupId]/plan/[scenarioId]">) {
  const { user, group } = await loadGroupPage(params);
  const { scenarioId } = await params;
  if (!uuidSchema.safeParse(scenarioId).success) notFound();
  const sp = await searchParams;
  const [s, profiles] = await Promise.all([getScenario(user.id, group.id, scenarioId), listGroupProfiles(user.id, group.id)]);
  if (!s) notFound();
  const r = s.result;

  // Compare only what members chose to share, so everyone sees the same totals.
  const upfrontShared = sumRanges(
    profiles.filter((p) => p.sharedFields.includes("contribution_range")).map((p) => ({ min: p.contributionMinPaise, max: p.contributionMaxPaise })),
  );
  const monthlyShared = sumRanges(
    profiles.filter((p) => p.sharedFields.includes("monthly_range")).map((p) => ({ min: p.monthlyMinPaise, max: p.monthlyMaxPaise })),
  );
  const d = defaultsFor(s);
  const formKey = JSON.stringify(d);

  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/plan" />
      <p className="text-sm">
        <Link href={`/groups/${group.id}/plan`} className="underline underline-offset-4">
          All scenarios
        </Link>
      </p>
      <PageHeader title={s.name} lead={`Last changed by ${s.updatedByName ?? "a member"} · ${formatDateTimeIST(s.updatedAt)}`} />
      {sp.saved === "1" && (
        <Notice tone="ok" live>
          Saved and recalculated.
        </Notice>
      )}
      <EstimateNote />

      <Card>
        <h2 className="mb-3 text-lg font-semibold text-ink" id="results">
          Results
        </h2>
        {r.ok ? (
          <div className="flex flex-col gap-4">
            <dl className="flex flex-col divide-y divide-line text-base">
              <Row label="Loan amount" value={formatRupees(r.loanPaise)} note="Price minus down payment" />
              <Row label="Illustrative EMI" value={`${formatRupees(r.emiPaise)} a month`} strong />
              <Row
                label="Regular costs"
                value={r.monthlyEntered ? `${formatRupees(r.monthlyCostsPaise)} a month` : "Not entered"}
                note="Maintenance, plus tax and insurance divided by 12, plus other regular costs"
              />
              <Row label="Monthly total" value={`${formatRupees(r.monthlyTotalPaise)} a month`} strong />
              <Row
                label="Upfront total"
                value={formatRupees(r.upfrontTotalPaise)}
                note={r.upfrontCostsEntered ? "Down payment plus other upfront costs" : "Down payment only: other upfront costs not entered"}
              />
              <Row
                label="Interest over the full tenure"
                value={formatRupees(r.totalInterestPaise)}
                note="Only if the rate never changed and the loan ran its full term"
              />
            </dl>

            <details className="rounded-[var(--radius-control)] border border-line p-3">
              <summary className="cursor-pointer text-base font-semibold text-brand">How these are worked out</summary>
              <div className="mt-3 flex flex-col gap-2 text-sm leading-6 text-ink">
                <p>
                  EMI = P × r × (1 + r)<sup>n</sup> ÷ ((1 + r)<sup>n</sup> − 1), the standard reducing-balance formula.
                </p>
                <ul className="list-disc pl-5">
                  <li>P, the loan: {formatRupees(r.loanPaise)}</li>
                  <li>r, the monthly rate: {s.values.interest_rate}% a year ÷ 12 ÷ 100</li>
                  <li>n, the number of months: {s.values.tenure_months}</li>
                </ul>
                <p>At a 0% rate the EMI is simply P ÷ n.</p>
                <p>
                  Sums are worked out to the paisa with decimal arithmetic, then shown rounded to the nearest rupee (half a
                  rupee rounds up). A lender’s figure can differ because of fees, the date the loan starts, rate resets,
                  or rounding rules of its own.
                </p>
                <p>Interest over the tenure = EMI × n − P.</p>
              </div>
            </details>
          </div>
        ) : r.problem ? (
          <Notice tone="warn">{r.problem}</Notice>
        ) : (
          <p className="text-base text-ink-muted">
            To see figures, add: {r.missing.map((k) => INPUT_LABEL[k].replace(/ \(.*\)$/, "").toLowerCase()).join(", ")}.
          </p>
        )}
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-semibold text-ink">Against what members have shared</h2>
        <p className="mb-3 text-sm text-ink-muted">
          Uses only ranges members chose to share with the group. A rough guide for discussion, not a plan anyone has agreed to.
        </p>
        <dl className="flex flex-col divide-y divide-line text-base">
          <Row
            label="Upfront ranges shared"
            value={upfrontShared.count ? `${formatRupees(upfrontShared.min)} to ${formatRupees(upfrontShared.max)}` : "None shared yet"}
            note={
              upfrontShared.count
                ? `From ${upfrontShared.count} of ${profiles.length} members${r.ok ? `, against ${formatRupees(r.upfrontTotalPaise)} needed upfront` : ""}`
                : undefined
            }
          />
          <Row
            label="Monthly ranges shared"
            value={monthlyShared.count ? `${formatRupees(monthlyShared.min)} to ${formatRupees(monthlyShared.max)}` : "None shared yet"}
            note={
              monthlyShared.count
                ? `From ${monthlyShared.count} of ${profiles.length} members${r.ok ? `, against ${formatRupees(r.monthlyTotalPaise)} a month` : ""}`
                : undefined
            }
          />
        </dl>
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-semibold text-ink">Before you rely on these figures</h2>
        <ol className="list-decimal pl-5 text-base leading-7 text-ink">
          <li>Ask a lender for the rate, tenure and loan amount they would offer your group, in writing if possible.</li>
          <li>Ask who can apply together and whether every co-owner must be a co-applicant. Lenders’ rules differ.</li>
          <li>
            Note what they told you on{" "}
            <Link href={`/groups/${group.id}/lenders#confirmations`} className="text-brand underline underline-offset-4">
              Lender rules
            </Link>
            , and mark the figures here as “Confirmed by a lender”.
          </li>
        </ol>
        <h3 className="mb-1 mt-4 text-base font-semibold text-ink">Where each figure comes from now</h3>
        <ul className="flex flex-col gap-1 text-sm">
          {SCENARIO_INPUTS.filter((def) => s.values[def.key] !== null).map((def) => {
            const m = s.meta[def.key]!;
            return (
              <li key={def.key} className="flex flex-wrap gap-x-2">
                <span className="text-ink">{def.label.replace(/ \(.*\)$/, "")}:</span>
                <span className="font-semibold text-ink">{PROVENANCE[m.provenance].label}</span>
                {m.sourceNote && <span className="text-ink-muted">({m.sourceNote})</span>}
              </li>
            );
          })}
        </ul>
      </Card>

      <Card>
        <h2 className="mb-1 text-lg font-semibold text-ink">Edit figures</h2>
        <p className="mb-4 text-sm text-ink-muted">Changes are seen by everyone in the group.</p>
        <ScenarioForm key={formKey} groupId={group.id} scenarioId={s.id} d={d} />
      </Card>

      <ArchiveScenarioForm groupId={group.id} scenarioId={s.id} name={s.name} />
    </div>
  );
}

function Row({ label, value, note, strong }: { label: string; value: string; note?: string; strong?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <dt className="text-ink-muted">
        {label}
        {note && <span className="block text-xs">{note}</span>}
      </dt>
      <dd className={`text-ink ${strong ? "text-lg font-bold" : "font-semibold"}`}>{value}</dd>
    </div>
  );
}
