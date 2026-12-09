import "server-only";
import { withUser } from "./db";

/**
 * Group data access. Every function takes the acting user id and runs inside
 * withUser(), so row-level security limits results to groups the user belongs to.
 * A group the user cannot see is indistinguishable from one that does not exist.
 */

export interface GroupSummary {
  id: string;
  name: string;
  marketId: string;
  city: string;
  stateCode: string;
  stateName: string;
  role: "owner" | "member";
  memberCount: number;
  createdAt: Date;
}

export interface GroupMember {
  userId: string;
  displayName: string | null;
  role: "owner" | "member";
  status: "active" | "left" | "removed";
  joinedAt: Date;
  isYou: boolean;
}

export interface Market {
  id: string;
  city: string;
  stateName: string;
}

type GroupRow = {
  id: string;
  name: string;
  market_id: string;
  city: string;
  state_code: string;
  state_name: string;
  role: "owner" | "member";
  member_count: number;
  created_at: Date;
};

function toSummary(r: GroupRow): GroupSummary {
  return {
    id: r.id,
    name: r.name,
    marketId: r.market_id,
    city: r.city,
    stateCode: r.state_code,
    stateName: r.state_name,
    role: r.role,
    memberCount: Number(r.member_count),
    createdAt: r.created_at,
  };
}

export async function listActiveMarkets(userId: string): Promise<Market[]> {
  const rows = await withUser(userId, (tx) =>
    tx<{ id: string; city: string; state_name: string }[]>`
      SELECT id, city, state_name FROM markets WHERE active ORDER BY city`,
  );
  return rows.map((r) => ({ id: r.id, city: r.city, stateName: r.state_name }));
}

export async function listMyGroups(userId: string): Promise<GroupSummary[]> {
  const rows = await withUser(userId, (tx) =>
    tx<GroupRow[]>`
      SELECT g.id, g.name, g.market_id, m.city, m.state_code, m.state_name, me.role, g.created_at,
             (SELECT count(*) FROM memberships x WHERE x.group_id = g.id AND x.status = 'active')::int AS member_count
      FROM groups g
      JOIN markets m ON m.id = g.market_id
      JOIN memberships me ON me.group_id = g.id AND me.user_id = ${userId} AND me.status = 'active'
      WHERE g.status = 'active'
      ORDER BY g.created_at DESC`,
  );
  return rows.map(toSummary);
}

/** Returns the group only if the user is an active member; otherwise null. */
export async function getGroup(userId: string, groupId: string): Promise<GroupSummary | null> {
  const rows = await withUser(userId, (tx) =>
    tx<GroupRow[]>`
      SELECT g.id, g.name, g.market_id, m.city, m.state_code, m.state_name, me.role, g.created_at,
             (SELECT count(*) FROM memberships x WHERE x.group_id = g.id AND x.status = 'active')::int AS member_count
      FROM groups g
      JOIN markets m ON m.id = g.market_id
      JOIN memberships me ON me.group_id = g.id AND me.user_id = ${userId} AND me.status = 'active'
      WHERE g.id = ${groupId}`,
  );
  return rows[0] ? toSummary(rows[0]) : null;
}

export async function listMembers(userId: string, groupId: string): Promise<GroupMember[] | null> {
  return withUser(userId, async (tx) => {
    const [ok] = await tx<{ ok: boolean }[]>`SELECT is_active_member(${groupId}) AS ok`;
    if (!ok?.ok) return null;
    const rows = await tx<
      { user_id: string; display_name: string | null; role: "owner" | "member"; status: "active" | "left" | "removed"; joined_at: Date }[]
    >`
      SELECT ms.user_id, u.display_name, ms.role, ms.status, ms.joined_at
      FROM memberships ms
      LEFT JOIN users u ON u.id = ms.user_id
      WHERE ms.group_id = ${groupId}
      ORDER BY ms.status = 'active' DESC, ms.role = 'owner' DESC, ms.joined_at`;
    return rows.map((r) => ({
      userId: r.user_id,
      displayName: r.display_name,
      role: r.role,
      status: r.status,
      joinedAt: r.joined_at,
      isYou: r.user_id === userId,
    }));
  });
}

export async function createGroup(
  userId: string,
  input: { name: string; marketId: string; idempotencyKey: string; requestId: string },
): Promise<string> {
  return withUser(userId, async (tx) => {
    const [row] = await tx<{ id: string }[]>`
      SELECT app_create_group(${input.name}, ${input.marketId}, ${input.idempotencyKey}) AS id`;
    return row.id;
  });
}

export class GroupActionError extends Error {
  constructor(public readonly code: "not_member" | "last_owner") {
    super(code);
  }
}

export async function leaveGroup(userId: string, groupId: string): Promise<void> {
  try {
    await withUser(userId, (tx) => tx`SELECT app_leave_group(${groupId})`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("last owner")) throw new GroupActionError("last_owner");
    if (msg.includes("not a member")) throw new GroupActionError("not_member");
    throw err;
  }
}

export interface AuditEntry {
  action: string;
  actorName: string | null;
  at: Date;
}

export async function listGroupActivity(userId: string, groupId: string, limit = 20): Promise<AuditEntry[]> {
  const rows = await withUser(userId, (tx) =>
    tx<{ action: string; display_name: string | null; at: Date }[]>`
      SELECT a.action, u.display_name, a.at
      FROM audit_events a LEFT JOIN users u ON u.id = a.actor_id
      WHERE a.group_id = ${groupId}
      ORDER BY a.at DESC LIMIT ${limit}`,
  );
  return rows.map((r) => ({ action: r.action, actorName: r.display_name, at: r.at }));
}

export class MemberRoleError extends Error {
  constructor(public readonly code: "not_owner" | "last_owner" | "not_member" | "cannot_remove_owner" | "self") {
    super(code);
  }
}

function mapRoleError(err: unknown): never {
  const msg = err instanceof Error ? err.message : "";
  if (msg.includes("not an owner")) throw new MemberRoleError("not_owner");
  if (msg.includes("last owner")) throw new MemberRoleError("last_owner");
  if (msg.includes("not a member")) throw new MemberRoleError("not_member");
  if (msg.includes("cannot remove an owner")) throw new MemberRoleError("cannot_remove_owner");
  if (msg.includes("use leave")) throw new MemberRoleError("self");
  throw err;
}

export async function setMemberRole(userId: string, groupId: string, memberId: string, role: "owner" | "member") {
  try {
    await withUser(userId, (tx) => tx`SELECT app_set_member_role(${groupId}, ${memberId}, ${role})`);
  } catch (err) {
    mapRoleError(err);
  }
}

export async function removeMember(userId: string, groupId: string, memberId: string) {
  try {
    await withUser(userId, (tx) => tx`SELECT app_remove_member(${groupId}, ${memberId})`);
  } catch (err) {
    mapRoleError(err);
  }
}
