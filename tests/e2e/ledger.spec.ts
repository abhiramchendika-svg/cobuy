import { expect, test, type Browser } from "@playwright/test";
import { expectAccessible, freshPage, resetAll, signIn } from "./helpers";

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

test("a group records an expense, corrects it, records a repayment and exports the ledger", async ({ browser }) => {
  const { owner, ravi, groupUrl } = await groupWithTwo(browser);
  await owner.goto(`${groupUrl}/ledger`);
  await expect(owner.getByText("Nothing recorded yet.")).toBeVisible();
  await expectAccessible(owner);

  await owner.getByRole("link", { name: "Add an expense" }).click();
  await expectAccessible(owner);
  // Validation keeps what was typed.
  await owner.getByLabel("What was it for?").fill("December maintenance");
  await owner.getByRole("button", { name: "Add expense" }).click();
  await expect(owner.getByText("Enter an amount in rupees, like 2,500 or 2500.50.")).toBeVisible();
  await expect(owner.getByLabel("What was it for?")).toHaveValue("December maintenance");
  await expectAccessible(owner);
  await owner.getByLabel("Amount (₹)").fill("3,001");
  await owner.getByRole("button", { name: "Add expense" }).click();
  await expect(owner.getByText("Expense added.")).toBeVisible();
  await expect(owner.getByRole("heading", { name: "December maintenance" })).toBeVisible();
  await expect(owner.getByText("Shared: Asha ₹1,500.50, Ravi ₹1,500.50")).toBeVisible();
  await expect(owner.getByText("Ravi pays Asha ₹1,500.50")).toBeVisible();
  await expectAccessible(owner);

  // Ravi corrects the amount with exact parts; the history keeps both versions.
  await ravi.goto(`${groupUrl}/ledger`);
  await ravi.getByRole("link", { name: "Correct or cancel December maintenance" }).click();
  await expectAccessible(ravi);
  await ravi.getByLabel("What are you correcting?").fill("Bill was ₹3,000");
  await ravi.getByLabel("Amount (₹)").fill("3000");
  await ravi.getByLabel("Exact amounts").check();
  await ravi.getByLabel("Asha’s part (₹)").fill("2000");
  await ravi.getByLabel("Ravi’s part (₹)").fill("500");
  await ravi.getByRole("button", { name: "Save correction" }).click();
  await expect(ravi.getByText("The amounts add up to ₹2,500.00, not ₹3,000.00. Make them match.")).toBeVisible();
  await ravi.getByLabel("Ravi’s part (₹)").fill("1000");
  await ravi.getByRole("button", { name: "Save correction" }).click();
  await expect(ravi.getByText("Correction saved. The earlier version is kept in the history.")).toBeVisible();
  await ravi.locator("summary", { hasText: "History (2 versions)" }).click();
  await expect(ravi.getByText(/Corrected by Ravi on .*: ₹3,000.00, .*\(“Bill was ₹3,000”\)/)).toBeVisible();
  await expect(ravi.getByText("Ravi pays Asha ₹1,000.00")).toBeVisible();

  // Ravi pays Asha back; Asha records it.
  await owner.goto(`${groupUrl}/ledger/repayment`);
  await expectAccessible(owner);
  await owner.getByLabel("Who paid").selectOption({ label: "Ravi" });
  await owner.getByLabel("Who received it").selectOption({ label: "Asha" });
  await owner.getByLabel("Amount (₹)").fill("1000");
  await owner.getByRole("button", { name: "Record repayment" }).click();
  await expect(owner.getByText("Repayment recorded.")).toBeVisible();
  await expect(owner.getByText("Everyone is even.")).toBeVisible();

  // CSV export: every version, formulas neutralised, nothing cached.
  const res = await owner.request.get(`${groupUrl}/ledger/export`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("text/csv");
  expect(res.headers()["cache-control"]).toContain("no-store");
  const csv = await res.text();
  expect(csv).toContain("Replaced by a correction");
  expect(csv).toContain("In force");
  expect(csv).toContain("3000.00");
  expect(csv.split("\r\n").filter(Boolean)).toHaveLength(4);

  await owner.goto(`${groupUrl}/ledger/statement`);
  await expect(owner.getByText("Shared expenses ₹3,000.00 · repayments between members ₹1,000.00")).toBeVisible();
  await expect(owner.getByText("Not recorded. Ownership shares come only from the registered sale deed.")).toBeVisible();
  await expectAccessible(owner);

  // Cancelling needs a reason and confirmation; the entry stays, struck through.
  await owner.goto(`${groupUrl}/ledger`);
  await owner.getByRole("link", { name: "Correct or cancel Ravi repaid Asha" }).click();
  await owner.getByRole("button", { name: "Cancel entry" }).click();
  await expect(owner.getByText("Tick to confirm.")).toBeVisible();
  await owner.getByLabel("Why cancel it?").fill("Entered twice");
  await owner.getByLabel(/Cancel this entry/).check();
  await owner.getByRole("button", { name: "Cancel entry" }).click();
  await expect(owner.getByText("Entry cancelled. It stays in the history.")).toBeVisible();
  await expect(owner.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(owner.getByText("Ravi pays Asha ₹1,000.00")).toBeVisible();
});

test("members record deed shares from the deed and confirm them; the ledger never changes them", async ({ browser }) => {
  const { owner, ravi, groupUrl } = await groupWithTwo(browser);
  await owner.goto(`${groupUrl}/deed`);
  await expect(owner.getByText("Nothing recorded yet")).toBeVisible();
  await expectAccessible(owner);
  await owner.getByLabel("Deed reference").fill("Document 1234/2026, SRO Gandipet");
  await owner.getByLabel("Date of registration").fill("2026-11-20");
  await owner.getByLabel("Asha’s share").fill("1/2");
  await owner.getByLabel("Ravi’s share").fill("1/3");
  await owner.getByLabel("I’ve checked these against the registered sale deed.").check();
  await owner.getByRole("button", { name: "Save deed shares" }).click();
  await expect(owner.getByText(/The shares must add up to the whole property/).first()).toBeVisible();
  await expectAccessible(owner);
  await owner.getByLabel("Ravi’s share").fill("50%");
  await owner.getByRole("button", { name: "Save deed shares" }).click();
  await expect(owner.getByText("Deed shares saved. Ask the others to check them against the deed.")).toBeVisible();
  await expect(owner.getByText("Asha: 1/2 (50%)")).toBeVisible();
  await expect(owner.getByText("Waiting for Ravi.")).toBeVisible();
  await expectAccessible(owner);

  await ravi.goto(`${groupUrl}/deed`);
  await ravi.getByRole("button", { name: "These match the deed" }).click();
  await expect(ravi.getByText("You confirmed the deed shares.")).toBeVisible();
  await expect(ravi.getByText("Everyone in the group has confirmed these match the deed.")).toBeVisible();

  // Spending lopsidedly leaves the deed shares exactly as they were.
  await ravi.goto(`${groupUrl}/ledger/new`);
  await ravi.getByLabel("What was it for?").fill("Interiors");
  await ravi.getByLabel("Category").selectOption("furnishing");
  await ravi.getByLabel("Amount (₹)").fill("2,00,000");
  await ravi.getByLabel("Asha", { exact: true }).uncheck();
  await ravi.getByRole("button", { name: "Add expense" }).click();
  await expect(ravi.getByText("Expense added.")).toBeVisible();
  await ravi.goto(`${groupUrl}/ledger/statement`);
  await expect(ravi.getByText("Asha: 1/2 (50%)")).toBeVisible();
  await expect(ravi.getByText("Ravi: 1/2 (50%)")).toBeVisible();
  await ravi.goto(`${groupUrl}/deed`);
  await expect(ravi.getByText("Ravi: 1/2 (50%)")).toBeVisible();
});
