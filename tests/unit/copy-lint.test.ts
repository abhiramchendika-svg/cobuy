import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * UI copy must not promise approvals, returns, liquidity or safety (brief: "Use respectful
 * language"). This scans every component and page for banned phrases.
 */
const BANNED = [
  /\bguarantee(d|s)?\b/i,
  /\bpre-?approved\b/i,
  /\bapproved for\b/i,
  /\brisk[- ]free\b/i,
  /\binstant(ly)? (exit|sell|sale)/i,
  /\bliquid(ity)?\b/i,
  /\bredeemable\b/i,
  /\bequity balance\b/i,
  /\b(high|assured|guaranteed) returns?\b/i,
  /\bapproved\b(?! by a lawyer)/i,
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : full.endsWith(".tsx") ? [full] : [];
  });
}

describe("UI copy", () => {
  const sources = files(path.join(process.cwd(), "src"));

  it("finds the UI sources", () => expect(sources.length).toBeGreaterThan(10));

  it.each(sources.map((f) => [path.relative(process.cwd(), f), f]))("%s has no banned claims", (_rel, file) => {
    const text = readFileSync(file, "utf8");
    const hits = BANNED.filter((re) => re.test(text)).map(String);
    expect(hits).toEqual([]);
  });
});
