import { expect, test, type Browser, type Page } from "@playwright/test";
import postgres from "postgres";
import { expectAccessible, freshPage, resetAll, signIn } from "./helpers";

const OWNER_URL = process.env.TEST_OWNER_DATABASE_URL ?? "postgres://cobuy_owner:cobuy_owner_dev@localhost:5432/cobuy_test";

test.beforeEach(async () => {
  await resetAll();
});

async function groupWithTwo(browser: Browser) {
  const owner = await freshPage(browser);
  await signIn(owner, "owner@example.com", "Asha");
  await owner.goto("/groups/new");
  await owner.getByLabel("Group name").fill("Kondapur flat");
  await owner.getByRole("button", { name: "Create group" }).click();
  await expect(owner.getByRole("heading", { name: "Kondapur flat" })).toBeVisible();
  const groupUrl = new URL(owner.url()).pathname;
  await owner.goto(`${groupUrl}/invite`);
  await owner.getByRole("button", { name: "Create invitation" }).click();
  const link = await owner.getByLabel("Invitation link (shown once)").inputValue();
  const ravi = await freshPage(browser);
  await signIn(ravi, "ravi@example.com", "Ravi");
  await ravi.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await ravi.getByLabel(/I’ve read this and want to join/).check();
  await ravi.getByRole("button", { name: "Join group" }).click();
  await expect(ravi.getByText("You’ve joined Kondapur flat.")).toBeVisible();
  return { owner, ravi, groupUrl };
}

function topic(page: Page, title: string) {
  return page.locator("section").filter({ has: page.getByRole("heading", { name: title, level: 2 }) });
}

test("a group records co-ownership decisions, agrees to exact wording and prints a brief that is not for signing", async ({ browser }) => {
  const { owner, ravi, groupUrl } = await groupWithTwo(browser);
  await owner.goto(`${groupUrl}/coownership`);
  await expect(owner.getByText("0 of 10 settled")).toBeVisible();
  await expect(owner.getByText("Nothing here is a legal document")).toBeVisible();
  await expectAccessible(owner);

  const shares = topic(owner, "Ownership shares and contributions");
  await expect(shares.getByText(/Transfer of Property Act, 1882 \(section 45\)/)).toBeVisible();
  await shares.locator("summary").click();
  await shares.getByLabel("Status for Ownership shares and contributions").selectOption("agreed_in_principle");
  await shares.getByRole("button", { name: "Save Ownership shares and contributions" }).click();
  await expect(shares.getByText("Write down what you agreed before marking it agreed.")).toBeVisible();
  await expectAccessible(owner);
  await shares.getByLabel("Who’s moving this forward for Ownership shares and contributions").selectOption({ label: "Ravi" });
  await shares.getByLabel("What you’ve agreed, in your own words for Ownership shares and contributions").fill("Shares follow each person’s down payment.");
  await shares.getByRole("button", { name: "Save Ownership shares and contributions" }).click();
  await expect(owner.getByText("Saved “Ownership shares and contributions”.")).toBeVisible();
  await expect(owner.getByText("1 of 10 settled")).toBeVisible();
  await expect(topic(owner, "Ownership shares and contributions").getByText("Nobody has agreed to this wording yet.")).toBeVisible();

  // Ravi reads the wording and agrees.
  await ravi.goto(`${groupUrl}/coownership`);
  const raviShares = topic(ravi, "Ownership shares and contributions");
  await expect(raviShares.getByText("Moving this forward: Ravi.")).toBeVisible();
  await expect(raviShares.getByText("Waiting for Asha, you.")).toBeVisible();
  await raviShares.getByRole("button", { name: "I agree with this wording for Ownership shares and contributions" }).click();
  await expect(ravi.getByText("You agreed to the wording for “Ownership shares and contributions”.")).toBeVisible();
  await expect(topic(ravi, "Ownership shares and contributions").getByText("Agreed by you.")).toBeVisible();
  await expectAccessible(ravi);

  // Asha changes the wording, so Ravi's agreement no longer counts.
  await owner.reload();
  const shares2 = topic(owner, "Ownership shares and contributions");
  await expect(shares2.getByText("Agreed by Ravi.")).toBeVisible();
  await shares2.locator("summary").click();
  await shares2.getByLabel("What you’ve agreed, in your own words for Ownership shares and contributions").fill("Equal shares, reviewed in 2 years.");
  await shares2.getByRole("button", { name: "Save Ownership shares and contributions" }).click();
  await expect(owner.getByText("Saved “Ownership shares and contributions”.")).toBeVisible();
  await expect(topic(owner, "Ownership shares and contributions").getByText("Nobody has agreed to this wording yet.")).toBeVisible();

  // After reloading, Ravi sees the new wording to read again.
  await ravi.reload();
  await expect(topic(ravi, "Ownership shares and contributions").locator("blockquote")).toHaveText("Equal shares, reviewed in 2 years.");

  // Another topic goes to the lawyer.
  const heirs = topic(owner, "Heirs and beneficiaries");
  await heirs.locator("summary").click();
  await heirs.getByLabel("Status for Heirs and beneficiaries").selectOption("ask_lawyer");
  await heirs.getByLabel("Discussion notes for Heirs and beneficiaries").fill("Not sure how nominations work for a shared flat.");
  await heirs.getByRole("button", { name: "Save Heirs and beneficiaries" }).click();
  await expect(owner.getByText("Saved “Heirs and beneficiaries”.")).toBeVisible();

  await owner.getByRole("link", { name: "Open the brief for your lawyer" }).click();
  await expect(owner.getByRole("heading", { name: "Notes for our lawyer: Kondapur flat" })).toBeVisible();
  await expect(owner.getByText("Discussion notes for a lawyer. Not a legal document and not for signing.")).toBeVisible();
  await expect(owner.getByText("People in the group: Asha, Ravi")).toBeVisible();
  await expect(owner.getByText("Equal shares, reviewed in 2 years.", { exact: true })).toBeVisible();
  await expect(owner.getByText("Not sure how nominations work for a shared flat.")).toBeVisible();
  const briefText = await owner.locator("main").innerText();
  expect(briefText).not.toMatch(/signature|signed by|witness/i);
  await expectAccessible(owner);

  // Printing hides the app chrome.
  await owner.emulateMedia({ media: "print" });
  await expect(owner.getByRole("banner")).toBeHidden();
  await expect(owner.getByRole("button", { name: "Print or save as PDF" })).toBeHidden();
  await owner.emulateMedia({ media: "screen" });
});

