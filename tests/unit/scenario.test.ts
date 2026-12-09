import { describe, expect, it } from "vitest";
import {
  computeScenario,
  EMPTY_VALUES,
  emiExact,
  parseRatePercent,
  parseTenureYears,
  sumRanges,
  type ScenarioValues,
} from "@/lib/scenario";
import { roundPaiseToRupees } from "@/lib/money";

const L = (rupees: number) => BigInt(rupees) * 100n; // rupees → paise
const emiRupees = (rupees: number, rate: string, months: number) =>
  roundPaiseToRupees(BigInt(emiExact(L(rupees), rate, months).toDecimalPlaces(0).toFixed(0)));

describe("EMI formula", () => {
  // Cross-check: Bajaj Housing Finance's published "EMI per lakh" table at 7.25% a year
  // (bajajfinserv.in/home-loan-emi-per-lakh, stored copy retrieved 10 Sep 2026).
  it.each([
    [384, 671n],
    [360, 682n],
    [240, 790n],
    [180, 913n],
    [120, 1174n],
    [60, 1992n],
  ])("₹1 lakh at 7.25%% over %i months matches the published ₹%i", (months, expected) => {
    expect(emiRupees(100_000, "7.25", months)).toBe(expected);
  });

  // Independent reference values computed with Python's decimal module at 40 digits.
  it.each([
    [5_000_000, "8.5", 240, "4339116"],
    [7_500_000, "9.15", 300, "6371190"],
    [10_000_000_000, "8.5", 360, "7689134836"],
  ])("₹%i at %s%% over %i months is %s paise", (rupees, rate, months, paise) => {
    expect(emiExact(L(rupees), rate, months).toDecimalPlaces(0).toFixed(0)).toBe(paise);
  });

  it("divides evenly at a zero rate", () => {
    expect(emiExact(L(1_200_000), "0", 12).toFixed(0)).toBe(L(100_000).toString());
  });

  it("charges one month of interest over a one-month tenure", () => {
    expect(emiExact(L(100_000), "12", 1).toFixed(0)).toBe(L(101_000).toString());
  });

  it("is zero for a zero loan, and rejects bad input", () => {
    expect(emiExact(0n, "8", 240).isZero()).toBe(true);
    expect(() => emiExact(-1n, "8", 240)).toThrow();
    expect(() => emiExact(L(1), "8", 0)).toThrow();
    expect(() => emiExact(L(1), "8", 1.5)).toThrow();
    expect(() => emiExact(L(1), "-1", 12)).toThrow();
  });

  it("handles tiny amounts without going negative", () => {
    expect(emiExact(100n, "8.5", 360).toDecimalPlaces(0).toFixed(0)).toBe("1");
  });
});

const base: ScenarioValues = {
  ...EMPTY_VALUES,
  price: L(8_000_000),
  down_payment: L(1_600_000),
  interest_rate: "8.5",
  tenure_months: 240,
};

describe("computeScenario", () => {
  it("lists the missing required inputs", () => {
    const r = computeScenario(EMPTY_VALUES);
    expect(r).toEqual({ ok: false, missing: ["price", "down_payment", "interest_rate", "tenure_months"], problem: null });
  });

  it("derives the loan, instalment and totals", () => {
    const r = computeScenario(base);
    if (!r.ok) throw new Error("expected a result");
    expect(r.loanPaise).toBe(L(6_400_000));
    // 64 lakh at 8.5% over 20 years: ₹55,540.69 (Python decimal reference).
    expect(r.emiPaise).toBe(5_554_069n);
    expect(r.totalInterestPaise).toBe(r.totalRepaidPaise - r.loanPaise);
    expect(r.monthlyEntered).toBe(false);
    expect(r.monthlyTotalPaise).toBe(r.emiPaise);
    expect(r.upfrontTotalPaise).toBe(L(1_600_000));
  });

  it("adds yearly costs as twelfths and one-time costs upfront", () => {
    const r = computeScenario({
      ...base,
      maintenance_monthly: L(3_000),
      property_tax_yearly: L(12_000),
      insurance_yearly: L(6_000),
      other_monthly: L(500),
      one_time_costs: L(600_000),
    });
    if (!r.ok) throw new Error("expected a result");
    expect(r.monthlyCostsPaise).toBe(L(3_000 + 1_000 + 500 + 500));
    expect(r.monthlyTotalPaise).toBe(r.emiPaise + L(5_000));
    expect(r.upfrontTotalPaise).toBe(L(2_200_000));
    expect(r.upfrontCostsEntered).toBe(true);
  });

  it("rounds a yearly cost that does not divide by 12 half-up to the paisa", () => {
    const r = computeScenario({ ...base, property_tax_yearly: 100n }); // ₹1 a year
    if (!r.ok) throw new Error("expected a result");
    expect(r.monthlyCostsPaise).toBe(8n); // 8.33 paise → 8
  });

  it("refuses a down payment above the price, and out-of-range rates or tenures", () => {
    expect(computeScenario({ ...base, down_payment: L(9_000_000) })).toMatchObject({ ok: false });
    expect(computeScenario({ ...base, interest_rate: "30.001" })).toMatchObject({ ok: false });
    expect(computeScenario({ ...base, tenure_months: 481 })).toMatchObject({ ok: false });
  });

  it("allows paying the whole price upfront", () => {
    const r = computeScenario({ ...base, down_payment: base.price });
    expect(r).toMatchObject({ ok: true, loanPaise: 0n, emiPaise: 0n, totalInterestPaise: 0n });
  });
});

describe("input parsing", () => {
  it.each([
    ["8.35", "8.35"],
    ["8.350", "8.35"],
    [" 9 % ", "9"],
    ["0", "0"],
    ["30", "30"],
  ])("rate %j → %j", (input, out) => expect(parseRatePercent(input)).toBe(out));

  it.each(["", "-1", "30.5", "8.3456", "abc", "1e2", "100"])("rejects rate %j", (input) =>
    expect(parseRatePercent(input)).toBeNull(),
  );

  it("parses whole years into months", () => {
    expect(parseTenureYears("20")).toBe(240);
    expect(parseTenureYears("1")).toBe(12);
    expect(parseTenureYears("40")).toBe(480);
    for (const bad of ["0", "41", "2.5", "", "x"]) expect(parseTenureYears(bad)).toBeNull();
  });
});

describe("sumRanges", () => {
  it("adds complete ranges and counts them, skipping incomplete ones", () => {
    expect(
      sumRanges([
        { min: L(100), max: L(200) },
        { min: null, max: L(500) },
        { min: L(50), max: L(50) },
      ]),
    ).toEqual({ min: L(150), max: L(250), count: 2 });
  });
});
