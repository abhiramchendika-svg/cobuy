import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { appRole, idemKey, makeUser, owner, resetDb } from "../support/db";
import { asApp } from "../support/app";
import { createGroup, leaveGroup } from "@/server/groups";
import { acceptInvitation, createInvitation } from "@/server/invitations";
import { getMyProfile, listGroupProfiles, saveMyProfile } from "@/server/profiles";
import { getChecklist, updateChecklistItem } from "@/server/checklist";
import { EMPTY_PROFILE, type MemberProfile } from "@/lib/profile";
import { CHECKLIST_ITEMS } from "@/lib/checklist";

const MARKET = "in-tg-hyderabad";
let a: string, b: string, outsider: string, groupId: string, otherGroup: string;

const profile: MemberProfile = {
  ...EMPTY_PROFILE,
  intendedUse: "primary_residence",
  targetLocality: "Kondapur",
  timeline: "6_to_12_months",
  contributionMinPaise: 1_500_000_00n,
  contributionMaxPaise: 2_500_000_00n,
  monthlyMinPaise: 30_000_00n,
  monthlyMaxPaise: 45_000_00n,
  occupancyPlan: "will_live_there",
  constraintsNote: "Need to stay near Gachibowli for work",
  shareApproachNote: "Maybe in proportion to down payment",
  sharedFields: [],
};

