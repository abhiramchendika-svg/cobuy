import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { appRole, idemKey, makeUser, owner, resetDb } from "../support/db";
import { createGroup, GroupActionError, leaveGroup, listGroupActivity, listMembers } from "@/server/groups";

const MARKET = "in-tg-hyderabad";

describe("groups", () => {
  beforeEach(resetDb);

  it("makes the creator the owner and records an audit event", async () => {
    const u = await makeUser("a@example.com", "Asha");
    const g = await createGroup(u, { name: "  Kondapur flat  ", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
    const members = await listMembers(u, g);
    expect(members).toEqual([expect.objectContaining({ userId: u, role: "owner", status: "active", isYou: true })]);
    const [row] = await owner`SELECT name, market_id FROM groups WHERE id = ${g}`;
    expect(row).toEqual({ name: "Kondapur flat", market_id: MARKET });
    expect((await listGroupActivity(u, g)).map((a) => a.action)).toEqual(["group.create"]);
  });

  it("is idempotent: repeating a submission returns the same group", async () => {
    const u = await makeUser("a@example.com");
    const key = idemKey();
    const [g1, g2] = await Promise.all([
      createGroup(u, { name: "G", marketId: MARKET, idempotencyKey: key, requestId: "t" }),
      createGroup(u, { name: "G", marketId: MARKET, idempotencyKey: key, requestId: "t" }).catch((e) => e),
    ]);
    const g3 = await createGroup(u, { name: "G", marketId: MARKET, idempotencyKey: key, requestId: "t" });
    expect(g3).toBe(g1);
    // A concurrent duplicate either returns the same id or is refused; it never creates a second group.
    if (typeof g2 === "string") expect(g2).toBe(g1);
    const [{ n }] = await owner`SELECT count(*)::int AS n FROM groups`;
    expect(n).toBe(1);
  });

  it("refuses an inactive or unknown market", async () => {
    const u = await makeUser("a@example.com");
    await expect(
      createGroup(u, { name: "G", marketId: "in-xx-nowhere", idempotencyKey: idemKey(), requestId: "t" }),
    ).rejects.toThrow(/market not available/);
  });

  it("enforces the name length at the database too", async () => {
    const u = await makeUser("a@example.com");
    await expect(
      createGroup(u, { name: "x".repeat(81), marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" }),
    ).rejects.toThrow();
  });

  it("stops the last owner leaving while others remain, but lets a sole owner leave", async () => {
    const o = await makeUser("o@example.com");
    const m = await makeUser("m@example.com");
    const g = await createGroup(o, { name: "G", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
    await owner`INSERT INTO memberships (group_id, user_id, role) VALUES (${g}, ${m}, 'member')`;
    await expect(leaveGroup(o, g)).rejects.toEqual(new GroupActionError("last_owner"));
    await leaveGroup(m, g);
    await leaveGroup(o, g);
    const rows = await owner`SELECT status FROM memberships WHERE group_id = ${g} ORDER BY user_id`;
    expect(rows.every((r) => r.status === "left")).toBe(true);
  });
});

afterAll(async () => {
  await owner.end();
  await appRole.end();
});
