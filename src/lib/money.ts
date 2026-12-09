/**
 * Money helpers. Amounts are integer paise held as bigint; binary floating point is
 * never used for money. Display uses Indian digit grouping (12,34,56,789).
 */

/** Groups a string of digits the Indian way: last three, then pairs. */
export function groupIndian(digits: string): string {
  if (!/^\d+$/.test(digits)) throw new Error("groupIndian expects digits only");
  const trimmed = digits.replace(/^0+(?=\d)/, "");
  if (trimmed.length <= 3) return trimmed;
  const last3 = trimmed.slice(-3);
  let rest = trimmed.slice(0, -3);
  const pairs: string[] = [];
  while (rest.length > 2) {
    pairs.unshift(rest.slice(-2));
    rest = rest.slice(0, -2);
  }
  if (rest) pairs.unshift(rest);
  return `${pairs.join(",")},${last3}`;
}

/** Rounds paise to whole rupees, half away from zero (₹0.50 → ₹1, −₹0.50 → −₹1). */
export function roundPaiseToRupees(paise: bigint): bigint {
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const rupees = (abs + 50n) / 100n;
  return negative ? -rupees : rupees;
}

/** "₹12,34,568" — whole rupees, for estimates and scenario figures. */
export function formatRupees(paise: bigint): string {
  const rupees = roundPaiseToRupees(paise);
  const negative = rupees < 0n;
  const body = `₹${groupIndian((negative ? -rupees : rupees).toString())}`;
  return negative ? `−${body}` : body;
}

/** "₹12,34,567.50" — exact, for recorded ledger amounts. */
export function formatPaise(paise: bigint): string {
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const rupees = abs / 100n;
  const rem = (abs % 100n).toString().padStart(2, "0");
  const body = `₹${groupIndian(rupees.toString())}.${rem}`;
  return negative ? `−${body}` : body;
}

const RUPEE_INPUT = /^(?:₹\s*)?(\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/;

/**
 * Parses a user-typed rupee amount ("12,34,567.5", "₹ 1500", "1234567") into paise.
 * Accepts Indian or international grouping. Returns null for anything else, including
 * negatives, more than two decimals, or amounts above ₹1,000 crore.
 */
export function parseRupeesToPaise(input: string): bigint | null {
  const m = RUPEE_INPUT.exec(input.trim());
  if (!m) return null;
  const whole = BigInt(m[1].replace(/,/g, ""));
  const frac = BigInt((m[2] ?? "").padEnd(2, "0") || "0");
  const paise = whole * 100n + frac;
  const MAX = 1_000n * 10_000_000n * 100n; // ₹1,000 crore
  if (paise > MAX) return null;
  return paise;
}

/** For pre-filling inputs: "15,00,000" or "15,00,000.50", without the ₹ sign. */
export function formatPaiseForInput(paise: bigint | null): string {
  if (paise === null) return "";
  const rupees = groupIndian((paise / 100n).toString());
  const rem = paise % 100n;
  return rem === 0n ? rupees : `${rupees}.${rem.toString().padStart(2, "0")}`;
}