beforeEach(async () => {
  await resetDb();
  a = await makeUser("a@example.com", "Anil");
  b = await makeUser("b@example.com", "Bina");
  outsider = await makeUser("o@example.com", "Omar");
  groupId = await createGroup(a, { name: "G", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
  otherGroup = await createGroup(outsider, { name: "Other", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
  const { link } = await createInvitation(a, groupId, { invitedEmail: null, label: null, idempotencyKey: idemKey() });
  await acceptInvitation(b, /#token=(.+)$/.exec(link!)![1]);
});

describe("member profiles", () => {
  it("are private by default: the owner sees everything, others see nothing", async () => {
    await saveMyProfile(a, groupId, profile, "r");
    expect(await getMyProfile(a, groupId)).toEqual(profile);
    const seenByB = (await listGroupProfiles(b, groupId)).find((p) => p.userId === a)!;
    expect(seenByB.hasProfile).toBe(true);
    expect([
      seenByB.intendedUse, seenByB.targetLocality, seenByB.timeline, seenByB.contributionMinPaise,
      seenByB.contributionMaxPaise, seenByB.monthlyMinPaise, seenByB.monthlyMaxPaise,
      seenByB.occupancyPlan, seenByB.constraintsNote, seenByB.shareApproachNote,
    ]).toEqual([null, null, null, null, null, null, null, null, null, null]);
  });

  it("reveals exactly the fields the member chose to share", async () => {
    await saveMyProfile(a, groupId, { ...profile, sharedFields: ["contribution_range", "timeline"] }, "r");
    const seen = (await listGroupProfiles(b, groupId)).find((p) => p.userId === a)!;
    expect(seen.contributionMinPaise).toBe(1_500_000_00n);
    expect(seen.contributionMaxPaise).toBe(2_500_000_00n);
    expect(seen.timeline).toBe("6_to_12_months");
    expect(seen.monthlyMinPaise).toBeNull();
    expect(seen.targetLocality).toBeNull();
    expect(seen.constraintsNote).toBeNull();
  });

  it("cannot be read directly from the table by another member", async () => {
    await saveMyProfile(a, groupId, { ...profile, sharedFields: ["timeline"] }, "r");
    const rows = await asApp(b, (tx) => tx`SELECT * FROM member_profiles WHERE user_id = ${a}`);
    expect(rows.length).toBe(0);
  });

  it("is invisible to non-members, including through the group function", async () => {
    await saveMyProfile(a, groupId, { ...profile, sharedFields: ["timeline"] }, "r");
    expect(await listGroupProfiles(outsider, groupId)).toEqual([]);
    expect(await getMyProfile(outsider, groupId)).toBeNull();
  });

  it("cannot be written for another user or into a group you are not in", async () => {
    await expect(
      asApp(b, (tx) => tx`INSERT INTO member_profiles (group_id, user_id) VALUES (${groupId}, ${a})`),
    ).rejects.toThrow(/row-level security/);
    await expect(saveMyProfile(a, otherGroup, profile, "r")).rejects.toThrow(/row-level security/);
    await saveMyProfile(a, groupId, profile, "r");
    const updated = await asApp(b, (tx) => tx`UPDATE member_profiles SET intended_use = 'other' WHERE user_id = ${a}`);
    expect(updated.count).toBe(0);
  });

  it("rejects an inverted range on the server and unknown sharing keys at the database", async () => {
    await expect(
      saveMyProfile(a, groupId, { ...profile, contributionMinPaise: 10n, contributionMaxPaise: 5n }, "r"),
    ).rejects.toThrow(/range is inverted/);
    await expect(saveMyProfile(a, groupId, { ...profile, targetLocality: "x".repeat(121) }, "r")).rejects.toThrow(/too long/);
    await expect(
      asApp(a, (tx) => tx`INSERT INTO member_profiles (group_id, user_id, shared_fields) VALUES (${groupId}, ${a}, ${["salary"]})`),
    ).rejects.toThrow(/check constraint/);
  });

  it("stops showing a member's profile once they leave", async () => {
    await saveMyProfile(b, groupId, { ...profile, sharedFields: ["timeline"] }, "r");
    await leaveGroup(b, groupId);
    expect((await listGroupProfiles(a, groupId)).map((p) => p.userId)).toEqual([a]);
  });

  it("records an audit event without the profile contents", async () => {
    await saveMyProfile(a, groupId, profile, "r");
    const rows = await owner`SELECT * FROM audit_events WHERE action = 'profile.update'`;
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toMatch(/Kondapur|150000000|Gachibowli/);
  });
});

describe("readiness checklist", () => {
  it("starts with every item not started and is shared by members", async () => {
    const list = await getChecklist(a, groupId);
    expect(list).toHaveLength(CHECKLIST_ITEMS.length);
    expect(list!.every((i) => i.status === "not_started")).toBe(true);
    await updateChecklistItem(b, groupId, { key: "timeline_agreed", status: "agreed", note: "Both by March" }, "r");
    const seenByA = (await getChecklist(a, groupId))!.find((i) => i.key === "timeline_agreed")!;
    expect(seenByA).toMatchObject({ status: "agreed", note: "Both by March", updatedByName: "Bina" });
  });

  it("is hidden from and closed to non-members", async () => {
    expect(await getChecklist(outsider, groupId)).toBeNull();
    await expect(
      updateChecklistItem(outsider, groupId, { key: "timeline_agreed", status: "agreed", note: null }, "r"),
    ).rejects.toThrow(/row-level security/);
  });

  it("rejects unknown items and spoofed authors", async () => {
    await expect(
      updateChecklistItem(a, groupId, { key: "made_up", status: "agreed", note: null }, "r"),
    ).rejects.toThrow(/unknown checklist item/);
    await expect(
      asApp(a, (tx) => tx`INSERT INTO checklist_states (group_id, item_key, status, updated_by)
                          VALUES (${groupId}, 'timeline_agreed', 'agreed', ${b})`),
    ).rejects.toThrow(/row-level security/);
  });
});

afterAll(async () => {
  await owner.end();
  await appRole.end();
});

describe("encryption of private goal details (Phase 6)", () => {
  it("stores only ciphertext, and reads back exactly", async () => {
    await saveMyProfile(a, groupId, profile, "t");
    const [raw] = await owner`SELECT * FROM member_profiles WHERE user_id = ${a}`;
    const stored = JSON.stringify(raw);
    for (const secret of ["Kondapur", "Gachibowli", "proportion", "150000000", "4500000"]) expect(stored).not.toContain(secret);
    expect(raw.contribution_min_enc).toMatch(/^v1\.[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{22}$/);
    expect(await getMyProfile(a, groupId)).toEqual(profile);
    // The same value encrypts differently every time.
    await saveMyProfile(a, groupId, profile, "t");
    const [again] = await owner`SELECT contribution_min_enc FROM member_profiles WHERE user_id = ${a}`;
    expect(again.contribution_min_enc).not.toBe(raw.contribution_min_enc);
  });

  it("refuses a value copied into another member's row or another field", async () => {
    await saveMyProfile(a, groupId, { ...profile, sharedFields: ["contribution_range"] }, "t");
    await saveMyProfile(b, groupId, { ...EMPTY_PROFILE, sharedFields: ["contribution_range"] }, "t");
    // Someone with database access copies Anil's ciphertext into Bina's row, and into another field.
    await owner`UPDATE member_profiles SET contribution_min_enc = (SELECT contribution_min_enc FROM member_profiles WHERE user_id = ${a})
                WHERE user_id = ${b}`;
    await expect(getMyProfile(b, groupId)).rejects.toThrow();
    await owner`UPDATE member_profiles SET contribution_max_enc = contribution_min_enc WHERE user_id = ${a}`;
    await expect(getMyProfile(a, groupId)).rejects.toThrow();
  });

  it("rejects anything that isn't ciphertext at the database", async () => {
    await saveMyProfile(a, groupId, profile, "t");
    await expect(asApp(a, (tx) => tx`UPDATE member_profiles SET target_locality_enc = 'Kondapur' WHERE user_id = ${a}`)).rejects.toThrow(/field_ciphertext/);
  });
});
