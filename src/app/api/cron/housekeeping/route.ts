import { timingSafeEqual } from "node:crypto";
import { anonymous } from "@/server/db";
import { env } from "@/server/env";
import { errorFields, log } from "@/server/log";

export const dynamic = "force-dynamic";

function authorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Daily clean-up of expired security data, called by Vercel Cron with the shared secret.
 * Returns 404 to anyone else, and when CRON_SECRET isn't set.
 */
export async function GET(request: Request) {
  const secret = env().CRON_SECRET || undefined;
  if (!authorized(request.headers.get("authorization"), secret)) return new Response("Not found", { status: 404 });
  const started = Date.now();
  try {
    const [row] = await anonymous((tx) => tx<{ login_tokens: number; sessions: number; rate_limit_hits: number; idempotency_keys: number }[]>`
      SELECT * FROM app_housekeeping()`);
    log("info", "cron.housekeeping", { ok: true, durationMs: Date.now() - started });
    return Response.json({ ok: true, removed: row }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    log("error", "cron.housekeeping", { ...errorFields(err), ok: false });
    return Response.json({ ok: false }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
