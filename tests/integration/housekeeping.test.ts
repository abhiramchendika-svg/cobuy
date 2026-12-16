import { beforeEach, expect, it } from "vitest";
import { idemKey, makeUser, owner, resetDb } from "../support/db";
import { asApp } from "../support/app";

beforeEach(resetDb);

it("removes only expired security data and keeps everything else", async () => {
  const u = await makeUser("a@example.com", "Anil");
  await owner`INSERT INTO login_tokens (email, token_hash, expires_at) VALUES
              ('a@example.com', 'old', now() - interval '3 days'), ('a@example.com', 'fresh', now() + interval '10 minutes')`;
  await owner`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES
              ('old', ${u}, now() - interval '10 days'), ('live', ${u}, now() + interval '10 days')`;
  await owner`INSERT INTO rate_limit_hits (bucket, hit_at) VALUES ('b', now() - interval '3 days'), ('b', now())`;
  await owner`INSERT INTO idempotency_keys (user_id, key, action, created_at) VALUES
              (${u}, ${idemKey()}, 'x', now() - interval '40 days'), (${u}, ${idemKey()}, 'x', now())`;
  const [row] = await asApp(u, (tx) => tx`SELECT * FROM app_housekeeping()`);
  expect(row).toEqual({ login_tokens: 1, sessions: 1, rate_limit_hits: 1, idempotency_keys: 1 });
  expect((await owner`SELECT token_hash FROM login_tokens`).map((r) => r.token_hash)).toEqual(["fresh"]);
  expect((await owner`SELECT token_hash FROM sessions`).map((r) => r.token_hash)).toEqual(["live"]);
  expect(await owner`SELECT 1 FROM users WHERE id = ${u}`).toHaveLength(1);
  // The app role can't delete these tables itself.
  await expect(asApp(u, (tx) => tx`DELETE FROM sessions`)).rejects.toThrow(/permission denied/);
});
