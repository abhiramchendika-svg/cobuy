import postgres from "postgres";
import { randomBytes, createHash } from "node:crypto";

/**
 * Owner connection for test setup and assertions only (truncation, inspecting auth
 * tables). Application code under test always uses the app role.
 */
export const owner = postgres(process.env.TEST_OWNER_DATABASE_URL!, { max: 2, onnotice: () => {} });

/** The raw app-role connection, for probing what RLS allows without app helpers. */
export const appRole = postgres(process.env.DATABASE_URL!, { max: 2, onnotice: () => {} });

export async function resetDb() {
  await owner`TRUNCATE users, login_tokens, sessions, rate_limit_hits, groups, memberships,
              consents, audit_events, idempotency_keys, invitations, member_profiles, checklist_states RESTART IDENTITY CASCADE`;
}

export async function makeUser(email: string, displayName = email.split("@")[0]): Promise<string> {
  const [row] = await owner<{ id: string }[]>`
    INSERT INTO users (email, display_name) VALUES (${email}, ${displayName}) RETURNING id`;
  return row.id;
}

export function idemKey(): string {
  return randomBytes(16).toString("base64url");
}

export function sha256(s: string) {
  return createHash("sha256").update(s).digest("hex");
}
