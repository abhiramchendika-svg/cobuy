import { describe, expect, it } from "vitest";
import { buildHandoffText, profileLines } from "@/lib/handoff";
import { EMPTY_PROFILE, type MemberProfile } from "@/lib/profile";
import { computeScenario, EMPTY_VALUES } from "@/lib/scenario";

const p: MemberProfile = {
  ...EMPTY_PROFILE,
  targetLocality: "Kondapur",
  timeline: "6_to_12_months",
  contributionMinPaise: 1_500_000_00n,
  contributionMaxPaise: 2_500_000_00n,
  constraintsNote: "Near my office",
};

describe("handoff summary", () => {
  it("includes only the chosen items, and skips chosen items with no answer", () => {
    expect(profileLines(p, ["target_locality", "contribution_range", "occupancy_plan"])).toEqual([
      "Target area: Kondapur",
      "Upfront contribution range: ₹15,00,000 to ₹25,00,000",
    ]);
  });

  it("never includes unchosen answers, even when they exist", () => {
    const text = buildHandoffText({ memberName: "Ravi", partnerName: "X", appName: "Co-buy", profile: p, fields: ["timeline"], scenario: null });
    expect(text).toContain("Timeline: 6 to 12 months");
    expect(text).not.toContain("Kondapur");
    expect(text).not.toContain("15,00,000");
    expect(text).not.toContain("office");
  });

  it("labels scenario figures with where they came from", () => {
    const values = { ...EMPTY_VALUES, price: 80_00_000_00n, down_payment: 16_00_000_00n, interest_rate: "8.5", tenure_months: 240 };
    const text = buildHandoffText({
      memberName: "Ravi",
      partnerName: "X",
      appName: "Co-buy",
      profile: null,
      fields: [],
      scenario: {
        name: "Plan A",
        values,
        meta: { interest_rate: { provenance: "lender_confirmed", sourceNote: "SBI, 3 Dec" }, price: { provenance: "estimate", sourceNote: null } },
        result: computeScenario(values),
      },
    });
    expect(text).toContain("- Property price: ₹80,00,000 (estimate)");
    expect(text).toContain("- Interest rate: 8.5% a year (lender confirmed: SBI, 3 Dec)");
    expect(text).toContain("- Illustrative EMI: ₹55,541 a month");
    expect(text).toContain("not a loan offer");
  });
});
