import { expect, test, type Browser, type Page } from "@playwright/test";
import postgres from "postgres";
import { expectAccessible, freshPage, resetAll, signIn } from "./helpers";

const OWNER_URL = process.env.TEST_OWNER_DATABASE_URL ?? "postgres://cobuy_owner:cobuy_owner_dev@localhost:5432/cobuy_test";

test.beforeEach(async () => {
  await resetAll();
});

async function ownerWithGroup(browser: Browser, email = "owner@example.com", name = "Asha", group = "Kondapur flat") {
  const page = await freshPage(browser);
  await signIn(page, email, name);
  await page.goto("/groups/new");
  await page.getByLabel("Group name").fill(group);
  await page.getByRole("button", { name: "Create group" }).click();
  await expect(page.getByRole("heading", { name: group })).toBeVisible();
  return { page, groupUrl: new URL(page.url()).pathname };
}

async function addMember(browser: Browser, owner: Page, groupUrl: string, email: string, name: string) {
  await owner.goto(`${groupUrl}/invite`);
  await owner.getByRole("button", { name: "Create invitation" }).click();
  await expect(owner.getByText("Invitation created")).toBeVisible();
  const link = await owner.getByLabel("Invitation link (shown once)").inputValue();
  const guest = await freshPage(browser);
  await signIn(guest, email, name);
  await guest.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await guest.getByLabel(/I’ve read this and want to join/).check();
  await guest.getByRole("button", { name: "Join group" }).click();
  await expect(guest.getByText(`You’ve joined`)).toBeVisible();
  return guest;
}

async function grantAdmin(email: string) {
  const sql = postgres(OWNER_URL, { max: 1, onnotice: () => {} });
  await sql`INSERT INTO platform_admins (user_id) SELECT id FROM users WHERE email = ${email}`;
  await sql.end();
}

