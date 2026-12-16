import "server-only";
import { withUser } from "./db";
import type { Fraction } from "@/lib/ledger";

/**
 * Ownership shares as written in the registered sale deed. One member proposes them, the
 * others confirm. A record is never changed: a correction is a new record that replaces it.
 * Nothing here reads the ledger, and the ledger never reads this.
 */

export class DeedError extends Error {
  constructor(public code: "stale" | "bad_person" | "bad_total" | "future_date" | "not_current") {
    super(code);
  }
}

export interface DeedRecord {
  id: string;
  replacesId: string | null;
  deedReference: string;
  registeredOn: string;
  hasOutsideOwners: boolean;
  note: string | null;
  enteredBy: string;
  enteredByName: string;
  enteredAt: Date;
  shares: { userId: string; name: string; share: Fraction }[];
  confirmations: { userId: string; name: string; confirmedAt: Date }[];
}

export interface DeedView {
  current: DeedRecord | null;
  /** Earlier records, newest first. */
  previous: DeedRecord[];
  activeMembers: { userId: string; name: string }[];
  /** Active members who haven't confirmed the current record. */
  waitingFor: { userId: string; name: string }[];
  youConfirmed: boolean;
}

export async function getDeed(userId: string, groupId: string): Promise<DeedView | null> {
  return withUser(userId, async (tx) => {
    const [ok] = await tx<{ ok: boolean }[]>`SELECT is_active_member(${groupId}) AS ok`;
    if (!ok?.ok) return null;
    const people = await tx<{ user_id: string; name: string | null; status: string }[]>`
      SELECT m.user_id, u.display_name AS name, m.status FROM memberships m LEFT JOIN users u ON u.id = m.user_id
      WHERE m.group_id = ${groupId} ORDER BY m.joined_at`;
    const nameOf = new Map(people.map((p) => [p.user_id, p.name ?? "A member"]));
    const order = people.map((p) => p.user_id);
    const records = await tx<{
      id: string; replaces_id: string | null; deed_reference: string; registered_on: string; has_outside_owners: boolean;
      note: string | null; entered_by: string; entered_at: Date;
    }[]>`
      SELECT id, replaces_id, deed_reference, to_char(registered_on, 'YYYY-MM-DD') AS registered_on, has_outside_owners,
             note, entered_by, entered_at
      FROM deed_records WHERE group_id = ${groupId} ORDER BY entered_at DESC, id`;
    const shares = await tx<{ record_id: string; user_id: string; numerator: string; denominator: string }[]>`
      SELECT record_id, user_id, numerator::text, denominator::text FROM deed_shares WHERE group_id = ${groupId}`;
    const confirmations = await tx<{ record_id: string; user_id: string; confirmed_at: Date }[]>`
      SELECT c.record_id, c.user_id, c.confirmed_at FROM deed_confirmations c
      JOIN memberships m ON m.group_id = c.group_id AND m.user_id = c.user_id AND m.status = 'active'
      WHERE c.group_id = ${groupId} ORDER BY c.confirmed_at`;
    const replaced = new Set(records.map((r) => r.replaces_id).filter(Boolean));
    const list: DeedRecord[] = records.map((r) => ({
      id: r.id,
      replacesId: r.replaces_id,
      deedReference: r.deed_reference,
      registeredOn: r.registered_on,
      hasOutsideOwners: r.has_outside_owners,
      note: r.note,
      enteredBy: r.entered_by,
      enteredByName: nameOf.get(r.entered_by) ?? "A member",
      enteredAt: r.entered_at,
      shares: shares
        .filter((s) => s.record_id === r.id)
        .sort((a, b) => order.indexOf(a.user_id) - order.indexOf(b.user_id))
        .map((s) => ({ userId: s.user_id, name: nameOf.get(s.user_id) ?? "A member", share: { n: BigInt(s.numerator), d: BigInt(s.denominator) } })),
      confirmations: confirmations
        .filter((c) => c.record_id === r.id)
        .map((c) => ({ userId: c.user_id, name: nameOf.get(c.user_id) ?? "A member", confirmedAt: c.confirmed_at })),
    }));
    const current = list.find((r) => !replaced.has(r.id)) ?? null;
    const activeMembers = people.filter((p) => p.status === "active").map((p) => ({ userId: p.user_id, name: p.name ?? "A member" }));
    const confirmedIds = new Set(current?.confirmations.map((c) => c.userId) ?? []);
    return {
      current,
      previous: list.filter((r) => r !== current),
      activeMembers,
      waitingFor: current ? activeMembers.filter((m) => !confirmedIds.has(m.userId)) : [],
      youConfirmed: confirmedIds.has(userId),
    };
  });
}

export interface DeedInput {
  replacesId: string | null;
  deedReference: string;
  registeredOn: string;
  hasOutsideOwners: boolean;
  note: string | null;
  shares: { userId: string; share: Fraction }[];
  idempotencyKey: string;
}

export async function recordDeed(userId: string, groupId: string, input: DeedInput): Promise<string> {
  const shares = JSON.stringify(
    input.shares.map((s) => ({ user_id: s.userId, numerator: s.share.n.toString(), denominator: s.share.d.toString() })),
  );
  try {
    return await withUser(userId, async (tx) => {
      const [row] = await tx<{ record_id: string }[]>`
        SELECT record_id FROM app_record_deed(${groupId}, ${input.replacesId}, ${input.deedReference}, ${input.registeredOn},
                                              ${input.hasOutsideOwners}, ${input.note}, ${shares}::text::jsonb, ${input.idempotencyKey})`;
      return row.record_id;
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/changed since/.test(msg)) throw new DeedError("stale");
    if (/not in this group|appears twice/.test(msg)) throw new DeedError("bad_person");
    if (/add up|leave nothing|at least one share/.test(msg)) throw new DeedError("bad_total");
    if (/in the future/.test(msg)) throw new DeedError("future_date");
    throw err;
  }
}

export async function confirmDeed(userId: string, groupId: string, recordId: string, requestId: string) {
  try {
    await withUser(userId, async (tx) => {
      await tx`INSERT INTO deed_confirmations (record_id, group_id, user_id) VALUES (${recordId}, ${groupId}, ${userId})
               ON CONFLICT (record_id, user_id) DO NOTHING`;
      await tx`INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
               VALUES (${userId}, ${groupId}, 'deed.confirm', 'deed_record', ${recordId}, ${requestId})`;
    });
  } catch (err) {
    if (err instanceof Error && /row-level security|foreign key/.test(err.message)) throw new DeedError("not_current");
    throw err;
  }
}

export async function withdrawDeedConfirmation(userId: string, groupId: string, recordId: string, requestId: string) {
  await withUser(userId, async (tx) => {
    const res = await tx`DELETE FROM deed_confirmations WHERE record_id = ${recordId} AND group_id = ${groupId} AND user_id = ${userId}`;
    if (res.count > 0) {
      await tx`INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
               VALUES (${userId}, ${groupId}, 'deed.unconfirm', 'deed_record', ${recordId}, ${requestId})`;
    }
  });
}
