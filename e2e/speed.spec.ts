// PERF-1 to PERF-3, with 300 organizations, 300 contacts, 300 deals and 2,000 activities.
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { get, type Row } from "./api";

test.use({ data: "large" });

async function timeToShow(page: Page, path: string, ready: (page: Page) => Locator): Promise<number> {
  const start = Date.now();
  await page.goto(path);
  await expect(ready(page).first()).toBeVisible();
  return Date.now() - start;
}

test("every page shows its data within a second of opening (PERF-1)", async ({ page, request }) => {
  const deal = (await get<Row[]>(request, "/deals"))[0];
  const contact = (await get<Row[]>(request, "/contacts"))[0];
  const org = (await get<Row[]>(request, "/organizations"))[0];
  const pages: [string, (p: Page) => Locator][] = [
    ["/", (p) => p.getByText("Open pipeline")],
    ["/organizations", (p) => p.getByText("1–25 of 300")],
    ["/contacts", (p) => p.getByText("1–25 of 300")],
    ["/deals", (p) => p.getByText("1–25 of 300")],
    ["/pipeline", (p) => p.locator("li[data-card-id]")],
    [`/organizations/${org.id}`, (p) => p.getByRole("heading", { level: 1, name: org.name })],
    [`/contacts/${contact.id}`, (p) => p.getByRole("region", { name: "Timeline" })],
    [`/deals/${deal.id}`, (p) => p.getByRole("region", { name: "Timeline" })],
  ];
  // Once each, so the dev server has prepared every module, as it has after the first use.
  for (const [path, ready] of pages) await timeToShow(page, path, ready);
  for (const [path, ready] of pages) {
    const ms = await timeToShow(page, path, ready);
    expect(ms, `${path} took ${ms} ms`).toBeLessThan(1000);
  }
});

test("the top bar's search shows its results within half a second of the last key (PERF-2)", async ({ page }) => {
  const box = page.getByRole("banner").getByRole("combobox", { name: "Search organizations, contacts and deals" });
  await page.goto("/pipeline");
  await expect(page.locator("li[data-card-id]").first()).toBeVisible();
  // Once, so the dev server has prepared the search's modules.
  await box.fill("Large deal 3");
  await expect(page.getByRole("option", { name: /^Large deal 3,/ })).toBeVisible();

  await box.fill("");
  const start = Date.now();
  await box.fill("Large deal 29");
  await expect(page.getByRole("option", { name: /^Large deal 29,/ })).toBeVisible();
  await expect(page.getByText("Deals, 5 of 11")).toBeVisible();
  const ms = Date.now() - start;
  expect(ms, `the results took ${ms} ms`).toBeLessThan(500);
});

test("search, sorting and paging answer at once (PERF-2)", async ({ page }) => {
  await page.goto("/deals");
  await expect(page.getByText("1–25 of 300")).toBeVisible();

  let start = Date.now();
  await page.getByLabel("Search deals").fill("Large deal 29");
  await expect(page.getByText("1–11 of 11")).toBeVisible();
  expect(Date.now() - start, "search").toBeLessThan(300);

  await page.getByRole("button", { name: "Clear search" }).isVisible();
  await page.getByLabel("Search deals").fill("");
  start = Date.now();
  await page.getByRole("columnheader", { name: "Value" }).getByRole("button").click();
  await expect(page.getByRole("columnheader", { name: "Value" })).toHaveAttribute("aria-sort", "ascending");
  expect(Date.now() - start, "sort").toBeLessThan(300);

  start = Date.now();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("26–50 of 300")).toBeVisible();
  expect(Date.now() - start, "paging").toBeLessThan(300);
});

test("dropping a card updates the figures at once (PERF-3)", async ({ page, request }) => {
  const deals = await get<Row[]>(request, "/deals");
  const open = deals.filter((d) => ["new", "qualified", "proposal", "negotiation"].includes(d.stage));
  const deal = deals.find((d) => d.stage === "new")!;
  await page.goto("/pipeline");
  const header = page.locator("main header");
  await expect(header).toContainText(`${open.length} open deals`);
  await page.route("**/api/deals/*/move", async (route) => {
    await new Promise((r) => setTimeout(r, 2000)); // the server answers slowly
    await route.continue();
  });
  await page
    .locator(`li[data-card-id="${deal.id}"]`)
    .getByRole("button", { name: `Actions for ${deal.name}` })
    .click();
  // Timed inside the page, from the click to the new figure on screen.
  await page.evaluate(
    (target) => {
      const el = document.querySelector("main header")!;
      const t: Record<string, number> = {};
      (window as unknown as { timing: Record<string, number> }).timing = t;
      document.addEventListener("click", () => (t.click = performance.now()), { capture: true, once: true });
      new MutationObserver(() => {
        if (el.textContent!.includes(target)) t.done ??= performance.now();
      }).observe(el, { subtree: true, characterData: true, childList: true });
    },
    `${open.length - 1} open deals`,
  );
  await page.getByRole("menuitem", { name: "Won" }).click();
  await expect(header).toContainText(`${open.length - 1} open deals`);
  const t = await page.evaluate(() => (window as unknown as { timing: Record<string, number> }).timing);
  expect(t.done - t.click, "milliseconds from the drop to the new figures").toBeLessThan(200);
  await page.unrouteAll({ behavior: "wait" });
});
