import { expect, test } from "@playwright/test";
import { expectAccessible, latestLinkFor, resetAll, signIn } from "./helpers";

test.beforeEach(async () => {
  await resetAll();
});

test("first-run journey: sign in, accept notices, create a group, see membership", async ({ page }) => {
  await page.goto("/");
  await expectAccessible(page);
  await page.getByRole("link", { name: "Sign in or create an account" }).click();

  await expectAccessible(page);
  // Invalid email shows an inline, associated error.
  await page.getByLabel("Email address").fill("not-an-email");
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByText("Enter a valid email address, like name@example.com.").first()).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveAttribute("aria-invalid", "true");

  await page.getByLabel("Email address").fill("Asha@Example.com");
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page).toHaveURL(/check-email$/);
  await expectAccessible(page);

  const link = await latestLinkFor("asha@example.com");
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(page.getByRole("button", { name: "Continue signing in" })).toBeVisible();
  // The token is removed from the address bar before the person continues.
  expect(page.url()).not.toContain("token=");
  await expectAccessible(page);
  await page.getByRole("button", { name: "Continue signing in" }).click();

  await expect(page).toHaveURL(/\/welcome$/);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Please accept the terms to continue.")).toBeVisible();
  await page.getByLabel("Your name").fill("Asha");
  await page.getByLabel(/I accept the terms of service/).check();
  await page.getByLabel(/I’ve read the privacy notice/).check();
  await page.getByRole("button", { name: "Continue" }).click();

  await expect(page).toHaveURL(/\/groups$/);
  await expect(page.getByRole("heading", { name: "Start your first group" })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: "Create a group" }).click();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByText("Give your group a name.").first()).toBeVisible();
  await page.getByLabel("Group name").fill("Kondapur flat");
  await expect(page.getByLabel("Where are you looking?")).toHaveValue("in-tg-hyderabad");
  await page.getByRole("button", { name: "Create group" }).click();

  await expect(page.getByRole("heading", { name: "Kondapur flat" })).toBeVisible();
  await expect(page.getByText("Hyderabad, Telangana · Private group")).toBeVisible();
  await expect(page.getByText("Asha created the group")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("navigation", { name: "Group sections" }).getByRole("link", { name: "Members" }).click();
  const members = page.getByRole("listitem").filter({ hasText: "Asha" });
  await expect(members.first()).toContainText("(you)");
  await expect(members.first()).toContainText("Owner · Active");
  await expectAccessible(page);

  await page.getByRole("link", { name: "Account" }).click();
  await expect(page.getByText("Terms of service (draft)").first()).toBeVisible();
  await expect(page.getByText(/Version draft-2026-12-09 · Given/).first()).toBeVisible();
  await expectAccessible(page);
});

test("a sign-in link works only once", async ({ page, context }) => {
  await signIn(page, "once@example.com", "Once");
  const link = await latestLinkFor("once@example.com");
  await context.clearCookies();
  await page.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await page.getByRole("button", { name: "Continue signing in" }).click();
  await expect(page.getByText(/expired or was already used/)).toBeVisible();
});

test("signed-out visitors are sent to sign in", async ({ page }) => {
  for (const path of ["/groups", "/groups/new", "/account"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
});

test("a member of one group cannot open another group's pages", async ({ browser }) => {
  const a = await browser.newPage();
  await signIn(a, "alice@example.com", "Alice");
  await a.goto("/groups/new");
  await a.getByLabel("Group name").fill("Alice private");
  await a.getByRole("button", { name: "Create group" }).click();
  await expect(a.getByRole("heading", { name: "Alice private" })).toBeVisible();
  const groupUrl = new URL(a.url()).pathname;

  const b = await browser.newPage();
  await signIn(b, "bob@example.com", "Bob");
  for (const path of [groupUrl, ...["/leave", "/goals", "/shared", "/checklist", "/members", "/invite", "/plan", "/lenders", "/professionals", "/coownership", "/coownership/brief", "/ledger", "/ledger/new", "/ledger/repayment", "/ledger/statement", "/deed"].map((p) => groupUrl + p)]) {
    const res = await b.goto(path);
    expect(res?.status()).toBe(404);
    await expect(b.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await expect(b.getByText("Alice private")).toHaveCount(0);
  }
  // The CSV download is a route, not a page: it must refuse with 404 and leak nothing.
  const csv = await b.request.get(`${groupUrl}/ledger/export`);
  expect(csv.status()).toBe(404);
  expect(await csv.text()).not.toContain("Alice private");
  await b.goto("/groups");
  await expect(b.getByText("Alice private")).toHaveCount(0);
});

test("leaving a group asks for confirmation and removes access", async ({ page }) => {
  await signIn(page, "leaver@example.com", "Lee");
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill("Temporary");
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: "Temporary" })).toBeVisible();
  const groupUrl = new URL(page.url()).pathname;

  await page.getByRole("link", { name: "Leave this group" }).click();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Leave group" }).click();
  await expect(page.getByText("Tick the box to confirm you want to leave.")).toBeVisible();
  await page.getByLabel(/I understand I’ll lose access/).check();
  await page.getByRole("button", { name: "Leave group" }).click();
  await expect(page).toHaveURL(/\/groups\?left=1$/);
  await expect(page.getByText("You’ve left the group.")).toBeVisible();
  expect((await page.goto(groupUrl))?.status()).toBe(404);
});

test("sign out everywhere ends the session", async ({ page, context }) => {
  await signIn(page, "secure@example.com", "Sam");
  const cookies = await context.cookies();
  const session = cookies.find((c) => c.name.includes("cobuy_session"));
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe("Lax");
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out everywhere" }).click();
  await expect(page).toHaveURL(/signed-out=everywhere/);
  await page.goto("/groups");
  await expect(page).toHaveURL(/\/sign-in$/);
});

test("account deletion is requested with confirmation and can be cancelled", async ({ page }) => {
  await signIn(page, "deleteme@example.com", "Dee");
  await page.goto("/account");
  await page.getByRole("link", { name: "Request account deletion" }).click();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Request deletion" }).click();
  await expect(page.getByText("Tick the box to confirm.")).toBeVisible();
  await page.getByLabel(/I want to delete my account/).check();
  await page.getByRole("button", { name: "Request deletion" }).click();
  await expect(page.getByText("Deletion requested")).toBeVisible();
  await page.getByRole("button", { name: "Cancel the request" }).click();
  await expect(page.getByText("Deletion requested")).toHaveCount(0);
});

test("security headers and keyboard skip link", async ({ page }) => {
  const res = await page.goto("/sign-in");
  const headers = res!.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["content-security-policy"]).toMatch(/script-src 'self' 'nonce-/);
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-powered-by"]).toBeUndefined();
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main")).toBeFocused();
});

test("draft legal pages are clearly marked as drafts", async ({ page }) => {
  for (const path of ["/legal/terms", "/legal/privacy"]) {
    await page.goto(path);
    await expect(page.getByText("Draft for review")).toBeVisible();
    await expectAccessible(page);
  }
});
