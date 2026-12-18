import { expect, test } from "@playwright/test";
import { expectAccessible, resetAll } from "./helpers";

test.beforeEach(async () => {
  await resetAll();
});

test("a guest starts without an email address and lands in a filled demo group", async ({ page }) => {
  await page.goto("/try");
  await expectAccessible(page);
  await expect(page.getByLabel("Email address")).toHaveCount(0);

  // Both notices are still required.
  await page.getByRole("button", { name: "Start exploring" }).click();
  await expect(page.getByText("Please accept the terms to continue.").first()).toBeVisible();

  await page.getByLabel("Your first name (optional)").fill("Asha");
  await page.getByLabel(/I accept the/).check();
  await page.getByLabel(/I’ve read the/).check();
  await page.getByRole("button", { name: "Start exploring" }).click();

  await expect(page).toHaveURL(/\/groups\/[0-9a-f-]{36}\?demo=1$/);
  await expect(page.getByRole("heading", { level: 1, name: "Demo: Kondapur 3BHK" })).toBeVisible();
  await expect(page.getByText("Welcome! This is your demo group")).toBeVisible();
  await expect(page.getByText("Guest", { exact: true })).toBeVisible();
  await expectAccessible(page);
  const groupUrl = page.url().replace(/\?.*$/, "");

  await page.goto(`${groupUrl}/plan`);
  await expect(page.getByRole("link", { name: "3BHK in Kondapur, 20 years" })).toBeVisible();
  await expect(page.getByRole("link", { name: "2BHK in Miyapur, 15 years" })).toBeVisible();

  await page.goto(`${groupUrl}/ledger`);
  await expect(page.getByText("Lawyer’s title search fee").or(page.getByText("Lawyer's title search fee")).first()).toBeVisible();

  await page.goto(`${groupUrl}/shared`);
  await expect(page.getByText("Kondapur or Gachibowli")).toBeVisible();

  await page.goto(`${groupUrl}/members`);
  await expect(page.getByText("Ravi (demo)", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Meera (demo)", { exact: true }).first()).toBeVisible();

  // No placeholder address is ever shown.
  await page.goto("/account");
  await expect(page.getByText("@guest.conest.invalid")).toHaveCount(0);
  await expect(page.getByText(/Guest, no email address/)).toBeVisible();

  // The guest can still create a real group of their own.
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill("Our flat");
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Our flat" })).toBeVisible();
});
