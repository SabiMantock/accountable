// UI-2, UI-3 and UI-4: how dates, times and money read, and no exclamation marks.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { findByName } from "./api";

async function visibleText(page: Page): Promise<string> {
  return page.evaluate(() => document.body.innerText);
}

test("dates, times and money read the same way everywhere, with no exclamation marks", async ({ page, request }) => {
  const org = await findByName(request, "organizations", "Northwind Traders");
  const contact = await findByName(request, "contacts", "Tom Becker");
  const deal = await findByName(request, "deals", "Depot cameras");
  const pages = [
    "/",
    "/organizations",
    `/organizations/${org.id}`,
    "/contacts",
    `/contacts/${contact.id}`,
    "/deals",
    `/deals/${deal.id}`,
    "/pipeline",
  ];

  for (const path of pages) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    const text = await visibleText(page);
    expect(text, `${path}: ISO dates`).not.toMatch(/\b\d{4}-\d{2}-\d{2}\b/);
    expect(text, `${path}: US dates`).not.toMatch(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/);
    expect(text, `${path}: "Sept"`).not.toMatch(/\bSept\b/);
    // Every amount has its currency: no grouped number like 48,000 without a $ before it.
    expect(text, `${path}: money without $`).not.toMatch(/(?<![$\d,.])\d{1,3}(?:,\d{3})+(?![\d,])/);
    expect(text, `${path}: exclamation marks`).not.toContain("!");
    // Any date written out reads like 14 Nov 2026.
    for (const date of text.match(/\b\d{1,2} [A-Z][a-z]{2} \d{4}\b/g) ?? []) {
      expect(date).toMatch(/^\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}$/);
    }
  }

  // Dates with times, on a timeline and in recent activity: 14 Nov 2026, 15:30, 24-hour.
  await page.goto(`/contacts/${contact.id}`);
  const items = page.getByRole("region", { name: "Timeline" }).getByRole("listitem");
  await items.first().waitFor(); // allInnerTexts doesn't wait for the timeline to load
  const whens = await items.allInnerTexts();
  expect(whens.length).toBeGreaterThan(0);
  for (const entry of whens) expect(entry).toMatch(/\b\d{1,2} [A-Z][a-z]{2} \d{4}, ([01]\d|2[0-3]):[0-5]\d\b/);

  // Forms and dialogs too.
  await page.goto("/deals");
  await page.getByRole("button", { name: "Edit Depot cameras" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: /Close date/ })).toContainText(/^\d{1,2} [A-Z][a-z]{2} \d{4}/);
  await dialog.getByLabel("Name").fill("");
  await dialog.getByRole("button", { name: "Save" }).click();
  expect(await dialog.innerText()).not.toContain("!");
});
