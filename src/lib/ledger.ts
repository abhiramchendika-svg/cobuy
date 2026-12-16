/**
 * Pure helpers for the after-purchase ledger and deed shares. Money is integer paise
 * (bigint) throughout; shares are exact fractions. Nothing here derives ownership from
 * spending: deed shares are only ever what members type in from the registered deed.
 */

export const LEDGER_CATEGORIES = {
  loan_emi: "Home loan EMI",
  maintenance: "Society maintenance",
  property_tax: "Property tax",
  repairs: "Repairs and upkeep",
  utilities: "Utilities",
  insurance: "Insurance",
  registration: "Stamp duty and registration",
  furnishing: "Furnishing",
  other: "Other",
} as const;
export type LedgerCategory = keyof typeof LEDGER_CATEGORIES;
export const LEDGER_CATEGORY_KEYS = Object.keys(LEDGER_CATEGORIES) as LedgerCategory[];

export type LedgerKind = "expense" | "repayment";

/**
 * Splits `amount` equally between `userIds`, in the order given. Leftover paise go one each
 * to the first people in the list, so the shares always add up to the amount exactly.
 */
export function splitEqually(amount: bigint, userIds: string[]): { userId: string; sharePaise: bigint }[] {
  if (userIds.length === 0) throw new Error("splitEqually needs at least one person");
  if (amount < 0n) throw new Error("splitEqually needs a non-negative amount");
  const n = BigInt(userIds.length);
  const base = amount / n;
  const rem = amount % n;
  return userIds.map((userId, i) => ({ userId, sharePaise: base + (BigInt(i) < rem ? 1n : 0n) }));
}

export interface BalanceEntry {
  kind: LedgerKind;
  amountPaise: bigint;
  paidBy: string;
  paidTo: string | null;
  splits: { userId: string; sharePaise: bigint }[];
}

export interface MemberBalance {
  userId: string;
  /** Expenses this person paid for the group. */
  paid: bigint;
  /** This person's part of the group's expenses. */
  share: bigint;
  /** Repayments this person made to others. */
  repaidOut: bigint;
  /** Repayments this person received. */
  repaidIn: bigint;
  /** Positive: others owe this person. Negative: this person owes others. */
  net: bigint;
}

/** Totals per person over the entries that are in force (corrected and cancelled versions left out by the caller). */
export function balances(entries: BalanceEntry[], userIds: string[]): MemberBalance[] {
  const map = new Map<string, MemberBalance>();
  const get = (id: string) => {
    let b = map.get(id);
    if (!b) {
      b = { userId: id, paid: 0n, share: 0n, repaidOut: 0n, repaidIn: 0n, net: 0n };
      map.set(id, b);
    }
    return b;
  };
  userIds.forEach(get);
  for (const e of entries) {
    if (e.kind === "expense") {
      get(e.paidBy).paid += e.amountPaise;
      for (const s of e.splits) get(s.userId).share += s.sharePaise;
    } else if (e.paidTo) {
      get(e.paidBy).repaidOut += e.amountPaise;
      get(e.paidTo).repaidIn += e.amountPaise;
    }
  }
  for (const b of map.values()) b.net = b.paid - b.share + b.repaidOut - b.repaidIn;
  return [...map.values()];
}

/**
 * One simple way to settle up: whoever owes most pays whoever is owed most, repeatedly.
 * Ties break on the order of `nets`, so the result is stable. Amounts always add up.
 */
export function settleUp(nets: { userId: string; net: bigint }[]): { from: string; to: string; amount: bigint }[] {
  const debtors = nets.filter((n) => n.net < 0n).map((n) => ({ userId: n.userId, left: -n.net }));
  const creditors = nets.filter((n) => n.net > 0n).map((n) => ({ userId: n.userId, left: n.net }));
  const out: { from: string; to: string; amount: bigint }[] = [];
  const biggest = (xs: { left: bigint }[]) => xs.reduce((best, x, i) => (x.left > xs[best].left ? i : best), 0);
  while (debtors.some((d) => d.left > 0n) && creditors.some((c) => c.left > 0n)) {
    const d = debtors[biggest(debtors)];
    const c = creditors[biggest(creditors)];
    const amount = d.left < c.left ? d.left : c.left;
    out.push({ from: d.userId, to: c.userId, amount });
    d.left -= amount;
    c.left -= amount;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Deed shares as exact fractions
// ---------------------------------------------------------------------------

export interface Fraction {
  n: bigint;
  d: bigint;
}

const gcd = (a: bigint, b: bigint): bigint => {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b) [a, b] = [b, a % b];
  return a;
};

export function reduce(f: Fraction): Fraction {
  const g = gcd(f.n, f.d) || 1n;
  return { n: f.n / g, d: f.d / g };
}

export function addFractions(fs: Fraction[]): Fraction {
  return fs.reduce((acc, f) => reduce({ n: acc.n * f.d + f.n * acc.d, d: acc.d * f.d }), { n: 0n, d: 1n } as Fraction);
}

export const MAX_DENOMINATOR = 1_000_000n;

/**
 * Reads a share as written in a deed: "1/2", "1 / 3", "50%", "33.33%" or "0.5" is not
 * accepted (ambiguous). Returns a reduced fraction greater than 0 and at most 1, or null.
 */
export function parseShare(input: string): Fraction | null {
  const s = input.trim().replace(/\s+/g, "");
  let m = /^(\d{1,7})\/(\d{1,7})$/.exec(s);
  if (m) {
    const f = { n: BigInt(m[1]), d: BigInt(m[2]) };
    if (f.d === 0n || f.n === 0n || f.n > f.d || f.d > MAX_DENOMINATOR) return null;
    return reduce(f);
  }
  m = /^(\d{1,3})(?:\.(\d{1,2}))?%$/.exec(s);
  if (m) {
    const frac = (m[2] ?? "").padEnd(2, "0");
    const n = BigInt(m[1]) * 100n + BigInt(frac || "0");
    if (n === 0n || n > 10_000n) return null;
    return reduce({ n, d: 10_000n });
  }
  return null;
}

/** "1/3 (33.33%)", "1/2 (50%)". The percentage is rounded for reading only. */
export function formatShare(f: Fraction): string {
  const basisPoints = (f.n * 1_000_000n) / f.d; // percent × 10,000
  const rounded = (basisPoints + 50n) / 100n; // percent × 100, half up
  const whole = rounded / 100n;
  const rem = rounded % 100n;
  const pct = rem === 0n ? `${whole}` : `${whole}.${rem.toString().padStart(2, "0").replace(/0$/, "")}`;
  return `${f.n}/${f.d} (${pct}%)`;
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/**
 * One CSV cell. Quotes when needed, and neutralises spreadsheet formulas: a cell that
 * starts with = + - @ tab or carriage return is prefixed with an apostrophe (plain
 * numbers such as "-12.50" are left alone).
 */
export function csvCell(value: string | number | bigint | null | undefined): string {
  if (value === null || value === undefined) return "";
  let s = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const csvRow = (cells: (string | number | bigint | null | undefined)[]) => cells.map(csvCell).join(",");

/** "1234.50" for CSV: plain digits, no grouping or currency sign, so spreadsheets read it as a number. */
export function paiseForCsv(paise: bigint): string {
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  return `${negative ? "-" : ""}${abs / 100n}.${(abs % 100n).toString().padStart(2, "0")}`;
}
