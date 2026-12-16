import { beforeEach, describe, expect, it } from "vitest";
import { idemKey, makeUser, owner, resetDb } from "../support/db";
import { asApp } from "../support/app";
import { createGroup, removeMember } from "@/server/groups";
import { acceptInvitation, createInvitation } from "@/server/invitations";
import { auditLedgerExport, cancelEntry, getLedger, LedgerError, recordEntry, type EntryInput } from "@/server/ledger";
import { confirmDeed, DeedError, getDeed, recordDeed, withdrawDeedConfirmation, type DeedInput } from "@/server/deed";
import { splitEqually } from "@/lib/ledger";

const MARKET = "in-tg-hyderabad";
let a: string, b: string, c: string, outsider: string, groupId: string, otherGroup: string;

async function join(userId: string) {
  const { link } = await createInvitation(a, groupId, { invitedEmail: null, label: null, idempotencyKey: idemKey() });
  await acceptInvitation(userId, /#token=(.+)$/.exec(link!)![1]);
}

beforeEach(async () => {
  await resetDb();
  a = await makeUser("a@example.com", "Anil");
  b = await makeUser("b@example.com", "Bina");
  c = await makeUser("c@example.com", "Chitra");
  outsider = await makeUser("o@example.com", "Omar");
  groupId = await createGroup(a, { name: "G", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
  otherGroup = await createGroup(outsider, { name: "Other", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
  await join(b);
  await join(c);
});

const expense = (over: Partial<EntryInput> = {}): EntryInput => ({
  kind: "expense",
  correctsEntryId: null,
  reason: null,
  occurredOn: "2026-12-01",
  category: "maintenance",
  description: "December maintenance",
  note: null,
  amountPaise: 300_001n,
  paidBy: a,
  paidTo: null,
  splits: splitEqually(300_001n, [a, b, c]),
  idempotencyKey: idemKey(),
  ...over,
});

describe("ledger", () => {
  it("records an expense with an exact split and works out who owes whom", async () => {
    await recordEntry(a, groupId, expense());
    const view = (await getLedger(b, groupId))!;
    expect(view.items).toHaveLength(1);
    expect(view.items[0].current.splits.map((s) => s.sharePaise)).toEqual([100_001n, 100_000n, 100_000n]);
    const net = Object.fromEntries(view.balances.map((x) => [view.people.get(x.userId)!.name, x.net]));
    expect(net).toEqual({ Anil: 200_000n, Bina: -100_000n, Chitra: -100_000n });
    expect(view.settle).toEqual([
      { from: b, to: a, amount: 100_000n },
      { from: c, to: a, amount: 100_000n },
    ]);
    expect(view.totals.expenses).toBe(300_001n);
  });

  it("counts repayments, and settles to zero", async () => {
    await recordEntry(a, groupId, expense({ amountPaise: 200_000n, splits: splitEqually(200_000n, [a, b]) }));
    await recordEntry(b, groupId, expense({ kind: "repayment", category: null, description: "Paid Anil back", paidBy: b, paidTo: a, amountPaise: 200_000n, splits: [] }));
    // Bina owed ₹1,000 but repaid ₹2,000, so Anil now owes her ₹1,000.
    let view = (await getLedger(a, groupId))!;
    expect(view.balances.find((x) => x.userId === b)!.net).toBe(100_000n);
    const last = view.items.find((i) => i.current.kind === "repayment")!;
    await recordEntry(b, groupId, {
      ...expense({ kind: "repayment", category: null, description: "Paid Anil back", paidBy: b, paidTo: a, splits: [] }),
      amountPaise: 100_000n,
      correctsEntryId: last.current.id,
      reason: "Typed the wrong amount",
    });
    view = (await getLedger(a, groupId))!;
    expect(view.balances.every((x) => x.net === 0n)).toBe(true);
    expect(view.settle).toEqual([]);
  });

  it("is append-only: the app role can't insert, update or delete rows directly", async () => {
    const id = await recordEntry(a, groupId, expense());
    await expect(asApp(a, (tx) => tx`UPDATE ledger_entries SET amount_paise = 1 WHERE id = ${id}`)).rejects.toThrow(/permission denied/);
    await expect(asApp(a, (tx) => tx`DELETE FROM ledger_entries WHERE id = ${id}`)).rejects.toThrow(/permission denied/);
    await expect(asApp(a, (tx) => tx`UPDATE ledger_splits SET share_paise = 0`)).rejects.toThrow(/permission denied/);
    await expect(
      asApp(a, (tx) => tx`INSERT INTO ledger_entries (group_id, kind, occurred_on, category, description, amount_paise, paid_by, created_by, idempotency_key)
                          VALUES (${groupId}, 'expense', '2026-12-01', 'other', 'x', 1, ${a}, ${a}, ${idemKey()})`),
    ).rejects.toThrow(/permission denied/);
    // Even the table owner can't rewrite history.
    await expect(owner`UPDATE ledger_entries SET amount_paise = 1 WHERE id = ${id}`).rejects.toThrow(/append-only/);
  });

  it("keeps every version: corrections and cancellations are new rows with a reason", async () => {
    const id = await recordEntry(a, groupId, expense());
    const fixed = await recordEntry(b, groupId, { ...expense({ amountPaise: 300_000n, splits: splitEqually(300_000n, [a, b, c]) }), correctsEntryId: id, reason: "Receipt says ₹3,000" });
    await cancelEntry(c, groupId, fixed, "Society refunded it", idemKey());
    const view = (await getLedger(a, groupId))!;
    expect(view.items).toHaveLength(1);
    const item = view.items[0];
    expect(item.history.map((v) => [v.amountPaise, v.isVoid, v.correctionReason])).toEqual([
      [300_001n, false, null],
      [300_000n, false, "Receipt says ₹3,000"],
      [300_000n, true, "Society refunded it"],
    ]);
    expect(item.current.isVoid).toBe(true);
    expect(item.current.splits).toHaveLength(3);
    expect(view.balances.every((x) => x.net === 0n)).toBe(true);
    const audit = await owner<{ action: string }[]>`SELECT action FROM audit_events WHERE group_id = ${groupId} AND action LIKE 'ledger.%' ORDER BY id`;
    expect(audit.map((r) => r.action)).toEqual(["ledger.record", "ledger.correct", "ledger.cancel"]);
  });

  it("refuses to correct an old version, a cancelled entry, or change its type", async () => {
    const id = await recordEntry(a, groupId, expense());
    await recordEntry(a, groupId, { ...expense(), correctsEntryId: id, reason: "Fix" });
    await expect(recordEntry(b, groupId, { ...expense(), correctsEntryId: id, reason: "Fix again" })).rejects.toEqual(new LedgerError("already_corrected"));
    const v = (await getLedger(a, groupId))!.items[0].current.id;
    await expect(
      recordEntry(a, groupId, { ...expense({ kind: "repayment", category: null, paidTo: b, splits: [] }), correctsEntryId: v, reason: "x" }),
    ).rejects.toThrow(/keeps the entry type/);
    const cancelled = await cancelEntry(a, groupId, v, "Duplicate", idemKey());
    await expect(recordEntry(a, groupId, { ...expense(), correctsEntryId: cancelled, reason: "Undo" })).rejects.toEqual(new LedgerError("cancelled"));
    await expect(recordEntry(a, groupId, { ...expense(), correctsEntryId: v, reason: "  " })).rejects.toThrow();
  });

  it("checks splits, people and dates", async () => {
    await expect(recordEntry(a, groupId, expense({ splits: [{ userId: a, sharePaise: 1n }] }))).rejects.toEqual(new LedgerError("split_mismatch"));
    await expect(recordEntry(a, groupId, expense({ splits: splitEqually(300_001n, [a, outsider]) }))).rejects.toEqual(new LedgerError("bad_person"));
    await expect(recordEntry(a, groupId, expense({ paidBy: outsider }))).rejects.toEqual(new LedgerError("bad_person"));
    await expect(
      recordEntry(a, groupId, expense({ splits: [{ userId: a, sharePaise: 300_001n }, { userId: a, sharePaise: 0n }] })),
    ).rejects.toEqual(new LedgerError("bad_person"));
    await expect(recordEntry(a, groupId, expense({ occurredOn: "2999-01-01" }))).rejects.toEqual(new LedgerError("future_date"));
    await expect(recordEntry(a, groupId, expense({ kind: "repayment", category: null, paidTo: a, splits: [] }))).rejects.toThrow();
    expect((await getLedger(a, groupId))!.items).toHaveLength(0);
  });

  it("records a double-tapped submission once", async () => {
    const key = idemKey();
    const [x, y] = await Promise.allSettled([recordEntry(a, groupId, expense({ idempotencyKey: key })), recordEntry(a, groupId, expense({ idempotencyKey: key }))]);
    const ids = [x, y].filter((r) => r.status === "fulfilled").map((r) => (r as PromiseFulfilledResult<string>).value);
    expect(new Set(ids).size).toBe(1);
    expect(await recordEntry(a, groupId, expense({ idempotencyKey: key }))).toBe(ids[0]);
    expect((await getLedger(a, groupId))!.items).toHaveLength(1);
  });

  it("is invisible and closed to outsiders and former members, but keeps their old entries", async () => {
    await recordEntry(c, groupId, expense({ paidBy: c }));
    expect(await getLedger(outsider, groupId)).toBeNull();
    expect(await asApp(outsider, (tx) => tx`SELECT * FROM ledger_entries`)).toHaveLength(0);
    expect(await asApp(outsider, (tx) => tx`SELECT * FROM ledger_splits`)).toHaveLength(0);
    await expect(recordEntry(outsider, groupId, expense({ paidBy: outsider, splits: [{ userId: outsider, sharePaise: 300_001n }] }))).rejects.toThrow(/not a member/);
    // An entry id from another group can't be corrected through this one.
    const foreign = await recordEntry(outsider, otherGroup, expense({ paidBy: outsider, splits: [{ userId: outsider, sharePaise: 300_001n }] }));
    await expect(recordEntry(a, groupId, { ...expense(), correctsEntryId: foreign, reason: "x" })).rejects.toEqual(new LedgerError("not_found"));
    await expect(cancelEntry(a, groupId, foreign, "x", idemKey())).rejects.toEqual(new LedgerError("not_found"));

    await removeMember(a, groupId, c);
    expect(await getLedger(c, groupId)).toBeNull();
    const view = (await getLedger(a, groupId))!;
    expect(view.items).toHaveLength(1);
    expect(view.people.get(c)).toMatchObject({ name: "Chitra", active: false });
    expect(view.balances.find((x) => x.userId === c)!.net).toBe(200_001n);
  });

  it("filters by date and audits exports without amounts", async () => {
    await recordEntry(a, groupId, expense({ occurredOn: "2026-10-01" }));
    await recordEntry(a, groupId, expense({ occurredOn: "2026-11-15" }));
    const view = (await getLedger(a, groupId, { from: "2026-11-01", to: "2026-11-30" }))!;
    expect(view.items.map((i) => i.current.occurredOn)).toEqual(["2026-11-15"]);
    await auditLedgerExport(a, groupId, "csv", "req-1");
    const [row] = await owner`SELECT action, target_type, request_id FROM audit_events WHERE action = 'ledger.export'`;
    expect(row).toEqual({ action: "ledger.export", target_type: "group", request_id: "req-1" });
  });
});

describe("deed shares", () => {
  const deed = (over: Partial<DeedInput> = {}): DeedInput => ({
    replacesId: null,
    deedReference: "Document 1234/2026, SRO Gandipet",
    registeredOn: "2026-11-20",
    hasOutsideOwners: false,
    note: null,
    shares: [
      { userId: a, share: { n: 1n, d: 2n } },
      { userId: b, share: { n: 1n, d: 3n } },
      { userId: c, share: { n: 1n, d: 6n } },
    ],
    idempotencyKey: idemKey(),
    ...over,
  });

  it("are proposed by one member and confirmed by the others", async () => {
    const id = await recordDeed(a, groupId, deed());
    let view = (await getDeed(b, groupId))!;
    expect(view.current?.id).toBe(id);
    expect(view.current?.shares.map((s) => `${s.name} ${s.share.n}/${s.share.d}`)).toEqual(["Anil 1/2", "Bina 1/3", "Chitra 1/6"]);
    expect(view.current?.confirmations.map((x) => x.name)).toEqual(["Anil"]);
    expect(view.waitingFor.map((x) => x.name)).toEqual(["Bina", "Chitra"]);
    await confirmDeed(b, groupId, id, "t");
    await confirmDeed(c, groupId, id, "t");
    view = (await getDeed(a, groupId))!;
    expect(view.waitingFor).toEqual([]);
    await withdrawDeedConfirmation(c, groupId, id, "t");
    expect((await getDeed(a, groupId))!.waitingFor.map((x) => x.name)).toEqual(["Chitra"]);
  });

  it("must add up to the whole property, unless others outside the group own the rest", async () => {
    await expect(recordDeed(a, groupId, deed({ shares: [{ userId: a, share: { n: 1n, d: 2n } }, { userId: b, share: { n: 1n, d: 3n } }] }))).rejects.toEqual(
      new DeedError("bad_total"),
    );
    await expect(recordDeed(a, groupId, deed({ hasOutsideOwners: true }))).rejects.toEqual(new DeedError("bad_total"));
    const id = await recordDeed(a, groupId, deed({ hasOutsideOwners: true, shares: [{ userId: a, share: { n: 1n, d: 2n } }] }));
    expect((await getDeed(a, groupId))!.current?.id).toBe(id);
    await expect(recordDeed(a, groupId, deed({ replacesId: id, shares: [{ userId: outsider, share: { n: 1n, d: 1n } }] }))).rejects.toEqual(
      new DeedError("bad_person"),
    );
    await expect(recordDeed(a, groupId, deed({ replacesId: id, registeredOn: "2999-01-01" }))).rejects.toEqual(new DeedError("future_date"));
  });

  it("are corrected by a new record that replaces the current one, never edited", async () => {
    const first = await recordDeed(a, groupId, deed());
    await confirmDeed(b, groupId, first, "t");
    await expect(recordDeed(b, groupId, deed())).rejects.toEqual(new DeedError("stale"));
    const second = await recordDeed(b, groupId, deed({ replacesId: first, shares: [{ userId: a, share: { n: 1n, d: 2n } }, { userId: b, share: { n: 1n, d: 2n } }] }));
    await expect(recordDeed(c, groupId, deed({ replacesId: first }))).rejects.toEqual(new DeedError("stale"));
    const view = (await getDeed(a, groupId))!;
    expect(view.current?.id).toBe(second);
    expect(view.current?.confirmations.map((x) => x.name)).toEqual(["Bina"]);
    expect(view.previous.map((r) => r.id)).toEqual([first]);
    // Old records can't be confirmed any more.
    await expect(confirmDeed(c, groupId, first, "t")).rejects.toEqual(new DeedError("not_current"));
    await expect(owner`UPDATE deed_records SET deed_reference = 'x'`).rejects.toThrow(/append-only/);
    await expect(asApp(a, (tx) => tx`UPDATE deed_shares SET numerator = 1`)).rejects.toThrow(/permission denied/);
  });

  it("are never touched by ledger writes, and stay private to the group", async () => {
    const id = await recordDeed(a, groupId, deed());
    const before = await owner`SELECT * FROM deed_shares ORDER BY user_id`;
    await recordEntry(a, groupId, expense({ amountPaise: 900_000n, splits: [{ userId: a, sharePaise: 900_000n }] }));
    await recordEntry(b, groupId, expense({ paidBy: b }));
    expect(await owner`SELECT * FROM deed_shares ORDER BY user_id`).toEqual(before);
    expect((await getDeed(a, groupId))!.current?.id).toBe(id);

    expect(await getDeed(outsider, groupId)).toBeNull();
    expect(await asApp(outsider, (tx) => tx`SELECT * FROM deed_records`)).toHaveLength(0);
    await expect(confirmDeed(outsider, groupId, id, "t")).rejects.toEqual(new DeedError("not_current"));
    await expect(recordDeed(outsider, groupId, deed({ replacesId: id }))).rejects.toThrow(/not a member/);
    // A record id can't be confirmed through another group.
    await expect(confirmDeed(outsider, otherGroup, id, "t")).rejects.toEqual(new DeedError("not_current"));
  });
});
