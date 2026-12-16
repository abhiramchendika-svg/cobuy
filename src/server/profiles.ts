import "server-only";
import { withUser } from "./db";
import { decryptField, encryptField, profileAad } from "./field-crypto";
import { EMPTY_PROFILE, SHAREABLE_FIELD_KEYS, type MemberProfile, type ShareableField } from "@/lib/profile";

type Row = {
  intended_use: MemberProfile["intendedUse"];
  intended_use_note_enc: string | null;
  target_locality_enc: string | null;
  timeline: MemberProfile["timeline"];
  contribution_min_enc: string | null;
  contribution_max_enc: string | null;
  monthly_min_enc: string | null;
  monthly_max_enc: string | null;
  occupancy_plan: MemberProfile["occupancyPlan"];
  constraints_note_enc: string | null;
  share_approach_note_enc: string | null;
  shared_fields: string[];
};

/** Encrypted columns and the profile fields they hold. */
const ENCRYPTED = [
  ["intended_use_note_enc", "intendedUseNote"],
  ["target_locality_enc", "targetLocality"],
  ["contribution_min_enc", "contributionMinPaise"],
  ["contribution_max_enc", "contributionMaxPaise"],
  ["monthly_min_enc", "monthlyMinPaise"],
  ["monthly_max_enc", "monthlyMaxPaise"],
  ["constraints_note_enc", "constraintsNote"],
  ["share_approach_note_enc", "shareApproachNote"],
] as const;
const MONEY = new Set(["contributionMinPaise", "contributionMaxPaise", "monthlyMinPaise", "monthlyMaxPaise"]);

function toProfile(r: Row, groupId: string, ownerId: string): MemberProfile {
  const p: MemberProfile = {
    ...EMPTY_PROFILE,
    intendedUse: r.intended_use,
    timeline: r.timeline,
    occupancyPlan: r.occupancy_plan,
    sharedFields: r.shared_fields.filter((f): f is ShareableField => (SHAREABLE_FIELD_KEYS as string[]).includes(f)),
  };
  for (const [col, field] of ENCRYPTED) {
    const token = r[col];
    if (token === null) continue;
    const plain = decryptField(token, profileAad(groupId, ownerId, col));
    (p as unknown as Record<string, unknown>)[field] = MONEY.has(field) ? BigInt(plain) : plain;
  }
  return p;
}

function encryptProfile(p: MemberProfile, groupId: string, userId: string): Record<(typeof ENCRYPTED)[number][0], string | null> {
  const out = {} as Record<(typeof ENCRYPTED)[number][0], string | null>;
  for (const [col, field] of ENCRYPTED) {
    const v = p[field];
    out[col] = v === null || v === undefined ? null : encryptField(String(v), profileAad(groupId, userId, col));
  }
  return out;
}

/** The caller's own profile in a group (full, including private fields), or null if not a member. */
export async function getMyProfile(userId: string, groupId: string): Promise<MemberProfile | null> {
  return withUser(userId, async (tx) => {
    const [ok] = await tx<{ ok: boolean }[]>`SELECT is_active_member(${groupId}) AS ok`;
    if (!ok?.ok) return null;
    const [row] = await tx<Row[]>`
      SELECT intended_use, intended_use_note_enc, target_locality_enc, timeline,
             contribution_min_enc, contribution_max_enc, monthly_min_enc, monthly_max_enc,
             occupancy_plan, constraints_note_enc, share_approach_note_enc, shared_fields
      FROM member_profiles WHERE group_id = ${groupId} AND user_id = ${userId}`;
    return row ? toProfile(row, groupId, userId) : { ...EMPTY_PROFILE };
  });
}

