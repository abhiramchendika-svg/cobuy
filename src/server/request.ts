import "server-only";
import { headers } from "next/headers";
import { randomUUID } from "node:crypto";

/** Best-effort client IP for rate limiting only. Never logged or stored in clear. */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return h.get("x-real-ip") ?? "unknown";
}

const REQUEST_ID = /^[A-Za-z0-9._:-]{1,80}$/;

/** The request id for logs and audit events. A client-supplied id is used only if it is short and plain. */
export async function requestId(): Promise<string> {
  const h = await headers();
  const id = h.get("x-request-id") ?? h.get("x-vercel-id");
  return id && REQUEST_ID.test(id) ? id : randomUUID();
}
