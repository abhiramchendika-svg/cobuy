import { anonymous } from "@/server/db";
import { errorFields, log } from "@/server/log";

export const dynamic = "force-dynamic";

/**
 * Liveness and database check for uptime monitors. Returns no data beyond ok/not ok, needs
 * no sign-in, and never reveals versions, hosts or error details.
 */
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await anonymous((tx) => tx`SELECT 1`);
    return Response.json({ ok: true }, { headers });
  } catch (err) {
    log("error", "health.db", { ...errorFields(err), check: "database", ok: false });
    return Response.json({ ok: false }, { status: 503, headers });
  }
}
