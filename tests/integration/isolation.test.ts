import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { appRole, idemKey, makeUser, owner, resetDb } from "../support/db";
import {
  createGroup,
  getGroup,
  GroupActionError,
  leaveGroup,
  listGroupActivity,
  listMembers,
  listMyGroups,
} from "@/server/groups";
import { withUser } from "@/server/db";

const MARKET = "in-tg-hyderabad";

async function asApp<T>(userId: string | null, fn: (tx: typeof appRole) => Promise<T>) {
  return appRole.begin(async (tx) => {
    await tx`SELECT set_config('app.user_id', ${userId ?? ""}, true)`;
    return fn(tx as unknown as typeof appRole);
  });
}

describe("cross-group isolation", () => {
  let alice: string, bob: string, groupA: string, groupB: string;

  beforeEach(async () => {
    await resetDb();
    alice = await makeUser("alice@example.com", "Alice");
    bob = await makeUser("bob@example.com", "Bob");
    groupA = await createGroup(alice, { name: "Alice home", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
    groupB = await createGroup(bob, { name: "Bob home", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
  });

  it("lists only the caller's groups", async () => {
    expect((await listMyGroups(alice)).map((g) => g.id)).toEqual([groupA]);
    expect((await listMyGroups(bob)).map((g) => g.id)).toEqual([groupB]);
  });

  it("returns nothing for another group's id via the data access layer", async () => {
    expect(await getGroup(bob, groupA)).toBeNull();
    expect(await listMembers(bob, groupA)).toBeNull();
    expect(await listGroupActivity(bob, groupA)).toEqual([]);
  });

  it("row-level security hides other groups even when app checks are bypassed", async () => {
    const counts = await asApp(bob, async (tx) => ({
      groups: (await tx`SELECT id FROM groups WHERE id = ${groupA}`).length,
      memberships: (await tx`SELECT 1 FROM memberships WHERE group_id = ${groupA}`).length,
      audit: (await tx`SELECT 1 FROM audit_events WHERE group_id = ${groupA}`).length,
      allGroups: (await tx`SELECT id FROM groups`).length,
      otherUser: (await tx`SELECT 1 FROM users WHERE id = ${alice}`).length,
    }));
    expect(counts).toEqual({ groups: 0, memberships: 0, audit: 0, allGroups: 1, otherUser: 0 });
  });

  it("returns no group data at all without a user context", async () => {
    const rows = await asApp(null, async (tx) => ({
      groups: (await tx`SELECT 1 FROM groups`).length,
      memberships: (await tx`SELECT 1 FROM memberships`).length,
      users: (await tx`SELECT 1 FROM users`).length,
      markets: (await tx`SELECT 1 FROM markets`).length,
    }));
    expect(rows).toEqual({ groups: 0, memberships: 0, users: 0, markets: 0 });
  });

  it("cannot rename another group", async () => {
    const updated = await asApp(bob, (tx) => tx`UPDATE groups SET name = 'pwned' WHERE id = ${groupA}`);
    expect(updated.count).toBe(0);
    const [g] = await owner`SELECT name FROM groups WHERE id = ${groupA}`;
    expect(g.name).toBe("Alice home");
  });

  it("cannot insert itself into another group's memberships", async () => {
    await expect(
      asApp(bob, (tx) => tx`INSERT INTO memberships (group_id, user_id, role) VALUES (${groupA}, ${bob}, 'owner')`),
    ).rejects.toThrow(/permission denied/);
  });

  it("cannot write audit events into another group or as another user", async () => {
    await expect(
      asApp(bob, (tx) => tx`INSERT INTO audit_events (actor_id, group_id, action) VALUES (${bob}, ${groupA}, 'x.y')`),
    ).rejects.toThrow(/row-level security/);
    await expect(
      asApp(bob, (tx) => tx`INSERT INTO audit_events (actor_id, action) VALUES (${alice}, 'x.y')`),
    ).rejects.toThrow(/row-level security/);
  });

  it("cannot leave a group it does not belong to", async () => {
    await expect(leaveGroup(bob, groupA)).rejects.toBeInstanceOf(GroupActionError);
  });

  it("loses access after leaving", async () => {
    await owner`INSERT INTO memberships (group_id, user_id, role) VALUES (${groupA}, ${bob}, 'member')`;
    expect(await getGroup(bob, groupA)).not.toBeNull();
    await leaveGroup(bob, groupA);
    expect(await getGroup(bob, groupA)).toBeNull();
    expect(await listMembers(bob, groupA)).toBeNull();
  });

  it("shows members' names only to people who share an active group", async () => {
    await owner`INSERT INTO memberships (group_id, user_id, role) VALUES (${groupA}, ${bob}, 'member')`;
    const seen = await asApp(bob, (tx) => tx`SELECT display_name FROM users WHERE id = ${alice}`);
    expect(seen.map((r) => r.display_name)).toEqual(["Alice"]);
    const carol = await makeUser("carol@example.com", "Carol");
    const notSeen = await asApp(carol, (tx) => tx`SELECT 1 FROM users WHERE id = ${alice}`);
    expect(notSeen.length).toBe(0);
  });
});

describe("least privilege for the app role", () => {
  beforeEach(resetDb);

  it("has no direct access to auth tables", async () => {
    for (const table of ["login_tokens", "sessions", "rate_limit_hits", "schema_migrations"]) {
      await expect(asApp(null, (tx) => tx.unsafe(`SELECT 1 FROM ${table}`))).rejects.toThrow(/permission denied/);
    }
  });

  it("cannot delete or rewrite audit history", async () => {
    const u = await makeUser("dave@example.com");
    await createGroup(u, { name: "G", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
    await expect(asApp(u, (tx) => tx`DELETE FROM audit_events`)).rejects.toThrow(/permission denied/);
    await expect(asApp(u, (tx) => tx`UPDATE audit_events SET action = 'x.y'`)).rejects.toThrow(/permission denied/);
  });

  it("cannot delete groups or memberships", async () => {
    const u = await makeUser("erin@example.com");
    const g = await createGroup(u, { name: "G", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
    await expect(asApp(u, (tx) => tx`DELETE FROM groups WHERE id = ${g}`)).rejects.toThrow(/permission denied/);
    await expect(asApp(u, (tx) => tx`DELETE FROM memberships WHERE group_id = ${g}`)).rejects.toThrow(/permission denied/);
  });

  it("cannot promote itself to owner", async () => {
    const o = await makeUser("owner@example.com");
    const m = await makeUser("member@example.com");
    const g = await createGroup(o, { name: "G", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
    await owner`INSERT INTO memberships (group_id, user_id, role) VALUES (${g}, ${m}, 'member')`;
    await expect(
      asApp(m, (tx) => tx`UPDATE memberships SET role = 'owner' WHERE group_id = ${g} AND user_id = ${m}`),
    ).rejects.toThrow(/permission denied/);
  });

  it("rejects a malformed user id before touching the database", async () => {
    await expect(withUser("' OR 1=1 --", async () => 1)).rejects.toThrow(/user id/);
  });
});

afterAll(async () => {
  await owner.end();
  await appRole.end();
});
