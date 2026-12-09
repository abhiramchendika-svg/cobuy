import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { appRole, idemKey, makeUser, owner, resetDb } from "../support/db";
import { asApp } from "../support/app";
import { createGroup, getGroup, leaveGroup, listMembers, MemberRoleError, removeMember, setMemberRole } from "@/server/groups";
import {
  acceptInvitation,
  createInvitation,
  InvitationError,
  listInvitations,
  previewInvitation,
  revokeInvitation,
} from "@/server/invitations";
import { setEmailSenderForTests, type EmailMessage } from "@/server/email";

const MARKET = "in-tg-hyderabad";
const tokenOf = (link: string | null) => /#token=([A-Za-z0-9_-]{43})$/.exec(link ?? "")![1];

let outbox: EmailMessage[] = [];
let ownerId: string, groupId: string;

async function invite(by = ownerId, email: string | null = null) {
  return createInvitation(by, groupId, { invitedEmail: email, label: null, idempotencyKey: idemKey() });
}

beforeEach(async () => {
  await resetDb();
  outbox = [];
  setEmailSenderForTests({ send: async (m) => void outbox.push(m) });
  ownerId = await makeUser("owner@example.com", "Owner");
  groupId = await createGroup(ownerId, { name: "Flat", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
});
afterEach(() => setEmailSenderForTests(undefined));

describe("invitations", () => {
  it("lets an invitee preview and accept once, recording group consent", async () => {
    const { link } = await invite();
    const token = tokenOf(link);
    const guest = await makeUser("guest@example.com", "Guest");
    const preview = await previewInvitation(guest, token);
    expect(preview).toMatchObject({ groupName: "Flat", city: "Hyderabad", inviterName: "Owner", status: "valid", alreadyMember: false });
    expect(await acceptInvitation(guest, token)).toBe(groupId);
    expect(await getGroup(guest, groupId)).toMatchObject({ role: "member", memberCount: 2 });
    const [consent] = await owner`SELECT purpose, notice_version FROM consents WHERE user_id = ${guest} AND group_id = ${groupId}`;
    expect(consent).toEqual({ purpose: "group_membership", notice_version: "draft-2026-12-09" });
    const someoneElse = await makeUser("late@example.com");
    await expect(acceptInvitation(someoneElse, token)).rejects.toEqual(new InvitationError("invalid"));
    expect((await previewInvitation(someoneElse, token))?.status).toBe("used");
  });

  it("stores only the token hash, which even members cannot read", async () => {
    const { link } = await invite();
    const [row] = await owner`SELECT token_hash FROM invitations`;
    expect(row.token_hash).not.toBe(tokenOf(link));
    await expect(asApp(ownerId, (tx) => tx`SELECT token_hash FROM invitations`)).rejects.toThrow(/permission denied/);
  });

  it("rejects expired and revoked invitations", async () => {
    const a = await invite();
    const b = await invite();
    await owner`UPDATE invitations SET expires_at = now() - interval '1 second' WHERE id = ${a.invitationId}`;
    await revokeInvitation(ownerId, b.invitationId);
    const guest = await makeUser("g@example.com");
    await expect(acceptInvitation(guest, tokenOf(a.link))).rejects.toEqual(new InvitationError("invalid"));
    await expect(acceptInvitation(guest, tokenOf(b.link))).rejects.toEqual(new InvitationError("invalid"));
    expect((await previewInvitation(guest, tokenOf(a.link)))?.status).toBe("expired");
    expect((await previewInvitation(guest, tokenOf(b.link)))?.status).toBe("revoked");
    const statuses = (await listInvitations(ownerId, groupId)).map((i) => i.status).sort();
    expect(statuses).toEqual(["expired", "revoked"]);
  });

  it("restricts an emailed invitation to that address and emails the link", async () => {
    const { link, emailed } = await invite(ownerId, "Priya@Example.com");
    expect(emailed).toBe(true);
    expect(outbox[0].to).toBe("priya@example.com");
    expect(outbox[0].text).toContain(link!);
    const wrong = await makeUser("other@example.com");
    expect((await previewInvitation(wrong, tokenOf(link)))?.status).toBe("wrong_account");
    await expect(acceptInvitation(wrong, tokenOf(link))).rejects.toEqual(new InvitationError("wrong_account"));
    const right = await makeUser("priya@example.com");
    expect(await acceptInvitation(right, tokenOf(link))).toBe(groupId);
  });

  it("only owners can create or revoke invitations", async () => {
    const { link, invitationId } = await invite();
    const member = await makeUser("m@example.com");
    await acceptInvitation(member, tokenOf(link));
    await expect(invite(member)).rejects.toEqual(new InvitationError("not_owner"));
    const outsider = await makeUser("x@example.com");
    await expect(invite(outsider)).rejects.toEqual(new InvitationError("not_owner"));
    const second = await invite();
    await expect(revokeInvitation(member, second.invitationId)).rejects.toEqual(new InvitationError("not_found"));
    await expect(revokeInvitation(outsider, invitationId)).rejects.toEqual(new InvitationError("not_found"));
  });

  it("hides invitations from non-members", async () => {
    await invite();
    const outsider = await makeUser("x@example.com");
    expect(await listInvitations(outsider, groupId)).toEqual([]);
    expect((await asApp(outsider, (tx) => tx`SELECT id FROM invitations`)).length).toBe(0);
  });

  it("is idempotent and does not email twice", async () => {
    const key = idemKey();
    const first = await createInvitation(ownerId, groupId, { invitedEmail: "a@example.com", label: null, idempotencyKey: key });
    const again = await createInvitation(ownerId, groupId, { invitedEmail: "a@example.com", label: null, idempotencyKey: key });
    expect(again).toEqual({ invitationId: first.invitationId, link: null, emailed: false });
    expect(outbox).toHaveLength(1);
    const [{ n }] = await owner`SELECT count(*)::int AS n FROM invitations`;
    expect(n).toBe(1);
  });

  it("caps a group at 6 people including pending invitations", async () => {
    for (let i = 0; i < 5; i++) await invite();
    await expect(invite()).rejects.toEqual(new InvitationError("group_full"));
  });

  it("refuses to accept when the group has filled up", async () => {
    const links = [];
    for (let i = 0; i < 5; i++) links.push((await invite()).link);
    await owner`UPDATE invitations SET expires_at = now() + interval '1 day'`;
    for (let i = 0; i < 5; i++) await acceptInvitation(await makeUser(`p${i}@example.com`), tokenOf(links[i]));
    // Force an extra invitation past the cap to prove acceptance re-checks the size.
    await owner`INSERT INTO invitations (group_id, token_hash, created_by, expires_at)
                VALUES (${groupId}, 'forced', ${ownerId}, now() + interval '1 day')`;
    const late = await makeUser("late@example.com");
    await expect(
      asApp(late, (tx) => tx`SELECT app_accept_invitation('forced', 'group_membership', 'v')`),
    ).rejects.toThrow(/group is full/);
  });

  it("lets a former member rejoin with a new invitation", async () => {
    const m = await makeUser("m@example.com");
    await acceptInvitation(m, tokenOf((await invite()).link));
    await leaveGroup(m, groupId);
    expect(await getGroup(m, groupId)).toBeNull();
    await acceptInvitation(m, tokenOf((await invite()).link));
    expect(await getGroup(m, groupId)).toMatchObject({ role: "member" });
  });

  it("refuses an existing member accepting again", async () => {
    const { link } = await invite();
    await expect(acceptInvitation(ownerId, tokenOf(link))).rejects.toEqual(new InvitationError("already_member"));
  });

  it("requires a signed-in user to preview", async () => {
    const { link } = await invite();
    await expect(asApp(null, (tx) => tx`SELECT * FROM app_preview_invitation(${tokenOf(link)})`)).rejects.toThrow(/not signed in/);
  });
});

describe("roles and removal", () => {
  let member: string;
  beforeEach(async () => {
    member = await makeUser("m@example.com", "Mem");
    await acceptInvitation(member, tokenOf((await invite()).link));
  });

  it("hands over ownership so the original owner can leave", async () => {
    await setMemberRole(ownerId, groupId, member, "owner");
    await leaveGroup(ownerId, groupId);
    expect(await getGroup(member, groupId)).toMatchObject({ role: "owner" });
  });

  it("never leaves a group without an owner", async () => {
    await expect(setMemberRole(ownerId, groupId, ownerId, "member")).rejects.toEqual(new MemberRoleError("last_owner"));
  });

  it("stops members changing roles or removing people", async () => {
    await expect(setMemberRole(member, groupId, member, "owner")).rejects.toEqual(new MemberRoleError("not_owner"));
    await expect(removeMember(member, groupId, ownerId)).rejects.toEqual(new MemberRoleError("not_owner"));
  });

  it("removes a member, who then loses access", async () => {
    await removeMember(ownerId, groupId, member);
    expect(await getGroup(member, groupId)).toBeNull();
    const [row] = await owner`SELECT status FROM memberships WHERE user_id = ${member}`;
    expect(row.status).toBe("removed");
  });

  it("still shows a removed member's name to the people who remain", async () => {
    await removeMember(ownerId, groupId, member);
    const members = await listMembers(ownerId, groupId);
    expect(members?.find((m) => m.userId === member)).toMatchObject({ displayName: "Mem", status: "removed" });
    // The removed member, now outside the group, sees nothing at all.
    expect(await listMembers(member, groupId)).toBeNull();
  });

  it("does not let an owner remove another owner or themselves", async () => {
    await setMemberRole(ownerId, groupId, member, "owner");
    await expect(removeMember(ownerId, groupId, member)).rejects.toEqual(new MemberRoleError("cannot_remove_owner"));
    await expect(removeMember(ownerId, groupId, ownerId)).rejects.toEqual(new MemberRoleError("self"));
  });
});

afterAll(async () => {
  await owner.end();
  await appRole.end();
});
