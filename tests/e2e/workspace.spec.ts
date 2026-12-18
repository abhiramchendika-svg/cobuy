import { expect, test, type Browser, type Page } from "@playwright/test";
import { expectAccessible, freshPage, latestLinkFor, resetAll, signIn } from "./helpers";

test.beforeEach(async () => {
  await resetAll();
});

async function ownerWithGroup(browser: Browser, name = "Kondapur flat") {
  const page = await freshPage(browser);
  await signIn(page, "owner@example.com", "Asha");
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill(name);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  return { page, groupUrl: new URL(page.url()).pathname };
}

async function createLink(page: Page, groupUrl: string, email?: string) {
  await page.goto(`${groupUrl}/invite`);
  if (email) await page.getByLabel("Their email address (optional)").fill(email);
  await page.getByRole("button", { name: "Create invitation" }).click();
  await expect(page.getByText("Invitation created")).toBeVisible();
  if (email) return null;
  return page.getByLabel("Invitation link (shown once)").inputValue();
}

function pathOf(link: string) {
  return link.replace(/^https?:\/\/[^/]+/, "");
}

test("invite by link, sign up, join with consent", async ({ browser }) => {
  const { page: owner, groupUrl } = await ownerWithGroup(browser);
  await owner.goto(`${groupUrl}/invite`);
  await expectAccessible(owner);
  const link = (await createLink(owner, groupUrl))!;
  expect(link).toMatch(/\/join#token=[A-Za-z0-9_-]{43}$/);
  await expectAccessible(owner);

  const guest = await freshPage(browser);
  await guest.goto(pathOf(link));
  await expect(guest.getByRole("link", { name: "Continue", exact: true })).toBeVisible();
  expect(guest.url()).not.toContain("token=");
  await expectAccessible(guest);
  await signIn(guest, "ravi@example.com", "Ravi").catch(async () => {
    // After welcome the groups page redirects straight on to the pending invitation.
  });
  await expect(guest).toHaveURL(/\/join$/);
  await expect(guest.getByRole("heading", { name: "Kondapur flat" })).toBeVisible();
  await expect(guest.getByText("Asha invited you · Hyderabad, Telangana")).toBeVisible();
  await expectAccessible(guest);
  await guest.getByRole("button", { name: "Join group" }).click();
  await expect(guest.getByText("Please confirm you’ve read what joining means.")).toBeVisible();
  await guest.getByLabel(/I’ve read this and want to join/).check();
  await guest.getByRole("button", { name: "Join group" }).click();
  await expect(guest.getByText("You’ve joined Kondapur flat.")).toBeVisible();

  await owner.goto(`${groupUrl}/members`);
  await expect(owner.getByRole("listitem").filter({ hasText: "Ravi" })).toContainText("Member · Active");
  await owner.goto(`${groupUrl}/invite`);
  await expect(owner.getByText(/Joined by Ravi/)).toBeVisible();

  // The same link cannot be used again.
  const third = await freshPage(browser);
  await signIn(third, "third@example.com", "Tara");
  await third.goto(pathOf(link));
  await expect(third.getByText("This invitation has already been used.")).toBeVisible();
});

test("an emailed invitation only works for that address, and owners can cancel invitations", async ({ browser }) => {
  const { page: owner, groupUrl } = await ownerWithGroup(browser);
  await createLink(owner, groupUrl, "priya@example.com");
  await expect(owner.getByText("We emailed the link to priya@example.com")).toBeVisible();
  const emailed = await latestLinkFor("priya@example.com");

  const wrong = await freshPage(browser);
  await signIn(wrong, "not-priya@example.com", "Nina");
  await wrong.goto(pathOf(emailed));
  await expect(wrong.getByText(/sent to a different email address/)).toBeVisible();

  await owner.goto(`${groupUrl}/invite`);
  await owner.getByRole("button", { name: /Cancel invitation/ }).click();
  await expect(owner.getByText("Invitation cancelled. Its link no longer works.")).toBeVisible();
  await expect(owner.getByText("Cancelled", { exact: false }).first()).toBeVisible();

  const priya = await freshPage(browser);
  await signIn(priya, "priya@example.com", "Priya");
  await priya.goto(pathOf(emailed));
  await expect(priya.getByText("This invitation was cancelled by the group owner.")).toBeVisible();
});

test("goals are private until shared, item by item", async ({ browser }) => {
  const { page: owner, groupUrl } = await ownerWithGroup(browser);
  const link = (await createLink(owner, groupUrl))!;
  const guest = await freshPage(browser);
  await signIn(guest, "ravi@example.com", "Ravi");
  await guest.goto(pathOf(link));
  await guest.getByLabel(/I’ve read this and want to join/).check();
  await guest.getByRole("button", { name: "Join group" }).click();
  await expect(guest.getByText("You’ve joined Kondapur flat.")).toBeVisible();

  await guest.goto(`${groupUrl}/goals`);
  await expectAccessible(guest);
  await guest.getByLabel("When would you like to buy?").selectOption("6_to_12_months");
  await guest.getByLabel("From (₹)").fill("15,00,000");
  await guest.getByLabel("Up to (₹)").fill("10,00,000");
  await guest.getByRole("button", { name: "Save my goals" }).click();
  await expect(guest.getByText("The highest amount must be at least the lowest.")).toBeVisible();
  await guest.getByLabel("Up to (₹)").fill("25,00,000");
  await guest.getByLabel("Where would you like to buy?").fill("Kondapur or Miyapur");
  await guest.getByLabel("Share “Timeline” with the group").check();
  await guest.getByRole("button", { name: "Save my goals" }).click();
  await expect(guest.getByText("Saved. 1 item(s) shared with the group.")).toBeVisible();
  // Values are kept with Indian grouping when the form reloads.
  await expect(guest.getByLabel("From (₹)")).toHaveValue("15,00,000");

  await guest.goto(`${groupUrl}/shared`);
  await expect(guest.getByText("₹15,00,000 to ₹25,00,000")).toBeVisible();
  await expect(guest.getByText("Only you").first()).toBeVisible();
  await expectAccessible(guest);

  await owner.goto(`${groupUrl}/shared`);
  const raviCard = owner.locator("section").filter({ has: owner.getByRole("heading", { name: "Ravi" }) });
  await expect(raviCard.getByText("6 to 12 months")).toBeVisible();
  await expect(raviCard.getByText("Not shared").first()).toBeVisible();
  const text = await owner.locator("main").innerText();
  expect(text).not.toContain("15,00,000");
  expect(text).not.toContain("Miyapur");
});

test("owners hand over ownership and remove members with confirmation", async ({ browser }) => {
  const { page: owner, groupUrl } = await ownerWithGroup(browser);
  const link = (await createLink(owner, groupUrl))!;
  const guest = await freshPage(browser);
  await signIn(guest, "ravi@example.com", "Ravi");
  await guest.goto(pathOf(link));
  await guest.getByLabel(/I’ve read this and want to join/).check();
  await guest.getByRole("button", { name: "Join group" }).click();
  await expect(guest.getByText("You’ve joined Kondapur flat.")).toBeVisible();

  // A member sees no management controls.
  await guest.goto(`${groupUrl}/members`);
  await expect(guest.getByRole("button", { name: /Make owner/ })).toHaveCount(0);

  await owner.goto(`${groupUrl}/members`);
  await expectAccessible(owner);
  await owner.getByRole("button", { name: /^Remove Ravi$/ }).first().click();
  await owner.getByRole("button", { name: "Remove Ravi" }).last().click();
  await expect(owner.getByText("Tick the box to confirm the removal.")).toBeVisible();
  await owner.getByRole("button", { name: "Keep Ravi" }).click();

  await owner.getByRole("button", { name: /Make owner \(Ravi\)/ }).click();
  await expect(owner.getByText("Membership updated.")).toBeVisible();
  await owner.getByRole("button", { name: /Step down to member/ }).click();
  await expect(owner.getByText("Membership updated.")).toBeVisible();
  await expect(owner.getByRole("listitem").filter({ hasText: "Asha" })).toContainText("Member · Active");

  // The new owner removes the original owner after confirming.
  await guest.goto(`${groupUrl}/members`);
  await guest.getByRole("button", { name: /^Remove Asha$/ }).click();
  await guest.getByLabel(/Remove Asha from the group/).check();
  await guest.getByRole("button", { name: "Remove Asha" }).last().click();
  await expect(guest.getByRole("listitem").filter({ hasText: "Asha" })).toContainText("Removed");
  expect((await owner.goto(groupUrl))?.status()).toBe(404);
});

test("the readiness checklist is shared and tracks progress", async ({ browser }) => {
  const { page, groupUrl } = await ownerWithGroup(browser);
  await page.goto(`${groupUrl}/checklist`);
  await expect(page.getByText("0 of 8 settled")).toBeVisible();
  await expectAccessible(page);
  await page.getByLabel("Status for Timeline").selectOption("agreed");
  await page.getByLabel("Group notes for Timeline").fill("Everyone can buy by March.");
  await page.getByRole("button", { name: "Save Timeline" }).click();
  await expect(page.getByText("Saved “Timeline”.")).toBeVisible();
  await expect(page.getByText("1 of 8 settled")).toBeVisible();
  await expect(page.getByLabel("Group notes for Timeline")).toHaveValue("Everyone can buy by March.");
  await page.goto(groupUrl);
  await expect(page.getByText("Asha updated the checklist")).toBeVisible();
});
