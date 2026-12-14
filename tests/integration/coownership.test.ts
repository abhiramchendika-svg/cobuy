import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { idemKey, makeAdmin, makeUser, owner, resetDb } from "../support/db";
import { asApp } from "../support/app";
import { createGroup, removeMember } from "@/server/groups";
import { acceptInvitation, createInvitation } from "@/server/invitations";
import { agreeToTopic, getCoownership, saveTopic, sha256Hex, TopicError, withdrawAgreement } from "@/server/coownership";
import { listAllTemplates, listApprovedTemplates, saveTemplate, TemplateError, type TemplateInput } from "@/server/templates";
import { setFlagsForTests } from "@/server/flags";
import { TOPICS } from "@/lib/coownership";

const MARKET = "in-tg-hyderabad";
let a: string, b: string, outsider: string, admin: string, groupId: string, otherGroup: string;

beforeEach(async () => {
  await resetDb();
  setFlagsForTests(undefined);
  a = await makeUser("a@example.com", "Anil");
  b = await makeUser("b@example.com", "Bina");
  outsider = await makeUser("o@example.com", "Omar");
  admin = await makeUser("admin@example.com", "Staff");
  await makeAdmin(admin);
  groupId = await createGroup(a, { name: "G", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
  otherGroup = await createGroup(outsider, { name: "Other", marketId: MARKET, idempotencyKey: idemKey(), requestId: "t" });
  const { link } = await createInvitation(a, groupId, { invitedEmail: null, label: null, idempotencyKey: idemKey() });
  await acceptInvitation(b, /#token=(.+)$/.exec(link!)![1]);
});
afterEach(() => setFlagsForTests(undefined));

const wording = "Shares follow each person's down payment.\nReview after 2 years.";
const save = (by: string, over: Partial<Parameters<typeof saveTopic>[2]> = {}) =>
  saveTopic(by, groupId, { key: "ownership_shares", status: "discussing", ownerId: null, notes: "Talked on Sunday", agreedText: wording, ...over }, "t");

describe("co-ownership topics", () => {
  it("start as not started, cover every topic from the brief, and are shared by the group", async () => {
    const fresh = await getCoownership(a, groupId);
    expect(fresh?.topics.map((t) => t.key)).toEqual(TOPICS.map((t) => t.key));
    expect(fresh?.topics.every((t) => t.status === "not_started")).toBe(true);
    await save(a, { ownerId: b });
    const t = (await getCoownership(b, groupId))!.topics.find((x) => x.key === "ownership_shares")!;
    expect(t).toMatchObject({ status: "discussing", ownerName: "Bina", notes: "Talked on Sunday", agreedText: wording, updatedByName: "Anil" });
    expect(t.waitingFor.map((m) => m.name)).toEqual(["Anil", "Bina"]);
  });

  it("are invisible and closed to non-members", async () => {
    await save(a);
    expect(await getCoownership(outsider, groupId)).toBeNull();
    expect(await asApp(outsider, (tx) => tx`SELECT * FROM coownership_topics`)).toHaveLength(0);
    await expect(saveTopic(outsider, groupId, { key: "payments", status: "discussing", ownerId: null, notes: null, agreedText: null }, "t")).rejects.toThrow(
      /row-level security/,
    );
    expect(await asApp(outsider, (tx) => tx`UPDATE coownership_topics SET notes = 'x' RETURNING 1`)).toHaveLength(0);
  });

  it("only accept an owner who is an active member of the same group", async () => {
    await expect(save(a, { ownerId: outsider })).rejects.toEqual(new TopicError("bad_owner"));
    await removeMember(a, groupId, b);
    await expect(save(a, { ownerId: b })).rejects.toEqual(new TopicError("bad_owner"));
  });

  it("reject unknown topics and spoofed authors", async () => {
    await expect(saveTopic(a, groupId, { key: "nope", status: "discussing", ownerId: null, notes: null, agreedText: null }, "t")).rejects.toEqual(
      new TopicError("unknown_topic"),
    );
    await expect(
      asApp(a, (tx) => tx`INSERT INTO coownership_topics (group_id, topic_key, updated_by) VALUES (${groupId}, 'payments', ${b})`),
    ).rejects.toThrow(/row-level security/);
  });

  it("record audit events without the wording", async () => {
    await save(a);
    const rows = await owner`SELECT action, target_id FROM audit_events WHERE action LIKE 'coownership.%'`;
    expect(rows).toEqual([{ action: "coownership.update", target_id: "ownership_shares" }]);
    expect(JSON.stringify(await owner`SELECT * FROM audit_events`)).not.toContain("down payment");
  });
});

describe("agreeing to wording", () => {
  beforeEach(async () => {
    await save(a);
  });

  it("records each person's agreement to the exact wording", async () => {
    await agreeToTopic(a, groupId, "ownership_shares", sha256Hex(wording), "t");
    let t = (await getCoownership(b, groupId))!.topics[0];
    expect(t.agreements.filter((x) => x.current).map((x) => x.name)).toEqual(["Anil"]);
    expect(t.waitingFor.map((m) => m.name)).toEqual(["Bina"]);
    await agreeToTopic(b, groupId, "ownership_shares", sha256Hex(wording), "t");
    t = (await getCoownership(b, groupId))!.topics[0];
    expect(t.waitingFor).toEqual([]);
    expect(t.youAgreed).toBe(true);
  });

  it("refuses agreement to wording that has since changed", async () => {
    const seen = sha256Hex(wording);
    await save(b, { agreedText: "Equal shares." });
    await expect(agreeToTopic(a, groupId, "ownership_shares", seen, "t")).rejects.toEqual(new TopicError("stale"));
    // Directly, the database refuses an agreement whose hash isn't the current wording.
    await expect(
      asApp(a, (tx) => tx`INSERT INTO coownership_agreements (group_id, topic_key, user_id, text_sha256)
                          VALUES (${groupId}, 'ownership_shares', ${a}, ${seen})`),
    ).rejects.toThrow(/row-level security/);
  });

  it("makes earlier agreements out of date when the wording changes", async () => {
    await agreeToTopic(a, groupId, "ownership_shares", sha256Hex(wording), "t");
    await save(b, { agreedText: "Equal shares." });
    const t = (await getCoownership(a, groupId))!.topics[0];
    expect(t.agreements.find((x) => x.userId === a)?.current).toBe(false);
    expect(t.youAgreed).toBe(false);
    expect(t.waitingFor).toHaveLength(2);
  });

  it("lets people agree only for themselves, and withdraw only their own", async () => {
    await expect(
      asApp(a, (tx) => tx`INSERT INTO coownership_agreements (group_id, topic_key, user_id, text_sha256)
                          VALUES (${groupId}, 'ownership_shares', ${b}, ${sha256Hex(wording)})`),
    ).rejects.toThrow(/row-level security/);
    await agreeToTopic(b, groupId, "ownership_shares", sha256Hex(wording), "t");
    expect(await asApp(a, (tx) => tx`DELETE FROM coownership_agreements WHERE user_id = ${b} RETURNING 1`)).toHaveLength(0);
    await withdrawAgreement(b, groupId, "ownership_shares", "t");
    expect((await getCoownership(a, groupId))!.topics[0].agreements).toEqual([]);
  });

  it("needs wording to exist", async () => {
    await expect(agreeToTopic(a, groupId, "payments", sha256Hex("x"), "t")).rejects.toEqual(new TopicError("no_wording"));
  });

  it("drops a removed member's agreement from the list", async () => {
    await agreeToTopic(b, groupId, "ownership_shares", sha256Hex(wording), "t");
    await removeMember(a, groupId, b);
    const t = (await getCoownership(a, groupId))!.topics[0];
    expect(t.agreements).toEqual([]);
    expect(t.waitingFor.map((m) => m.name)).toEqual(["Anil"]);
  });

  it("keeps other groups out", async () => {
    await expect(agreeToTopic(outsider, groupId, "ownership_shares", sha256Hex(wording), "t")).rejects.toEqual(new TopicError("no_wording"));
    expect(otherGroup).toBeTruthy();
  });
});

const template: TemplateInput = {
  title: "Co-ownership agreement",
  purpose: "Sets out how co-owners share costs and decisions.",
  stateCode: "TG",
  version: "1.0",
  documentUrl: "https://example.com/doc.pdf",
  reviewerName: "A. Lawyer",
  reviewerEnrolment: "TS/1234/2015",
  reviewedOn: "2026-12-01",
  status: "approved",
  notes: null,
};

describe("legal template registry", () => {
  it("is writable only by staff", async () => {
    await expect(saveTemplate(a, null, template, "t")).rejects.toThrow(/row-level security/);
    const id = await saveTemplate(admin, null, template, "t");
    expect((await owner`SELECT action FROM audit_events WHERE target_id = ${id}`).map((r) => r.action)).toEqual(["admin.template.create"]);
  });

  it("refuses approval without a reviewer, enrolment, date and document", async () => {
    for (const missing of ["reviewerName", "reviewerEnrolment", "reviewedOn", "documentUrl"] as const) {
      await expect(saveTemplate(admin, null, { ...template, version: `1.${missing.length}`, [missing]: null }, "t")).rejects.toEqual(
        new TemplateError("incomplete_review"),
      );
    }
    await expect(saveTemplate(admin, null, { ...template, status: "draft", reviewerName: null, reviewedOn: null }, "t")).resolves.toBeTruthy();
  });

  it("refuses a duplicate title and version in a state", async () => {
    await saveTemplate(admin, null, template, "t");
    await expect(saveTemplate(admin, null, template, "t")).rejects.toEqual(new TemplateError("duplicate"));
  });

  it("shows members only approved templates, and only while the flag is on", async () => {
    await saveTemplate(admin, null, template, "t");
    await saveTemplate(admin, null, { ...template, version: "2.0", status: "draft" }, "t");
    await saveTemplate(admin, null, { ...template, version: "0.9", status: "withdrawn" }, "t");
    expect(await listApprovedTemplates(a, "TG")).toEqual([]);
    setFlagsForTests({ legalTemplates: true });
    expect((await listApprovedTemplates(a, "TG")).map((t) => t.version)).toEqual(["1.0"]);
    expect(await listApprovedTemplates(a, "KA")).toEqual([]);
    expect(await asApp(a, (tx) => tx`SELECT version FROM legal_templates`)).toEqual([{ version: "1.0" }]);
    expect(await listAllTemplates(admin)).toHaveLength(3);
  });
});
