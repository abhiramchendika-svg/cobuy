import "server-only";
import { z } from "zod";

/** The development-only field encryption key from .env.example. Refused in production. */
export const DEV_FIELD_KEY = "v1:ZGV2LW9ubHktZmllbGQta2V5LWRldi1vbmx5LTAwMDA=";

const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),
  // "transaction" when DATABASE_URL goes through a transaction-mode pooler (Supabase port 6543,
  // PgBouncer): turns off prepared statements and keeps one connection per serverless instance.
  DATABASE_POOLER: z.enum(["none", "transaction"]).default("none"),
  APP_URL: z.string().url(),
  RATE_LIMIT_SECRET: z.string().min(32),
  // "log" is for the private test site only: sign-in and invite emails are written to the server log
  // (Vercel → Logs) instead of being sent. Allowed on a real host only with APP_STAGE=staging.
  EMAIL_TRANSPORT: z.enum(["console", "file", "log"]).default("console"),
  // "staging" marks a private test site: shows a banner and permits EMAIL_TRANSPORT=log.
  APP_STAGE: z.enum(["local", "staging", "production"]).default("local"),
  EMAIL_OUTBOX_DIR: z.string().optional(),
  // Shared secret Vercel Cron sends as "Authorization: Bearer …". Unset: the cron route is disabled.
  CRON_SECRET: z.string().min(32).optional(),
  // Encrypts members' private goal details. "v1:<base64 of 32 bytes>". See docs/SECURITY.md.
  FIELD_ENCRYPTION_KEY: z.string().regex(/^v[0-9]{1,3}:[A-Za-z0-9+/]{43}=$/),
  FIELD_ENCRYPTION_PREVIOUS_KEYS: z.string().optional(),
  FLAG_PARTNER_DIRECTORY_PUBLIC: flag,
  FLAG_PARTNER_REFERRAL_FEES: flag,
  FLAG_LENDER_DATA_HANDOFF: flag,
  FLAG_LEGAL_TEMPLATES: flag,
  FLAG_JURISDICTION_COSTS: flag,
  FLAG_DEMO_SEED: flag,
  // Email sign-in links. Off since 18 Dec 2026: visitors use guest access instead.
  FLAG_EMAIL_SIGN_IN: flag,
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Reads and validates environment variables once. Throws with variable names only, never values. */
export function env(): Env {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid or missing environment variables: ${names}`);
  }
  // A production build served from a real host may never use development email transports or demo
  // data. Local production builds (end-to-end tests on localhost) may.
  const host = new URL(parsed.data.APP_URL).hostname;
  const isLocalHost = host === "localhost" || host === "127.0.0.1";
  if (parsed.data.NODE_ENV === "production" && !isLocalHost) {
    if (parsed.data.FIELD_ENCRYPTION_KEY === DEV_FIELD_KEY) {
      throw new Error("FIELD_ENCRYPTION_KEY is the development key; set a real one in production");
    }
    if (parsed.data.APP_STAGE === "local") {
      throw new Error("APP_STAGE must be staging or production on a real host");
    }
    const transport = parsed.data.EMAIL_TRANSPORT;
    if (transport === "console" || transport === "file") {
      throw new Error(`EMAIL_TRANSPORT=${transport} is not allowed in production`);
    }
    if (transport === "log" && parsed.data.APP_STAGE !== "staging") {
      throw new Error("EMAIL_TRANSPORT=log is allowed only with APP_STAGE=staging");
    }
    if (parsed.data.FLAG_DEMO_SEED) {
      throw new Error("FLAG_DEMO_SEED must be false in production");
    }
  }
  cached = parsed.data;
  return cached;
}
