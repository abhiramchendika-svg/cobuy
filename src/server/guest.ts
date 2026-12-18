import "server-only";
import { randomUUID } from "node:crypto";
import { anonymous } from "./db";
import { hashToken } from "./crypto";
import { SESSION_TTL_SECONDS } from "./auth/constants";
import { acceptRequiredNotices } from "./consent";
import { createGroup } from "./groups";
import { acceptInvitation, createInvitation } from "./invitations";
import { createScenario, saveScenario } from "./scenarios";
import { updateChecklistItem } from "./checklist";
import { recordEntry } from "./ledger";
import { saveMyProfile } from "./profiles";
import { EMPTY_PROFILE } from "@/lib/profile";
import { todayIST } from "@/lib/dates";
import type { InputUpdate } from "./scenarios";

/** The made-up people who share the demo group with every guest. */
export const DEMO_PEOPLE = ["Ravi (demo)", "Meera (demo)"] as const;
export const DEMO_GROUP_NAME = "Demo: Kondapur 3BHK";

/**
 * Opens a guest session: a user with no email address, plus the demo people for their sample
 * group. Returns the guest's id and the demo people's ids.
 */
export async function startGuestSession(sessionToken: string): Promise<{ userId: string; personaIds: string[] }> {
  return anonymous(async (tx) => {
    const [row] = await tx<{ user_id: string; persona_ids: string[] }[]>`
      SELECT * FROM auth_guest_sign_in(${hashToken(sessionToken)}, ${SESSION_TTL_SECONDS}, ${DEMO_PEOPLE as unknown as string[]})`;
    return { userId: row.user_id, personaIds: row.persona_ids };
  });
}

const rupees = (r: number) => (BigInt(Math.round(r)) * 100n).toString();
const inputs = (values: Partial<Record<InputUpdate["key"], string>>, estimates: InputUpdate["key"][] = []): InputUpdate[] =>
  Object.entries(values).map(([key, value]) => ({
    key: key as InputUpdate["key"],
    value: value ?? null,
    provenance: estimates.includes(key as InputUpdate["key"]) ? "estimate" : "user",
    sourceNote: null,
  }));

/** IST calendar date `days` before today, as YYYY-MM-DD. */
function daysAgo(days: number): string {
  return todayIST(new Date(Date.now() - days * 24 * 60 * 60 * 1000));
}

/**
 * Fills a sample group so a guest sees the product working: two demo people with shared goals,
 * two scenarios, checklist progress and a few ledger entries. Every write goes through the same
 * functions members use, so the demo obeys the same rules. Returns the demo group id.
 */
