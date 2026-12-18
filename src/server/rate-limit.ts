import "server-only";
import { anonymous } from "./db";
import { keyedHash } from "./crypto";
import { env } from "./env";

export interface Limit {
  name: string;
  windowSeconds: number;
  max: number;
}

export const LIMITS = {
  signInPerEmail: { name: "signin-email", windowSeconds: 60 * 60, max: 5 },
  signInPerIp: { name: "signin-ip", windowSeconds: 60 * 60, max: 30 },
  verifyPerIp: { name: "verify-ip", windowSeconds: 15 * 60, max: 30 },
  guestPerIp: { name: "guest-ip", windowSeconds: 60 * 60, max: 20 },
  createGroupPerUser: { name: "group-create", windowSeconds: 60 * 60, max: 10 },
  invitePerUser: { name: "invite-create", windowSeconds: 60 * 60, max: 20 },
  scenarioPerUser: { name: "scenario-create", windowSeconds: 60 * 60, max: 30 },
  confirmationPerUser: { name: "lender-note", windowSeconds: 60 * 60, max: 30 },
  handoffPerUser: { name: "handoff-create", windowSeconds: 60 * 60, max: 20 },
  ledgerPerUser: { name: "ledger-write", windowSeconds: 60 * 60, max: 120 },
  deedPerUser: { name: "deed-write", windowSeconds: 60 * 60, max: 20 },
  exportPerUser: { name: "ledger-export", windowSeconds: 60 * 60, max: 30 },
} satisfies Record<string, Limit>;

/** Returns true when the action is allowed. Keys are hashed before storage. */
export async function allow(limit: Limit, key: string): Promise<boolean> {
  const bucket = `${limit.name}:${keyedHash(env().RATE_LIMIT_SECRET, key)}`;
  return anonymous(async (tx) => {
    const [row] = await tx<{ allowed: boolean }[]>`
      SELECT rate_limit_hit(${bucket}, ${limit.windowSeconds}, ${limit.max}) AS allowed`;
    return row.allowed;
  });
}
