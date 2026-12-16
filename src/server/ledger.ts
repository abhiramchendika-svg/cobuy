import "server-only";
import { withUser, type Tx } from "./db";
import { balances, settleUp, type LedgerCategory, type LedgerKind, type MemberBalance } from "@/lib/ledger";

/**
 * The after-purchase ledger. Rows are never changed: a correction or cancellation is a new
 * row pointing at the one it replaces. All writes go through app_record_ledger_entry().
 * This module never touches deed records.
 */

export class LedgerError extends Error {
  constructor(
    public code: "not_found" | "already_corrected" | "cancelled" | "bad_person" | "split_mismatch" | "future_date",
  ) {
    super(code);
  }
}

export interface Person {
  userId: string;
  name: string;
  active: boolean;
}

export interface LedgerVersion {
  id: string;
  kind: LedgerKind;
  correctsEntryId: string | null;
  isVoid: boolean;
  correctionReason: string | null;
  occurredOn: string;
  category: LedgerCategory | null;
  description: string;
  note: string | null;
  amountPaise: bigint;
  paidBy: string;
  paidTo: string | null;
  createdBy: string;
  createdAt: Date;
  splits: { userId: string; sharePaise: bigint }[];
}

export interface LedgerItem {
  /** The version in force now (possibly a cancellation). */
  current: LedgerVersion;
  /** Every version, oldest first, including the current one. */
  history: LedgerVersion[];
}

export interface LedgerView {
  people: Map<string, Person>;
  activeMembers: Person[];
  items: LedgerItem[];
  balances: MemberBalance[];
  settle: { from: string; to: string; amount: bigint }[];
  totals: { expenses: bigint; repayments: bigint };
}

type EntryRow = {
  id: string; kind: LedgerKind; corrects_entry_id: string | null; is_void: boolean; correction_reason: string | null;
  occurred_on: string; category: LedgerCategory | null; description: string; note: string | null; amount_paise: string;
  paid_by: string; paid_to: string | null; created_by: string; created_at: Date;
};

async function loadPeople(tx: Tx, groupId: string) {
  // Anyone who has ever been in the group, so old entries keep their names.
  const rows = await tx<{ user_id: string; name: string | null; status: string; joined_at: Date }[]>`
    SELECT m.user_id, u.display_name AS name, m.status, m.joined_at
    FROM memberships m LEFT JOIN users u ON u.id = m.user_id
    WHERE m.group_id = ${groupId} ORDER BY m.joined_at`;
  const people = new Map<string, Person>();
  for (const r of rows) people.set(r.user_id, { userId: r.user_id, name: r.name ?? "A member", active: r.status === "active" });
  return people;
}

/** Whole ledger for a group, or null when the caller isn't an active member. Optional date range (inclusive, ISO dates). */
export async function getLedger(userId: string, groupId: string, range: { from?: string; to?: string } = {}): Promise<LedgerView | null> {
  return withUser(userId, async (tx) => {
    const [ok] = await tx<{ ok: boolean }[]>`SELECT is_active_member(${groupId}) AS ok`;
    if (!ok?.ok) return null;
    const people = await loadPeople(tx, groupId);
    const rows = await tx<EntryRow[]>`
      SELECT id, kind, corrects_entry_id, is_void, correction_reason, to_char(occurred_on, 'YYYY-MM-DD') AS occurred_on,
             category, description, note, amount_paise::text, paid_by, paid_to, created_by, created_at
      FROM ledger_entries WHERE group_id = ${groupId} ORDER BY created_at, id`;
    const splitRows = await tx<{ entry_id: string; user_id: string; share_paise: string }[]>`
      SELECT s.entry_id, s.user_id, s.share_paise::text FROM ledger_splits s WHERE s.group_id = ${groupId}`;
    const splits = new Map<string, { userId: string; sharePaise: bigint }[]>();
    for (const s of splitRows) {
      const list = splits.get(s.entry_id) ?? [];
      list.push({ userId: s.user_id, sharePaise: BigInt(s.share_paise) });
      splits.set(s.entry_id, list);
    }
    const order = [...people.keys()];
    for (const list of splits.values()) list.sort((a, b) => order.indexOf(a.userId) - order.indexOf(b.userId));

    const versions = new Map<string, LedgerVersion>();
    for (const r of rows) {
      versions.set(r.id, {
        id: r.id,
        kind: r.kind,
        correctsEntryId: r.corrects_entry_id,
        isVoid: r.is_void,
        correctionReason: r.correction_reason,
        occurredOn: r.occurred_on,
        category: r.category,
        description: r.description,
        note: r.note,
        amountPaise: BigInt(r.amount_paise),
        paidBy: r.paid_by,
        paidTo: r.paid_to,
        createdBy: r.created_by,
        createdAt: r.created_at,
        splits: splits.get(r.id) ?? [],
      });
    }
    const replacedBy = new Map<string, string>();
    for (const v of versions.values()) if (v.correctsEntryId) replacedBy.set(v.correctsEntryId, v.id);

    const items: LedgerItem[] = [];
    for (const v of versions.values()) {
      if (v.correctsEntryId) continue; // start from each original entry
      const history = [v];
      let next = replacedBy.get(v.id);
      while (next) {
        const nv = versions.get(next)!;
        history.push(nv);
        next = replacedBy.get(nv.id);
      }
      items.push({ current: history[history.length - 1], history });
    }
    const inRange = (d: string) => (!range.from || d >= range.from) && (!range.to || d <= range.to);
    const shown = items
      .filter((i) => inRange(i.current.occurredOn))
      .sort((a, b) =>
        a.current.occurredOn === b.current.occurredOn
          ? b.history[0].createdAt.getTime() - a.history[0].createdAt.getTime()
          : a.current.occurredOn < b.current.occurredOn ? 1 : -1,
      );
    const inForce = shown.map((i) => i.current).filter((v) => !v.isVoid);
    const activeMembers = [...people.values()].filter((p) => p.active);
    const bal = balances(inForce, activeMembers.map((p) => p.userId));
    bal.sort((a, b) => order.indexOf(a.userId) - order.indexOf(b.userId));
    return {
      people,
      activeMembers,
      items: shown,
      balances: bal,
      settle: settleUp(bal),
      totals: {
        expenses: inForce.filter((v) => v.kind === "expense").reduce((s, v) => s + v.amountPaise, 0n),
        repayments: inForce.filter((v) => v.kind === "repayment").reduce((s, v) => s + v.amountPaise, 0n),
      },
    };
  });
}

