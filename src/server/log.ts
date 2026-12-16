/**
 * Structured logging with an allow-list. Only the fields named in ALLOWED reach the log;
 * anything else is dropped, so amounts, notes, emails, tokens and SQL parameters can't leak
 * into logs by accident. Error messages are never logged (database errors can quote values);
 * only the error's class name, Postgres SQLSTATE code and Next.js digest are.
 *
 * Output is one JSON object per line on stdout/stderr, which Vercel and most log drains ingest.
 */

const ALLOWED = new Set([
  "requestId",
  "route",
  "method",
  "status",
  "durationMs",
  "action",
  "errorName",
  "errorCode",
  "digest",
  "routeType",
  "check",
  "ok",
]);

type Level = "info" | "warn" | "error";
export type LogFields = Record<string, string | number | boolean | null | undefined>;

export function redact(fields: LogFields): Record<string, string | number | boolean | null> {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (!ALLOWED.has(k) || v === undefined) continue;
    // Strip query strings from routes: they can carry ids or dates.
    out[k] = k === "route" && typeof v === "string" ? v.split("?")[0].slice(0, 200) : typeof v === "string" ? v.slice(0, 200) : v;
  }
  return out;
}

/** Postgres SQLSTATE codes are five characters; anything else is not logged. */
export function errorFields(err: unknown): LogFields {
  if (!(err instanceof Error)) return { errorName: typeof err };
  const code = (err as { code?: unknown }).code;
  const digest = (err as { digest?: unknown }).digest;
  return {
    errorName: err.name,
    errorCode: typeof code === "string" && /^[0-9A-Z]{5}$/.test(code) ? code : undefined,
    digest: typeof digest === "string" ? digest : undefined,
  };
}

export function log(level: Level, event: string, fields: LogFields = {}) {
  const line = JSON.stringify({ at: new Date().toISOString(), level, event: event.slice(0, 64), ...redact(fields) });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.info(line);
}
