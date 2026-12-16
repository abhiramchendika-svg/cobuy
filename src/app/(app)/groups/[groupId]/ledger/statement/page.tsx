import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GroupNav } from "@/components/GroupNav";
import { PrintButton } from "@/components/PrintButton";
import { loadGroupPage } from "@/server/group-page";
import { getLedger } from "@/server/ledger";
import { getDeed } from "@/server/deed";
import { formatShare, LEDGER_CATEGORIES } from "@/lib/ledger";
import { formatPaise } from "@/lib/money";
import { formatCalendarDate, formatDateIST, todayIST } from "@/lib/dates";
import { APP_NAME } from "@/lib/brand";
import { entryTitle, personName } from "../names";

export const metadata: Metadata = { title: "Ledger statement" };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const pick = (v: unknown) => (typeof v === "string" && ISO_DATE.test(v) ? v : undefined);

/** A plain printable statement of the entries in force, with totals. Deed shares are shown separately. */
export default async function StatementPage({ params, searchParams }: PageProps<"/groups/[groupId]/ledger/statement">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const range = { from: pick(sp.from), to: pick(sp.to) };
  const [view, deed] = await Promise.all([getLedger(user.id, group.id, range), getDeed(user.id, group.id)]);
  if (!view || !deed) notFound();
  const name = (id: string | null) => personName(view.people, id);
  const inForce = view.items.filter((i) => !i.current.isVoid).map((i) => i.current);
  const cancelled = view.items.length - inForce.length;
  const period =
    range.from && range.to
      ? `${formatCalendarDate(range.from)} to ${formatCalendarDate(range.to)}`
      : range.from
        ? `From ${formatCalendarDate(range.from)}`
        : range.to
          ? `Up to ${formatCalendarDate(range.to)}`
          : "All dates";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 print:hidden">
        <GroupNav groupId={group.id} groupName={group.name} current="/ledger" />
        <p className="text-sm">
          <Link href={`/groups/${group.id}/ledger`} className="underline underline-offset-4">
            Back to the ledger
          </Link>
        </p>
        <form method="get" className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="from" className="text-sm font-semibold text-ink">From</label>
            <input id="from" name="from" type="date" max={todayIST()} defaultValue={range.from} className="min-h-11 rounded-[var(--radius-control)] border border-line-strong bg-paper px-3 text-base" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="to" className="text-sm font-semibold text-ink">To</label>
            <input id="to" name="to" type="date" max={todayIST()} defaultValue={range.to} className="min-h-11 rounded-[var(--radius-control)] border border-line-strong bg-paper px-3 text-base" />
          </div>
          <button type="submit" className="min-h-11 rounded-[var(--radius-control)] border border-line-strong bg-paper px-4 text-base font-semibold text-ink">
            Show these dates
          </button>
        </form>
        <div>
          <PrintButton label="Print or save as PDF" />
        </div>
      </div>

      <header>
        <h1 className="text-2xl font-semibold text-ink">{group.name}: ledger statement</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {period} · prepared {formatDateIST(new Date())} from records the group entered in {APP_NAME}. Payments were made
          outside the app; {APP_NAME} did not hold or move any money.
        </p>
      </header>

      <section aria-labelledby="totals">
        <h2 id="totals" className="text-lg font-semibold text-ink">Totals</h2>
        <p className="mt-1 text-base text-ink">
          Shared expenses {formatPaise(view.totals.expenses)} · repayments between members {formatPaise(view.totals.repayments)}
        </p>
        <div className="mt-2 overflow-x-auto print:overflow-visible" role="region" aria-label="Totals per person" tabIndex={0}>
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Totals per person</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-1 pr-2">Person</th>
              <th scope="col" className="py-1 pr-2 text-right">Paid</th>
              <th scope="col" className="py-1 pr-2 text-right">Their part</th>
              <th scope="col" className="py-1 text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {view.balances.map((b) => (
              <tr key={b.userId} className="border-b border-line">
                <th scope="row" className="py-1 pr-2 font-normal">{name(b.userId)}</th>
                <td className="py-1 pr-2 text-right tabular-nums">{formatPaise(b.paid)}</td>
                <td className="py-1 pr-2 text-right tabular-nums">{formatPaise(b.share)}</td>
                <td className="py-1 text-right tabular-nums">
                  {b.net === 0n ? "Even" : b.net > 0n ? `Is owed ${formatPaise(b.net)}` : `Owes ${formatPaise(-b.net)}`}
                </td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="entries">
        <h2 id="entries" className="text-lg font-semibold text-ink">Entries in force</h2>
        {inForce.length === 0 ? (
          <p className="mt-1 text-base">No entries for these dates.</p>
        ) : (
          <div className="mt-2 overflow-x-auto print:overflow-visible" role="region" aria-label="Entries in force" tabIndex={0}>
          <table className="w-full min-w-[30rem] text-left text-sm">
            <caption className="sr-only">Entries</caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="py-1 pr-2">Date</th>
                <th scope="col" className="py-1 pr-2">Entry</th>
                <th scope="col" className="py-1 pr-2">Shared by</th>
                <th scope="col" className="py-1 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {inForce.map((v) => (
                <tr key={v.id} className="border-b border-line align-top">
                  <td className="py-1 pr-2 whitespace-nowrap">{formatCalendarDate(v.occurredOn)}</td>
                  <td className="py-1 pr-2">
                    {entryTitle(v, view.people)}
                    {v.kind === "expense" && v.category && (
                      <span className="block text-ink-muted">
                        {LEDGER_CATEGORIES[v.category]}, paid by {name(v.paidBy)}
                      </span>
                    )}
                  </td>
                  <td className="py-1 pr-2">
                    {v.kind === "expense"
                      ? v.splits.filter((s) => s.sharePaise > 0n).map((s) => `${name(s.userId)} ${formatPaise(s.sharePaise)}`).join(", ")
                      : "Repayment"}
                  </td>
                  <td className="py-1 text-right tabular-nums">{formatPaise(v.amountPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
        {cancelled > 0 && (
          <p className="mt-2 text-sm text-ink-muted">
            {cancelled} cancelled {cancelled === 1 ? "entry is" : "entries are"} left out. The CSV download has the full history.
          </p>
        )}
      </section>

      <section aria-labelledby="deed" className="border-t border-line pt-4">
        <h2 id="deed" className="text-lg font-semibold text-ink">Ownership shares (from the sale deed)</h2>
        {deed.current ? (
          <>
            <p className="mt-1 text-sm text-ink-muted">
              As recorded by the group from deed {deed.current.deedReference}, registered {formatCalendarDate(deed.current.registeredOn)}. These come
              from the deed alone; nothing in this ledger changes them.
            </p>
            <ul className="mt-1 list-disc pl-5 text-base">
              {deed.current.shares.map((s) => (
                <li key={s.userId}>
                  {s.name}: {formatShare(s.share)}
                </li>
              ))}
              {deed.current.hasOutsideOwners && <li>The rest belongs to people outside this group, as named in the deed.</li>}
            </ul>
          </>
        ) : (
          <p className="mt-1 text-base">Not recorded. Ownership shares come only from the registered sale deed.</p>
        )}
      </section>
    </div>
  );
}