export interface EntryInput {
  kind: LedgerKind;
  correctsEntryId: string | null;
  reason: string | null;
  occurredOn: string;
  category: LedgerCategory | null;
  description: string;
  note: string | null;
  amountPaise: bigint;
  paidBy: string;
  paidTo: string | null;
  splits: { userId: string; sharePaise: bigint }[];
  idempotencyKey: string;
}

function mapError(err: unknown): never {
  const msg = err instanceof Error ? err.message : "";
  if (/already corrected/.test(msg)) throw new LedgerError("already_corrected");
  if (/entry is cancelled/.test(msg)) throw new LedgerError("cancelled");
  if (/entry not found/.test(msg)) throw new LedgerError("not_found");
  if (/not in this group|appears twice/.test(msg)) throw new LedgerError("bad_person");
  if (/does not add up|needs a split/.test(msg)) throw new LedgerError("split_mismatch");
  if (/in the future/.test(msg)) throw new LedgerError("future_date");
  throw err;
}

export async function recordEntry(userId: string, groupId: string, input: EntryInput): Promise<string> {
  const splits = JSON.stringify(input.splits.map((s) => ({ user_id: s.userId, share_paise: s.sharePaise.toString() })));
  try {
    return await withUser(userId, async (tx) => {
      const [row] = await tx<{ entry_id: string }[]>`
        SELECT entry_id FROM app_record_ledger_entry(
          ${groupId}, ${input.kind}, ${input.correctsEntryId}, false, ${input.reason}, ${input.occurredOn},
          ${input.category}, ${input.description}, ${input.note}, ${input.amountPaise.toString()}, ${input.paidBy},
          ${input.paidTo}, ${splits}::text::jsonb, ${input.idempotencyKey})`;
      return row.entry_id;
    });
  } catch (err) {
    mapError(err);
  }
}

export async function cancelEntry(userId: string, groupId: string, entryId: string, reason: string, idempotencyKey: string): Promise<string> {
  try {
    return await withUser(userId, async (tx) => {
      const [row] = await tx<{ entry_id: string }[]>`
        SELECT entry_id FROM app_record_ledger_entry(
          ${groupId}, NULL, ${entryId}, true, ${reason}, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ${idempotencyKey})`;
      return row.entry_id;
    });
  } catch (err) {
    mapError(err);
  }
}

/** Export is audited (who and when, never what). */
export async function auditLedgerExport(userId: string, groupId: string, format: "csv" | "statement", requestId: string) {
  await withUser(userId, (tx) => tx`
    INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
    VALUES (${userId}, ${groupId}, ${format === "csv" ? "ledger.export" : "ledger.statement"}, 'group', ${groupId}, ${requestId})`);
}
