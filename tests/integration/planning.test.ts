import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { idemKey, makeAdmin, makeUser, owner, resetDb } from "../support/db";
import { asApp } from "../support/app";
import { createGroup } from "@/server/groups";
import { acceptInvitation, createInvitation } from "@/server/invitations";
import { archiveScenario, createScenario, getScenario, listScenarios, saveScenario, ScenarioError, type InputUpdate } from "@/server/scenarios";
import {
  addConfirmation,
  listAllLenderPolicies,
  listConfirmations,
  listLenderPolicies,
  saveLenderPolicy,
  setLenderPolicyStatus,
  withdrawConfirmation,
  type PolicyInput,
} from "@/server/lenders";
import {
  createHandoff,
  getMyHandoff,
  HandoffError,
  listDirectory,
  listMyHandoffs,
  savePartner,
  withdrawHandoff,
  type PartnerInput,
} from "@/server/partners";
import { saveMyProfile } from "@/server/profiles";
import { setFlagsForTests } from "@/server/flags";
import { NO_COMPENSATION_DISCLOSURE } from "@/lib/partners";
import { EMPTY_PROFILE } from "@/lib/profile";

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

const loanInputs: InputUpdate[] = [
  { key: "price", value: "800000000", provenance: "estimate", sourceNote: null },
  { key: "down_payment", value: "160000000", provenance: "user", sourceNote: null },
  { key: "interest_rate", value: "8.5", provenance: "lender_confirmed", sourceNote: "Quoted by phone, 3 Dec" },
  { key: "tenure_months", value: "240", provenance: "user", sourceNote: null },
];

