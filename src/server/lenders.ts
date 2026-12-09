import "server-only";
import { withUser } from "./db";
import type { ConfirmationHow, PolicyScope, PolicyTopic } from "@/lib/lenders";

export interface LenderPolicy {
  id: string;
  lenderName: string;
  product: string;
  marketId: string | null;
  marketLabel: string | null;
  topic: PolicyTopic;
  ruleText: string;
  sourceTitle: string;
  sourceUrl: string;
  verifiedOn: string; // YYYY-MM-DD
  scope: PolicyScope;
  status: "active" | "retired";
}

type PolicyRow = {
  id: string;
  lender_name: string;
  product: string;
  market_id: string | null;
  market_label: string | null;
  topic: PolicyTopic;
  rule_text: string;
  source_title: string;
  source_url: string;
  verified_on: string;
  scope: PolicyScope;
  status: "active" | "retired";
};

const toPolicy = (r: PolicyRow): LenderPolicy => ({
  id: r.id,
  lenderName: r.lender_name,
  product: r.product,
  marketId: r.market_id,
  marketLabel: r.market_label,
  topic: r.topic,
  ruleText: r.rule_text,
  sourceTitle: r.source_title,
  sourceUrl: r.source_url,
  verifiedOn: r.verified_on,
  scope: r.scope,
  status: r.status,
});

/**
 * Active lender records that apply to a market: those tied to it, plus those the lender
 * publishes without a market. Ordered by lender name, never ranked.
 */
export async function listLenderPolicies(userId: string, marketId: string): Promise<LenderPolicy[]> {
  const rows = await withUser(userId, (tx) => tx<PolicyRow[]>`
    SELECT p.id, p.lender_name, p.product, p.market_id, m.city || ', ' || m.state_name AS market_label, p.topic, p.rule_text,
           p.source_title, p.source_url, p.verified_on::text AS verified_on, p.scope, p.status
    FROM lender_policies p LEFT JOIN markets m ON m.id = p.market_id
    WHERE p.status = 'active' AND (p.market_id IS NULL OR p.market_id = ${marketId})
    ORDER BY lower(p.lender_name), p.product, p.topic`);
  return rows.map(toPolicy);
}

/** Admin view, including retired records. RLS returns only active rows to non-admins. */
export async function listAllLenderPolicies(adminId: string): Promise<LenderPolicy[]> {
  const rows = await withUser(adminId, (tx) => tx<PolicyRow[]>`
    SELECT p.id, p.lender_name, p.product, p.market_id, m.city || ', ' || m.state_name AS market_label, p.topic, p.rule_text,
           p.source_title, p.source_url, p.verified_on::text AS verified_on, p.scope, p.status
    FROM lender_policies p LEFT JOIN markets m ON m.id = p.market_id
    ORDER BY p.status, lower(p.lender_name), p.product, p.topic`);
  return rows.map(toPolicy);
}

export interface PolicyInput {
  lenderName: string;
  product: string;
  marketId: string | null;
  topic: PolicyTopic;
  ruleText: string;
  sourceTitle: string;
  sourceUrl: string;
  verifiedOn: string;
  scope: PolicyScope;
}

/** Creates a record, or updates one when an id is given. Writes are refused by RLS for non-admins. */
export async function saveLenderPolicy(adminId: string, id: string | null, p: PolicyInput, requestId: string): Promise<string> {
  return withUser(adminId, async (tx) => {
    let savedId: string;
    if (id) {
      const rows = await tx<{ id: string }[]>`
        UPDATE lender_policies SET lender_name = ${p.lenderName}, product = ${p.product}, market_id = ${p.marketId},
          topic = ${p.topic}, rule_text = ${p.ruleText}, source_title = ${p.sourceTitle}, source_url = ${p.sourceUrl},
          verified_on = ${p.verifiedOn}, scope = ${p.scope}, updated_by = ${adminId}, updated_at = now()
        WHERE id = ${id} RETURNING id`;
      if (!rows.length) throw new Error("not found");
      savedId = rows[0].id;
    } else {
      const [row] = await tx<{ id: string }[]>`
        INSERT INTO lender_policies (lender_name, product, market_id, topic, rule_text, source_title, source_url, verified_on, scope, updated_by)
        VALUES (${p.lenderName}, ${p.product}, ${p.marketId}, ${p.topic}, ${p.ruleText}, ${p.sourceTitle}, ${p.sourceUrl},
                ${p.verifiedOn}, ${p.scope}, ${adminId})
        RETURNING id`;
      savedId = row.id;
    }
    await tx`INSERT INTO audit_events (actor_id, action, target_type, target_id, request_id)
             VALUES (${adminId}, ${id ? "admin.lender_policy.update" : "admin.lender_policy.create"}, 'lender_policy', ${savedId}, ${requestId})`;
    return savedId;
  });
}

