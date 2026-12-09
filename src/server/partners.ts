import "server-only";
import { withUser } from "./db";
import { flags } from "./flags";
import { isPlatformAdmin } from "./admin";
import { HANDOFF_NOTICE } from "./consent";
import { getMyProfile } from "./profiles";
import { getScenario, type ScenarioDetail } from "./scenarios";
import { LENDING_CATEGORIES, NO_COMPENSATION_DISCLOSURE, type PartnerCategory, type VerificationStatus } from "@/lib/partners";
import type { MemberProfile, ShareableField } from "@/lib/profile";

export interface Partner {
  id: string;
  category: PartnerCategory;
  name: string;
  serviceArea: string;
  stateCode: string;
  marketId: string | null;
  verificationStatus: VerificationStatus;
  verificationNote: string | null;
  lastCheckedOn: string;
  registrationIds: string | null;
  compensationDisclosure: string;
  contactEmail: string | null;
  contactPhone: string | null;
  website: string | null;
  isDemo: boolean;
  status: "listed" | "hidden";
}

type Row = {
  id: string;
  category: PartnerCategory;
  name: string;
  service_area: string;
  state_code: string;
  market_id: string | null;
  verification_status: VerificationStatus;
  verification_note: string | null;
  last_checked_on: string;
  registration_ids: string | null;
  compensation_disclosure: string;
  contact_email: string | null;
  contact_phone: string | null;
  website: string | null;
  is_demo: boolean;
  status: "listed" | "hidden";
};

const COLUMNS = `id, category, name, service_area, state_code, market_id, verification_status, verification_note,
  last_checked_on::text AS last_checked_on, registration_ids, compensation_disclosure, contact_email, contact_phone,
  website, is_demo, status`;

const toPartner = (r: Row): Partner => ({
  id: r.id,
  category: r.category,
  name: r.name,
  serviceArea: r.service_area,
  stateCode: r.state_code,
  marketId: r.market_id,
  verificationStatus: r.verification_status,
  verificationNote: r.verification_note,
  lastCheckedOn: r.last_checked_on,
  registrationIds: r.registration_ids,
  compensationDisclosure: r.compensation_disclosure,
  contactEmail: r.contact_email,
  contactPhone: r.contact_phone,
  website: r.website,
  isDemo: r.is_demo,
  status: r.status,
});

/** Whether this user may see the member-facing directory right now. */
export async function canSeeDirectory(userId: string): Promise<boolean> {
  return flags().partnerDirectoryPublic || (await isPlatformAdmin(userId));
}

/**
 * Listed partners serving a state, in neutral alphabetical order within each category.
 * Empty while the directory flag is off, unless the caller is an admin previewing it.
 */
export async function listDirectory(userId: string, stateCode: string): Promise<Partner[]> {
  if (!(await canSeeDirectory(userId))) return [];
  const rows = await withUser(userId, (tx) =>
    tx<Row[]>`SELECT ${tx.unsafe(COLUMNS)} FROM partners
              WHERE status = 'listed' AND state_code = ${stateCode}
              ORDER BY category, lower(name)`,
  );
  return rows.map(toPartner);
}

export async function getListedPartner(userId: string, partnerId: string): Promise<Partner | null> {
  if (!(await canSeeDirectory(userId))) return null;
  const [row] = await withUser(userId, (tx) =>
    tx<Row[]>`SELECT ${tx.unsafe(COLUMNS)} FROM partners WHERE id = ${partnerId} AND status = 'listed'`,
  );
  return row ? toPartner(row) : null;
}

// ---------------------------------------------------------------------------
// Admin
// ---------------------------------------------------------------------------

export async function listAllPartners(adminId: string): Promise<Partner[]> {
  const rows = await withUser(adminId, (tx) =>
    tx<Row[]>`SELECT ${tx.unsafe(COLUMNS)} FROM partners ORDER BY category, lower(name)`,
  );
  return rows.map(toPartner);
}

export async function getPartnerForAdmin(adminId: string, id: string): Promise<Partner | null> {
  const [row] = await withUser(adminId, (tx) => tx<Row[]>`SELECT ${tx.unsafe(COLUMNS)} FROM partners WHERE id = ${id}`);
  return row ? toPartner(row) : null;
}

