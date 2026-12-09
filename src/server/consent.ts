import "server-only";
import { withUser } from "./db";

/**
 * Notice versions. The texts are DRAFTS awaiting counsel review (compliance checklist
 * items 1 and 8). Bumping a version makes every user accept again before continuing.
 */
export const NOTICES = {
  terms_of_service: { version: "draft-2026-12-09", title: "Terms of service (draft)" },
  privacy_notice: { version: "draft-2026-12-09", title: "Privacy notice (draft)" },
} as const;

export type RequiredPurpose = keyof typeof NOTICES;
export const REQUIRED_PURPOSES = Object.keys(NOTICES) as RequiredPurpose[];

/** Purposes whose current version the user has accepted and not withdrawn. */
export async function acceptedPurposes(userId: string): Promise<Set<RequiredPurpose>> {
  const rows = await withUser(userId, (tx) =>
    tx<{ purpose: string; notice_version: string }[]>`
      SELECT purpose, notice_version FROM consents
      WHERE user_id = ${userId} AND group_id IS NULL AND withdrawn_at IS NULL`,
  );
  const ok = new Set<RequiredPurpose>();
  for (const p of REQUIRED_PURPOSES) {
    if (rows.some((r) => r.purpose === p && r.notice_version === NOTICES[p].version)) ok.add(p);
  }
  return ok;
}

export async function hasRequiredConsents(userId: string): Promise<boolean> {
  return (await acceptedPurposes(userId)).size === REQUIRED_PURPOSES.length;
}

/** Records acceptance of every required notice at its current version, plus a display name. */
export async function acceptRequiredNotices(userId: string, displayName: string, requestId: string) {
  await withUser(userId, async (tx) => {
    await tx`UPDATE users SET display_name = ${displayName} WHERE id = ${userId}`;
    for (const purpose of REQUIRED_PURPOSES) {
      const version = NOTICES[purpose].version;
      const [existing] = await tx`
        SELECT 1 FROM consents WHERE user_id = ${userId} AND group_id IS NULL
          AND purpose = ${purpose} AND notice_version = ${version} AND withdrawn_at IS NULL`;
      if (!existing) {
        await tx`INSERT INTO consents (user_id, purpose, notice_version)
                 VALUES (${userId}, ${purpose}, ${version})`;
        await tx`INSERT INTO audit_events (actor_id, action, target_type, target_id, request_id)
                 VALUES (${userId}, 'consent.grant', 'consent', ${purpose}, ${requestId})`;
      }
    }
  });
}

export interface ConsentRecord {
  purpose: string;
  noticeVersion: string;
  grantedAt: Date;
  withdrawnAt: Date | null;
}

export async function listConsents(userId: string): Promise<ConsentRecord[]> {
  const rows = await withUser(userId, (tx) =>
    tx<{ purpose: string; notice_version: string; granted_at: Date; withdrawn_at: Date | null }[]>`
      SELECT purpose, notice_version, granted_at, withdrawn_at FROM consents
      WHERE user_id = ${userId} ORDER BY granted_at DESC`,
  );
  return rows.map((r) => ({
    purpose: r.purpose,
    noticeVersion: r.notice_version,
    grantedAt: r.granted_at,
    withdrawnAt: r.withdrawn_at,
  }));
}

/** Shown and recorded when someone accepts an invitation to a group. Draft wording. */
export const GROUP_NOTICE = {
  purpose: "group_membership",
  version: "draft-2026-12-09",
  points: [
    "Members of this group will see your name and anything you choose to share with the group.",
    "Your goals and contribution ranges stay private unless you switch sharing on for each item.",
    "Notes and checklist updates you add to the group are seen by every member, and stay with the group if you leave.",
    "You can leave the group at any time.",
  ],
} as const;

/** Shown before a member passes their own summary to a listed professional. */
export const HANDOFF_NOTICE = {
  purpose: "partner_handoff",
  version: "draft-2026-12-09",
  points: [
    "You choose exactly which of your own details go into the summary. Nothing else is included.",
    "We never send it. You copy or print it and contact the professional yourself.",
    "Other members of your group can’t see this summary or that you made it.",
    "Listing is not a recommendation. You can consult any professional you choose.",
    "You can withdraw this at any time; the summary page then stops working. Anything you already sent stays with the professional.",
  ],
} as const;
