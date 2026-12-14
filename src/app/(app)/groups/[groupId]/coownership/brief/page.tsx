import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GroupNav } from "@/components/GroupNav";
import { PrintButton } from "@/components/PrintButton";
import { loadGroupPage } from "@/server/group-page";
import { getCoownership } from "@/server/coownership";
import { listConfirmations } from "@/server/lenders";
import { TOPIC_STATUS } from "@/lib/coownership";
import { CONFIRMATION_HOW } from "@/lib/lenders";
import { APP_NAME } from "@/lib/brand";
import { formatCalendarDate, formatDateIST } from "@/lib/dates";

export const metadata: Metadata = { title: "Brief for your lawyer" };

/**
 * A plain, printable summary of the group's discussions for a lawyer. Deliberately not
 * styled as an agreement: no parties clause, no signature lines, a "not for signing" label at the top
 * and a closing note.
 */
export default async function LawyerBriefPage({ params }: PageProps<"/groups/[groupId]/coownership/brief">) {
  const { user, group } = await loadGroupPage(params);
  const [view, confirmations] = await Promise.all([getCoownership(user.id, group.id), listConfirmations(user.id, group.id)]);
  if (!view || !confirmations) notFound();
  const forLawyer = view.topics.filter((t) => t.status === "ask_lawyer");
  const names = view.members.map((m) => m.name ?? "A member");

  return (
    <div className="flex flex-col gap-6">
      <div className="print:hidden">
        <GroupNav groupId={group.id} groupName={group.name} current="/coownership" />
        <p className="text-sm">
          <Link href={`/groups/${group.id}/coownership`} className="underline underline-offset-4">
            Back to co-ownership decisions
          </Link>
        </p>
      </div>

      <p className="rounded-[var(--radius-control)] border-2 border-warn-ink px-4 py-3 text-base font-semibold text-warn-ink">
        Discussion notes for a lawyer. Not a legal document and not for signing.
      </p>

      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold text-ink">Notes for our lawyer: {group.name}</h1>
        <p className="text-base text-ink-muted">
          {group.city}, {group.stateName} · prepared {formatDateIST(new Date())} with {APP_NAME}, a planning tool
        </p>
        <p className="text-base text-ink">People in the group: {names.join(", ")}</p>
      </header>

      <PrintButton label="Print or save as PDF" />

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-semibold text-ink">What we’d like your help with</h2>
        <p className="text-base leading-7 text-ink">
          We are exploring buying a home together. Below is what we have discussed and, where noted, agreed in principle among
          ourselves. We’d like your independent advice on these points, on the sale deed (including stating each person’s
          share), and on any agreement we should have between us.
        </p>
        {forLawyer.length > 0 && (
          <>
            <p className="text-base font-semibold text-ink">Topics we’ve marked as questions for you:</p>
            <ul className="list-disc pl-5 text-base leading-7 text-ink">
              {forLawyer.map((t) => (
                <li key={t.key}>{t.title}</li>
              ))}
            </ul>
          </>
        )}
      </section>

      {view.topics.map((t) => {
        const agreedBy = t.agreements.filter((a) => a.current).map((a) => a.name ?? "A member");
        return (
          <section key={t.key} className="flex break-inside-avoid flex-col gap-2 border-t border-line pt-4">
            <h2 className="text-lg font-semibold text-ink">{t.title}</h2>
            <p className="text-sm text-ink-muted">
              Status: {TOPIC_STATUS[t.status]}
              {t.ownerName ? ` · followed up by ${t.ownerName}` : ""}
            </p>
            {t.agreedText ? (
              <>
                <p className="text-sm font-semibold text-ink">What we’ve agreed in principle</p>
                <p className="whitespace-pre-wrap break-words text-base leading-7 text-ink">{t.agreedText}</p>
                <p className="text-sm text-ink-muted">
                  {agreedBy.length ? `Agreed in the app by ${agreedBy.join(", ")}.` : "Nobody has agreed to this wording yet."}
                  {t.waitingFor.length ? ` Not yet agreed by ${t.waitingFor.map((m) => m.name ?? "a member").join(", ")}.` : ""}
                </p>
              </>
            ) : (
              <p className="text-base text-ink-muted">Nothing agreed yet.</p>
            )}
            {t.notes && (
              <>
                <p className="text-sm font-semibold text-ink">Our discussion notes</p>
                <p className="whitespace-pre-wrap break-words text-base leading-7 text-ink">{t.notes}</p>
              </>
            )}
            {t.status !== "agreed_in_principle" && t.status !== "not_applicable" && (
              <>
                <p className="text-sm font-semibold text-ink">Questions still open</p>
                <ul className="list-disc pl-5 text-base leading-7 text-ink">
                  {t.questions.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              </>
            )}
          </section>
        );
      })}

      {confirmations.length > 0 && (
        <section className="flex break-inside-avoid flex-col gap-2 border-t border-line pt-4">
          <h2 className="text-lg font-semibold text-ink">What lenders have told us</h2>
          <ul className="flex flex-col gap-2 text-base leading-7 text-ink">
            {confirmations.map((c) => (
              <li key={c.id}>
                {c.lenderName}
                {c.product ? ` (${c.product})` : ""}: {c.whatConfirmed}{" "}
                <span className="text-sm text-ink-muted">
                  ({CONFIRMATION_HOW[c.how].toLowerCase()}, {formatCalendarDate(c.confirmedOn)})
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="border-t border-line pt-4 text-sm text-ink-muted">
        These notes record a private discussion among the people named above. They are not a contract, have not been
        reviewed by a lawyer, and do not show legal ownership, which is set by the registered sale deed.
      </p>
    </div>
  );
}