export type PartnerInput = Omit<Partner, "id">;

/** Creates or updates a partner. RLS refuses the write for anyone who is not an admin. */
export async function savePartner(adminId: string, id: string | null, p: PartnerInput, requestId: string): Promise<string> {
  const f = flags();
  // Fee and referral fields stay fixed until the referral-fees approval is recorded.
  const disclosure = f.partnerReferralFees ? p.compensationDisclosure : NO_COMPENSATION_DISCLOSURE;
  const isDemo = f.demoSeed ? p.isDemo : false;
  return withUser(adminId, async (tx) => {
    let savedId: string;
    if (id) {
      const rows = await tx<{ id: string }[]>`
        UPDATE partners SET category = ${p.category}, name = ${p.name}, service_area = ${p.serviceArea},
          state_code = ${p.stateCode}, market_id = ${p.marketId}, verification_status = ${p.verificationStatus},
          verification_note = ${p.verificationNote}, last_checked_on = ${p.lastCheckedOn},
          registration_ids = ${p.registrationIds}, compensation_disclosure = ${disclosure},
          contact_email = ${p.contactEmail}, contact_phone = ${p.contactPhone}, website = ${p.website},
          is_demo = ${isDemo}, status = ${p.status}, updated_by = ${adminId}, updated_at = now()
        WHERE id = ${id} RETURNING id`;
      if (!rows.length) throw new Error("not found");
      savedId = rows[0].id;
    } else {
      const [row] = await tx<{ id: string }[]>`
        INSERT INTO partners (category, name, service_area, state_code, market_id, verification_status, verification_note,
          last_checked_on, registration_ids, compensation_disclosure, contact_email, contact_phone, website, is_demo, status, updated_by)
        VALUES (${p.category}, ${p.name}, ${p.serviceArea}, ${p.stateCode}, ${p.marketId}, ${p.verificationStatus},
          ${p.verificationNote}, ${p.lastCheckedOn}, ${p.registrationIds}, ${disclosure}, ${p.contactEmail},
          ${p.contactPhone}, ${p.website}, ${isDemo}, ${p.status}, ${adminId})
        RETURNING id`;
      savedId = row.id;
    }
    await tx`INSERT INTO audit_events (actor_id, action, target_type, target_id, request_id)
             VALUES (${adminId}, ${id ? "admin.partner.update" : "admin.partner.create"}, 'partner', ${savedId}, ${requestId})`;
    return savedId;
  });
}

// ---------------------------------------------------------------------------
// Handoffs (member-sent; the app never transmits anything)
// ---------------------------------------------------------------------------

export class HandoffError extends Error {
  constructor(public code: "unavailable" | "contact_only" | "bad_scenario") {
    super(code);
  }
}

/** True when a handoff to this partner may include the member's details, not just their contact. */
export function summaryAllowedFor(category: PartnerCategory): boolean {
  return !LENDING_CATEGORIES.includes(category) || flags().lenderDataHandoff;
}