test("a group builds a scenario, sees its workings and records what a lender said", async ({ browser }) => {
  const { page: owner, groupUrl } = await ownerWithGroup(browser);
  const ravi = await addMember(browser, owner, groupUrl, "ravi@example.com", "Ravi");
  // Ravi shares his upfront range; it feeds the group comparison.
  await ravi.goto(`${groupUrl}/goals`);
  await ravi.getByLabel("From (₹)").fill("10,00,000");
  await ravi.getByLabel("Up to (₹)").fill("12,00,000");
  await ravi.getByLabel("Share “Upfront contribution range” with the group").check();
  await ravi.getByRole("button", { name: "Save my goals" }).click();
  await expect(ravi.getByText(/Saved\./)).toBeVisible();

  await owner.goto(`${groupUrl}/plan`);
  await expect(owner.getByText("No scenarios yet")).toBeVisible();
  await expectAccessible(owner);
  await owner.getByLabel("Scenario name").fill("2BHK, 20 years");
  await owner.getByRole("button", { name: "Create scenario" }).click();
  await expect(owner.getByRole("heading", { name: "2BHK, 20 years", level: 1 })).toBeVisible();
  await expect(owner.getByText(/To see figures, add: property price, down payment, interest rate, loan tenure/)).toBeVisible();
  await expectAccessible(owner);

  await owner.getByLabel("Property price (₹)", { exact: true }).fill("80,00,000");
  await owner.getByLabel("Down payment (₹)", { exact: true }).fill("16,00,000");
  await owner.getByLabel("Interest rate (% a year)", { exact: true }).fill("45");
  await owner.getByLabel("Loan tenure (years)", { exact: true }).fill("20");
  await owner.getByLabel("Where this figure comes from (Interest rate (% a year))").selectOption("lender_confirmed");
  await owner.getByRole("button", { name: "Save and recalculate" }).click();
  await expect(owner.getByText("Some figures need another look. Nothing was saved.")).toBeVisible();
  await expect(owner.getByText("Enter a rate between 0 and 30, like 8.5.")).toBeVisible();
  await expect(owner.getByText("Say which lender confirmed this, and when.")).toBeVisible();
  // What was typed is still there.
  await expect(owner.getByLabel("Property price (₹)", { exact: true })).toHaveValue("80,00,000");
  await expectAccessible(owner);

  await owner.getByLabel("Interest rate (% a year)", { exact: true }).fill("8.5");
  await owner.getByLabel("Source or note (optional) for Interest rate (% a year)").fill("Example Bank, by phone, 3 Dec");
  await owner.getByLabel("Maintenance (₹ a month) (optional)", { exact: true }).fill("3,000");
  await owner.getByRole("button", { name: "Save and recalculate" }).click();
  await expect(owner.getByText("Saved and recalculated.")).toBeVisible();

  const results = owner.locator("section").filter({ has: owner.getByRole("heading", { name: "Results" }) });
  await expect(results.getByText("₹64,00,000", { exact: true }).first()).toBeVisible();
  await expect(results.getByText("₹55,541 a month")).toBeVisible(); // EMI
  await expect(results.getByText("₹58,541 a month")).toBeVisible(); // EMI + maintenance
  await owner.getByText("How these are worked out").click();
  await expect(owner.getByText("n, the number of months: 240")).toBeVisible();
  await expect(owner.getByText("Illustration only")).toBeVisible();
  await expect(owner.getByText("₹10,00,000 to ₹12,00,000")).toBeVisible();
  await expect(owner.getByText(/From 1 of 2 members, against ₹16,00,000 needed upfront/)).toBeVisible();
  await expect(owner.getByText(/Confirmed by a lender/).first()).toBeVisible();
  await expectAccessible(owner);

  // Ravi sees and edits the same scenario.
  await ravi.goto(`${groupUrl}/plan`);
  await ravi.getByRole("link", { name: "2BHK, 20 years" }).click();
  await ravi.getByLabel("Loan tenure (years)", { exact: true }).fill("25");
  await ravi.getByRole("button", { name: "Save and recalculate" }).click();
  await expect(ravi.getByText("Saved and recalculated.")).toBeVisible();
  await expect(ravi.getByText(/Last changed by Ravi/)).toBeVisible();

  // Lender rules: published, attributed and dated; then the group's own note.
  await owner.goto(`${groupUrl}/lenders`);
  await expect(owner.getByRole("heading", { name: "HDFC Bank" })).toBeVisible();
  await expect(owner.getByRole("heading", { name: "Bank of Baroda" })).toBeVisible();
  await expect(owner.getByText("8 Dec 2026").first()).toBeVisible();
  await expect(owner.getByText(/All co-owners of the property need to be co-applicants/)).toBeVisible();
  await expectAccessible(owner);
  await owner.getByRole("button", { name: "Add to the group’s record" }).click();
  await expect(owner.getByText("Check the highlighted answers.")).toBeVisible();
  await owner.getByLabel("Lender", { exact: true }).fill("Example Bank");
  await owner.getByLabel("What they confirmed").fill("All three of us can apply as co-applicants for this product.");
  await owner.getByLabel("How they told you").selectOption("in_person");
  await owner.getByLabel("Date").fill("2026-12-03");
  await owner.getByRole("button", { name: "Add to the group’s record" }).click();
  await expect(owner.getByText("Added to the group’s record.")).toBeVisible();
  await expectAccessible(owner);

  await ravi.goto(`${groupUrl}/lenders`);
  await expect(ravi.getByText("All three of us can apply as co-applicants for this product.")).toBeVisible();
  await expect(ravi.getByText(/noted by Asha/)).toBeVisible();
  await expect(ravi.getByRole("button", { name: /Withdraw this note/ })).toHaveCount(0);
  await owner.getByRole("button", { name: /Withdraw this note/ }).click();
  await expect(owner.getByText("Note withdrawn.")).toBeVisible();
  await expect(owner.getByText("All three of us can apply as co-applicants for this product.")).toHaveCount(0);

  // Someone outside the group can't open the scenario.
  const scenarioPath = (await owner.goto(`${groupUrl}/plan`), await owner.getByRole("link", { name: "2BHK, 20 years" }).getAttribute("href"))!;
  const outsider = await freshPage(browser);
  await signIn(outsider, "outsider@example.com", "Omar");
  expect((await outsider.goto(scenarioPath))?.status()).toBe(404);
});

