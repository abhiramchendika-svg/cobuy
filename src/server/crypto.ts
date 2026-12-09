import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";

/** 32 random bytes, base64url. Used for login links and session cookies. */
export function randomToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Tokens are stored only as SHA-256 hashes, so a database leak does not leak usable tokens. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** Keyed hash for rate-limit buckets, so IP addresses and emails are not stored in clear. */
export function keyedHash(secret: string, value: string): string {
  return createHmac("sha256", secret).update(value, "utf8").digest("hex").slice(0, 32);
}
