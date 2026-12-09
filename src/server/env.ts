import "server-only";
import { z } from "zod";

const flag = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),
  APP_URL: z.string().url(),
  RATE_LIMIT_SECRET: z.string().min(32),
  EMAIL_TRANSPORT: z.enum(["console", "file"]).default("console"),
  EMAIL_OUTBOX_DIR: z.string().optional(),
  FLAG_PARTNER_DIRECTORY_PUBLIC: flag,
  FLAG_PARTNER_REFERRAL_FEES: flag,
  FLAG_LENDER_DATA_HANDOFF: flag,
  FLAG_LEGAL_TEMPLATES: flag,
  FLAG_JURISDICTION_COSTS: flag,
  FLAG_DEMO_SEED: flag,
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
    if (parsed.data.EMAIL_TRANSPORT === "console" || parsed.data.EMAIL_TRANSPORT === "file") {
      throw new Error(`EMAIL_TRANSPORT=${parsed.data.EMAIL_TRANSPORT} is not allowed in production`);
    }
    if (parsed.data.FLAG_DEMO_SEED) {
      throw new Error("FLAG_DEMO_SEED must be false in production");
    }
  }
  cached = parsed.data;
  return cached;
}
