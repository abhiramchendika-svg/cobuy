import { expect, test } from "@playwright/test";

test("the health check reports ok without revealing anything", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
  expect(res.headers()["cache-control"]).toContain("no-store");
});

test("the housekeeping job only answers the cron secret", async ({ request }) => {
  expect((await request.get("/api/cron/housekeeping")).status()).toBe(404);
  expect((await request.get("/api/cron/housekeeping", { headers: { authorization: "Bearer wrong" } })).status()).toBe(404);
  const ok = await request.get("/api/cron/housekeeping", { headers: { authorization: "Bearer e2e-only-cron-secret-e2e-only-cron-secret" } });
  expect(ok.status()).toBe(200);
  expect((await ok.json()).ok).toBe(true);
});
