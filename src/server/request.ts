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

export async function requestId(): Promise<string> {
  const h = await headers();
  const id = h.get("x-request-id") ?? h.get("x-vercel-id");
  return id && id.length <= 80 ? id : randomUUID();
}
