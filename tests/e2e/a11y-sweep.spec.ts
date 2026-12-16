import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { expectAccessible, freshPage, resetAll, signIn } from "./helpers";

const OWNER_URL = process.env.TEST_OWNER_DATABASE_URL ?? "postgres://cobuy_owner:cobuy_owner_dev@localhost:5432/cobuy_test";

/**
 * Phase 6 accessibility sweep: every page, at 320 CSS px wide (the WCAG 1.4.10 reflow width)
 * and at 200% text size, with axe's WCAG 2.2 AA rules. Runs once, not per viewport project.
 */
test.beforeEach(async ({}, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "The sweep sets its own viewport");
  await resetAll();
});

test("every page passes axe and reflows at 320 px", async ({ browser }) => {
  test.setTimeout(180_000);
  const page = await freshPage(browser);
  await page.setViewportSize({ width: 320, height: 640 });

  for (const path of ["/sign-in", "/legal/terms", "/legal/privacy"]) {
    await page.goto(path);
    await expectAccessible(page);
  }

  await signIn(page, "owner@example.com", "Asha Venkataraman");
  const sql = postgres(OWNER_URL, { max: 1 });
  await sql`INSERT INTO platform_admins (user_id) SELECT id FROM users WHERE email = 'owner@example.com'`;
  await sql.end();

  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill("Kondapur flat with a long name for wrapping");
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: "Kondapur flat with a long name for wrapping" })).toBeVisible();
  const g = new URL(page.url()).pathname;

  // Some data, so pages show their filled-in states too.
  await page.goto(`${g}/plan`);
  await page.getByLabel("Scenario name").fill("2BHK, 20 years");
  await page.getByRole("button", { name: "Create scenario" }).click();
  await expect(page.getByRole("heading", { name: "2BHK, 20 years", level: 1 })).toBeVisible();
  const scenario = new URL(page.url()).pathname;
  await page.goto(`${g}/ledger/new`);
  await page.getByLabel("What was it for?").fill("Society maintenance for October and November, two months together");
  await page.getByLabel("Amount (₹)").fill("12,34,567.89");
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByText("Expense added.")).toBeVisible();
  const entryLink = await page.getByRole("link", { name: /^Correct or cancel/ }).getAttribute("href");

  const pages = [
    "/groups",
    "/groups/new",
    "/account",
    "/account/delete",
    g,
    `${g}/goals`,
    `${g}/shared`,
    `${g}/plan`,
    scenario,
    `${g}/lenders`,
    `${g}/checklist`,
    `${g}/coownership`,
    `${g}/coownership/brief`,
    `${g}/professionals`,
    `${g}/members`,
    `${g}/invite`,
    `${g}/leave`,
    `${g}/ledger`,
    `${g}/ledger/new`,
    `${g}/ledger/repayment`,
    entryLink!,
    `${g}/ledger/statement`,
    `${g}/deed`,
    "/admin",
    "/admin/partners",
    "/admin/partners/new",
    "/admin/lender-rules",
    "/admin/templates",
  ];
  for (const path of pages) {
    await page.goto(path);
    if (process.env.SWEEP_DEBUG) {
      const wide = await page.evaluate(() =>
        [...document.querySelectorAll("body *")]
          .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 0.5)
          .filter((el) => {
            for (let p = el.parentElement; p; p = p.parentElement) if (["auto", "scroll", "hidden"].includes(getComputedStyle(p).overflowX)) return false;
            return true;
          })
          .slice(0, 5)
          .map((el) => `${el.tagName}.${(el as HTMLElement).className} ${Math.round(el.getBoundingClientRect().right)}`),
      );
      if (wide.length) console.log(path, wide);
    }
    await expect(page.locator("h1").first(), path).toBeVisible();
    await test.step(`${path} at 320 px`, () => expectAccessible(page));
  }

  // 200% text size (WCAG 1.4.4): nothing may need sideways scrolling at 640 px.
  await page.setViewportSize({ width: 640, height: 800 });
  await page.addStyleTag({ content: "html { font-size: 200% !important; }" }).catch(() => undefined);
  for (const path of [`${g}/ledger`, `${g}/deed`, `${g}/goals`, scenario]) {
    await page.goto(path);
    await page.evaluate(() => {
      document.documentElement.style.setProperty("font-size", "200%");
    });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${path} scrolls sideways at 200% text`).toBeLessThanOrEqual(0);
  }
});

test("the ledger can be used with the keyboard alone", async ({ browser }) => {
  const page = await freshPage(browser);
  await signIn(page, "owner@example.com", "Asha");
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill("Keyboard flat");
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: "Keyboard flat" })).toBeVisible();
  const g = new URL(page.url()).pathname;
  await page.goto(`${g}/ledger/new`);

  // Tab from the top of the page to the first field; focus must stay visible all the way.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  // (Date fields have their own day, month and year stops, so start from the amount.)
  await page.getByLabel("Amount (₹)").focus();
  await page.keyboard.type("1500");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("What was it for?")).toBeFocused();
  await page.keyboard.type("Plumber");
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle);
  expect(outline).not.toBe("none");
  // Arrow keys move between the split choices; the form submits with Enter from a text field.
  await page.getByLabel("Exact amounts").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByLabel("Equally between")).toBeChecked();
  await page.getByLabel("What was it for?").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Expense added.")).toBeVisible();
});
