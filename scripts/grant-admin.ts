/**
 * Grants or revokes platform admin for an existing account, using the schema-owner
 * connection. Admins can edit lender records and the partner directory. There is
 * deliberately no way to do this from inside the app.
 *
 *   MIGRATION_DATABASE_URL=... npx tsx scripts/grant-admin.ts grant person@example.com "reason"
 *   MIGRATION_DATABASE_URL=... npx tsx scripts/grant-admin.ts revoke person@example.com
 */
import postgres from "postgres";

async function main() {
  const [mode, rawEmail, note] = process.argv.slice(2);
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url || !rawEmail || (mode !== "grant" && mode !== "revoke")) {
    console.error("Usage: grant-admin.ts grant|revoke <email> [note]   (needs MIGRATION_DATABASE_URL)");
    process.exit(2);
  }
  const email = rawEmail.trim().toLowerCase();
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql.begin(async (tx) => {
      const [user] = await tx<{ id: string }[]>`SELECT id FROM users WHERE email = ${email}`;
      if (!user) throw new Error("No account with that email. The person must sign in once first.");
      if (mode === "grant") {
        await tx`INSERT INTO platform_admins (user_id, note) VALUES (${user.id}, ${note ?? null}) ON CONFLICT (user_id) DO NOTHING`;
      } else {
        await tx`DELETE FROM platform_admins WHERE user_id = ${user.id}`;
      }
      await tx`INSERT INTO audit_events (actor_id, action, target_type, target_id)
               VALUES (NULL, ${mode === "grant" ? "admin.grant" : "admin.revoke"}, 'user', ${user.id})`;
    });
    console.log(`${mode === "grant" ? "Granted" : "Revoked"} admin for that account.`);
  } finally {
    await sql.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
