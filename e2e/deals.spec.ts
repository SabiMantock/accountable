import { expect, test } from "./fixtures";
import { createDeal, createOrganization, findByName, get, remove, type Row } from "./api";
import { day, money, todayIso } from "./helpers";

const table = (page: import("@playwright/test").Page) => page.getByRole("table");

async function openNewDeal(page: import("@playwright/test").Page) {
  await page.getByRole("main").getByRole("button", { name: "New deal" }).click();
  return page.getByRole("dialog", { name: "New deal" });
}

test("add with name, stage and value", async ({ page, request, checkPage }) => {
  await page.goto("/deals");
  const dialog = await openNewDeal(page);
  await expect(dialog.getByLabel("Stage")).toHaveValue("new");
  await expect(dialog.getByLabel("Probability of close")).toHaveValue("5");
  await checkPage("new deal form");
  await dialog.getByLabel("Name").fill("Harbor sensors trial");
  await dialog.getByLabel("Stage").selectOption("proposal");
  await expect(dialog.getByLabel("Probability of close")).toHaveValue("40");
  await dialog.getByLabel("Value").fill("25000");
  await expect(dialog.getByText("$10,000")).toBeVisible(); // expected revenue as you type
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Harbor sensors trial added", { exact: true })).toBeVisible();

  const deal = await findByName(request, "deals", "Harbor sensors trial");
  expect([deal.stage, deal.value, deal.probability]).toEqual(["proposal", 25000, 40]);
  const row = table(page).getByRole("row", { name: /Harbor sensors trial/ });
  await expect(row).toContainText("Proposal");
  await expect(row).toContainText("$25,000");
  await expect(row).toContainText("No organization");
  await expect(row).toContainText("No contact");
});

for (const typed of ["48000", "48,000", "$48,000"]) {
  test(`"${typed}" saves as $48,000`, async ({ page, request }) => {
    await page.goto("/deals");
    const dialog = await openNewDeal(page);
    await dialog.getByLabel("Name").fill(`Typed ${typed}`);
    await dialog.getByLabel("Value").fill(typed);
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
    expect((await findByName(request, "deals", `Typed ${typed}`)).value).toBe(48000);
    await page.getByLabel("Search deals").fill(`Typed ${typed}`);
    await expect(
      table(page)
        .locator("tbody tr")
        .filter({ hasText: `Typed ${typed}` }),
    ).toContainText("$48,000");
  });
}

test("errors show under their fields, with focus on the first (UI-5)", async ({ page, checkPage }) => {
  await page.goto("/deals");
  const dialog = await openNewDeal(page);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("Enter a name")).toBeVisible();
  await expect(dialog.getByText("Enter a value", { exact: true })).toBeVisible();
  await expect(dialog.getByLabel("Name")).toBeFocused();
  await expect(dialog.getByLabel("Name")).toHaveAttribute("aria-invalid", "true");
  await checkPage("deal form with errors");

  await dialog.getByLabel("Name").fill("Negative");
  await dialog.getByLabel("Value").fill("-1");
  await dialog.getByLabel("Probability of close").fill("150");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("Enter a value of $0 or more")).toBeVisible();
  await expect(dialog.getByText("Enter a whole number from 0 to 100")).toBeVisible();
  await expect(dialog.getByLabel("Value")).toBeFocused();
  await expect(dialog).toBeVisible();
});

test("choosing Won fills 100% and today, and the table shows both", async ({ page }) => {
  await page.goto("/deals");
  const dialog = await openNewDeal(page);
  await dialog.getByLabel("Name").fill("Signed straight away");
  await dialog.getByLabel("Value").fill("9000");
  await dialog.getByLabel("Stage").selectOption("won");
  await expect(dialog.getByLabel("Probability of close")).toHaveValue("100");
  await expect(dialog.getByRole("button", { name: /Close date/ })).toContainText(day(new Date()));
  await dialog.getByRole("button", { name: "Save" }).click();
  await page.getByLabel("Search deals").fill("Signed straight away");
  const row = table(page).getByRole("row", { name: /Signed straight away/ });
  await expect(row).toContainText("100%");
  await expect(row).toContainText(day(new Date()));
});

