import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { appRole, owner, resetDb, sha256 } from "../support/db";
import { completeSignIn, requestMagicLink } from "@/server/auth/magic-link";
import { setEmailSenderForTests, type EmailMessage } from "@/server/email";
import { randomToken } from "@/server/crypto";
import { anonymous } from "@/server/db";

let outbox: EmailMessage[] = [];

function tokenFrom(message: EmailMessage): string {
  const m = /#token=([A-Za-z0-9_-]{43})/.exec(message.text);
  if (!m) throw new Error("no token in email");
  return m[1];
}

async function sessionUser(sessionToken: string) {
  return anonymous(async (tx) => {
    const [r] = await tx<{ u: string | null }[]>`SELECT auth_session_user(${sha256(sessionToken)}) AS u`;
    return r.u;
  });
}

describe("magic-link sign-in", () => {
  beforeEach(async () => {
    await resetDb();
    outbox = [];
    setEmailSenderForTests({ send: async (m) => void outbox.push(m) });
  });
  afterEach(() => setEmailSenderForTests(undefined));

  it("sends a link, signs in once, and creates the user", async () => {
    expect(await requestMagicLink("new@example.com", "1.1.1.1")).toEqual({ ok: true });
    expect(outbox).toHaveLength(1);
    expect(outbox[0].to).toBe("new@example.com");
    const token = tokenFrom(outbox[0]);
    const session = randomToken();
    const userId = await completeSignIn(token, session);
    expect(userId).toMatch(/^[0-9a-f-]{36}$/);
    expect(await sessionUser(session)).toBe(userId);
    // Second use of the same link fails.
    expect(await completeSignIn(token, randomToken())).toBeNull();
  });

  it("stores only hashes of tokens", async () => {
    await requestMagicLink("hash@example.com", "1.1.1.1");
    const token = tokenFrom(outbox[0]);
    const session = randomToken();
    await completeSignIn(token, session);
    const [lt] = await owner`SELECT token_hash FROM login_tokens`;
    const [s] = await owner`SELECT token_hash FROM sessions`;
    expect(lt.token_hash).toBe(sha256(token));
    expect(s.token_hash).toBe(sha256(session));
    const dump = JSON.stringify(await owner`SELECT * FROM login_tokens, sessions`);
    expect(dump).not.toContain(token);
    expect(dump).not.toContain(session);
  });

  it("rejects expired links", async () => {
    await requestMagicLink("late@example.com", "1.1.1.1");
    await owner`UPDATE login_tokens SET expires_at = now() - interval '1 second'`;
    expect(await completeSignIn(tokenFrom(outbox[0]), randomToken())).toBeNull();
  });

  it("rejects unknown links", async () => {
    expect(await completeSignIn(randomToken(), randomToken())).toBeNull();
  });

  it("signs an existing user into the same account", async () => {
    await requestMagicLink("same@example.com", "1.1.1.1");
    const first = await completeSignIn(tokenFrom(outbox[0]), randomToken());
    await requestMagicLink("same@example.com", "1.1.1.1");
    const second = await completeSignIn(tokenFrom(outbox[1]), randomToken());
    expect(second).toBe(first);
  });

  it("rate-limits repeated requests per email address", async () => {
    for (let i = 0; i < 5; i++) {
      expect(await requestMagicLink("spam@example.com", `10.0.0.${i}`)).toEqual({ ok: true });
    }
    expect(await requestMagicLink("spam@example.com", "10.0.0.99")).toEqual({ ok: false, reason: "rate_limited" });
    expect(outbox).toHaveLength(5);
  });

  it("rate-limits repeated requests per IP address", async () => {
    for (let i = 0; i < 30; i++) await requestMagicLink(`u${i}@example.com`, "9.9.9.9");
    expect(await requestMagicLink("one-more@example.com", "9.9.9.9")).toEqual({ ok: false, reason: "rate_limited" });
  });

  it("stores rate-limit keys hashed, not as raw IPs or emails", async () => {
    await requestMagicLink("private@example.com", "203.0.113.7");
    const rows = await owner<{ bucket: string }[]>`SELECT bucket FROM rate_limit_hits`;
    const all = rows.map((r) => r.bucket).join(" ");
    expect(all).not.toContain("203.0.113.7");
    expect(all).not.toContain("private@example.com");
  });
});

describe("sessions", () => {
  beforeEach(async () => {
    await resetDb();
    outbox = [];
    setEmailSenderForTests({ send: async (m) => void outbox.push(m) });
  });

  async function signIn(email: string) {
    await requestMagicLink(email, "1.1.1.1");
    const session = randomToken();
    const userId = (await completeSignIn(tokenFrom(outbox.at(-1)!), session))!;
    return { userId, session };
  }

  it("expires sessions idle for more than 7 days", async () => {
    const { session } = await signIn("idle@example.com");
    await owner`UPDATE sessions SET last_seen_at = now() - interval '8 days'`;
    expect(await sessionUser(session)).toBeNull();
  });

  it("expires sessions past their absolute lifetime", async () => {
    const { session } = await signIn("old@example.com");
    await owner`UPDATE sessions SET expires_at = now() - interval '1 second'`;
    expect(await sessionUser(session)).toBeNull();
  });

  it("revokes one session or all of a user's sessions", async () => {
    const a = await signIn("multi@example.com");
    const b = await signIn("multi@example.com");
    await anonymous((tx) => tx`SELECT auth_revoke_session(${sha256(a.session)})`);
    expect(await sessionUser(a.session)).toBeNull();
    expect(await sessionUser(b.session)).toBe(b.userId);

    const c = await signIn("multi@example.com");
    await appRole.begin(async (tx) => {
      await tx`SELECT set_config('app.user_id', ${c.userId}, true)`;
      await tx`SELECT auth_revoke_all_sessions()`;
    });
    expect(await sessionUser(b.session)).toBeNull();
    expect(await sessionUser(c.session)).toBeNull();
  });

  it("refuses sign-out-everywhere without a user context", async () => {
    await expect(anonymous((tx) => tx`SELECT auth_revoke_all_sessions()`)).rejects.toThrow(/not signed in/);
  });
});

afterAll(async () => {
  await owner.end();
  await appRole.end();
});
