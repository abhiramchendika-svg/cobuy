import "server-only";
import { withUser } from "./db";
import { hashToken, randomToken } from "./crypto";
import { env } from "./env";
import { emailSender } from "./email";
import { GROUP_NOTICE } from "./consent";

export const INVITATION_TTL_SECONDS = 7 * 24 * 60 * 60;

export type InvitationStatus = "pending" | "accepted" | "revoked" | "expired";

export interface Invitation {
  id: string;
  invitedEmail: string | null;
  label: string | null;
  status: InvitationStatus;
  createdAt: Date;
  expiresAt: Date;
  acceptedByName: string | null;
}

export class InvitationError extends Error {
  constructor(
    public readonly code:
      | "not_owner"
      | "group_full"
      | "invalid"
      | "wrong_account"
      | "already_member"
      | "not_found",
  ) {
    super(code);
  }
}

function mapError(err: unknown): never {
  const msg = err instanceof Error ? err.message : "";
  if (msg.includes("not an owner")) throw new InvitationError("not_owner");
  if (msg.includes("group is full")) throw new InvitationError("group_full");
  if (msg.includes("another email")) throw new InvitationError("wrong_account");
  if (msg.includes("already a member")) throw new InvitationError("already_member");
  if (msg.includes("invitation not valid")) throw new InvitationError("invalid");
  if (msg.includes("not found")) throw new InvitationError("not_found");
  throw err;
}

export function invitationLink(token: string): string {
  return `${env().APP_URL}/join#token=${token}`;
}

/**
 * Creates an invitation and returns its link. The token is shown once to the owner and
 * only its hash is stored. If an email address is given, the link is also emailed and
 * only that address can accept it.
 */
export async function createInvitation(
  userId: string,
  groupId: string,
  input: { invitedEmail: string | null; label: string | null; idempotencyKey: string },
): Promise<{ invitationId: string; link: string | null; emailed: boolean }> {
  const token = randomToken();
  input = { ...input, invitedEmail: input.invitedEmail?.trim().toLowerCase() || null };
  let created: { invitation_id: string; is_new: boolean };
  try {
    created = await withUser(userId, async (tx) => {
      const [row] = await tx<{ invitation_id: string; is_new: boolean }[]>`
        SELECT * FROM app_create_invitation(${groupId}, ${hashToken(token)}, ${input.invitedEmail ?? ""},
                                            ${input.label ?? ""}, ${INVITATION_TTL_SECONDS}, ${input.idempotencyKey})`;
      return row;
    });
  } catch (err) {
    mapError(err);
  }
  const invitationId = created.invitation_id;
  // A repeated submission returns the first invitation. Its token was never kept, so there
  // is no link to show again; the owner can revoke it and create a new one.
  if (!created.is_new) return { invitationId, link: null, emailed: false };
  const link = invitationLink(token);
  let emailed = false;
  if (input.invitedEmail) {
    const [g] = await withUser(userId, (tx) => tx<{ name: string; inviter: string | null }[]>`
      SELECT g.name, u.display_name AS inviter FROM groups g, users u WHERE g.id = ${groupId} AND u.id = ${userId}`);
    await emailSender().send({
      to: input.invitedEmail,
      subject: `${g?.inviter ?? "Someone"} invited you to plan a home together`,
      text: [
        `${g?.inviter ?? "Someone"} invited you to join “${g?.name ?? "a group"}”, a private planning group.`,
        "",
        "Open this link to see the invitation. It works once and expires in 7 days:",
        link,
        "",
        "If you weren't expecting this, you can ignore this email.",
      ].join("\n"),
    });
    emailed = true;
  }
  return { invitationId, link, emailed };
}

export async function listInvitations(userId: string, groupId: string): Promise<Invitation[]> {
  const rows = await withUser(userId, (tx) =>
    tx<
      {
        id: string;
        invited_email: string | null;
        label: string | null;
        created_at: Date;
        expires_at: Date;
        accepted_at: Date | null;
        revoked_at: Date | null;
        accepted_name: string | null;
      }[]
    >`
      SELECT i.id, i.invited_email, i.label, i.created_at, i.expires_at, i.accepted_at, i.revoked_at,
             u.display_name AS accepted_name
      FROM invitations i LEFT JOIN users u ON u.id = i.accepted_by
      WHERE i.group_id = ${groupId}
      ORDER BY i.created_at DESC
      LIMIT 50`,
  );
  const now = Date.now();
  return rows.map((r) => ({
    id: r.id,
    invitedEmail: r.invited_email,
    label: r.label,
    createdAt: r.created_at,
    expiresAt: r.expires_at,
    acceptedByName: r.accepted_name,
    status: r.revoked_at
      ? "revoked"
      : r.accepted_at
        ? "accepted"
        : r.expires_at.getTime() <= now
          ? "expired"
          : "pending",
  }));
}

export async function revokeInvitation(userId: string, invitationId: string): Promise<void> {
  try {
    await withUser(userId, (tx) => tx`SELECT app_revoke_invitation(${invitationId})`);
  } catch (err) {
    mapError(err);
  }
}

export interface InvitationPreview {
  groupName: string;
  city: string;
  stateName: string;
  inviterName: string | null;
  status: "valid" | "revoked" | "used" | "expired" | "unavailable" | "wrong_account";
  expiresAt: Date;
  alreadyMember: boolean;
}

export async function previewInvitation(userId: string, token: string): Promise<InvitationPreview | null> {
  const [row] = await withUser(userId, (tx) =>
    tx<
      {
        group_name: string;
        city: string;
        state_name: string;
        inviter_name: string | null;
        status: InvitationPreview["status"];
        expires_at: Date;
        already_member: boolean;
      }[]
    >`SELECT * FROM app_preview_invitation(${hashToken(token)})`,
  );
  if (!row) return null;
  return {
    groupName: row.group_name,
    city: row.city,
    stateName: row.state_name,
    inviterName: row.inviter_name,
    status: row.status,
    expiresAt: row.expires_at,
    alreadyMember: row.already_member,
  };
}

export async function acceptInvitation(userId: string, token: string): Promise<string> {
  try {
    return await withUser(userId, async (tx) => {
      const [row] = await tx<{ group_id: string }[]>`
        SELECT app_accept_invitation(${hashToken(token)}, ${GROUP_NOTICE.purpose}, ${GROUP_NOTICE.version}) AS group_id`;
      return row.group_id;
    });
  } catch (err) {
    mapError(err);
  }
}
