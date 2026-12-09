import "server-only";
import { withUser } from "./db";
import { EMPTY_PROFILE, SHAREABLE_FIELD_KEYS, type MemberProfile, type ShareableField } from "@/lib/profile";

type Row = {
  intended_use: MemberProfile["intendedUse"];
  intended_use_note: string | null;
  target_locality: string | null;
  timeline: MemberProfile["timeline"];
  contribution_min_paise: string | null;
  contribution_max_paise: string | null;
  monthly_min_paise: string | null;
  monthly_max_paise: string | null;
  occupancy_plan: MemberProfile["occupancyPlan"];
  constraints_note: string | null;
  share_approach_note: string | null;
  shared_fields: string[];
};

const big = (v: string | null) => (v === null ? null : BigInt(v));

function toProfile(r: Row): MemberProfile {
  return {
    intendedUse: r.intended_use,
    intendedUseNote: r.intended_use_note,
    targetLocality: r.target_locality,
    timeline: r.timeline,
    contributionMinPaise: big(r.contribution_min_paise),
    contributionMaxPaise: big(r.contribution_max_paise),
    monthlyMinPaise: big(r.monthly_min_paise),
    monthlyMaxPaise: big(r.monthly_max_paise),
    occupancyPlan: r.occupancy_plan,
    constraintsNote: r.constraints_note,
    shareApproachNote: r.share_approach_note,
    sharedFields: r.shared_fields.filter((f): f is ShareableField =>
      (SHAREABLE_FIELD_KEYS as string[]).includes(f),
    ),
  };
}

/** The caller's own profile in a group (full, including private fields), or null if not a member. */
export async function getMyProfile(userId: string, groupId: string): Promise<MemberProfile | null> {
  return withUser(userId, async (tx) => {
    const [ok] = await tx<{ ok: boolean }[]>`SELECT is_active_member(${groupId}) AS ok`;
    if (!ok?.ok) return null;
    const [row] = await tx<Row[]>`
      SELECT intended_use, intended_use_note, target_locality, timeline,
             contribution_min_paise::text, contribution_max_paise::text,
             monthly_min_paise::text, monthly_max_paise::text,
             occupancy_plan, constraints_note, share_approach_note, shared_fields
      FROM member_profiles WHERE group_id = ${groupId} AND user_id = ${userId}`;
    return row ? toProfile(row) : { ...EMPTY_PROFILE };
  });
}

/** Saves the caller's own profile. Row-level security rejects writes for other users or groups. */
export async function saveMyProfile(userId: string, groupId: string, p: MemberProfile, requestId: string) {
  const s = (v: bigint | null) => (v === null ? null : v.toString());
  await withUser(userId, async (tx) => {
    await tx`
      INSERT INTO member_profiles (group_id, user_id, intended_use, intended_use_note, target_locality, timeline,
        contribution_min_paise, contribution_max_paise, monthly_min_paise, monthly_max_paise,
        occupancy_plan, constraints_note, share_approach_note, shared_fields, updated_at)
      VALUES (${groupId}, ${userId}, ${p.intendedUse}, ${p.intendedUseNote}, ${p.targetLocality}, ${p.timeline},
        ${s(p.contributionMinPaise)}, ${s(p.contributionMaxPaise)}, ${s(p.monthlyMinPaise)}, ${s(p.monthlyMaxPaise)},
        ${p.occupancyPlan}, ${p.constraintsNote}, ${p.shareApproachNote}, ${p.sharedFields}, now())
      ON CONFLICT (group_id, user_id) DO UPDATE SET
        intended_use = EXCLUDED.intended_use, intended_use_note = EXCLUDED.intended_use_note,
        target_locality = EXCLUDED.target_locality, timeline = EXCLUDED.timeline,
        contribution_min_paise = EXCLUDED.contribution_min_paise, contribution_max_paise = EXCLUDED.contribution_max_paise,
        monthly_min_paise = EXCLUDED.monthly_min_paise, monthly_max_paise = EXCLUDED.monthly_max_paise,
        occupancy_plan = EXCLUDED.occupancy_plan, constraints_note = EXCLUDED.constraints_note,
        share_approach_note = EXCLUDED.share_approach_note, shared_fields = EXCLUDED.shared_fields,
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
      SELECT user_id, display_name, is_you, has_profile, intended_use, intended_use_note, target_locality, timeline,
             contribution_min_paise::text, contribution_max_paise::text,
             monthly_min_paise::text, monthly_max_paise::text,
             occupancy_plan, constraints_note, share_approach_note, shared_fields, updated_at
      FROM app_group_profiles(${groupId})`,
  );
  return rows.map((r) => ({
    ...toProfile(r),
    userId: r.user_id,
    displayName: r.display_name,
    isYou: r.is_you,
    hasProfile: r.has_profile,
    updatedAt: r.updated_at,
  }));
}
