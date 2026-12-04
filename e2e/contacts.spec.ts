import { expect, test } from "./fixtures";
import { findByName, get, type Row } from "./api";

const table = (page: import("@playwright/test").Page) => page.getByRole("table");

test("add with a name only, starting as Lead", async ({ page, checkPage }) => {
  await page.goto("/contacts");
  await page.getByRole("button", { name: "New contact" }).click();
  const dialog = page.getByRole("dialog", { name: "New contact" });
  await expect(dialog.getByLabel("Status")).toHaveValue("lead");
  await checkPage("new contact form");
  await dialog.getByLabel("Name").fill("Wren Castellano");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Wren Castellano added", { exact: true })).toBeVisible();
  // The table stays put; the new contact sorts onto page 2, so find it.
  await page.getByLabel("Search contacts").fill("Wren");
  const row = table(page).getByRole("row", { name: /Wren Castellano/ });
  await expect(row).toContainText("Lead");
  await expect(row).toContainText("No organization");
});

test("each name links to its own page", async ({ page, request }) => {
  const rows = await get<Row[]>(request, "/contacts");
  await page.goto("/contacts");
  for (const pageRows of [rows.slice(0, 25)]) {
    for (const row of pageRows.filter((r) => r.name.localeCompare("Jack", "en") < 0)) {
      await expect(table(page).getByRole("link", { name: row.name, exact: true })).toHaveAttribute(
        "href",
        `/contacts/${row.id}`,
      );
    }
  }
  await table(page).getByRole("link", { name: "Ana Ruiz" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Ana Ruiz" })).toBeVisible();
});

test("the status filter: counts, the address, search and a refresh", async ({ page, request }) => {
  const rows = await get<Row[]>(request, "/contacts");
  const count = (status: string, match = (_r: Row) => true) =>
    rows.filter((r) => (status === "all" || r.status === status) && match(r)).length;
  await page.goto("/contacts");
  const filter = page.getByRole("group", { name: "Show contacts by status" });
  await expect(filter.getByRole("button", { name: `All ${count("all")}` })).toHaveAttribute("aria-pressed", "true");
  await expect(filter.getByRole("button", { name: `Lead ${count("lead")}` })).toBeVisible();
  await expect(filter.getByRole("button", { name: `Qualified ${count("qualified")}` })).toBeVisible();
  await expect(filter.getByRole("button", { name: `Customer ${count("customer")}` })).toBeVisible();

  await filter.getByRole("button", { name: /^Lead/ }).click();
  await expect(page).toHaveURL(/\/contacts\?status=lead$/);
  await expect(filter.getByRole("button", { name: /^Lead/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(`1–${count("lead")} of ${count("lead")}`)).toBeVisible();
  await expect(table(page).locator("tbody tr")).toHaveCount(count("lead"));
  await expect(table(page).getByText("Customer", { exact: true })).toHaveCount(0);

  // With a search, the counts follow it and the filter still applies.
  const atNorthwind = (r: Row) => r.organization_name === "Northwind Traders";
  await page.getByLabel("Search contacts").fill("northwind");
  await expect(filter.getByRole("button", { name: `All ${count("all", atNorthwind)}` })).toBeVisible();
  await expect(filter.getByRole("button", { name: `Lead ${count("lead", atNorthwind)}` })).toBeVisible();
  await expect(table(page).locator("tbody tr")).toHaveCount(count("lead", atNorthwind));

  // The filter is kept in the address, so a refresh keeps it.
  await page.reload();
  await expect(filter.getByRole("button", { name: /^Lead/ })).toHaveAttribute("aria-pressed", "true");
  await expect(table(page).locator("tbody tr")).toHaveCount(count("lead"));
  await page.goto("/contacts?status=customer");
  await expect(table(page).locator("tbody tr")).toHaveCount(count("customer"));
  await filter.getByRole("button", { name: /^All/ }).click();
  await expect(page).toHaveURL(/\/contacts$/);
});

test("search looks in name, email, phone, job title and organization", async ({ page }) => {
  await page.goto("/contacts");
  const names = table(page).locator("tbody tr td:first-child");
  const search = page.getByLabel("Search contacts");
  await search.fill("ANA RUIZ");
  await expect(names).toHaveText(["Ana Ruiz"]);
  await search.fill("mira.solis@");
  await expect(names).toHaveText(["Mira Solis"]);
  await search.fill("Plant Manager");
  await expect(names).toHaveText(["Mei Chen"]);
  await search.fill("halden freight");
  await expect(names).toHaveText(["Elena Novak", "Ryan Doyle", "Tom Becker"]);
  await search.fill("zzz");
  await expect(page.getByText('No contacts match "zzz"')).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByText("1–25 of 36")).toBeVisible();
});

test.describe("with no data", () => {
  test.use({ data: "empty" });

  test('says "No contacts yet."', async ({ page, checkPage }) => {
    await page.goto("/contacts");
    await expect(page.getByText("No contacts yet.")).toBeVisible();
    await checkPage();
  });
});

test("the contact page: organization link, mailto and tel links, and their deals", async ({
  page,
  request,
  checkPage,
}) => {
  const tom = await get<Row>(request, `/contacts/${(await findByName(request, "contacts", "Tom Becker")).id}`);
  await page.goto(`/contacts/${tom.id}`);
  const header = page.getByRole("region", { name: "Tom Becker" });
  await expect(header).toContainText("Customer");
  await expect(header).toContainText(tom.job_title as string);
  await expect(header.getByRole("link", { name: "Halden Freight" })).toHaveAttribute(
    "href",
    `/organizations/${tom.organization_id}`,
  );
  await expect(header.getByRole("link", { name: tom.email as string })).toHaveAttribute("href", `mailto:${tom.email}`);
  await expect(header.getByRole("link", { name: tom.phone as string })).toHaveAttribute(
    "href",
    `tel:${(tom.phone as string).replace(/-/g, "")}`,
  );
  const deals = page.getByRole("region", { name: "Deals" });
  for (const d of tom.deals as Row[])
    await expect(deals.getByRole("link", { name: d.name })).toHaveAttribute("href", `/deals/${d.id}`);
  await checkPage();

  const loner = await findByName(request, "contacts", "Mira Solis");
  await page.goto(`/contacts/${loner.id}`);
  await expect(page.getByRole("region", { name: "Mira Solis" })).toContainText("No organization");
});