export async function createHandoff(
  userId: string,
  groupId: string,
  input: { partnerId: string; fields: ShareableField[]; scenarioId: string | null },
  requestId: string,
): Promise<string> {
  const partner = await getListedPartner(userId, input.partnerId);
  if (!partner) throw new HandoffError("unavailable");
  if ((input.fields.length || input.scenarioId) && !summaryAllowedFor(partner.category)) throw new HandoffError("contact_only");
  if (input.scenarioId && !(await getScenario(userId, groupId, input.scenarioId))) throw new HandoffError("bad_scenario");
  return withUser(userId, async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO handoffs (group_id, partner_id, member_id, fields_shared, scenario_id, consent_purpose, consent_version)
      VALUES (${groupId}, ${partner.id}, ${userId}, ${[...new Set(input.fields)]}, ${input.scenarioId},
              ${HANDOFF_NOTICE.purpose}, ${HANDOFF_NOTICE.version})
      RETURNING id`;
    // Personal audit event (no group id), so other members never see it in group activity.
    await tx`INSERT INTO audit_events (actor_id, action, target_type, target_id, request_id)
             VALUES (${userId}, 'handoff.consent', 'handoff', ${row.id}, ${requestId})`;
    return row.id;
  });
}

export interface HandoffSummary {
  id: string;
  partnerId: string;
  partnerName: string;
  partnerCategory: PartnerCategory;
  fields: ShareableField[];
  scenarioId: string | null;
  consentedAt: Date;
  withdrawnAt: Date | null;
}

type HandoffRow = {
  id: string;
  partner_id: string;
  partner_name: string;
  category: PartnerCategory;
  fields_shared: string[];
  scenario_id: string | null;
  consented_at: Date;
  withdrawn_at: Date | null;
};

const toHandoff = (r: HandoffRow): HandoffSummary => ({
  id: r.id,
  partnerId: r.partner_id,
  partnerName: r.partner_name,
  partnerCategory: r.category,
  fields: r.fields_shared as ShareableField[],
  scenarioId: r.scenario_id,
  consentedAt: r.consented_at,
  withdrawnAt: r.withdrawn_at,
});

/** The caller's own handoffs in this group. RLS hides everyone else's. */
export async function listMyHandoffs(userId: string, groupId: string): Promise<HandoffSummary[]> {
  const rows = await withUser(userId, (tx) => tx<HandoffRow[]>`
    SELECT h.id, h.partner_id, p.name AS partner_name, p.category, h.fields_shared, h.scenario_id, h.consented_at, h.withdrawn_at
    FROM handoffs h JOIN partners p ON p.id = h.partner_id
    WHERE h.group_id = ${groupId} AND h.member_id = ${userId}
    ORDER BY h.consented_at DESC`);
  return rows.map(toHandoff);
}

export interface HandoffView extends HandoffSummary {
  partner: Partner | null;
  profile: MemberProfile | null;
  scenario: ScenarioDetail | null;
}

/**
 * Everything the member needs to send the summary themselves. Returns null for anyone else's
 * handoff. A withdrawn handoff returns no profile or scenario content.
 */
export async function getMyHandoff(userId: string, groupId: string, handoffId: string): Promise<HandoffView | null> {
  const [row] = await withUser(userId, (tx) => tx<HandoffRow[]>`
    SELECT h.id, h.partner_id, p.name AS partner_name, p.category, h.fields_shared, h.scenario_id, h.consented_at, h.withdrawn_at
    FROM handoffs h JOIN partners p ON p.id = h.partner_id
    WHERE h.id = ${handoffId} AND h.group_id = ${groupId} AND h.member_id = ${userId}`);
  if (!row) return null;
  const base = toHandoff(row);
  if (base.withdrawnAt) return { ...base, partner: null, profile: null, scenario: null };
  // Contact details come from the live record, so an unlisted partner shows none.
  const [partner, profile, scenario] = await Promise.all([
    withUser(userId, (tx) => tx<Row[]>`SELECT ${tx.unsafe(COLUMNS)} FROM partners WHERE id = ${base.partnerId} AND status = 'listed'`).then(
      ([p]) => (p ? toPartner(p) : null),
    ),
    base.fields.length ? getMyProfile(userId, groupId) : Promise.resolve(null),
    base.scenarioId ? getScenario(userId, groupId, base.scenarioId) : Promise.resolve(null),
  ]);
  return { ...base, partner, profile, scenario };
}

export async function withdrawHandoff(userId: string, groupId: string, handoffId: string, requestId: string): Promise<boolean> {
  return withUser(userId, async (tx) => {
    const rows = await tx`UPDATE handoffs SET withdrawn_at = now()
                          WHERE id = ${handoffId} AND group_id = ${groupId} AND member_id = ${userId} AND withdrawn_at IS NULL
                          RETURNING id`;
    if (!rows.length) return false;
    await tx`INSERT INTO audit_events (actor_id, action, target_type, target_id, request_id)
             VALUES (${userId}, 'handoff.withdraw', 'handoff', ${handoffId}, ${requestId})`;
    return true;
  });
}
