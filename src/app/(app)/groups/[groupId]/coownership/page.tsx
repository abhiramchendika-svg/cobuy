import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { getCoownership } from "@/server/coownership";
import { listApprovedTemplates } from "@/server/templates";
import { TOPIC_STATUS } from "@/lib/coownership";
import { formatCalendarDate, formatDateTimeIST } from "@/lib/dates";
import { TopicForm } from "./TopicForm";
import { AgreeForm } from "./AgreeForm";

export const metadata: Metadata = { title: "Co-ownership decisions" };

export default async function CoownershipPage({ params, searchParams }: PageProps<"/groups/[groupId]/coownership">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const [view, templates] = await Promise.all([getCoownership(user.id, group.id), listApprovedTemplates(user.id, group.stateCode)]);
  if (!view) notFound();
  const settled = view.topics.filter((t) => t.status === "agreed_in_principle" || t.status === "not_applicable").length;
  const message = (k: unknown, verb: string) => {
    const t = view.topics.find((x) => x.key === k);
    return t ? `${verb} “${t.title}”.` : null;
  };
  const notice = message(sp.saved, "Saved") ?? message(sp.agreed, "You agreed to the wording for") ?? message(sp.withdrew, "You withdrew your agreement on");
  const members = view.members.map((m) => ({ userId: m.userId, name: m.name ?? "A member" }));

  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/coownership" />
      <PageHeader
        title="Co-ownership decisions"
        lead="Work out together how owning a home would work, then take it to an independent lawyer. These are your group’s notes, not a legal agreement."
      >
        <p className="text-sm font-medium text-ink">
          {settled} of {view.topics.length} settled
        </p>
      </PageHeader>
      {notice && (
        <Notice tone="ok" live>
          {notice}
        </Notice>
      )}
      <Notice tone="warn" title="Nothing here is a legal document">
        Each of you should get independent legal advice before signing anything. Agreeing to wording here only records what
        you discussed; your lawyer turns it into documents, if you need them.
      </Notice>
      <Card>
        <h2 className="text-lg font-semibold text-ink">Taking this to a lawyer</h2>
        <p className="mt-1 text-base text-ink-muted">
          A printable summary of these topics, to share with the lawyer you choose. It has no signature lines and isn’t meant
          to be signed.
        </p>
        <Link
          href={`/groups/${group.id}/coownership/brief`}
          className="mt-3 inline-flex min-h-11 items-center text-base font-semibold text-brand underline underline-offset-4"
        >
          Open the brief for your lawyer
        </Link>
        {templates.length > 0 && (
          <div className="mt-4 flex flex-col gap-2">
            <h3 className="text-base font-semibold text-ink">Lawyer-reviewed templates for {group.stateName}</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {templates.map((t) => (
                <li key={t.id}>
                  <a href={t.documentUrl!} rel="noopener noreferrer" target="_blank" className="font-semibold text-brand underline underline-offset-4">
                    {t.title} (version {t.version})<span className="sr-only"> (opens in a new tab)</span>
                  </a>
                  <p className="text-ink-muted">
                    {t.purpose} Reviewed by {t.reviewerName} (enrolment {t.reviewerEnrolment}) on {formatCalendarDate(t.reviewedOn!)}. Have your own
                    lawyer adapt it to your situation.
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {view.topics.map((t) => (
        <Card key={t.key}>
          <div id={`topic-${t.key}`} className="flex scroll-mt-6 flex-col gap-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold text-ink">{t.title}</h2>
              <span className="text-sm font-medium text-ink-muted">{TOPIC_STATUS[t.status]}</span>
            </div>
            <ul className="list-disc pl-5 text-base leading-7 text-ink">
              {t.questions.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ul>
            {t.forLawyer && (
              <p className="rounded-[var(--radius-control)] bg-info-tint px-3 py-2 text-sm leading-6 text-info-ink">
                <span className="font-semibold">For your lawyer: </span>
                {t.forLawyer}
              </p>
            )}
            {(t.ownerName || t.updatedAt) && (
              <p className="text-xs text-ink-muted">
                {t.ownerName && <>Moving this forward: {t.ownerName}. </>}
                {t.updatedAt && (
                  <>
                    Last updated by {t.updatedByName ?? "a member"} · {formatDateTimeIST(t.updatedAt)}
                  </>
                )}
              </p>
            )}
            {t.agreedText && (
              <div className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-line-strong p-3">
                <p className="text-sm font-semibold text-ink">Current wording</p>
                <blockquote className="whitespace-pre-wrap break-words border-l-4 border-brand pl-3 text-base leading-7 text-ink">{t.agreedText}</blockquote>
                <p className="text-sm text-ink">
                  {t.agreements.some((a) => a.current)
                    ? `Agreed by ${t.agreements
                        .filter((a) => a.current)
                        .map((a) => (a.userId === user.id ? "you" : (a.name ?? "a member")))
                        .join(", ")}.`
                    : "Nobody has agreed to this wording yet."}{" "}
                  {t.waitingFor.length > 0 &&
                    `Waiting for ${t.waitingFor.map((m) => (m.userId === user.id ? "you" : (m.name ?? "a member"))).join(", ")}.`}
                </p>
                <AgreeForm groupId={group.id} topicKey={t.key} title={t.title} textHash={t.agreedTextHash!} agreed={t.youAgreed} />
              </div>
            )}
            <details className="rounded-[var(--radius-control)] border border-line p-3">
              <summary className="cursor-pointer text-base font-semibold text-brand">
                Update<span className="sr-only"> {t.title}</span>
              </summary>
              <div className="mt-3">
                <TopicForm
                  key={`${t.status}|${t.ownerId}|${t.notes}|${t.agreedText}`}
                  groupId={group.id}
                  topicKey={t.key}
                  title={t.title}
                  members={members}
                  d={{ status: t.status, ownerId: t.ownerId ?? "", notes: t.notes ?? "", agreedText: t.agreedText ?? "" }}
                />
              </div>
            </details>
          </div>
        </Card>
      ))}
    </div>
  );
}