describe("scenarios", () => {
  it("are shared by the group and computed on read", async () => {
    const id = await createScenario(a, groupId, "20 years", "t");
    await saveScenario(b, groupId, id, { name: "20 years at 8.5", inputs: loanInputs }, "t");
    const s = await getScenario(a, groupId, id);
    expect(s?.name).toBe("20 years at 8.5");
    expect(s?.updatedByName).toBe("Bina");
    expect(s?.values).toMatchObject({ price: 800000000n, interest_rate: "8.5", tenure_months: 240 });
    expect(s?.meta.interest_rate).toMatchObject({ provenance: "lender_confirmed", sourceNote: "Quoted by phone, 3 Dec" });
    expect(s?.result).toMatchObject({ ok: true, loanPaise: 640000000n, emiPaise: 5554069n });
    expect((await listScenarios(b, groupId))?.map((x) => x.id)).toEqual([id]);
  });

  it("clears an optional input when it is saved empty", async () => {
    const id = await createScenario(a, groupId, "S", "t");
    await saveScenario(a, groupId, id, { name: "S", inputs: [...loanInputs, { key: "other_monthly", value: "50000", provenance: "estimate", sourceNote: null }] }, "t");
    await saveScenario(a, groupId, id, { name: "S", inputs: [{ key: "other_monthly", value: null, provenance: "estimate", sourceNote: null }] }, "t");
    expect((await getScenario(a, groupId, id))?.values.other_monthly).toBeNull();
  });

  it("are invisible and closed to non-members, through the app and raw SQL", async () => {
    const id = await createScenario(a, groupId, "S", "t");
    await saveScenario(a, groupId, id, { name: "S", inputs: loanInputs }, "t");
    expect(await listScenarios(outsider, groupId)).toBeNull();
    expect(await getScenario(outsider, groupId, id)).toBeNull();
    expect(await asApp(outsider, (tx) => tx`SELECT * FROM scenarios`)).toHaveLength(0);
    expect(await asApp(outsider, (tx) => tx`SELECT * FROM scenarios WHERE id = ${id}`)).toHaveLength(0);
    expect(await asApp(outsider, (tx) => tx`SELECT * FROM scenario_inputs WHERE scenario_id = ${id}`)).toHaveLength(0);
    await expect(saveScenario(outsider, groupId, id, { name: "x", inputs: [] }, "t")).rejects.toEqual(new ScenarioError("not_found"));
    await expect(
      asApp(outsider, (tx) => tx`INSERT INTO scenarios (group_id, name, created_by, updated_by) VALUES (${groupId}, 'x', ${outsider}, ${outsider})`),
    ).rejects.toThrow(/row-level security/);
    const del = await asApp(outsider, (tx) => tx`DELETE FROM scenario_inputs WHERE scenario_id = ${id} RETURNING 1`);
    expect(del).toHaveLength(0);
  });

  it("cannot attach an input to another group's scenario", async () => {
    const mine = await createScenario(outsider, otherGroup, "Mine", "t");
    const theirs = await createScenario(a, groupId, "Theirs", "t");
    // Claiming my own group id for their scenario fails the composite foreign key.
    await expect(
      asApp(outsider, (tx) => tx`INSERT INTO scenario_inputs (scenario_id, group_id, input_key, value, provenance, updated_by)
                                 VALUES (${theirs}, ${otherGroup}, 'price', 100, 'user', ${outsider})`),
    ).rejects.toThrow(/foreign key/);
    expect(mine).toBeTruthy();
  });

  it("enforces input rules in the database", async () => {
    const id = await createScenario(a, groupId, "S", "t");
    const put = (key: string, value: string, provenance = "user", note: string | null = null) =>
      asApp(a, (tx) => tx`INSERT INTO scenario_inputs (scenario_id, group_id, input_key, value, provenance, source_note, updated_by)
                          VALUES (${id}, ${groupId}, ${key}, ${value}, ${provenance}, ${note}, ${a})`);
    await expect(put("interest_rate", "31")).rejects.toThrow(/check constraint/);
    await expect(put("tenure_months", "481")).rejects.toThrow(/check constraint/);
    await expect(put("tenure_months", "12.5")).rejects.toThrow(/check constraint/);
    await expect(put("price", "-1")).rejects.toThrow(/check constraint/);
    await expect(put("price", "100.5")).rejects.toThrow(/check constraint/);
    await expect(put("salary", "100")).rejects.toThrow(/check constraint/);
    await expect(put("price", "100", "lender_confirmed")).rejects.toThrow(/check constraint/);
    await expect(put("price", "100", "lender_confirmed", "  ")).rejects.toThrow(/check constraint/);
  });

  it("stops at 20 active scenarios per group", async () => {
    for (let i = 0; i < 20; i++) await createScenario(a, groupId, `S${i}`, "t");
    await expect(createScenario(a, groupId, "one more", "t")).rejects.toEqual(new ScenarioError("limit"));
    const first = (await listScenarios(a, groupId))![0].id;
    await archiveScenario(b, groupId, first, "t");
    await expect(createScenario(a, groupId, "after archiving", "t")).resolves.toBeTruthy();
    expect(await getScenario(a, groupId, first)).toBeNull();
  });

  it("records audit events without amounts", async () => {
    const id = await createScenario(a, groupId, "S", "t");
    await saveScenario(a, groupId, id, { name: "S", inputs: loanInputs }, "t");
    const rows = await owner`SELECT * FROM audit_events WHERE target_id = ${id} ORDER BY id`;
    expect(rows.map((r) => r.action)).toEqual(["scenario.create", "scenario.update"]);
    expect(JSON.stringify(rows)).not.toMatch(/800000000|8\.5|160000000/);
  });
});

