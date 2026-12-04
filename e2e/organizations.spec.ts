import { expect, test } from "./fixtures";
import { createOrganization, findByName, get, type Row } from "./api";
import { byText, money } from "./helpers";

const table = (page: import("@playwright/test").Page) => page.getByRole("table");
const nameCells = (page: import("@playwright/test").Page) => table(page).locator("tbody tr td:first-child");

test("add with a name only, see the toast and open the record from it", async ({ page, checkPage }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "New organization" }).click();
  const dialog = page.getByRole("dialog", { name: "New organization" });
  await expect(dialog).toBeVisible();
  await checkPage("new organization form");
  await dialog.getByLabel("Name").fill("Quillfeather Studio");
  await dialog.getByRole("button", { name: "Save" }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText("Quillfeather Studio added", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/organizations$/);
  await expect(table(page).getByRole("link", { name: "Quillfeather Studio" })).toBeVisible();

  await page.getByRole("link", { name: "Open Quillfeather Studio" }).click();
  await expect(page).toHaveURL(/\/organizations\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: "Quillfeather Studio" })).toBeVisible();
});

test("the industry field suggests the industries already in use", async ({ page, request }) => {
  const used = [...new Set((await get<Row[]>(request, "/organizations")).map((o) => o.industry as string))].sort();
  await page.goto("/organizations");
  await page.getByRole("button", { name: "New organization" }).click();
  const industry = page.getByRole("dialog").getByLabel("Industry");
  const listId = await industry.getAttribute("list");
  const options = await page
    .locator(`datalist[id="${listId}"] option`)
    .evaluateAll((els) => els.map((e) => (e as HTMLOptionElement).value));
  expect(options).toEqual(used);
});

test("search ignores case, and a search made on page 2 goes back to page 1", async ({ page, request }) => {
  for (let i = 1; i <= 20; i++) await createOrganization(request, { name: `Zeta Works ${String(i).padStart(2, "0")}` });
  await page.goto("/organizations");
  await expect(page.getByText("1–25 of 32")).toBeVisible();
  await expect(table(page).locator("tbody tr")).toHaveCount(25);
  await expect(page.getByRole("button", { name: "Previous" })).toBeDisabled();

  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("26–32 of 32")).toBeVisible();
  await expect(table(page).locator("tbody tr")).toHaveCount(7);
  await expect(page.getByRole("button", { name: "Next" })).toBeDisabled();

  await page.getByLabel("Search organizations", { exact: true }).fill("ZETA");
  await expect(page.getByText("1–20 of 20")).toBeVisible();
  // Name, industry and website are all searched: "health" finds Brightwater's industry, Healthcare.
  await page.getByLabel("Search organizations", { exact: true }).fill("health");
  await expect(nameCells(page)).toHaveText(["Brightwater Clinics", "Larkspur Health"]);
  await page.getByLabel("Search organizations", { exact: true }).fill("hospitality");
  await expect(nameCells(page)).toHaveText(["Copperleaf Hotels"]);
  await page.getByLabel("Search organizations", { exact: true }).fill("pinecrest.example");
  await expect(nameCells(page)).toHaveText(["Pinecrest College"]);
});

test("each column sorts both ways, with empty values last", async ({ page, request }) => {
  await createOrganization(request, { name: "aardvark Blank Co" });
  const rows = await get<Row[]>(request, "/organizations");
  await page.goto("/organizations");

  // Default: Name, A to Z, ignoring case.
  const names = rows.map((r) => r.name).sort(byText);
  await expect(nameCells(page)).toHaveText(names);
  const nameHeading = table(page).getByRole("columnheader", { name: "Name" });
  await expect(nameHeading).toHaveAttribute("aria-sort", "ascending");
  await nameHeading.getByRole("button").click();
  await expect(nameHeading).toHaveAttribute("aria-sort", "descending");
  await expect(nameCells(page)).toHaveText([...names].reverse());

  // Industry: the organization without one is last both ways.
  const industryHeading = table(page).getByRole("columnheader", { name: "Industry" });
  await industryHeading.getByRole("button").click();
  await expect(industryHeading).toHaveAttribute("aria-sort", "ascending");
  await expect(nameHeading).not.toHaveAttribute("aria-sort");
  const withIndustry = rows
    .filter((r) => r.industry)
    .map((r) => r.industry as string)
    .sort(byText);
  const industryCells = table(page).locator("tbody tr td:nth-child(2)");
  await expect(industryCells.first()).toHaveText(withIndustry[0]);
  await expect(nameCells(page).last()).toHaveText("aardvark Blank Co");
  await industryHeading.getByRole("button").click();
  await expect(industryHeading).toHaveAttribute("aria-sort", "descending");
  await expect(industryCells.first()).toHaveText(withIndustry[withIndustry.length - 1]);
  await expect(nameCells(page).last()).toHaveText("aardvark Blank Co");

  // Open value: numbers by size.
  const valueHeading = table(page).getByRole("columnheader", { name: "Open value" });
  const values = rows.map((r) => r.open_value as number).sort((a, b) => a - b);
  const valueCells = table(page).locator("tbody tr td:nth-child(6)");
  await valueHeading.getByRole("button").click();
  await expect(valueCells.first()).toHaveText(money(values[0]));
  await expect(valueCells.last()).toHaveText(money(values[values.length - 1]));
  await valueHeading.getByRole("button").click();
  await expect(valueCells.first()).toHaveText(money(values[values.length - 1]));

  // The others answer too.
  for (const column of ["Website", "Contacts", "Open deals"]) {
    const heading = table(page).getByRole("columnheader", { name: column });
    await heading.getByRole("button").click();
    await expect(heading).toHaveAttribute("aria-sort", "ascending");
    await heading.getByRole("button").click();
    await expect(heading).toHaveAttribute("aria-sort", "descending");
  }
});

