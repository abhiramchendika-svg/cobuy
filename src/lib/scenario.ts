import Decimal from "decimal.js";

/**
 * Illustrative scenario maths. Money is integer paise (bigint) at the edges; the
 * instalment formula runs in decimal.js at 28 significant digits. Binary floating
 * point is never used. Results are planning estimates, not lender figures.
 */
const Dec = Decimal.clone({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export const PROVENANCE = {
  user: { label: "Our own figure", short: "Own figure" },
  estimate: { label: "Rough estimate", short: "Estimate" },
  lender_confirmed: { label: "Confirmed by a lender", short: "Lender confirmed" },
} as const;
export type Provenance = keyof typeof PROVENANCE;
export const PROVENANCE_KEYS = Object.keys(PROVENANCE) as Provenance[];

export type InputUnit = "rupees" | "percent" | "years";

export interface InputDef {
  key: ScenarioInputKey;
  label: string;
  unit: InputUnit;
  required: boolean;
  hint: string;
  group: "loan" | "upfront" | "monthly";
}

export const SCENARIO_INPUT_KEYS = [
  "price",
  "down_payment",
  "interest_rate",
  "tenure_months",
  "one_time_costs",
  "maintenance_monthly",
  "property_tax_yearly",
  "insurance_yearly",
  "other_monthly",
] as const;
export type ScenarioInputKey = (typeof SCENARIO_INPUT_KEYS)[number];

export const SCENARIO_INPUTS: readonly InputDef[] = [
  { key: "price", label: "Property price (₹)", unit: "rupees", required: true, group: "loan", hint: "The price you expect to agree with the seller." },
  { key: "down_payment", label: "Down payment (₹)", unit: "rupees", required: true, group: "loan", hint: "The part of the price the group pays from its own money. The rest is the loan." },
  {
    key: "interest_rate",
    label: "Interest rate (% a year)",
    unit: "percent",
    required: true,
    group: "loan",
    hint: "Use a rate a lender has quoted you. Rates differ by lender, product and borrower, and floating rates change.",
  },
  { key: "tenure_months", label: "Loan tenure (years)", unit: "years", required: true, group: "loan", hint: "How many years you would repay over. Lenders set their own maximum." },
  {
    key: "one_time_costs",
    label: "Other upfront costs (₹)",
    unit: "rupees",
    required: false,
    group: "upfront",
    hint: "Your own estimate of stamp duty, registration, legal fees and moving in. Check current rates with the Telangana Registration and Stamps Department or your lawyer.",
  },
  { key: "maintenance_monthly", label: "Maintenance (₹ a month)", unit: "rupees", required: false, group: "monthly", hint: "Society or association charges." },
  { key: "property_tax_yearly", label: "Property tax (₹ a year)", unit: "rupees", required: false, group: "monthly", hint: "Shown per month in the results." },
  { key: "insurance_yearly", label: "Insurance (₹ a year)", unit: "rupees", required: false, group: "monthly", hint: "Home and any loan-linked cover. Shown per month in the results." },
  { key: "other_monthly", label: "Other regular costs (₹ a month)", unit: "rupees", required: false, group: "monthly", hint: "Utilities you would share, repairs fund, and so on." },
];

export const INPUT_LABEL: Record<ScenarioInputKey, string> = Object.fromEntries(
  SCENARIO_INPUTS.map((d) => [d.key, d.label]),
) as Record<ScenarioInputKey, string>;

/** Validation limits, shared by the form, the server and the database CHECKs. */
export const LIMITS = {
  maxRatePercent: new Dec(30),
  minTenureMonths: 1,
  maxTenureMonths: 480,
} as const;

export interface ScenarioValues {
  price: bigint | null;
  down_payment: bigint | null;
  /** Percent a year as a decimal string, for example "8.35". */
  interest_rate: string | null;
  tenure_months: number | null;
  one_time_costs: bigint | null;
  maintenance_monthly: bigint | null;
  property_tax_yearly: bigint | null;
  insurance_yearly: bigint | null;
  other_monthly: bigint | null;
}

export const EMPTY_VALUES: ScenarioValues = {
  price: null,
  down_payment: null,
  interest_rate: null,
  tenure_months: null,
  one_time_costs: null,
  maintenance_monthly: null,
  property_tax_yearly: null,
  insurance_yearly: null,
  other_monthly: null,
};

export type ScenarioResult =
  | { ok: false; missing: ScenarioInputKey[]; problem: string | null }
  | {
      ok: true;
      loanPaise: bigint;
      /** Monthly instalment, rounded half-up to the paisa. Display rounds to the rupee. */
      emiPaise: bigint;
      /** Sum of all instalments if the rate never changed, and the interest part of it. */
      totalRepaidPaise: bigint;
      totalInterestPaise: bigint;
      /** Maintenance + tax/12 + insurance/12 + other, rounded to the paisa. */
      monthlyCostsPaise: bigint;
      monthlyTotalPaise: bigint;
      upfrontTotalPaise: bigint;
      monthlyEntered: boolean;
      upfrontCostsEntered: boolean;
    };

const toPaise = (d: Decimal): bigint => BigInt(d.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toFixed(0));

/**
 * Equated monthly instalment on a reducing balance:
 *   EMI = P × r × (1 + r)^n ÷ ((1 + r)^n − 1), with r = annual % ÷ 12 ÷ 100,
 * and EMI = P ÷ n when the rate is zero. P and the result are in paise.
 */
export function emiExact(principalPaise: bigint, annualRatePercent: string, months: number): Decimal {
  if (principalPaise < 0n) throw new Error("principal must not be negative");
  if (!Number.isInteger(months) || months < 1) throw new Error("tenure must be a whole number of months, at least 1");
  const P = new Dec(principalPaise.toString());
  const r = new Dec(annualRatePercent).div(1200);
  if (r.isNegative()) throw new Error("rate must not be negative");
  if (P.isZero()) return new Dec(0);
  if (r.isZero()) return P.div(months);
  const f = r.plus(1).pow(months);
  return P.mul(r).mul(f).div(f.minus(1));
}

export function computeScenario(v: ScenarioValues): ScenarioResult {
  const missing = SCENARIO_INPUTS.filter((d) => d.required && v[d.key] === null).map((d) => d.key);
  if (missing.length) return { ok: false, missing, problem: null };
  const price = v.price!;
  const down = v.down_payment!;
  if (down > price) return { ok: false, missing: [], problem: "The down payment is more than the property price." };
  const rate = new Dec(v.interest_rate!);
  if (rate.isNegative() || rate.gt(LIMITS.maxRatePercent)) return { ok: false, missing: [], problem: "Enter an interest rate between 0 and 30%." };
  const n = v.tenure_months!;
  if (n < LIMITS.minTenureMonths || n > LIMITS.maxTenureMonths) return { ok: false, missing: [], problem: "Enter a tenure between 1 and 40 years." };

  const loan = price - down;
  const emi = emiExact(loan, v.interest_rate!, n);
  const emiPaise = toPaise(emi);
  const totalRepaid = toPaise(emi.mul(n));
  const monthlyCosts = toPaise(
    new Dec((v.maintenance_monthly ?? 0n).toString())
      .plus(new Dec((v.property_tax_yearly ?? 0n).toString()).div(12))
      .plus(new Dec((v.insurance_yearly ?? 0n).toString()).div(12))
      .plus(new Dec((v.other_monthly ?? 0n).toString())),
  );
  return {
    ok: true,
    loanPaise: loan,
    emiPaise,
    totalRepaidPaise: totalRepaid,
    totalInterestPaise: totalRepaid - loan,
    monthlyCostsPaise: monthlyCosts,
    monthlyTotalPaise: emiPaise + monthlyCosts,
    upfrontTotalPaise: down + (v.one_time_costs ?? 0n),
    monthlyEntered: [v.maintenance_monthly, v.property_tax_yearly, v.insurance_yearly, v.other_monthly].some((x) => x !== null),
    upfrontCostsEntered: v.one_time_costs !== null,
  };
}

/** "8.35" style: 0 to 30, at most three decimals. Returns the normalised string or null. */
export function parseRatePercent(input: string): string | null {
  const s = input.trim().replace(/%$/, "").trim();
  if (!/^\d{1,2}(\.\d{1,3})?$/.test(s)) return null;
  const d = new Dec(s);
  if (d.gt(LIMITS.maxRatePercent)) return null;
  return d.toString();
}

/** Whole years, 1 to 40, returned as months. */
export function parseTenureYears(input: string): number | null {
  const s = input.trim();
  if (!/^\d{1,2}$/.test(s)) return null;
  const years = Number(s);
  if (years < 1 || years > 40) return null;
  return years * 12;
}

/** Sum of shared ranges across members, for comparison with what the scenario needs. */
export function sumRanges(ranges: { min: bigint | null; max: bigint | null }[]): { min: bigint; max: bigint; count: number } {
  let min = 0n;
  let max = 0n;
  let count = 0;
  for (const r of ranges) {
    if (r.min === null || r.max === null) continue;
    min += r.min;
    max += r.max;
    count += 1;
  }
  return { min, max, count };
}
