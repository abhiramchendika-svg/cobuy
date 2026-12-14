import "server-only";
import { createHash } from "node:crypto";
import { withUser } from "./db";
import { TOPICS, TOPIC_KEYS, type Topic, type TopicStatus } from "@/lib/coownership";

export class TopicError extends Error {
  constructor(public code: "unknown_topic" | "bad_owner" | "no_wording" | "stale") {
    super(code);
  }
}

export const sha256Hex = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

export interface TopicAgreement {
  userId: string;
  name: string | null;
  current: boolean;
  agreedAt: Date;
}

export interface TopicEntry extends Topic {
  status: TopicStatus;
  ownerId: string | null;
  ownerName: string | null;
  notes: string | null;
  agreedText: string | null;
  agreedTextHash: string | null;
  updatedByName: string | null;
  updatedAt: Date | null;
  agreements: TopicAgreement[];
  /** Active members who have not agreed to the current wording. */
  waitingFor: { userId: string; name: string | null }[];
  youAgreed: boolean;
}

export interface CoownershipView {
  topics: TopicEntry[];
  members: { userId: string; name: string | null }[];
}

export async function getCoownership(userId: string, groupId: string): Promise<CoownershipView | null> {
  return withUser(userId, async (tx) => {
    const [ok] = await tx<{ ok: boolean }[]>`SELECT is_active_member(${groupId}) AS ok`;
    if (!ok?.ok) return null;
    const members = await tx<{ user_id: string; name: string | null }[]>`
      SELECT m.user_id, u.display_name AS name FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.group_id = ${groupId} AND m.status = 'active' ORDER BY m.joined_at`;
    const rows = await tx<{
      topic_key: string; status: TopicStatus; owner_id: string | null; owner_name: string | null; notes: string | null;
      agreed_text: string | null; updated_by_name: string | null; updated_at: Date;
    }[]>`
      SELECT t.topic_key, t.status, t.owner_id, o.display_name AS owner_name, t.notes, t.agreed_text,
             u.display_name AS updated_by_name, t.updated_at
      FROM coownership_topics t
      LEFT JOIN users o ON o.id = t.owner_id
      LEFT JOIN users u ON u.id = t.updated_by
      WHERE t.group_id = ${groupId}`;
    const agreements = await tx<{ topic_key: string; user_id: string; name: string | null; text_sha256: string; agreed_at: Date }[]>`
      SELECT a.topic_key, a.user_id, u.display_name AS name, a.text_sha256, a.agreed_at
      FROM coownership_agreements a
      JOIN memberships m ON m.group_id = a.group_id AND m.user_id = a.user_id AND m.status = 'active'
      LEFT JOIN users u ON u.id = a.user_id
      WHERE a.group_id = ${groupId}
      ORDER BY a.agreed_at`;
    const byKey = new Map(rows.map((r) => [r.topic_key, r]));
    const memberList = members.map((m) => ({ userId: m.user_id, name: m.name }));
    return {
      members: memberList,
      topics: TOPICS.map((topic) => {
        const r = byKey.get(topic.key);
        const hash = r?.agreed_text ? sha256Hex(r.agreed_text) : null;
        const list = agreements
          .filter((a) => a.topic_key === topic.key)
          .map((a) => ({ userId: a.user_id, name: a.name, current: hash !== null && a.text_sha256 === hash, agreedAt: a.agreed_at }));
        const currentIds = new Set(list.filter((a) => a.current).map((a) => a.userId));
        return {
          ...topic,
          status: r?.status ?? "not_started",
          ownerId: r?.owner_id ?? null,
          ownerName: r?.owner_name ?? null,
          notes: r?.notes ?? null,
          agreedText: r?.agreed_text ?? null,
          agreedTextHash: hash,
          updatedByName: r?.updated_by_name ?? null,
          updatedAt: r?.updated_at ?? null,
          agreements: list,
          waitingFor: hash ? memberList.filter((m) => !currentIds.has(m.userId)) : [],
          youAgreed: currentIds.has(userId),
        };
      }),
    };
  });
}

export async function saveTopic(
  userId: string,
  groupId: string,
  input: { key: string; status: TopicStatus; ownerId: string | null; notes: string | null; agreedText: string | null },
  requestId: string,
) {
  if (!TOPIC_KEYS.has(input.key)) throw new TopicError("unknown_topic");
  await withUser(userId, async (tx) => {
    try {
      await tx`
        INSERT INTO coownership_topics (group_id, topic_key, status, owner_id, notes, agreed_text, updated_by, updated_at)
        VALUES (${groupId}, ${input.key}, ${input.status}, ${input.ownerId}, ${input.notes}, ${input.agreedText}, ${userId}, now())
        ON CONFLICT (group_id, topic_key) DO UPDATE SET
          status = EXCLUDED.status, owner_id = EXCLUDED.owner_id, notes = EXCLUDED.notes, agreed_text = EXCLUDED.agreed_text,
          updated_by = EXCLUDED.updated_by, updated_at = now()`;
    } catch (err) {
      if (input.ownerId && err instanceof Error && /row-level security/.test(err.message)) throw new TopicError("bad_owner");
      throw err;
    }
    // Contents never go into the audit log.
    await tx`INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
             VALUES (${userId}, ${groupId}, 'coownership.update', 'coownership_topic', ${input.key}, ${requestId})`;
    await tx`UPDATE groups SET last_activity_at = now() WHERE id = ${groupId}`;
  });
}

/**
 * Records that the caller agrees with the wording they saw (identified by its SHA-256). If the wording changed in the
 * meantime the database refuses, so nobody agrees to text they haven't read.
 */
export async function agreeToTopic(userId: string, groupId: string, key: string, seenHash: string, requestId: string) {
  if (!TOPIC_KEYS.has(key)) throw new TopicError("unknown_topic");
  if (!/^[0-9a-f]{64}$/.test(seenHash)) throw new TopicError("stale");
  const hash = seenHash;
  await withUser(userId, async (tx) => {
    const [t] = await tx<{ agreed_text: string | null }[]>`
      SELECT agreed_text FROM coownership_topics WHERE group_id = ${groupId} AND topic_key = ${key}`;
    if (!t?.agreed_text) throw new TopicError("no_wording");
    if (sha256Hex(t.agreed_text) !== seenHash) throw new TopicError("stale");
    await tx`
      INSERT INTO coownership_agreements (group_id, topic_key, user_id, text_sha256)
      VALUES (${groupId}, ${key}, ${userId}, ${hash})
      ON CONFLICT (group_id, topic_key, user_id) DO UPDATE SET text_sha256 = EXCLUDED.text_sha256, agreed_at = now()`;
    await tx`INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
             VALUES (${userId}, ${groupId}, 'coownership.agree', 'coownership_topic', ${key}, ${requestId})`;
  });
}

export async function withdrawAgreement(userId: string, groupId: string, key: string, requestId: string) {
  if (!TOPIC_KEYS.has(key)) throw new TopicError("unknown_topic");
  await withUser(userId, async (tx) => {
    const rows = await tx`DELETE FROM coownership_agreements
                          WHERE group_id = ${groupId} AND topic_key = ${key} AND user_id = ${userId} RETURNING 1`;
    if (rows.length) {
      await tx`INSERT INTO audit_events (actor_id, group_id, action, target_type, target_id, request_id)
               VALUES (${userId}, ${groupId}, 'coownership.withdraw', 'coownership_topic', ${key}, ${requestId})`;
    }
  });
}
