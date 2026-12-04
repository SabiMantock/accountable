// A11Y-3, A11Y-5, A11Y-6, A11Y-8, A11Y-9: axe everywhere, named buttons, sortable headings, reduced motion.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createContact, createDeal, createOrganization, findByName, get, type Row } from "./api";
import { card, laneRegion } from "./board";

async function recordPages(request: import("@playwright/test").APIRequestContext) {
  const org = await findByName(request, "organizations", "Northwind Traders");
  const contact = await findByName(request, "contacts", "Tom Becker");
  const deal = await findByName(request, "deals", "Depot cameras");
  return [`/organizations/${org.id}`, `/contacts/${contact.id}`, `/deals/${deal.id}`];
}

test("axe passes on every route with the sample data", async ({ page, request, checkPage }) => {
  for (const path of [
    "/",
    "/organizations",
    "/contacts",
    "/contacts?status=customer",
    "/deals",
    "/pipeline",
    ...(await recordPages(request)),
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await checkPage(path);
  }
});

test.describe("with no data", () => {
  test.use({ data: "empty" });

  test("axe passes on every route", async ({ page, request, checkPage }) => {
    const org = await createOrganization(request, { name: "Bare Org" });
    const contact = await createContact(request, { name: "Bare Contact" });
    const deal = await createDeal(request, { name: "Bare Deal" });
    for (const path of [
      "/",
      "/organizations",
      "/contacts",
      "/deals",
      "/pipeline",
      `/organizations/${org.id}`,
      `/contacts/${contact.id}`,
      `/deals/${deal.id}`,
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await checkPage(`${path} (empty)`);
    }
  });
});

test("axe passes with each dialog and menu open", async ({ page, request, checkPage }) => {
  const check = async (label: string) => checkPage(label);
  await page.goto("/organizations");
  await page.getByRole("button", { name: "New organization" }).click();
  await check("organization form");
  await page.keyboard.press("Escape");

  await page.goto("/contacts");
  await page.getByRole("button", { name: "New contact" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Show organizations" }).click();
  await expect(page.getByRole("listbox", { name: "Organization" }).getByRole("option").first()).toBeVisible();
  await check("contact form with the organization list open");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  await page.goto("/deals");
  await page.getByRole("main").getByRole("button", { name: "New deal" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Close date/ })
    .click();
  await expect(page.getByRole("grid")).toBeVisible();
  await check("deal form with the calendar open");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");

  // Depot cameras has a follow-up and a call in the sample data on any day. Most deals'
  // activities are spread at random from the date, so on some days a deal has none.
  await page.getByRole("button", { name: "Delete Depot cameras" }).click();
  await expect(page.getByRole("alertdialog")).toContainText("logged on this deal");
  await check("delete confirmation");
  await page.keyboard.press("Escape");

  await page.goto("/pipeline");
  await card(page, "Depot cameras").getByRole("button", { name: "Actions for Depot cameras" }).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await check("card menu");
  await page.keyboard.press("Escape");

  const deal = await findByName(request, "deals", "Depot cameras");
  await page.goto(`/deals/${deal.id}`);
  await page
    .getByRole("button", { name: /^Edit call from|^Edit note from|^Edit email from/ })
    .first()
    .click();
  await check("activity edited in place");
});

test("every icon-only button's name includes its record (A11Y-6)", async ({ page, request }) => {
  const orgs = await get<Row[]>(request, "/organizations");
  await page.goto("/organizations");
  for (const o of orgs) {
    await expect(page.getByRole("button", { name: `Edit ${o.name}`, exact: true })).toHaveCount(1);
    await expect(page.getByRole("button", { name: `Delete ${o.name}`, exact: true })).toHaveCount(1);
  }
  await expect(page.getByRole("button", { name: "Edit Northwind Traders" })).toBeVisible();

  const deals = await get<Row[]>(request, "/deals");
  await page.goto("/pipeline");
  for (const d of deals)
    await expect(page.getByRole("button", { name: `Actions for ${d.name}`, exact: true })).toHaveCount(1);
  for (const stage of ["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]) {
    await expect(page.getByRole("button", { name: `Add deal to ${stage}` })).toHaveCount(1);
  }
  // No button anywhere on the board is without a name.
  const unnamed = await page
    .locator("button")
    .evaluateAll((buttons) => buttons.filter((b) => !(b.getAttribute("aria-label") || b.textContent?.trim())).length);
  expect(unnamed).toBe(0);
});

test("sortable headings are buttons that say which way they're sorted (A11Y-5)", async ({ page }) => {
  for (const [path, column] of [
    ["/organizations", "Industry"],
    ["/contacts", "Organization"],
    ["/deals", "Value"],
  ] as const) {
    await page.goto(path);
    const heading = page.getByRole("columnheader", { name: column });
    await expect(heading.getByRole("button", { name: column })).toBeVisible();
    await expect(heading).not.toHaveAttribute("aria-sort");
    await heading.getByRole("button").click();
    await expect(heading).toHaveAttribute("aria-sort", "ascending");
    await heading.getByRole("button").click();
    await expect(heading).toHaveAttribute("aria-sort", "descending");
  }
});

async function motion(page: Page, selector: string) {
  return page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        animation: style.animationName,
        transition: style.transitionDuration,
        running: el.getAnimations().length,
      };
    });
}

test("with reduced motion on, dialogs, menus and a dragged card don't move (A11Y-9)", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/organizations");
  await page.getByRole("button", { name: "New organization" }).click();
  expect(await motion(page, "[role=dialog]")).toEqual({ animation: "none", transition: "0s", running: 0 });
  await page.keyboard.press("Escape");

  await page.goto("/pipeline");
  await card(page, "Booking engine").getByRole("button", { name: "Actions for Booking engine" }).click();
  expect(await motion(page, "[role=menu]")).toEqual({ animation: "none", transition: "0s", running: 0 });
  await page.keyboard.press("Escape");

  // Lift a card with the mouse and hold it over another lane.
  const source = card(page, "Library system");
  const from = (await source.boundingBox())!;
  await page.mouse.move(from.x + 40, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 60, { steps: 4 });
  const target = (await laneRegion(page, "Won").boundingBox())!;
  await page.mouse.move(target.x + 60, target.y + 200, { steps: 6 });
  const lifted = page.locator("[aria-hidden=true][class*=lifted]");
  await expect(lifted).toBeVisible();
  const style = await lifted.evaluate((el) => ({
    transform: getComputedStyle(el).transform,
    transition: getComputedStyle(el).transitionDuration,
  }));
  expect(style).toEqual({ transform: "none", transition: "0s" });
  expect(await motion(page, "section[aria-labelledby=lane-won]")).toMatchObject({ transition: "0s" });
  await page.mouse.up();
});
