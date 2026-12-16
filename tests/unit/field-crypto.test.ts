import { describe, expect, it, vi } from "vitest";

const K1 = "v1:dGVzdC1vbmx5LWZpZWxkLWtleS10ZXN0LW9ubHktMDA=";
const K2 = "v2:ZTJlLW9ubHktZmllbGQta2V5LWUyZS1vbmx5LTAwMDA=";

async function useKeys(current: string, previous = "") {
  Object.assign(process.env, {
    NODE_ENV: "test",
    DATABASE_URL: "postgres://x@localhost/x",
    APP_URL: "http://localhost:3000",
    RATE_LIMIT_SECRET: "test-only-secret-test-only-secret-0000",
    FIELD_ENCRYPTION_KEY: current,
    FIELD_ENCRYPTION_PREVIOUS_KEYS: previous,
  });
  vi.resetModules();
  return import("@/server/field-crypto");
}

describe("field encryption", () => {
  it("round-trips, including empty and non-ASCII text", async () => {
    const { decryptField, encryptField } = await useKeys(K1);
    for (const v of ["", "150000000", "Kondapur, near the metro", "కొండాపూర్ ₹"]) expect(decryptField(encryptField(v, "aad"), "aad")).toBe(v);
  });

  it("fails on a different context, tampering or a missing key", async () => {
    const { decryptField, encryptField } = await useKeys(K1);
    const t = encryptField("secret", "row-a");
    expect(() => decryptField(t, "row-b")).toThrow();
    const parts = t.split(".");
    parts[2] = parts[2].slice(0, -1) + (parts[2].endsWith("A") ? "B" : "A");
    expect(() => decryptField(parts.join("."), "row-a")).toThrow();
    const second = await useKeys(K2);
    expect(() => second.decryptField(t, "row-a")).toThrow(/Unknown field encryption key/);
  });

  it("reads values written with a previous key after rotation", async () => {
    const first = await useKeys(K1);
    const old = first.encryptField("secret", "ctx");
    const rotated = await useKeys(K2, K1);
    expect(rotated.decryptField(old, "ctx")).toBe("secret");
    expect(rotated.encryptField("new", "ctx")).toMatch(/^v2\./);
  });

  it("rejects malformed keys", async () => {
    const { parseKey } = await useKeys(K1);
    expect(() => parseKey("v1:short")).toThrow();
    expect(() => parseKey("k1:dGVzdC1vbmx5LWZpZWxkLWtleS10ZXN0LW9ubHktMDA=")).toThrow();
  });
});