describe("lender policies", () => {
  it("shows the seeded, dated lender records to signed-in users, in lender order", async () => {
    const list = await listLenderPolicies(a, MARKET);
    expect(list.map((p) => p.lenderName)).toEqual(["Bank of Baroda", "HDFC Bank", "HDFC Bank", "HDFC Bank"]);
    for (const p of list) {
      expect(p.sourceUrl).toMatch(/^https:\/\//);
      expect(p.verifiedOn).toMatch(/^2026-12-0[89]$/);
      expect(p.scope).toBe("published");
    }
    expect(await asApp(null, (tx) => tx`SELECT * FROM lender_policies`)).toHaveLength(0);
  });

  const policy: PolicyInput = {
    lenderName: "Example Lender",
    product: "Home loan",
    marketId: MARKET,
    topic: "co_applicants",
    ruleText: "A rule",
    sourceTitle: "FAQ",
    sourceUrl: "https://example.com/faq",
    verifiedOn: "2026-12-01",
    scope: "published",
  };

  it("can be written only by platform admins", async () => {
    await expect(saveLenderPolicy(a, null, policy, "t")).rejects.toThrow(/row-level security/);
    const seeded = (await listLenderPolicies(a, MARKET))[0].id;
    expect(await asApp(a, (tx) => tx`UPDATE lender_policies SET rule_text = 'edited' WHERE id = ${seeded} RETURNING id`)).toHaveLength(0);
    await expect(setLenderPolicyStatus(a, seeded, "retired", "t")).rejects.toThrow(/not found/);
    await expect(asApp(a, (tx) => tx`SELECT * FROM platform_admins`)).rejects.toThrow(/permission denied/);
  });

  it("admins add, retire and restore records, with audit events", async () => {
    const id = await saveLenderPolicy(admin, null, policy, "t");
    expect((await listLenderPolicies(a, MARKET)).some((p) => p.id === id)).toBe(true);
    await setLenderPolicyStatus(admin, id, "retired", "t");
    expect((await listLenderPolicies(a, MARKET)).some((p) => p.id === id)).toBe(false);
    expect((await listAllLenderPolicies(admin)).find((p) => p.id === id)?.status).toBe("retired");
    const actions = (await owner`SELECT action FROM audit_events WHERE target_id = ${id} ORDER BY id`).map((r) => r.action);
    expect(actions).toEqual(["admin.lender_policy.create", "admin.lender_policy.retire"]);
  });

  it("hides records tied to a different market", async () => {
    await owner`INSERT INTO markets (id, country_code, state_code, state_name, city, currency, timezone, locale)
                VALUES ('in-ka-bengaluru', 'IN', 'KA', 'Karnataka', 'Bengaluru', 'INR', 'Asia/Kolkata', 'en-IN')
                ON CONFLICT DO NOTHING`;
    const id = await saveLenderPolicy(admin, null, { ...policy, marketId: "in-ka-bengaluru" }, "t");
    expect((await listLenderPolicies(a, MARKET)).some((p) => p.id === id)).toBe(false);
  });
});

describe("lender confirmations", () => {
  const c = { lenderName: "SBI", product: null, whatConfirmed: "Siblings can be co-applicants for this product", how: "in_person" as const, confirmedOn: "2026-12-01" };

  it("are recorded by a member and seen by the group, not outsiders", async () => {
    await addConfirmation(a, groupId, c, "t");
    const list = await listConfirmations(b, groupId);
    expect(list).toHaveLength(1);
    expect(list![0]).toMatchObject({ lenderName: "SBI", recordedByName: "Anil", recordedByYou: false });
    expect(await listConfirmations(outsider, groupId)).toBeNull();
    expect(await asApp(outsider, (tx) => tx`SELECT * FROM lender_confirmations`)).toHaveLength(0);
  });

  it("can be withdrawn only by the member who recorded them", async () => {
    const id = await addConfirmation(a, groupId, c, "t");
    expect(await withdrawConfirmation(b, groupId, id, "t")).toBe(false);
    expect(await listConfirmations(a, groupId)).toHaveLength(1);
    expect(await withdrawConfirmation(a, groupId, id, "t")).toBe(true);
    expect(await listConfirmations(a, groupId)).toHaveLength(0);
  });

  it("refuses dates in the future and edits to the content", async () => {
    await expect(addConfirmation(a, groupId, { ...c, confirmedOn: "2999-01-01" }, "t")).rejects.toThrow(/check constraint/);
    const id = await addConfirmation(a, groupId, c, "t");
    await expect(asApp(a, (tx) => tx`UPDATE lender_confirmations SET what_confirmed = 'changed' WHERE id = ${id}`)).rejects.toThrow(/permission denied/);
  });
});

const lawyer: PartnerInput = {
  category: "lawyer",
  name: "Example Law Chambers",
  serviceArea: "Hyderabad",
  stateCode: "TG",
  marketId: MARKET,
  verificationStatus: "verified",
  verificationNote: "Enrolment checked",
  lastCheckedOn: "2026-12-01",
  registrationIds: "TS/0000/2020",
  compensationDisclosure: "We pay them ₹1,000 per client",
  contactEmail: "office@example.com",
  contactPhone: null,
  website: null,
  isDemo: true,
  status: "listed",
};

describe("partner directory", () => {
  it("is hidden from members while the flag is off, and shown when on", async () => {
    await savePartner(admin, null, lawyer, "t");
    expect(await listDirectory(a, "TG")).toEqual([]);
    expect(await listDirectory(admin, "TG")).toHaveLength(1);
    setFlagsForTests({ partnerDirectoryPublic: true });
    expect((await listDirectory(a, "TG")).map((p) => p.name)).toEqual(["Example Law Chambers"]);
    expect(await listDirectory(a, "KA")).toEqual([]);
  });

  it("keeps fee and demo fields fixed while their flags are off", async () => {
    const id = await savePartner(admin, null, lawyer, "t");
    const [row] = await owner`SELECT compensation_disclosure, is_demo FROM partners WHERE id = ${id}`;
    expect(row).toEqual({ compensation_disclosure: NO_COMPENSATION_DISCLOSURE, is_demo: false });
  });

  it("can be written only by admins, and hidden records stay hidden", async () => {
    await expect(savePartner(a, null, lawyer, "t")).rejects.toThrow(/row-level security/);
    await savePartner(admin, null, { ...lawyer, status: "hidden" }, "t");
    setFlagsForTests({ partnerDirectoryPublic: true });
    expect(await listDirectory(a, "TG")).toEqual([]);
    expect(await asApp(a, (tx) => tx`SELECT * FROM partners`)).toHaveLength(0);
  });

  it("lists in alphabetical order within each category, never by any other ranking", async () => {
    for (const name of ["Zeta Legal", "alpha legal", "Mid Legal"]) await savePartner(admin, null, { ...lawyer, name }, "t");
    setFlagsForTests({ partnerDirectoryPublic: true });
    expect((await listDirectory(a, "TG")).map((p) => p.name)).toEqual(["alpha legal", "Mid Legal", "Zeta Legal"]);
  });
});

describe("handoffs", () => {
  let lawyerId: string, bankId: string, scenarioId: string;
  beforeEach(async () => {
    lawyerId = await savePartner(admin, null, lawyer, "t");
    bankId = await savePartner(admin, null, { ...lawyer, category: "bank", name: "Example Bank" }, "t");
    scenarioId = await createScenario(a, groupId, "S", "t");
    await saveScenario(a, groupId, scenarioId, { name: "S", inputs: loanInputs }, "t");
    await saveMyProfile(a, groupId, { ...EMPTY_PROFILE, targetLocality: "Kondapur", contributionMinPaise: 100n, contributionMaxPaise: 200n }, "t");
    setFlagsForTests({ partnerDirectoryPublic: true });
  });

  it("are unavailable while the directory is off", async () => {
    setFlagsForTests(undefined);
    await expect(createHandoff(a, groupId, { partnerId: lawyerId, fields: [], scenarioId: null }, "t")).rejects.toEqual(new HandoffError("unavailable"));
  });

  it("record consent and show only the chosen details, to that member only", async () => {
    const id = await createHandoff(a, groupId, { partnerId: lawyerId, fields: ["target_locality"], scenarioId }, "t");
    const view = await getMyHandoff(a, groupId, id);
    expect(view?.partner?.contactEmail).toBe("office@example.com");
    expect(view?.fields).toEqual(["target_locality"]);
    expect(view?.scenario?.id).toBe(scenarioId);
    const [row] = await owner`SELECT consent_purpose, consent_version, consented_at FROM handoffs WHERE id = ${id}`;
    expect(row.consent_purpose).toBe("partner_handoff");
    expect(row.consent_version).toMatch(/^draft-/);
    // Another member of the same group sees nothing, through the app or raw SQL.
    expect(await getMyHandoff(b, groupId, id)).toBeNull();
    expect(await listMyHandoffs(b, groupId)).toEqual([]);
    expect(await asApp(b, (tx) => tx`SELECT * FROM handoffs`)).toHaveLength(0);
    // It never appears in the group's activity.
    expect(await owner`SELECT 1 FROM audit_events WHERE target_id = ${id} AND group_id IS NOT NULL`).toHaveLength(0);
  });

  it("share contact details only with lenders while lender handoff is off", async () => {
    await expect(createHandoff(a, groupId, { partnerId: bankId, fields: ["contribution_range"], scenarioId: null }, "t")).rejects.toEqual(
      new HandoffError("contact_only"),
    );
    await expect(createHandoff(a, groupId, { partnerId: bankId, fields: [], scenarioId }, "t")).rejects.toEqual(new HandoffError("contact_only"));
    await expect(createHandoff(a, groupId, { partnerId: bankId, fields: [], scenarioId: null }, "t")).resolves.toBeTruthy();
    setFlagsForTests({ partnerDirectoryPublic: true, lenderDataHandoff: true });
    await expect(createHandoff(a, groupId, { partnerId: bankId, fields: ["contribution_range"], scenarioId: null }, "t")).resolves.toBeTruthy();
  });

  it("cannot include another group's scenario or target a hidden partner", async () => {
    const foreign = await createScenario(outsider, otherGroup, "F", "t");
    await expect(createHandoff(a, groupId, { partnerId: lawyerId, fields: [], scenarioId: foreign }, "t")).rejects.toEqual(new HandoffError("bad_scenario"));
    await expect(
      asApp(a, (tx) => tx`INSERT INTO handoffs (group_id, partner_id, member_id, scenario_id, consent_purpose, consent_version)
                          VALUES (${groupId}, ${lawyerId}, ${a}, ${foreign}, 'partner_handoff', 'v')`),
    ).rejects.toThrow(/foreign key/);
    const hidden = await savePartner(admin, null, { ...lawyer, name: "Hidden", status: "hidden" }, "t");
    await expect(createHandoff(a, groupId, { partnerId: hidden, fields: [], scenarioId: null }, "t")).rejects.toEqual(new HandoffError("unavailable"));
    await expect(
      asApp(a, (tx) => tx`INSERT INTO handoffs (group_id, partner_id, member_id, consent_purpose, consent_version)
                          VALUES (${groupId}, ${hidden}, ${a}, 'partner_handoff', 'v')`),
    ).rejects.toThrow(/row-level security/);
  });

  it("can't be created for someone else or in a group you are not in", async () => {
    await expect(
      asApp(a, (tx) => tx`INSERT INTO handoffs (group_id, partner_id, member_id, consent_purpose, consent_version)
                          VALUES (${groupId}, ${lawyerId}, ${b}, 'partner_handoff', 'v')`),
    ).rejects.toThrow(/row-level security/);
    await expect(createHandoff(a, otherGroup, { partnerId: lawyerId, fields: [], scenarioId: null }, "t")).rejects.toThrow(/row-level security/);
  });

  it("stop showing any content once withdrawn", async () => {
    const id = await createHandoff(a, groupId, { partnerId: lawyerId, fields: ["target_locality"], scenarioId }, "t");
    expect(await withdrawHandoff(b, groupId, id, "t")).toBe(false);
    expect(await withdrawHandoff(a, groupId, id, "t")).toBe(true);
    const view = await getMyHandoff(a, groupId, id);
    expect(view).toMatchObject({ partner: null, profile: null, scenario: null });
    expect(view?.withdrawnAt).toBeInstanceOf(Date);
    expect(await withdrawHandoff(a, groupId, id, "t")).toBe(false);
  });
});