test("staff register lawyer-reviewed templates; members see none while templates are off", async ({ browser }) => {
  const staff = await freshPage(browser);
  await signIn(staff, "staff@example.com", "Sam");
  const sql = postgres(OWNER_URL, { max: 1, onnotice: () => {} });
  await sql`INSERT INTO platform_admins (user_id) SELECT id FROM users WHERE email = 'staff@example.com'`;
  await sql.end();

  await staff.goto("/admin/templates");
  await expect(staff.getByText("Members can’t see any template while the legal templates flag is off.")).toBeVisible();
  await expectAccessible(staff);
  const form = staff.locator("section").filter({ has: staff.getByRole("heading", { name: "Register a template" }) });
  await form.getByLabel("Title").fill("Co-ownership agreement");
  await form.getByLabel("What it is for").fill("How co-owners share costs and decisions.");
  await form.getByLabel("Status").selectOption("approved");
  await form.getByRole("button", { name: "Register template" }).click();
  await expect(form.getByText("An approved template needs the reviewing lawyer’s name.")).toBeVisible();
  await expect(form.getByText("An approved template needs the reviewed document.")).toBeVisible();
  await expectAccessible(staff);
  await form.getByLabel("Reviewed document (https address)").fill("https://example.com/agreement-v1.pdf");
  await form.getByLabel("Reviewing lawyer").fill("A. Example");
  await form.getByLabel("Lawyer’s Bar Council enrolment number").fill("TS/0000/2015");
  await form.getByLabel("Review date").fill("2026-12-01");
  await form.getByRole("button", { name: "Register template" }).click();
  await expect(staff.getByText("Saved.")).toBeVisible();
  await expect(staff.getByText(/Co-ownership agreement · v1.0 · TG · Approved/)).toBeVisible();

  // A member in Telangana still sees no template, only the brief.
  const member = await freshPage(browser);
  await signIn(member, "member@example.com", "Meera");
  await member.goto("/groups/new");
  await member.getByLabel("Group name").fill("Meera flat");
  await member.getByRole("button", { name: "Create group" }).click();
  await expect(member.getByRole("heading", { name: "Meera flat" })).toBeVisible();
  await member.goto(`${new URL(member.url()).pathname}/coownership`);
  await expect(member.getByRole("link", { name: "Open the brief for your lawyer" })).toBeVisible();
  await expect(member.getByText("Co-ownership agreement (version 1.0)")).toHaveCount(0);
  expect((await member.goto("/admin/templates"))?.status()).toBe(404);
});
