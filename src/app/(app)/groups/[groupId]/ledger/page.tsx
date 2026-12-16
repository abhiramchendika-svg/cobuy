import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHeader, PlanningToolNote } from "@/components/ui/Card";
import { ButtonLink } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { getLedger } from "@/server/ledger";
import { entryTitle, personName } from "./names";
import { LEDGER_CATEGORIES } from "@/lib/ledger";
import { formatPaise } from "@/lib/money";
import { formatCalendarDate, formatDateTimeIST } from "@/lib/dates";

export const metadata: Metadata = { title: "Ledger" };

const PAGE = 50;

const SAVED: Record<string, string> = {
  expense: "Expense added.",
  repayment: "Repayment recorded.",
  corrected: "Correction saved. The earlier version is kept in the history.",
  cancelled: "Entry cancelled. It stays in the history.",
};

export default async function LedgerPage({ params, searchParams }: PageProps<"/groups/[groupId]/ledger">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const view = await getLedger(user.id, group.id);
  if (!view) notFound();
  const name = (id: string | null) => personName(view.people, id);
  const saved = typeof sp.saved === "string" ? SAVED[sp.saved] : undefined;
  const base = `/groups/${group.id}/ledger`;
  // Long ledgers load 50 entries at a time; totals above always cover every entry.
  const requested = typeof sp.show === "string" && /^\d{1,5}$/.test(sp.show) ? Number(sp.show) : PAGE;
  const shown = Math.max(PAGE, Math.ceil(requested / PAGE) * PAGE);
  const visible = view.items.slice(0, shown);

  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/ledger" />
      <PageHeader
        title="Ledger"
        lead="Your group’s record of shared costs after buying, and of money members pay each other back. Payments happen outside this app; you record them here."
      />
      {saved && (
        <Notice tone="ok" live>
          {saved}
        </Notice>
      )}
      <div className="flex flex-wrap gap-3">
        <ButtonLink href={`${base}/new`}>Add an expense</ButtonLink>
        <ButtonLink href={`${base}/repayment`} variant="secondary">
          Record a repayment
        </ButtonLink>
      </div>

      <Card>
        <h2 className="text-lg font-semibold text-ink">Who owes whom</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Worked out from the entries below. It says nothing about who owns what share of the home; that comes only from
          your <Link href={`/groups/${group.id}/deed`} className="underline underline-offset-4">sale deed</Link>.
        </p>
        {view.items.length === 0 ? (
          <p className="mt-3 text-base text-ink">Nothing recorded yet.</p>
        ) : (
          <>
            <div className="mt-3 overflow-x-auto" role="region" aria-label="Totals per person" tabIndex={0}>
              <table className="w-full min-w-[32rem] text-left text-sm">
                <caption className="sr-only">Totals per person</caption>
                <thead>
                  <tr className="border-b border-line text-ink-muted">
                    <th scope="col" className="py-2 pr-3 font-semibold">Person</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Paid for the group</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">Their part</th>
                    <th scope="col" className="py-2 text-right font-semibold">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {view.balances.map((b) => (
                    <tr key={b.userId} className="border-b border-line last:border-0">
                      <th scope="row" className="py-2 pr-3 font-medium text-ink">{name(b.userId)}</th>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatPaise(b.paid)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatPaise(b.share)}</td>
                      <td className="py-2 text-right tabular-nums">
                        {b.net === 0n ? "Even" : b.net > 0n ? `Is owed ${formatPaise(b.net)}` : `Owes ${formatPaise(-b.net)}`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-ink-muted">Balance counts repayments too.</p>
            <h3 className="mt-4 text-base font-semibold text-ink">One way to settle up</h3>
            {view.settle.length === 0 ? (
              <p className="mt-1 text-base text-ink">Everyone is even.</p>
            ) : (
              <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-base text-ink">
                {view.settle.map((s) => (
                  <li key={`${s.from}-${s.to}`}>
                    {name(s.from)} pays {name(s.to)} {formatPaise(s.amount)}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold text-ink">Download or print</h2>
        <p className="mt-1 text-sm text-ink-muted">Every entry, including corrections and cancellations, for your records or your accountant.</p>
        <ul className="mt-2 flex flex-col gap-1 text-base">
          <li>
            <a href={`${base}/export`} className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4" download>
              Download the ledger as CSV
            </a>
          </li>
          <li>
            <Link href={`${base}/statement`} className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4">
              Open a printable statement
            </Link>
          </li>
        </ul>
      </Card>

      <section aria-labelledby="entries-heading" className="flex flex-col gap-3">
        <h2 id="entries-heading" className="text-lg font-semibold text-ink">
          Entries
        </h2>
        {view.items.length === 0 && <p className="text-base text-ink-muted">Add your first shared expense to start the ledger.</p>}
        <ul className="flex flex-col gap-3">
          {visible.map(({ current: v, history }, i) => (
            <li key={history[0].id} id={`entry-${i}`}>
              <Card>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className={`text-base font-semibold ${v.isVoid ? "text-ink-muted line-through" : "text-ink"}`}>{entryTitle(v, view.people)}</h3>
                  <p className={`text-base font-semibold tabular-nums ${v.isVoid ? "text-ink-muted line-through" : "text-ink"}`}>{formatPaise(v.amountPaise)}</p>
                </div>
                <p className="mt-1 text-sm text-ink-muted">
                  {formatCalendarDate(v.occurredOn)}
                  {v.kind === "expense" && v.category && <> · {LEDGER_CATEGORIES[v.category]} · paid by {name(v.paidBy)}</>}
                  {v.isVoid && <> · <span className="font-semibold text-warn-ink">Cancelled</span></>}
                </p>
                {v.kind === "expense" && (
                  <p className="mt-1 text-sm text-ink">
                    Shared:{" "}
                    {v.splits
                      .filter((s) => s.sharePaise > 0n)
                      .map((s) => `${name(s.userId)} ${formatPaise(s.sharePaise)}`)
                      .join(", ")}
                  </p>
                )}
                {v.note && <p className="mt-1 text-sm text-ink-muted">Note: {v.note}</p>}
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  {!v.isVoid && (
                    <Link href={`${base}/${v.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4">
                      Correct or cancel<span className="sr-only"> {entryTitle(v, view.people)}</span>
                    </Link>
                  )}
                  {history.length > 1 && (
                    <details className="text-sm">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center text-ink-muted underline underline-offset-4">
                        History ({history.length} versions)<span className="sr-only"> for {entryTitle(v, view.people)}</span>
                      </summary>
                      <ol className="mt-1 flex flex-col gap-1 pl-1">
                        {history.map((h, i) => (
                          <li key={h.id} className="text-ink">
                            {i === 0 ? "Added" : h.isVoid ? "Cancelled" : "Corrected"} by {name(h.createdBy)} on {formatDateTimeIST(h.createdAt)}:{" "}
                            {formatPaise(h.amountPaise)}, {formatCalendarDate(h.occurredOn)}
                            {h.correctionReason && <> (“{h.correctionReason}”)</>}
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
        {view.items.length > visible.length && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-ink-muted">
              Showing the latest {visible.length} of {view.items.length} entries.
            </p>
            <Link
              href={`${base}?show=${shown + PAGE}#entry-${visible.length}`}
              className="inline-flex min-h-11 items-center text-base font-semibold text-brand underline underline-offset-4"
            >
              Show {Math.min(PAGE, view.items.length - visible.length)} older entries
            </Link>
          </div>
        )}
      </section>
      <PlanningToolNote />
    </div>
  );
}