export async function seedDemoGroup(guestId: string, personaIds: string[]): Promise<string> {
  const [ravi, meera] = personaIds;
  const req = () => randomUUID();
  await Promise.all(personaIds.map((id, i) => acceptRequiredNotices(id, DEMO_PEOPLE[i], req())));

  const groupId = await createGroup(guestId, {
    name: DEMO_GROUP_NAME,
    marketId: "in-tg-hyderabad",
    idempotencyKey: req(),
    requestId: req(),
  });
  for (const persona of [ravi, meera]) {
    const inv = await createInvitation(guestId, groupId, { invitedEmail: null, label: "Demo", idempotencyKey: req() });
    const token = inv.link ? /#token=([A-Za-z0-9_-]{43})/.exec(inv.link)?.[1] : undefined;
    if (!token) throw new Error("demo invitation has no token");
    await acceptInvitation(persona, token);
  }

  await saveMyProfile(
    ravi,
    groupId,
    {
      ...EMPTY_PROFILE,
      intendedUse: "primary_residence",
      targetLocality: "Kondapur or Gachibowli",
      timeline: "6_to_12_months",
      contributionMinPaise: 1_000_000_00n,
      contributionMaxPaise: 1_200_000_00n,
      monthlyMinPaise: 35_000_00n,
      monthlyMaxPaise: 40_000_00n,
      occupancyPlan: "will_live_there",
      sharedFields: ["intended_use", "target_locality", "timeline", "contribution_range", "monthly_range", "occupancy_plan"],
    },
    req(),
  );
  await saveMyProfile(
    meera,
    groupId,
    {
      ...EMPTY_PROFILE,
      intendedUse: "primary_residence",
      targetLocality: "Close to a metro station",
      timeline: "6_to_12_months",
      contributionMinPaise: 600_000_00n,
      contributionMaxPaise: 800_000_00n,
      occupancyPlan: "may_live_there",
      constraintsNote: "Needs to be within 40 minutes of Hitec City.",
      sharedFields: ["target_locality", "timeline", "contribution_range", "occupancy_plan", "constraints_note"],
    },
    req(),
  );

  const kondapur = await createScenario(ravi, groupId, "3BHK in Kondapur, 20 years", req());
  await saveScenario(
    ravi,
    groupId,
    kondapur,
    {
      name: "3BHK in Kondapur, 20 years",
      inputs: inputs(
        {
          price: rupees(1_20_00_000),
          down_payment: rupees(24_00_000),
          interest_rate: "8.5",
          tenure_months: "240",
          one_time_costs: rupees(9_00_000),
          maintenance_monthly: rupees(4_500),
          property_tax_yearly: rupees(12_000),
        },
        ["one_time_costs", "property_tax_yearly"],
      ),
    },
    req(),
  );
  const miyapur = await createScenario(meera, groupId, "2BHK in Miyapur, 15 years", req());
  await saveScenario(
    meera,
    groupId,
    miyapur,
    {
      name: "2BHK in Miyapur, 15 years",
      inputs: inputs(
        {
          price: rupees(78_00_000),
          down_payment: rupees(18_00_000),
          interest_rate: "8.4",
          tenure_months: "180",
          one_time_costs: rupees(6_00_000),
          maintenance_monthly: rupees(3_000),
        },
        ["one_time_costs"],
      ),
    },
    req(),
  );

  await updateChecklistItem(ravi, groupId, { key: "area_and_budget", status: "agreed", note: "West Hyderabad, up to ₹1.25 Cr all-in." }, req());
  await updateChecklistItem(meera, groupId, { key: "timeline_agreed", status: "agreed", note: "Aim to register before next Diwali." }, req());
  await updateChecklistItem(
    ravi,
    groupId,
    { key: "lender_coapplicant_rules", status: "discussing", note: "Ravi is calling two banks this week." },
    req(),
  );
  await updateChecklistItem(meera, groupId, { key: "costs_split", status: "discussing", note: null }, req());

  const everyone = [guestId, ravi, meera];
  const equalSplit = (totalRupees: number) => {
    const total = BigInt(totalRupees) * 100n;
    const each = total / 3n;
    return everyone.map((userId, i) => ({ userId, sharePaise: i === 0 ? total - each * 2n : each }));
  };
  const expense = (paidBy: string, days: number, description: string, amount: number, category: "other" | "registration") =>
    recordEntry(paidBy, groupId, {
      kind: "expense",
      correctsEntryId: null,
      reason: null,
      occurredOn: daysAgo(days),
      category,
      description,
      note: null,
      amountPaise: BigInt(amount) * 100n,
      paidBy,
      paidTo: null,
      splits: equalSplit(amount),
      idempotencyKey: req(),
    });
  await expense(ravi, 12, "Site visits: cabs and parking", 2_400, "other");
  await expense(guestId, 6, "Lawyer's title search fee", 15_000, "registration");
  await recordEntry(meera, groupId, {
    kind: "repayment",
    correctsEntryId: null,
    reason: null,
    occurredOn: daysAgo(2),
    category: null,
    description: "UPI to Ravi for site visits",
    note: null,
    amountPaise: 800_00n,
    paidBy: meera,
    paidTo: ravi,
    splits: [],
    idempotencyKey: req(),
  });

  return groupId;
}
