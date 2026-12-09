import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { appRole, makeUser, owner, resetDb } from "../support/db";
import { acceptRequiredNotices, hasRequiredConsents, listConsents, NOTICES } from "@/server/consent";
import { requestAccountDeletion } from "@/server/account";

describe("consent records", () => {
  beforeEach(resetDb);

  it("records purpose, version and time, and is idempotent", async () => {
    const u = await makeUser("c@example.com");
    expect(await hasRequiredConsents(u)).toBe(false);
    await acceptRequiredNotices(u, "Chitra", "req-1");
    await acceptRequiredNotices(u, "Chitra", "req-2");
    expect(await hasRequiredConsents(u)).toBe(true);
    const records = await listConsents(u);
    expect(records).toHaveLength(2);
    expect(records.map((r) => r.noticeVersion)).toEqual([
      NOTICES.terms_of_service.version,
      NOTICES.privacy_notice.version,
    ]);
    expect(records.every((r) => r.grantedAt instanceof Date && r.withdrawnAt === null)).toBe(true);
  });

  it("requires acceptance again when a notice version changes", async () => {
    const u = await makeUser("v@example.com");
    await acceptRequiredNotices(u, "V", "r");
    await owner`UPDATE consents SET notice_version = 'older' WHERE purpose = 'privacy_notice'`;
    expect(await hasRequiredConsents(u)).toBe(false);
  });

  it("treats a withdrawn consent as not given, without deleting the record", async () => {
    const u = await makeUser("w@example.com");
    await acceptRequiredNotices(u, "W", "r");
    await appRole.begin(async (tx) => {
      await tx`SELECT set_config('app.user_id', ${u}, true)`;
      await tx`UPDATE consents SET withdrawn_at = now() WHERE user_id = ${u} AND purpose = 'privacy_notice'`;
    });
    expect(await hasRequiredConsents(u)).toBe(false);
    const [{ n }] = await owner`SELECT count(*)::int AS n FROM consents WHERE user_id = ${u}`;
    expect(n).toBe(2);
  });

  it("cannot read or create another user's consents", async () => {
    const a = await makeUser("a@example.com");
    const b = await makeUser("b@example.com");
    await acceptRequiredNotices(a, "A", "r");
    const result = await appRole.begin(async (tx) => {
      await tx`SELECT set_config('app.user_id', ${b}, true)`;
      return tx`SELECT 1 FROM consents WHERE user_id = ${a}`;
    });
    expect(result.length).toBe(0);
    await expect(
      appRole.begin(async (tx) => {
        await tx`SELECT set_config('app.user_id', ${b}, true)`;
        await tx`INSERT INTO consents (user_id, purpose, notice_version) VALUES (${a}, 'privacy_notice', 'x')`;
      }),
    ).rejects.toThrow(/row-level security/);
  });

  it("records an account deletion request with an audit event", async () => {
    const u = await makeUser("d@example.com");
    await requestAccountDeletion(u, "req");
    const [row] = await owner`SELECT deletion_requested_at FROM users WHERE id = ${u}`;
    expect(row.deletion_requested_at).toBeInstanceOf(Date);
    const [a] = await owner`SELECT action FROM audit_events WHERE actor_id = ${u}`;
    expect(a.action).toBe("account.deletion_requested");
  });
});

afterAll(async () => {
  await owner.end();
  await appRole.end();
});