test("each name links to its own page", async ({ page, request }) => {
  const rows = await get<Row[]>(request, "/organizations");
  await page.goto("/organizations");
  for (const row of rows) {
    await expect(table(page).getByRole("link", { name: row.name, exact: true })).toHaveAttribute(
      "href",
      `/organizations/${row.id}`,
    );
  }
  await table(page).getByRole("link", { name: "Tidewater Bank" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Tidewater Bank" })).toBeVisible();
});

test("edit from the row", async ({ page, checkPage }) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Edit Northwind Traders" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit Northwind Traders" });
  await expect(dialog.getByLabel("Name")).toHaveValue("Northwind Traders");
  await checkPage("edit organization form");
  await dialog.getByLabel("Industry").fill("Wholesale");
  await dialog.getByLabel("Website").fill("northwind-wholesale.example");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Northwind Traders saved", { exact: true })).toBeVisible();
  const row = table(page).getByRole("row", { name: /Northwind Traders/ });
  await expect(row).toContainText("Wholesale");
  await expect(row).toContainText("northwind-wholesale.example");
});

test("a search with no results says so, and Clear search brings the rows back", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByLabel("Search organizations", { exact: true }).fill("zzz");
  await expect(page.getByText('No organizations match "zzz"')).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByLabel("Search organizations", { exact: true })).toHaveValue("");
  await expect(table(page).locator("tbody tr")).toHaveCount(12);
});

test.describe("with no data", () => {
  test.use({ data: "empty" });

  test('says "No organizations yet." and offers the New button', async ({ page, checkPage }) => {
    await page.goto("/organizations");
    await expect(page.getByText("No organizations yet.")).toBeVisible();
    await expect(page.getByRole("button", { name: "New organization" })).toHaveCount(2);
    await checkPage();
  });
});

test("the organization page: facts, notes, website, Edit and Delete, and its contacts and deals", async ({
  page,
  request,
  checkPage,
}) => {
  const org = await get<Row>(
    request,
    `/organizations/${(await findByName(request, "organizations", "Northwind Traders")).id}`,
  );
  await page.goto(`/organizations/${org.id}`);
  const header = page.getByRole("region", { name: "Northwind Traders" });
  await expect(header).toContainText("Retail");
  await expect(header).toContainText(org.notes as string);
  const website = header.getByRole("link", { name: /northwind\.example/ });
  await expect(website).toHaveAttribute("href", "https://northwind.example");
  await expect(website).toHaveAttribute("target", "_blank");
  await expect(header.getByRole("button", { name: "Edit" })).toBeVisible();
  await expect(header.getByRole("button", { name: "Delete" })).toBeVisible();

  const contacts = page.getByRole("region", { name: "Contacts" });
  for (const c of org.contacts as Row[]) {
    await expect(contacts.getByRole("link", { name: c.name })).toHaveAttribute("href", `/contacts/${c.id}`);
  }
  const deals = page.getByRole("region", { name: "Deals" });
  const open = (org.deals as Row[]).filter((d) => ["new", "qualified", "proposal", "negotiation"].includes(d.stage));
  await expect(deals).toContainText(`${open.length} open deals, ${money(open.reduce((a, d) => a + d.value, 0))}`);
  for (const d of org.deals as Row[]) {
    await expect(deals.getByRole("link", { name: d.name })).toHaveAttribute("href", `/deals/${d.id}`);
  }
  await checkPage();
});

test('"New contact" and "New deal" on the organization page start with it filled in', async ({ page, request }) => {
  const org = await findByName(request, "organizations", "Fenwick Tools");
  await page.goto(`/organizations/${org.id}`);
  await page.getByRole("button", { name: "New contact" }).click();
  let dialog = page.getByRole("dialog", { name: "New contact" });
  await expect(dialog.getByRole("combobox", { name: "Organization" })).toHaveValue("Fenwick Tools");
  await dialog.getByLabel("Name").fill("Una Fenwick");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("region", { name: "Contacts" }).getByRole("link", { name: "Una Fenwick" })).toBeVisible();

  await page.getByRole("region", { name: "Deals" }).getByRole("button", { name: "New deal" }).click();
  dialog = page.getByRole("dialog", { name: "New deal" });
  await expect(dialog.getByRole("combobox", { name: "Organization" })).toHaveValue("Fenwick Tools");
  await dialog.getByLabel("Name").fill("Fenwick press line");
  await dialog.getByLabel("Value").fill("7000");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByRole("region", { name: "Deals" }).getByRole("link", { name: "Fenwick press line" }),
  ).toBeVisible();
});
