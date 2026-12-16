import { describe, expect, it } from "vitest";
import { addFractions, balances, csvCell, csvRow, formatShare, paiseForCsv, parseShare, settleUp, splitEqually } from "@/lib/ledger";

describe("splitEqually", () => {
  it("always adds up, giving leftover paise to the first people", () => {
    expect(splitEqually(100n, ["a", "b", "c"]).map((s) => s.sharePaise)).toEqual([34n, 33n, 33n]);
    expect(splitEqually(2n, ["a", "b", "c"]).map((s) => s.sharePaise)).toEqual([1n, 1n, 0n]);
    for (const amount of [1n, 99n, 1_000_00n, 12_345_678_91n]) {
      for (const n of [1, 2, 3, 4, 5, 6]) {
        const ids = Array.from({ length: n }, (_, i) => `u${i}`);
        expect(splitEqually(amount, ids).reduce((s, x) => s + x.sharePaise, 0n)).toBe(amount);
      }
    }
    expect(() => splitEqually(1n, [])).toThrow();
  });
});

describe("balances and settleUp", () => {
  it("nets expenses against shares and repayments", () => {
    const b = balances(
      [
        { kind: "expense", amountPaise: 900n, paidBy: "a", paidTo: null, splits: splitEqually(900n, ["a", "b", "c"]) },
        { kind: "expense", amountPaise: 300n, paidBy: "b", paidTo: null, splits: splitEqually(300n, ["b", "c"]) },
        { kind: "repayment", amountPaise: 200n, paidBy: "c", paidTo: "a", splits: [] },
      ],
      ["a", "b", "c"],
    );
    const net = Object.fromEntries(b.map((x) => [x.userId, x.net]));
    expect(net).toEqual({ a: 400n, b: -150n, c: -250n });
    expect(b.reduce((s, x) => s + x.net, 0n)).toBe(0n);
    expect(settleUp(b)).toEqual([
      { from: "c", to: "a", amount: 250n },
      { from: "b", to: "a", amount: 150n },
    ]);
  });

  it("includes people not in the starting list, and has nothing to settle when even", () => {
    const b = balances([{ kind: "expense", amountPaise: 10n, paidBy: "gone", paidTo: null, splits: [{ userId: "a", sharePaise: 10n }] }], ["a"]);
    expect(b.map((x) => [x.userId, x.net])).toEqual([
      ["a", -10n],
      ["gone", 10n],
    ]);
    expect(settleUp([{ userId: "a", net: 0n }])).toEqual([]);
  });
});

describe("deed shares", () => {
  it("parses fractions and percentages exactly", () => {
    expect(parseShare("1/2")).toEqual({ n: 1n, d: 2n });
    expect(parseShare(" 2 / 6 ")).toEqual({ n: 1n, d: 3n });
    expect(parseShare("50%")).toEqual({ n: 1n, d: 2n });
    expect(parseShare("33.33%")).toEqual({ n: 3333n, d: 10000n });
    expect(parseShare("100%")).toEqual({ n: 1n, d: 1n });
    for (const bad of ["", "0", "0.5", "0/3", "3/2", "1/0", "101%", "0%", "-1/2", "1/2000000", "12.345%", "half"]) {
      expect(parseShare(bad), bad).toBeNull();
    }
  });

  it("adds exactly and formats for reading", () => {
    expect(addFractions([{ n: 1n, d: 2n }, { n: 1n, d: 3n }, { n: 1n, d: 6n }])).toEqual({ n: 1n, d: 1n });
    expect(addFractions([{ n: 3333n, d: 10000n }, { n: 3333n, d: 10000n }, { n: 3333n, d: 10000n }])).toEqual({ n: 9999n, d: 10000n });
    expect(formatShare({ n: 1n, d: 3n })).toBe("1/3 (33.33%)");
    expect(formatShare({ n: 1n, d: 2n })).toBe("1/2 (50%)");
    expect(formatShare({ n: 1n, d: 8n })).toBe("1/8 (12.5%)");
    expect(formatShare({ n: 1n, d: 1n })).toBe("1/1 (100%)");
  });
});

describe("CSV", () => {
  it("quotes and neutralises formulas, but leaves plain numbers alone", () => {
    expect(csvCell('He said "hi", then left')).toBe('"He said ""hi"", then left"');
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+91 98")).toBe("'+91 98");
    expect(csvCell("@sum")).toBe("'@sum");
    expect(csvCell("-12.50")).toBe("-12.50");
    expect(csvCell("-x")).toBe("'-x");
    expect(csvCell(null)).toBe("");
    expect(csvRow(["a", 1, "line\nbreak"])).toBe('a,1,"line\nbreak"');
    expect(paiseForCsv(123456n)).toBe("1234.56");
    expect(paiseForCsv(-5n)).toBe("-0.05");
  });
});
