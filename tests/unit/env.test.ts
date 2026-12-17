import { afterEach, describe, expect, it, vi } from "vitest";

const base = {
  DATABASE_URL: "postgres://u:p@localhost:5432/db",
  RATE_LIMIT_SECRET: "x".repeat(32),
  FIELD_ENCRYPTION_KEY: "v1:dGVzdC1vbmx5LWZpZWxkLWtleS10ZXN0LW9ubHktMDA=",
};

async function loadEnv(vars: Record<string, string>) {
  vi.resetModules();
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries({ ...base, ...vars })) vi.stubEnv(k, v);
  const mod = await import("@/server/env");
  return mod.env;
}

afterEach(() => vi.unstubAllEnvs());

describe("environment guard", () => {
  it("refuses development email transports on a real production host", async () => {
    const env = await loadEnv({ NODE_ENV: "production", APP_URL: "https://cobuy.example", APP_STAGE: "production", EMAIL_TRANSPORT: "console" });
    expect(() => env()).toThrow(/not allowed in production/);
    const env2 = await loadEnv({ NODE_ENV: "production", APP_URL: "https://cobuy.example", APP_STAGE: "production", EMAIL_TRANSPORT: "file" });
    expect(() => env2()).toThrow(/not allowed in production/);
  });

  it("allows log email only on a staging host", async () => {
    const staging = await loadEnv({ NODE_ENV: "production", APP_URL: "https://cobuy.example", APP_STAGE: "staging", EMAIL_TRANSPORT: "log" });
    expect(staging().EMAIL_TRANSPORT).toBe("log");
    const prod = await loadEnv({ NODE_ENV: "production", APP_URL: "https://cobuy.example", APP_STAGE: "production", EMAIL_TRANSPORT: "log" });
    expect(() => prod()).toThrow(/only with APP_STAGE=staging/);
    const unset = await loadEnv({ NODE_ENV: "production", APP_URL: "https://cobuy.example", EMAIL_TRANSPORT: "log" });
    expect(() => unset()).toThrow(/APP_STAGE/);
    const console_ = await loadEnv({ NODE_ENV: "production", APP_URL: "https://cobuy.example", APP_STAGE: "staging", EMAIL_TRANSPORT: "console" });
    expect(() => console_()).toThrow(/not allowed in production/);
  });

  it("refuses demo data on a real production host", async () => {
    const env = await loadEnv({
      NODE_ENV: "production",
      APP_URL: "https://cobuy.example",
      EMAIL_TRANSPORT: "console",
      FLAG_DEMO_SEED: "true",
    });
    expect(() => env()).toThrow();
  });

  it("allows a local production build for end-to-end tests", async () => {
    const env = await loadEnv({ NODE_ENV: "production", APP_URL: "http://localhost:3100", EMAIL_TRANSPORT: "file" });
    expect(env().EMAIL_TRANSPORT).toBe("file");
  });

  it("defaults every feature flag to off", async () => {
    const env = await loadEnv({ NODE_ENV: "development", APP_URL: "http://localhost:3000" });
    const e = env();
    expect([
      e.FLAG_PARTNER_DIRECTORY_PUBLIC,
      e.FLAG_PARTNER_REFERRAL_FEES,
      e.FLAG_LENDER_DATA_HANDOFF,
      e.FLAG_LEGAL_TEMPLATES,
      e.FLAG_JURISDICTION_COSTS,
      e.FLAG_DEMO_SEED,
    ]).toEqual([false, false, false, false, false, false]);
  });

  it("names missing variables without printing values", async () => {
    const env = await loadEnv({ NODE_ENV: "development", APP_URL: "not a url" });
    expect(() => env()).toThrow(/APP_URL/);
    expect(() => env()).not.toThrow(/xxxxxxxx/);
  });

  it("refuses the development field encryption key on a real production host", async () => {
    const env = await loadEnv({
      NODE_ENV: "production",
      APP_URL: "https://cobuy.example",
      EMAIL_TRANSPORT: "console",
      FIELD_ENCRYPTION_KEY: "v1:ZGV2LW9ubHktZmllbGQta2V5LWRldi1vbmx5LTAwMDA=",
    });
    expect(() => env()).toThrow(/development key/);
    const missing = await loadEnv({ NODE_ENV: "development", APP_URL: "http://localhost:3000", FIELD_ENCRYPTION_KEY: "" });
    expect(() => missing()).toThrow(/FIELD_ENCRYPTION_KEY/);
  });
});
