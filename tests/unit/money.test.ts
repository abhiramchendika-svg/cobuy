import { describe, expect, it } from "vitest";
import { formatPaise, formatPaiseForInput, formatRupees, groupIndian, parseRupeesToPaise, roundPaiseToRupees } from "@/lib/money";

describe("groupIndian", () => {
  it.each([
    ["0", "0"],
    ["7", "7"],
    ["999", "999"],
    ["1000", "1,000"],
    ["99999", "99,999"],
    ["100000", "1,00,000"],
    ["1234567", "12,34,567"],
    ["123456789", "12,34,56,789"],
    ["1000000000", "1,00,00,00,000"],
    ["000123", "123"],
  ])("%s → %s", (input, out) => expect(groupIndian(input)).toBe(out));

  it("rejects non-digits", () => expect(() => groupIndian("12a")).toThrow());
});

describe("rounding paise to rupees", () => {
  it.each([
    [0n, 0n],
    [49n, 0n],
    [50n, 1n],
    [149n, 1n],
    [150n, 2n],
    [-50n, -1n],
    [-49n, 0n],
    [123456789n, 1234568n],
  ])("%s paise → %s rupees", (p, r) => expect(roundPaiseToRupees(p)).toBe(r));
});

describe("formatting", () => {
  it("formats whole rupees with Indian grouping", () => {
    expect(formatRupees(123456789n)).toBe("₹12,34,568");
    expect(formatRupees(0n)).toBe("₹0");
    expect(formatRupees(-150000n)).toBe("−₹1,500");
  });

  it("formats exact paise", () => {
    expect(formatPaise(123456750n)).toBe("₹12,34,567.50");
    expect(formatPaise(5n)).toBe("₹0.05");
    expect(formatPaise(-100n)).toBe("−₹1.00");
  });

  it("handles amounts beyond Number.MAX_SAFE_INTEGER exactly", () => {
    expect(formatPaise(9007199254740993n)).toBe("₹9,00,71,99,25,47,409.93");
  });
});

describe("parseRupeesToPaise", () => {
  it.each([
    ["1500", 150000n],
    ["₹ 1500", 150000n],
    ["12,34,567", 123456700n],
    ["1,234,567", 123456700n],
    ["12,34,567.5", 123456750n],
    ["0.05", 5n],
    ["  75,00,000  ", 750000000n],
  ])("%s → %s", (input, out) => expect(parseRupeesToPaise(input)).toBe(out));

  it.each(["", "abc", "-100", "1.234", "12,3,4", "1e6", "₹", "1,00", "10000000001"])(
    "rejects %j",
    (input) => expect(parseRupeesToPaise(input)).toBeNull(),
  );
});

describe("formatPaiseForInput", () => {
  it("returns an empty string for no value", () => {
    expect(formatPaiseForInput(null)).toBe("");
  });
  it("uses Indian grouping and drops zero paise", () => {
    expect(formatPaiseForInput(150_000_000n)).toBe("15,00,000");
    expect(formatPaiseForInput(0n)).toBe("0");
  });
  it("keeps paise with two digits", () => {
    expect(formatPaiseForInput(123_456_705n)).toBe("12,34,567.05");
  });
  it("round-trips through parseRupeesToPaise", () => {
    for (const p of [0n, 100n, 99_999_900n, 1_234_567_890n, 5n]) {
      expect(parseRupeesToPaise(formatPaiseForInput(p))).toEqual(p);
    }
  });
});
