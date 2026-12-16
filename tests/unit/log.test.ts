import { afterEach, describe, expect, it, vi } from "vitest";
import { errorFields, log, redact } from "@/server/log";

describe("logging", () => {
  afterEach(() => vi.restoreAllMocks());

  it("keeps only allow-listed fields and strips query strings", () => {
    expect(
      redact({ requestId: "r1", route: "/groups/x/ledger/export?from=2026-01-01", email: "a@example.com", amountPaise: 5, note: "x", status: 200 }),
    ).toEqual({ requestId: "r1", route: "/groups/x/ledger/export", status: 200 });
  });

  it("logs error names and SQLSTATE codes, never messages", () => {
    const err = Object.assign(new Error('duplicate key value violates unique constraint "users_email_key" Key (email)=(a@example.com)'), { code: "23505" });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    log("error", "request.error", { ...errorFields(err), route: "/x" });
    const line = spy.mock.calls[0][0] as string;
    expect(JSON.parse(line)).toMatchObject({ level: "error", event: "request.error", errorName: "Error", errorCode: "23505", route: "/x" });
    expect(line).not.toContain("example.com");
    expect(errorFields(Object.assign(new Error("x"), { code: "not a code; DROP" }))).toEqual({ errorName: "Error", errorCode: undefined, digest: undefined });
  });
});
