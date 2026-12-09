import { describe, expect, it } from "vitest";
import { formatDateIST, formatDateTimeIST } from "@/lib/dates";
import { emailSchema, groupNameSchema, loginTokenSchema } from "@/lib/validation";

describe("IST display", () => {
  it("shows UTC instants in India Standard Time", () => {
    // 18:45 UTC on 31 Dec is 00:15 IST on 1 Jan.
    const d = new Date("2026-12-31T18:45:00Z");
    expect(formatDateIST(d)).toBe("1 Jan 2027");
    expect(formatDateTimeIST(d)).toMatch(/^1 Jan 2027, 12:15\s?am IST$/);
  });
});

describe("validation", () => {
  it("normalises email", () => {
    expect(emailSchema.parse("  Asha@Example.COM ")).toBe("asha@example.com");
    expect(emailSchema.safeParse("not-an-email").success).toBe(false);
  });

  it("limits group names and strips whitespace", () => {
    expect(groupNameSchema.parse("  Kondapur flat ")).toBe("Kondapur flat");
    expect(groupNameSchema.safeParse("").success).toBe(false);
    expect(groupNameSchema.safeParse("x".repeat(81)).success).toBe(false);
    expect(groupNameSchema.safeParse("<script>").success).toBe(false);
  });

  it("accepts only well-formed login tokens", () => {
    expect(loginTokenSchema.safeParse("a".repeat(43)).success).toBe(true);
    expect(loginTokenSchema.safeParse("a".repeat(42)).success).toBe(false);
    expect(loginTokenSchema.safeParse("a".repeat(42) + "/").success).toBe(false);
  });
});

describe("calendar dates in IST", () => {
  it("gives today's date in India, not UTC", async () => {
    const { todayIST } = await import("@/lib/dates");
    expect(todayIST(new Date("2026-12-09T19:00:00Z"))).toBe("2026-12-10"); // 00:30 IST next day
    expect(todayIST(new Date("2026-12-09T18:00:00Z"))).toBe("2026-12-09"); // 23:30 IST
  });
  it("formats a calendar date without shifting the day", async () => {
    const { formatCalendarDate } = await import("@/lib/dates");
    expect(formatCalendarDate("2026-12-08")).toBe("8 Dec 2026");
    expect(formatCalendarDate("2026-01-01")).toBe("1 Jan 2026");
  });
});