export async function setLenderPolicyStatus(adminId: string, id: string, status: "active" | "retired", requestId: string) {
  await withUser(adminId, async (tx) => {
    const rows = await tx`UPDATE lender_policies SET status = ${status}, updated_by = ${adminId}, updated_at = now()
                          WHERE id = ${id} RETURNING id`;
    if (!rows.length) throw new Error("not found");
    await tx`INSERT INTO audit_events (actor_id, action, target_type, target_id, request_id)
             VALUES (${adminId}, ${status === "retired" ? "admin.lender_policy.retire" : "admin.lender_policy.restore"}, 'lender_policy', ${id}, ${requestId})`;
  });
}

// ---------------------------------------------------------------------------
// Group lender confirmations
// ---------------------------------------------------------------------------

export interface LenderConfirmation {
  id: string;
  lenderName: string;
  product: string | null;
  whatConfirmed: string;
  how: ConfirmationHow;
  confirmedOn: string;
  recordedByName: string | null;
  recordedByYou: boolean;
  recordedAt: Date;
}

export async function listConfirmations(userId: string, groupId: string): Promise<LenderConfirmation[] | null> {
  return withUser(userId, async (tx) => {
    const [ok] = await tx<{ ok: boolean }[]>`SELECT is_active_member(${groupId}) AS ok`;
    if (!ok?.ok) return null;
    const rows = await tx<{
      id: string; lender_name: string; product: string | null; what_confirmed: string; how: ConfirmationHow;
      confirmed_on: string; name: string | null; recorded_by: string; recorded_at: Date;
    }[]>`
      SELECT c.id, c.lender_name, c.product, c.what_confirmed, c.how, c.confirmed_on::text AS confirmed_on,
             u.display_name AS name, c.recorded_by, c.recorded_at
      FROM lender_confirmations c LEFT JOIN users u ON u.id = c.recorded_by
      WHERE c.group_id = ${groupId} AND c.withdrawn_at IS NULL
      ORDER BY c.confirmed_on DESC, c.recorded_at DESC`;
    return rows.map((r) => ({
      id: r.id,
      lenderName: r.lender_name,
      product: r.product,
      whatConfirmed: r.what_confirmed,
      how: r.how,
      confirmedOn: r.confirmed_on,
      recordedByName: r.name,
      recordedByYou: r.recorded_by === userId,
      recordedAt: r.recorded_at,
    }));
  });
}

export async function addConfirmation(
  userId: string,
  groupId: string,
  c: { lenderName: string; product: string | null; whatConfirmed: string; how: ConfirmationHow; confirmedOn: string },
  requestId: string,
): Promise<string> {
  return withUser(userId, async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO lender_confirmations (group_id, lender_name, product, what_confirmed, how, confirmed_on, recorded_by)
      VALUES (${groupId}, ${c.lenderName}, ${c.product}, ${c.whatConfirmed}, ${c.how}, ${c.confirmedOn}, ${userId})
      RETURNING id`;
    await tx`INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
             VALUES (${userId}, ${groupId}, 'lender_confirmation.add', 'lender_confirmation', ${row.id}, ${requestId})`;
    await tx`UPDATE groups SET last_activity_at = now() WHERE id = ${groupId}`;
    return row.id;
  });
}

/** Only the member who recorded it can withdraw it (enforced by RLS). Returns false if nothing changed. */
export async function withdrawConfirmation(userId: string, groupId: string, id: string, requestId: string): Promise<boolean> {
  return withUser(userId, async (tx) => {
    const rows = await tx`UPDATE lender_confirmations SET withdrawn_at = now()
                          WHERE id = ${id} AND group_id = ${groupId} AND withdrawn_at IS NULL RETURNING id`;
    if (!rows.length) return false;
    await tx`INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
             VALUES (${userId}, ${groupId}, 'lender_confirmation.withdraw', 'lender_confirmation', ${id}, ${requestId})`;
    return true;
  });
}