test("each name links to its own page", async ({ page, request }) => {
  const rows = await get<Row[]>(request, "/deals");
  await page.goto("/deals");
  for (const row of rows) {
    const link = table(page).getByRole("link", { name: row.name, exact: true });
    if (await link.count()) await expect(link).toHaveAttribute("href", `/deals/${row.id}`);
  }
  await table(page).getByRole("link", { name: "Booking engine" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Booking engine" })).toBeVisible();
});

test("late deals show the Late badge next to the close date", async ({ page, request }) => {
  const rows = await get<Row[]>(request, "/deals");
  const today = new Date().toISOString().slice(0, 10);
  const late = rows.filter(
    (r) => ["new", "qualified", "proposal", "negotiation"].includes(r.stage) && r.close_date && r.close_date < today,
  );
  expect(late.length).toBe(4);
  await page.goto("/deals");
  await page.getByLabel("Search deals").fill("");
  for (const deal of late) {
    await page.getByLabel("Search deals").fill(deal.name);
    const row = table(page).getByRole("row", { name: new RegExp(deal.name) });
    await expect(row.getByText("Late", { exact: true })).toBeVisible();
    await expect(row).toContainText(day(deal.close_date));
  }
  await page.getByLabel("Search deals").fill("Inventory sync");
  await expect(table(page).getByText("Late", { exact: true })).toHaveCount(0);
});

test("picking a contact fills an empty organization, and lists the organization's contacts first", async ({
  page,
  request,
}) => {
  await page.goto("/deals");
  const dialog = await openNewDeal(page);
  await dialog.getByLabel("Name").fill("Picked through the contact");
  await dialog.getByLabel("Value").fill("1000");
  await dialog.getByRole("combobox", { name: "Main contact" }).fill("Ana R");
  await page
    .getByRole("listbox", { name: "Main contact" })
    .getByRole("option", { name: /Ana Ruiz/ })
    .click();
  await expect(dialog.getByRole("combobox", { name: "Organization" })).toHaveValue("Northwind Traders");

  // With Northwind chosen, its contacts come first.
  await dialog.getByRole("button", { name: "Show contacts" }).click();
  const options = page.getByRole("listbox", { name: "Main contact" }).getByRole("option");
  await expect(options.nth(0)).toHaveText("None");
  await expect(options.nth(1)).toContainText("Ana Ruiz");
  await expect(options.nth(2)).toContainText("Liam Porter");
  await expect(options.nth(3)).toContainText("Sofia Marsh");
  // Escape closes the list and keeps the form open.
  await page.keyboard.press("Escape");
  await expect(options).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("combobox", { name: "Main contact" }).press("ArrowDown");
  await expect(options.first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(options).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  const deal = await findByName(request, "deals", "Picked through the contact");
  const ana = await findByName(request, "contacts", "Ana Ruiz");
  expect([deal.contact_id, deal.organization_name]).toEqual([ana.id, "Northwind Traders"]);
});

test("edit sends only what changed, and a stage change applies the stage's probability", async ({ page, request }) => {
  await page.goto("/deals");
  await page.getByRole("button", { name: "Edit Branch kiosks" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Branch kiosks" });
  await expect(dialog.getByLabel("Probability of close")).toHaveValue("25");
  await dialog.getByLabel("Value").fill("$61,000");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  let deal = await findByName(request, "deals", "Branch kiosks");
  expect([deal.value, deal.probability, deal.stage]).toEqual([61000, 25, "qualified"]);

  await page.getByRole("button", { name: "Edit Branch kiosks" }).click();
  await dialog.getByLabel("Stage").selectOption("negotiation");
  await expect(dialog.getByLabel("Probability of close")).toHaveValue("70");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  deal = await findByName(request, "deals", "Branch kiosks");
  expect([deal.stage, deal.probability]).toEqual(["negotiation", 70]);
  await expect(table(page).getByRole("row", { name: /Branch kiosks/ })).toContainText(money(61000 * 0.7));
});

test("an error from the server on a picker puts focus on that picker (UI-5)", async ({
  page,
  request,
  consoleGuard,
}) => {
  consoleGuard.allow("Failed to load resource: the server responded with a status of 422");
  const org = await createOrganization(request, { name: "Gone Before Saving" });
  await page.goto("/deals");
  const dialog = await openNewDeal(page);
  await dialog.getByLabel("Name").fill("Picker focus");
  await dialog.getByLabel("Value").fill("1000");
  await dialog.getByRole("combobox", { name: "Organization" }).fill("Gone Before");
  await page.getByRole("listbox", { name: "Organization" }).getByRole("option", { name: "Gone Before Saving" }).click();
  // Deleted elsewhere while the form is open, so the backend refuses it.
  await remove(request, `/organizations/${org.id}`);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("Choose an organization from the list")).toBeVisible();
  await expect(dialog.getByRole("combobox", { name: "Organization" })).toBeFocused();
});

test("after a change of stage, a probability and close date set back to the saved ones are what's saved", async ({
  page,
  request,
}) => {
  // STAGE-2 and STAGE-3. The 1st of this month, or the 2nd on the 1st, so it's in the calendar and isn't today.
  const closed = `${todayIso().slice(0, 8)}${new Date().getDate() === 1 ? "02" : "01"}`;
  await createDeal(request, { name: "Signed on the day", stage: "proposal", probability: 55, close_date: closed });
  await page.goto("/deals");
  await page.getByLabel("Search deals").fill("Signed on the day");
  await page.getByRole("button", { name: "Edit Signed on the day" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Signed on the day" });

  await dialog.getByLabel("Stage").selectOption("won");
  await expect(dialog.getByLabel("Probability of close")).toHaveValue("100");
  await expect(dialog.getByRole("button", { name: /Close date/ })).toContainText(day(new Date()));
  await dialog.getByLabel("Probability of close").fill("55");
  await dialog.getByRole("button", { name: /Close date/ }).click();
  await page.getByRole("button", { name: new RegExp(`, ${day(closed)}$`) }).click();
  await expect(dialog.getByRole("button", { name: /Close date/ })).toContainText(day(closed));
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();

  const deal = await findByName(request, "deals", "Signed on the day");
  expect([deal.stage, deal.probability, deal.close_date]).toEqual(["won", 55, closed]);
});

test("search looks in name, organization and main contact", async ({ page }) => {
  await page.goto("/deals");
  const names = table(page).locator("tbody tr td:first-child");
  await page.getByLabel("Search deals").fill("tom becker");
  await expect(names).toHaveText(["Depot cameras", "Freight portal"]);
  await page.getByLabel("Search deals").fill("TIDEWATER");
  await expect(names).toHaveText(["Branch kiosks", "Fraud alerts module", "Payments gateway"]);
  await page.getByLabel("Search deals").fill("zzz");
  await expect(page.getByText('No deals match "zzz"')).toBeVisible();
});

test.describe("with no data", () => {
  test.use({ data: "empty" });

  test('says "No deals yet."', async ({ page, checkPage }) => {
    await page.goto("/deals");
    await expect(page.getByText("No deals yet.")).toBeVisible();
    await checkPage();
  });
});

test("the deal page shows every fact in DEAL-1", async ({ page, request, checkPage }) => {
  const deal = await findByName(request, "deals", "Depot cameras");
  await page.goto(`/deals/${deal.id}`);
  const header = page.getByRole("region", { name: "Depot cameras" });
  await expect(header).toContainText("Proposal");
  await expect(header.getByText("Late", { exact: true })).toBeVisible();
  await expect(header).toContainText(money(deal.value));
  await expect(header).toContainText(`${deal.probability}%`);
  await expect(header).toContainText(money((deal.value * deal.probability) / 100));
  await expect(header).toContainText(day(deal.close_date));
  await expect(header.getByRole("link", { name: "Halden Freight" })).toHaveAttribute(
    "href",
    `/organizations/${deal.organization_id}`,
  );
  await expect(header.getByRole("link", { name: "Tom Becker" })).toHaveAttribute(
    "href",
    `/contacts/${deal.contact_id}`,
  );
  await expect(header.getByRole("button", { name: "Edit" })).toBeVisible();
  await expect(header.getByRole("button", { name: "Delete" })).toBeVisible();
  await checkPage();
});

test("the stage control changes stage, probability and close date, logs the move, and tops the new column", async ({
  page,
  request,
}) => {
  const deal = await findByName(request, "deals", "Line sensors retrofit");
  await page.goto(`/deals/${deal.id}`);
  const stages = page.getByRole("group", { name: "Stage" });
  await expect(stages.getByRole("button")).toHaveText(["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]);
  await expect(stages.getByRole("button", { name: "Proposal" })).toHaveAttribute("aria-pressed", "true");

  await stages.getByRole("button", { name: "Negotiation" }).click();
  const header = page.getByRole("region", { name: "Line sensors retrofit" });
  await expect(stages.getByRole("button", { name: "Negotiation" })).toHaveAttribute("aria-pressed", "true");
  await expect(header).toContainText("70%");
  await expect(page.getByRole("region", { name: "Timeline" }).getByRole("listitem").first()).toContainText(
    "Moved from Proposal to Negotiation",
  );
  let saved = await findByName(request, "deals", "Line sensors retrofit");
  expect([saved.stage, saved.probability, saved.position]).toEqual(["negotiation", 70, 0]);

  await stages.getByRole("button", { name: "Lost" }).click();
  await expect(header).toContainText("0%");
  await expect(header).toContainText(day(new Date()));
  saved = await findByName(request, "deals", "Line sensors retrofit");
  expect([saved.stage, saved.close_date, saved.position]).toEqual(["lost", todayIso(), 0]);
});
