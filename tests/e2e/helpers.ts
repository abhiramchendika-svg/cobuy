import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

const OUTBOX = path.join(process.cwd(), "tests/.outbox");
const OWNER_URL = process.env.TEST_OWNER_DATABASE_URL ?? "postgres://cobuy_owner:cobuy_owner_dev@localhost:5432/cobuy_test";

export async function resetAll() {
  const sql = postgres(OWNER_URL, { max: 1, onnotice: () => {} });
  // CASCADE also empties lender_policies (it references users), so the seed is re-applied.
  await sql`TRUNCATE users, login_tokens, sessions, rate_limit_hits, groups, memberships,
            consents, audit_events, idempotency_keys, invitations, member_profiles, checklist_states,
            platform_admins, scenarios, scenario_inputs, lender_policies, lender_confirmations,
            partners, handoffs, coownership_topics, coownership_agreements, legal_templates,
              ledger_entries, ledger_splits, deed_records, deed_shares, deed_confirmations RESTART IDENTITY CASCADE`;
  await sql.unsafe(await readFile(path.join(process.cwd(), "db/migrations/0005_seed_lender_policies.sql"), "utf8"));
  await sql.end();
  await rm(OUTBOX, { recursive: true, force: true });
}

export async function latestLinkFor(email: string): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const files = (await readdir(OUTBOX).catch(() => [] as string[])).sort().reverse();
    for (const f of files) {
      const msg = JSON.parse(await readFile(path.join(OUTBOX, f), "utf8")) as { to: string; text: string };
      if (msg.to === email) {
        const m = /(https?:\/\/\S+#token=[A-Za-z0-9_-]+)/.exec(msg.text);
        if (m) return m[1];
      }
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`no sign-in email for ${email}`);
}

/** WCAG 2.2 AA rule set; any violation fails the test with its rule ids. */
export async function expectAccessible(page: Page) {
  // Wait for stylesheets so contrast is measured on the final rendering.
  await page.waitForLoadState("load");
  // After a client-side navigation Next.js sets the new <title> a moment after the content appears.
  await page.waitForFunction(() => document.title.trim().length > 0);
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} node(s)`)).toEqual([]);
  // Reflow (WCAG 1.4.10): the page itself must never scroll sideways.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "page scrolls horizontally").toBeLessThanOrEqual(0);
}

export async function signIn(page: Page, email: string, name?: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page).toHaveURL(/\/sign-in\/check-email$/);
  const link = await latestLinkFor(email);
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await page.getByRole("button", { name: "Continue signing in" }).click();
  if (name !== undefined) {
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByLabel("Your name").fill(name);
    await page.getByLabel(/I accept the terms of service/).check();
    await page.getByLabel(/I’ve read the privacy notice/).check();
    await page.getByRole("button", { name: "Continue" }).click();
  }
  await expect(page).toHaveURL(/\/groups$/);
}

/** A page in its own context, so each person has separate cookies (and axe can run). */
export async function freshPage(browser: import("@playwright/test").Browser) {
  const context = await browser.newContext();
  return context.newPage();
}