/** Saves the caller's own profile. Row-level security rejects writes for other users or groups. */
export async function saveMyProfile(userId: string, groupId: string, p: MemberProfile, requestId: string) {
  // The database sees only ciphertext, so the range and length rules it used to enforce live here.
  const inverted = (lo: bigint | null, hi: bigint | null) => lo !== null && hi !== null && lo > hi;
  if (inverted(p.contributionMinPaise, p.contributionMaxPaise) || inverted(p.monthlyMinPaise, p.monthlyMaxPaise)) {
    throw new Error("profile range is inverted");
  }
  for (const v of [p.contributionMinPaise, p.contributionMaxPaise, p.monthlyMinPaise, p.monthlyMaxPaise]) {
    if (v !== null && v < 0n) throw new Error("profile amount is negative");
  }
  const tooLong = (v: string | null, max: number) => v !== null && v.length > max;
  if (tooLong(p.intendedUseNote, 200) || tooLong(p.targetLocality, 120) || tooLong(p.constraintsNote, 500) || tooLong(p.shareApproachNote, 500)) {
    throw new Error("profile note is too long");
  }
  const e = encryptProfile(p, groupId, userId);
  await withUser(userId, async (tx) => {
    await tx`
      INSERT INTO member_profiles (group_id, user_id, intended_use, intended_use_note_enc, target_locality_enc, timeline,
        contribution_min_enc, contribution_max_enc, monthly_min_enc, monthly_max_enc,
        occupancy_plan, constraints_note_enc, share_approach_note_enc, shared_fields, updated_at)
      VALUES (${groupId}, ${userId}, ${p.intendedUse}, ${e.intended_use_note_enc}, ${e.target_locality_enc}, ${p.timeline},
        ${e.contribution_min_enc}, ${e.contribution_max_enc}, ${e.monthly_min_enc}, ${e.monthly_max_enc},
        ${p.occupancyPlan}, ${e.constraints_note_enc}, ${e.share_approach_note_enc}, ${p.sharedFields}, now())
      ON CONFLICT (group_id, user_id) DO UPDATE SET
        intended_use = EXCLUDED.intended_use, intended_use_note_enc = EXCLUDED.intended_use_note_enc,
        target_locality_enc = EXCLUDED.target_locality_enc, timeline = EXCLUDED.timeline,
        contribution_min_enc = EXCLUDED.contribution_min_enc, contribution_max_enc = EXCLUDED.contribution_max_enc,
        monthly_min_enc = EXCLUDED.monthly_min_enc, monthly_max_enc = EXCLUDED.monthly_max_enc,
        occupancy_plan = EXCLUDED.occupancy_plan, constraints_note_enc = EXCLUDED.constraints_note_enc,
        share_approach_note_enc = EXCLUDED.share_approach_note_enc, shared_fields = EXCLUDED.shared_fields,
        updated_at = now()`;
    // The audit event records that a profile changed, never what it says.
    await tx`INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
             VALUES (${userId}, ${groupId}, 'profile.update', 'member_profile', ${userId}, ${requestId})`;
  });
}

export interface GroupProfileView extends MemberProfile {
  userId: string;
  displayName: string | null;
  isYou: boolean;
  hasProfile: boolean;
  updatedAt: Date | null;
}

/** Every active member's profile as the caller may see it; unshared fields are null. */
export async function listGroupProfiles(userId: string, groupId: string): Promise<GroupProfileView[]> {
  const rows = await withUser(userId, (tx) =>
    tx<(Row & { user_id: string; display_name: string | null; is_you: boolean; has_profile: boolean; updated_at: Date | null })[]>`
      SELECT user_id, display_name, is_you, has_profile, intended_use, intended_use_note_enc, target_locality_enc, timeline,
             contribution_min_enc, contribution_max_enc, monthly_min_enc, monthly_max_enc,
             occupancy_plan, constraints_note_enc, share_approach_note_enc, shared_fields, updated_at
      FROM app_group_profiles(${groupId})`,
  );
  return rows.map((r) => ({
    ...toProfile(r, groupId, r.user_id),
    userId: r.user_id,
    displayName: r.display_name,
    isYou: r.is_you,
    hasProfile: r.has_profile,
    updatedAt: r.updated_at,
  }));
}
