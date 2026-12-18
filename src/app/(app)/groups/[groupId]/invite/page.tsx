import type { Metadata } from "next";
import { randomBytes } from "node:crypto";
import { Card, PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { GroupNav } from "@/components/GroupNav";
import { loadGroupPage } from "@/server/group-page";
import { listInvitations } from "@/server/invitations";
import { revokeInvitationAction } from "@/app/actions/workspace";
import { formatDateTimeIST } from "@/lib/dates";
import { InviteForm } from "./InviteForm";
import { flags } from "@/server/flags";

export const metadata: Metadata = { title: "Invite people" };

const STATUS_LABEL = { pending: "Waiting", accepted: "Joined", revoked: "Cancelled", expired: "Expired" } as const;

export default async function InvitePage({ params, searchParams }: PageProps<"/groups/[groupId]/invite">) {
  const { user, group } = await loadGroupPage(params);
  const sp = await searchParams;
  const invitations = await listInvitations(user.id, group.id);
  return (
    <div className="flex flex-col gap-5">
      <GroupNav groupId={group.id} groupName={group.name} current="/members" />
      <PageHeader title="Invite people" lead="Invite only people you already know and trust. Groups can have up to 6 people." />
      {sp.revoked === "1" && <Notice tone="ok" live>Invitation cancelled. Its link no longer works.</Notice>}
      {group.role === "owner" ? (
        <Card>
          <InviteForm groupId={group.id} idempotencyKey={randomBytes(18).toString("base64url")} allowEmail={flags().emailSignIn} />
        </Card>
      ) : (
        <Notice tone="info">Only group owners can invite people. Ask an owner if you’d like someone added.</Notice>
      )}
      <Card>
        <h2 className="mb-3 text-lg font-bold text-ink">Invitations</h2>
        {invitations.length === 0 ? (
          <p className="text-base text-ink-muted">No invitations yet.</p>
        ) : (
          <ul className="divide-y divide-line">
            {invitations.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex flex-col">
                  <span className="text-base text-ink">{inv.label ?? inv.invitedEmail ?? "Shareable link"}</span>
                  <span className="text-sm text-ink-muted">
                    {STATUS_LABEL[inv.status]}
                    {inv.status === "accepted" && inv.acceptedByName ? ` by ${inv.acceptedByName}` : ""}
                    {inv.status === "pending" ? ` · expires ${formatDateTimeIST(inv.expiresAt)}` : ""}
                    {inv.invitedEmail && inv.label ? ` · ${inv.invitedEmail}` : ""}
                  </span>
                </div>
                {inv.status === "pending" && group.role === "owner" && (
                  <form action={revokeInvitationAction}>
                    <input type="hidden" name="groupId" value={group.id} />
                    <input type="hidden" name="invitationId" value={inv.id} />
                    <button
                      type="submit"
                      className="min-h-11 rounded-[var(--radius-control)] border border-line-strong px-4 text-sm font-semibold text-danger hover:bg-danger-tint"
                    >
                      Cancel invitation
                      <span className="sr-only"> {inv.label ?? inv.invitedEmail ?? ""}</span>
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
