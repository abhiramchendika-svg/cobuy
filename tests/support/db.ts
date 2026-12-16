import postgres from "postgres";
import { randomBytes, createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Owner connection for test setup and assertions only (truncation, inspecting auth
 * tables). Application code under test always uses the app role.
 */
export const owner = postgres(process.env.TEST_OWNER_DATABASE_URL!, { max: 2, onnotice: () => {} });

/** The raw app-role connection, for probing what RLS allows without app helpers. */
export const appRole = postgres(process.env.DATABASE_URL!, { max: 2, onnotice: () => {} });

const SEED_LENDER_POLICIES = readFileSync(
  fileURLToPath(new URL("../../db/migrations/0005_seed_lender_policies.sql", import.meta.url)),
  "utf8",
);

export async function resetDb() {
  // CASCADE also empties lender_policies (it references users), so the seed is re-applied.
  await owner`TRUNCATE users, login_tokens, sessions, rate_limit_hits, groups, memberships,
              consents, audit_events, idempotency_keys, invitations, member_profiles, checklist_states,
              platform_admins, scenarios, scenario_inputs, lender_policies, lender_confirmations,
              partners, handoffs, coownership_topics, coownership_agreements, legal_templates,
              ledger_entries, ledger_splits, deed_records, deed_shares, deed_confirmations RESTART IDENTITY CASCADE`;
  await owner.unsafe(SEED_LENDER_POLICIES);
}

export async function makeAdmin(userId: string) {
  await owner`INSERT INTO platform_admins (user_id) VALUES (${userId})`;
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
