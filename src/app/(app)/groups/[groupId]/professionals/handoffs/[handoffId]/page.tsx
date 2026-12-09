import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { CopyButton } from "@/components/CopyButton";
import { loadGroupPage } from "@/server/group-page";
import { getMyHandoff } from "@/server/partners";
import { withdrawHandoffAction } from "@/app/actions/planning";
import { buildHandoffText } from "@/lib/handoff";
import { APP_NAME } from "@/lib/brand";
import { formatDateTimeIST } from "@/lib/dates";
import { uuidSchema } from "@/lib/validation";

export const metadata: Metadata = { title: "Your summary" };

export default async function HandoffPage({ params }: PageProps<"/groups/[groupId]/professionals/handoffs/[handoffId]">) {
  const { user, group } = await loadGroupPage(params);
  const { handoffId } = await params;
  if (!uuidSchema.safeParse(handoffId).success) notFound();
  const h = await getMyHandoff(user.id, group.id, handoffId);
  if (!h) notFound();
  const back = (
    <p className="text-sm">
      <Link href={`/groups/${group.id}/professionals`} className="underline underline-offset-4">
        All professionals
      </Link>
    </p>
  );
  if (h.withdrawnAt) {
    return (
      <div className="flex flex-col gap-5">
        <GroupNav groupId={group.id} groupName={group.name} current="/professionals" />
        {back}
        <PageHeader title={`Summary for ${h.partnerName}`} />
        <Notice tone="info">You withdrew this on {formatDateTimeIST(h.withdrawnAt)}. The summary is no longer shown.</Notice>
      </div>
    );
  }
  const text = buildHandoffText({
    memberName: user.displayName ?? "a member",
    partnerName: h.partnerName,
    appName: APP_NAME,
    profile: h.profile,
    fields: h.fields,
    scenario: h.scenario,
  });
  const p = h.partner;
  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/professionals" />
      {back}
      <PageHeader
        title={`Summary for ${h.partnerName}`}
        lead="Send this yourself, by email or message, if and when you want to. We haven’t sent anything."
      />
      <Card>
        <h2 className="mb-2 text-lg font-semibold text-ink">Contact details</h2>
        {p ? (
          <ul className="flex flex-col gap-1 text-base">
            {p.contactEmail && (
              <li>
                Email:{" "}
                <a href={`mailto:${p.contactEmail}`} className="break-all text-brand underline underline-offset-4">
                  {p.contactEmail}
                </a>
              </li>
            )}
            {p.contactPhone && (
              <li>
                Phone:{" "}
                <a href={`tel:${p.contactPhone.replace(/[^0-9+]/g, "")}`} className="text-brand underline underline-offset-4">
                  {p.contactPhone}
                </a>
              </li>
            )}
            {p.website && (
              <li>
                Website:{" "}
                <a href={p.website} rel="noopener noreferrer" target="_blank" className="break-all text-brand underline underline-offset-4">
                  {p.website}
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            )}
          </ul>
        ) : (
          <p className="text-base text-ink-muted">This professional is no longer listed, so their contact details aren’t shown.</p>
        )}
      </Card>
      <Card>
        <h2 className="mb-2 text-lg font-semibold text-ink" id="summary-heading">
          Your summary
        </h2>
        <pre
          aria-labelledby="summary-heading"
          tabIndex={0}
          className="mb-3 whitespace-pre-wrap break-words rounded-[var(--radius-control)] bg-canvas p-4 font-sans text-base leading-7 text-ink"
        >
          {text}
        </pre>
        <CopyButton text={text} label="Copy summary" />
      </Card>
      <Card>
        <h2 className="mb-1 text-lg font-semibold text-ink">Changed your mind?</h2>
        <p className="mb-3 text-sm text-ink-muted">
          Withdrawing hides this page. Anything you already sent stays with {h.partnerName}; ask them to delete it if you
          want.
        </p>
        <form action={withdrawHandoffAction}>
          <input type="hidden" name="groupId" value={group.id} />
          <input type="hidden" name="handoffId" value={h.id} />
          <button
            type="submit"
            className="min-h-11 rounded-[var(--radius-control)] border border-line-strong px-4 text-sm font-semibold text-ink hover:bg-canvas"
          >
            Withdraw this handoff
          </button>
        </form>
      </Card>
    </div>
  );
}