test("the directory stays closed to members; staff curate it and a member-sent handoff shares only what was chosen", async ({ browser }) => {
  const { page: member, groupUrl: memberGroup } = await ownerWithGroup(browser, "member@example.com", "Meera", "Meera flat");
  await member.goto(`${memberGroup}/professionals`);
  await expect(member.getByRole("heading", { name: "The directory isn’t open yet" })).toBeVisible();
  await expectAccessible(member);
  expect((await member.goto("/admin"))?.status()).toBe(404);
  expect((await member.goto("/admin/partners"))?.status()).toBe(404);

  // A staff member (granted from the command line, never in the app).
  const staff = await freshPage(browser);
  await signIn(staff, "staff@example.com", "Sam");
  await grantAdmin("staff@example.com");
  await staff.goto("/admin");
  await expect(staff.getByRole("heading", { name: "Staff", level: 1 })).toBeVisible();
  await expectAccessible(staff);

  await staff.goto("/admin/partners/new");
  await expectAccessible(staff);
  await staff.getByRole("button", { name: "Save" }).click();
  await expect(staff.getByText("Check the highlighted answers.")).toBeVisible();
  await staff.getByLabel("Type").selectOption("lawyer");
  await staff.getByLabel("Name").fill("Example Law Chambers");
  await staff.getByLabel("Service area").fill("Hyderabad");
  await staff.getByLabel("Our check").selectOption("verified");
  await staff.getByLabel("Email (optional)").fill("office@example.com");
  await staff.getByLabel("Listing").selectOption("listed");
  await staff.getByRole("button", { name: "Save" }).click();
  await expect(staff.getByText("Saved.")).toBeVisible();
  await staff.goto("/admin/partners/new");
  await staff.getByLabel("Type").selectOption("bank");
  await staff.getByLabel("Name").fill("Example Bank");
  await staff.getByLabel("Service area").fill("Telangana");
  await staff.getByLabel("Phone (optional)").fill("+91 40 0000 0000");
  await staff.getByLabel("Listing").selectOption("listed");
  await staff.getByRole("button", { name: "Save" }).click();
  await expect(staff.getByRole("link", { name: "Example Bank" })).toBeVisible();
  await expectAccessible(staff);

  // Members still can't see the listings while the directory flag is off.
  await member.goto(`${memberGroup}/professionals`);
  await expect(member.getByText("Example Law Chambers")).toHaveCount(0);

  // Staff preview the member journey in a group of their own.
  await staff.goto("/groups/new");
  await staff.getByLabel("Group name").fill("Staff test group");
  await staff.getByRole("button", { name: "Create group" }).click();
  await expect(staff.getByRole("heading", { name: "Staff test group" })).toBeVisible();
  const staffGroup = new URL(staff.url()).pathname;
  await staff.goto(`${staffGroup}/goals`);
  await staff.getByLabel("Where would you like to buy?").fill("Kondapur");
  await staff.getByLabel("Practical constraints (optional)").fill("Private detail that must not be sent");
  await staff.getByRole("button", { name: "Save my goals" }).click();
  await expect(staff.getByText(/Saved\./)).toBeVisible();

  await staff.goto(`${staffGroup}/professionals`);
  await expect(staff.getByText("Staff preview")).toBeVisible();
  await expect(staff.getByText(/No payment or referral relationship/).first()).toBeVisible();
  await expectAccessible(staff);

  // A bank gets contact details only.
  await staff.getByRole("link", { name: "Get in touch with Example Bank" }).click();
  await expect(staff.getByText(/you can take their contact details only/)).toBeVisible();
  await expectAccessible(staff);
  await staff.getByLabel(/I understand, and I choose to prepare this/).check();
  await staff.getByRole("button", { name: "Show contact details" }).click();
  await expect(staff.getByText("+91 40 0000 0000")).toBeVisible();

  // A lawyer gets exactly the chosen details.
  await staff.goto(`${staffGroup}/professionals`);
  await staff.getByRole("link", { name: "Get in touch with Example Law Chambers" }).click();
  await staff.getByLabel(/Target area/).check();
  await staff.getByRole("button", { name: "Prepare my summary" }).click();
  await expect(staff.getByText("Tick the box to confirm you’ve read how this works.").first()).toBeVisible();
  await expectAccessible(staff);
  await staff.getByLabel(/I understand, and I choose to prepare this/).check();
  await staff.getByRole("button", { name: "Prepare my summary" }).click();
  await expect(staff.getByRole("heading", { name: "Summary for Example Law Chambers" })).toBeVisible();
  const summary = staff.locator("pre");
  await expect(summary).toContainText("Target area: Kondapur");
  await expect(summary).not.toContainText("Private detail");
  await expect(staff.getByRole("link", { name: "office@example.com" })).toBeVisible();
  await expectAccessible(staff);
  const handoffPath = new URL(staff.url()).pathname;

  // Nobody else can open it, not even another member of a group.
  expect((await member.goto(handoffPath))?.status()).toBe(404);

  await staff.getByRole("button", { name: "Withdraw this handoff" }).click();
  await expect(staff.getByText("Handoff withdrawn. Its summary page no longer works.")).toBeVisible();
  await staff.goto(handoffPath);
  await expect(staff.getByText(/The summary is no longer shown/)).toBeVisible();
  await expect(staff.locator("pre")).toHaveCount(0);

  // Retiring a lender rule removes it from every group's page.
  await staff.goto("/admin/lender-rules");
  await expectAccessible(staff);
  await staff.getByRole("button", { name: /Retire Bank of Baroda rule/ }).click();
  await expect(staff.getByText("(retired)")).toBeVisible();
  await member.goto(`${memberGroup}/lenders`);
  await expect(member.getByRole("heading", { name: "Bank of Baroda" })).toHaveCount(0);
  await expect(member.getByRole("heading", { name: "HDFC Bank" })).toBeVisible();
});
