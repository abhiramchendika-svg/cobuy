import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "./env";

/**
 * Field-level encryption for members' private details. AES-256-GCM with a random 96-bit IV per
 * value. The additional authenticated data binds each ciphertext to its table, row and field,
 * so a value can't be copied into another member's row or another field and still decrypt.
 *
 * Keys come from FIELD_ENCRYPTION_KEY ("v1:<base64 of 32 bytes>"). To rotate, put the new key
 * there and the old one in FIELD_ENCRYPTION_PREVIOUS_KEYS (comma-separated, decrypt only), then
 * re-save or re-encrypt rows. Stored format: "v1.<iv>.<ciphertext>.<tag>" in base64url.
 */

type Key = { id: string; bytes: Buffer };

export function parseKey(spec: string): Key {
  const m = /^(v[0-9]{1,3}):([A-Za-z0-9+/]{43}=)$/.exec(spec.trim());
  if (!m) throw new Error("Field encryption keys must look like v1:<base64 of 32 bytes>");
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length !== 32) throw new Error("Field encryption keys must be 32 bytes");
  return { id: m[1], bytes };
}

let cache: { current: Key; all: Map<string, Key> } | undefined;

function keys() {
  if (cache) return cache;
  const e = env();
  const current = parseKey(e.FIELD_ENCRYPTION_KEY);
  const all = new Map<string, Key>([[current.id, current]]);
  for (const spec of (e.FIELD_ENCRYPTION_PREVIOUS_KEYS ?? "").split(",").filter((s) => s.trim())) {
    const k = parseKey(spec);
    if (!all.has(k.id)) all.set(k.id, k);
  }
  cache = { current, all };
  return cache;
}

export const profileAad = (groupId: string, userId: string, field: string) => `member_profiles:${groupId}:${userId}:${field}`;

export function encryptField(plain: string, aad: string): string {
  const { current } = keys();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", current.bytes, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [current.id, iv.toString("base64url"), ct.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}

/** Throws if the value was tampered with, moved, or encrypted with a key we don't have. */
export function decryptField(token: string, aad: string): string {
  const parts = token.split(".");
  if (parts.length !== 4) throw new Error("Malformed encrypted field");
  const key = keys().all.get(parts[0]);
  if (!key) throw new Error("Unknown field encryption key");
  const decipher = createDecipheriv("aes-256-gcm", key.bytes, Buffer.from(parts[1], "base64url"));
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(Buffer.from(parts[3], "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(parts[2], "base64url")), decipher.final()]).toString("utf8");
}

