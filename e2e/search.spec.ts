// The top bar's search in Chrome (SEARCH-1 to SEARCH-7).
import type { Page } from "@playwright/test";
import { createOrganization, findByName, get, type Row } from "./api";
import { money } from "./helpers";
import { expect, test } from "./fixtures";

const NAME = "Search organizations, contacts and deals";
const STAGE_NAMES: Record<string, string> = {
  new: "New",
  qualified: "Qualified",
  proposal: "Proposal",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

const box = (page: Page) => page.getByRole("banner").getByRole("combobox", { name: NAME });
const results = (page: Page) => page.getByRole("listbox", { name: NAME });

type Group = { total: number; results: Row[] };
type Answer = { organizations: Group; contacts: Group; deals: Group };

/** What each result should be called, worked out from the API's answer (SEARCH-4). */
function labels(answer: Answer): string[] {
  return [
    ...answer.organizations.results.map((o) => (o.industry ? `${o.name}, ${o.industry}` : o.name)),
    ...answer.contacts.results.map((c) => `${c.name}, ${c.organization_name ?? "No organization"}`),
    ...answer.deals.results.map((d) => `${d.name}, ${STAGE_NAMES[d.stage]} · ${money(d.value)}`),
  ];
}

test("it finds an organization, a contact and a deal by part of their names, in mixed case (SEARCH-2)", async ({
  page,
}) => {
  await page.goto("/");
  for (const [query, name, bold] of [
    ["nORTHw", "Northwind Traders", "Northw"],
    ["BECK", "Tom Becker", "Beck"],
    ["pot CAM", "Depot cameras", "pot cam"],
  ]) {
    await box(page).fill(query);
    const option = results(page).getByRole("option", { name: new RegExp(`^${name}`) });
    await expect(option, query).toBeVisible();
    await expect(option.locator("strong")).toHaveText(bold);
  }
});

test("the results are grouped, each with its detail, as the API answers (SEARCH-3, SEARCH-4)", async ({
  page,
  request,
}) => {
  const answer = await get<Answer>(request, "/search?q=ar");
  expect(answer.organizations.total && answer.contacts.total && answer.deals.total, "ar is in every kind").toBeTruthy();
  const heading = (title: string, group: Group) =>
    group.total > group.results.length ? `${title}, ${group.results.length} of ${group.total}` : title;

  await page.goto("/deals");
  await box(page).fill("ar");
  const options = results(page).getByRole("option");
  await expect(options).toHaveCount(labels(answer).length);
  const groups = results(page).getByRole("group");
  await expect(groups).toHaveCount(3);
  await expect(groups.nth(0)).toHaveAccessibleName(heading("Organizations", answer.organizations));
  await expect(groups.nth(1)).toHaveAccessibleName(heading("Contacts", answer.contacts));
  await expect(groups.nth(2)).toHaveAccessibleName(heading("Deals", answer.deals));
  const shown = await options.evaluateAll((all) => all.map((option) => option.getAttribute("aria-label")));
  expect(shown).toEqual(labels(answer));

  await box(page).fill("depot");
  const deal = results(page).getByRole("option", { name: /^Depot cameras/ });
  await expect(deal).toContainText("Proposal · $15,600");
  expect(await deal.getByText("$15,600").evaluate((el) => getComputedStyle(el).fontFamily)).toContain("JetBrains Mono");
});

test("choosing a result opens its page and clears the box (SEARCH-5)", async ({ page, request }) => {
  const deal = await findByName(request, "deals", "Depot cameras");
  await page.goto("/organizations");
  await box(page).fill("depot cam");
  await results(page)
    .getByRole("option", { name: /^Depot cameras/ })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Depot cameras" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`/deals/${deal.id}`);
  await expect(box(page)).toHaveValue("");
  await expect(results(page)).toBeHidden();
});

test('with no matches, it says "Nothing matches" (SEARCH-6)', async ({ page }) => {
  await page.goto("/");
  await box(page).fill("  zzzz ");
  await expect(page.getByText('Nothing matches "zzzz"', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: 'Nothing matches "zzzz"' })).toHaveCount(1);
});

test("the whole search works from the keyboard alone (SEARCH-7)", async ({ page, request }) => {
  const tom = await findByName(request, "contacts", "Tom Becker");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (let tabs = 0; tabs < 20; tabs++) {
    await page.keyboard.press("Tab");
    if (await box(page).evaluate((el) => el === document.activeElement)) break;
  }
  await expect(box(page)).toBeFocused();

  await page.keyboard.type("becker");
  await expect(results(page).getByRole("option", { name: /^Tom Becker/ })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(results(page).getByRole("option", { name: /^Tom Becker/ })).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Tom Becker" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(`/contacts/${tom.id}`);
  await expect(box(page)).toHaveValue("");

  await page.keyboard.type("becker");
  await expect(results(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(results(page)).toBeHidden();
  await expect(box(page)).toHaveValue("becker");
  await page.keyboard.press("Escape");
  await expect(box(page)).toHaveValue("");
});

test("the results sit under the box, inside the window, and pass axe", async ({ page, checkPage }) => {
  await page.goto("/pipeline");
  await box(page).fill("a");
  await expect(results(page).getByRole("option").first()).toBeVisible();
  const field = (await box(page).boundingBox())!;
  const panel = (await results(page).locator("..").boundingBox())!;
  const width = page.viewportSize()!.width;
  expect(Math.round(panel.y - (field.y + field.height))).toBe(6);
  expect(Math.round(panel.width)).toBe(400);
  expect(Math.round(panel.x)).toBe(Math.round(Math.min(field.x, width - 24 - 400)));
  expect(panel.x + panel.width).toBeLessThanOrEqual(width - 24);
  await checkPage("the top bar's search results");
});

test("a result too long for its line is cut short with an ellipsis (search.md, Design)", async ({ page, request }) => {
  const name = `Ellipsis ${"Long Name ".repeat(18)}`.trim();
  await createOrganization(request, { name, industry: "Manufacturing" });
  await page.goto("/");
  await box(page).fill("ellipsis long");
  const option = results(page).getByRole("option", { name: `${name}, Manufacturing` });
  await expect(option).toBeVisible();
  const line = await option.evaluate((el) => ({
    cut: el.scrollWidth > el.clientWidth,
    ellipsis: getComputedStyle(el).textOverflow,
    height: el.getBoundingClientRect().height,
  }));
  expect(line).toEqual({ cut: true, ellipsis: "ellipsis", height: expect.any(Number) });
  expect(line.height).toBeLessThan(40);
});
