// MODE-1 to MODE-5: the toggle, remembering the choice, no flash of light, light mode unchanged,
// and dark mode everywhere, checked with axe (A11Y-3).
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createContact, createDeal, createOrganization, findByName } from "./api";
import { card } from "./board";
import { API_URL, WEB_URL } from "../playwright.config";

const KEY = "accountable-theme";
const PAGE_LIGHT = "rgb(240, 244, 245)";
const PAGE_DARK = "rgb(4, 35, 46)";
const MIDNIGHT = "rgb(7, 59, 76)";
const SEA_MIST = "rgb(205, 216, 219)";
const WHITE = "rgb(255, 255, 255)";
const BLACK = "rgb(0, 0, 0)";

const toggle = (page: Page) => page.getByRole("banner").getByRole("button", { name: /^Switch to (dark|light) mode$/ });
const theme = (page: Page) => page.locator("html").getAttribute("data-theme");
const style = (locator: Locator, property: string) =>
  locator.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);
const pageColor = (page: Page) => style(page.locator("body"), "background-color");
/** CSS transitions and animations running now, such as a color fading after a switch. */
const running = (page: Page) =>
  page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
const frames = (page: Page, count: number) =>
  page.evaluate(async (n) => {
    for (let i = 0; i < n; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
  }, count);

test("light mode is the default, even when the computer is set to dark (MODE-2)", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expect(toggle(page)).toHaveAccessibleName("Switch to dark mode");
  expect(await theme(page)).toBeNull();
  expect(await pageColor(page)).toBe(PAGE_LIGHT);
  expect(await style(page.locator("html"), "color-scheme")).toBe("light");
});

test("the toggle switches everything at once and leaves the page as it was (MODE-1, MODE-4)", async ({ page }) => {
  await page.goto("/contacts?status=lead");
  const search = page.getByRole("searchbox", { name: "Search contacts" });
  await search.fill("a");
  await expect(page.getByRole("button", { name: /^Lead/ })).toHaveAttribute("aria-pressed", "true");

  // Let the hover on the toggle finish first, so only the switch itself could start a transition.
  await toggle(page).hover();
  await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished)));
  await toggle(page).click();

  expect(await running(page)).toBe(0);
  expect(await theme(page)).toBe("dark");
  expect(await pageColor(page)).toBe(PAGE_DARK);
  expect(await style(page.getByRole("banner"), "background-color")).toBe(BLACK);
  expect(await style(page.getByRole("main").locator("table").locator("xpath=ancestor::section[1]"), "background-color")).toBe(
    BLACK,
  );
  expect(await style(page.locator("html"), "color-scheme")).toBe("dark");
  await frames(page, 3);
  expect(await running(page)).toBe(0);

  await expect(page).toHaveURL(/\/contacts\?status=lead$/);
  await expect(search).toHaveValue("a");
  await expect(toggle(page)).toHaveAccessibleName("Switch to light mode");
  await expect(toggle(page)).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(toggle(page)).toHaveAccessibleName("Switch to dark mode");
  expect(await theme(page)).toBeNull();
  expect(await pageColor(page)).toBe(PAGE_LIGHT);
  await expect(search).toHaveValue("a");
});

test("the choice is remembered after a reload, in a new tab and after the data is reset (MODE-3)", async ({
  page,
  request,
}) => {
  await page.goto("/deals");
  await toggle(page).click();
  expect(await page.evaluate((key) => localStorage.getItem(key), KEY)).toBe("dark");

  await page.reload();
  await expect(toggle(page)).toHaveAccessibleName("Switch to light mode");
  expect(await theme(page)).toBe("dark");
  expect(await pageColor(page)).toBe(PAGE_DARK);

  const tab = await page.context().newPage();
  await tab.goto("/pipeline");
  await expect(toggle(tab)).toHaveAccessibleName("Switch to light mode");
  expect(await pageColor(tab)).toBe(PAGE_DARK);
  await tab.close();

  expect((await request.post(`${API_URL}/api/test/reset`, { data: { data: "empty" } })).status()).toBe(204);
  await page.reload();
  await expect(page.getByText("No deals yet.")).toBeVisible();
  expect(await theme(page)).toBe("dark");

  await toggle(page).click();
  await page.reload();
  await expect(toggle(page)).toHaveAccessibleName("Switch to dark mode");
  expect(await theme(page)).toBeNull();
  expect(await pageColor(page)).toBe(PAGE_LIGHT);
});

test("a dark page is dark before the app's code runs (MODE-3)", async ({ page, consoleGuard }) => {
  await page.goto("/");
  await page.evaluate((key) => localStorage.setItem(key, "dark"), KEY);

  consoleGuard.allow(/Failed to load resource/);
  await page.route("**/src/main.tsx", (route) => route.abort());
  await page.reload();
  // With the app's code blocked nothing loads the styles, so they're added by hand.
  for (const sheet of ["tokens.css", "global.css"]) await page.addStyleTag({ url: `/src/styles/${sheet}` });

  expect(await page.locator("#root").innerHTML()).toBe("");
  expect(await theme(page)).toBe("dark");
  expect(await pageColor(page)).toBe(PAGE_DARK);
});

test("light mode keeps its colors (MODE-5)", async ({ page }) => {
  await page.goto("/deals");
  expect(await pageColor(page)).toBe(PAGE_LIGHT);
  expect(await style(page.locator("body"), "color")).toBe(MIDNIGHT);
  expect(await style(page.getByRole("banner"), "background-color")).toBe(WHITE);

  const current = page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Deals" });
  expect([await style(current, "background-color"), await style(current, "color")]).toEqual([MIDNIGHT, WHITE]);

  const primary = page.getByRole("banner").getByRole("button", { name: "New deal" });
  expect([await style(primary, "background-color"), await style(primary, "color")]).toEqual(["rgb(6, 214, 160)", MIDNIGHT]);
  const secondary = page.getByRole("button", { name: "Next" });
  expect([await style(secondary, "background-color"), await style(secondary, "color")]).toEqual([SEA_MIST, MIDNIGHT]);

  const link = page.getByRole("link", { name: "Depot cameras", exact: true });
  expect(await style(link, "color")).toBe("rgb(15, 118, 152)");
  const row = page.getByRole("row").filter({ has: link });
  const badge = row.getByText("Proposal", { exact: true });
  expect([await style(badge, "background-color"), await style(badge, "color")]).toEqual(["rgb(254, 238, 233)", MIDNIGHT]);
  const late = row.getByText("Late", { exact: true });
  expect([await style(late, "background-color"), await style(late, "color")]).toEqual(["rgb(217, 19, 66)", WHITE]);

  const search = page.getByRole("searchbox", { name: "Search deals" });
  await search.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(search).toBeFocused();
  expect(await style(search, "outline-color")).toBe("rgb(17, 138, 178)");

  await page.getByRole("main").getByRole("button", { name: "New deal" }).click();
  expect(await style(page.getByRole("dialog"), "background-color")).toBe(WHITE);
});

test("dark mode reaches the charts, dialogs and messages (MODE-4)", async ({ page }) => {
  await page.goto("/");
  await toggle(page).click();

  const revenue = page.locator("figure").filter({ hasText: "Revenue won by month" });
  const grid = revenue.locator(".recharts-cartesian-grid-horizontal line").first();
  await expect(grid).toBeAttached();
  expect(await style(grid, "stroke")).toBe("rgb(26, 46, 53)");
  expect(await style(revenue.locator(".recharts-area-curve"), "stroke")).toBe("rgb(6, 214, 160)");

  const bars = page.locator("figure").filter({ hasText: "Deals won and lost" });
  const fills = await bars
    .locator(".recharts-bar-rectangle path")
    .evaluateAll((paths) => [...new Set(paths.map((p) => getComputedStyle(p).fill))]);
  expect(fills.sort()).toEqual(["rgb(122, 145, 153)", "rgb(6, 214, 160)"].sort());

  await page.goto("/organizations");
  await page.getByRole("button", { name: "New organization" }).click();
  const dialog = page.getByRole("dialog");
  expect(await style(dialog, "background-color")).toBe(MIDNIGHT);
  await dialog.getByLabel("Name").fill("Dark Mode Traders");
  await dialog.getByRole("button", { name: "Save" }).click();
  const message = page.locator("li").filter({ hasText: "Dark Mode Traders added" });
  await expect(message).toBeVisible();
  expect([await style(message, "background-color"), await style(message, "color")]).toEqual([MIDNIGHT, SEA_MIST]);

  await page.goto("/pipeline");
  await card(page, "Depot cameras").getByRole("button", { name: "Actions for Depot cameras" }).click();
  expect(await style(page.getByRole("menu"), "background-color")).toBe(MIDNIGHT);
});

test.describe("with dark mode stored before the first page loads", () => {
  test.use({
    storageState: { cookies: [], origins: [{ origin: WEB_URL, localStorage: [{ name: KEY, value: "dark" }] }] },
  });

  async function visit(page: Page, path: string) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    expect(await theme(page), path).toBe("dark");
  }

  test("axe passes on every route (A11Y-3)", async ({ page, request, checkPage }) => {
    const org = await findByName(request, "organizations", "Northwind Traders");
    const contact = await findByName(request, "contacts", "Tom Becker");
    const deal = await findByName(request, "deals", "Depot cameras");
    for (const path of [
      "/",
      "/organizations",
      "/contacts",
      "/contacts?status=customer",
      "/deals",
      "/pipeline",
      `/organizations/${org.id}`,
      `/contacts/${contact.id}`,
      `/deals/${deal.id}`,
      "/nowhere",
    ]) {
      await visit(page, path);
      await checkPage(`${path} (dark)`);
    }
  });

  test.describe("with no data", () => {
    test.use({ data: "empty" });

    test("axe passes on every route (A11Y-3)", async ({ page, request, checkPage }) => {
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
        await visit(page, path);
        await checkPage(`${path} (dark, empty)`);
      }
    });
  });

  test("axe passes with dialogs, menus, tooltips and messages open (A11Y-3)", async ({ page, request, checkPage }) => {
    await visit(page, "/contacts");
    await page.getByRole("button", { name: "New contact" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Show organizations" }).click();
    await expect(page.getByRole("listbox", { name: "Organization" }).getByRole("option").first()).toBeVisible();
    await checkPage("contact form with the organization list open (dark)");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");

    await visit(page, "/deals");
    await page.getByRole("button", { name: "Edit Depot cameras" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /Close date/ }).click();
    await expect(page.getByRole("grid")).toBeVisible();
    await checkPage("deal form with the calendar open (dark)");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Delete Depot cameras" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("logged on this deal");
    await checkPage("delete confirmation (dark)");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Edit Depot cameras" }).hover();
    await expect(page.getByRole("tooltip")).toBeVisible();
    await checkPage("tooltip (dark)");

    await visit(page, "/pipeline");
    await card(page, "Depot cameras").getByRole("button", { name: "Actions for Depot cameras" }).click();
    await expect(page.getByRole("menu")).toBeVisible();
    await checkPage("card menu (dark)");
    await page.keyboard.press("Escape");

    const deal = await findByName(request, "deals", "Depot cameras");
    await visit(page, `/deals/${deal.id}`);
    await page.getByRole("button", { name: /^Edit call from|^Edit note from|^Edit email from/ }).first().click();
    await checkPage("activity edited in place (dark)");

    await visit(page, "/organizations");
    await page.getByRole("button", { name: "New organization" }).click();
    await page.getByRole("dialog").getByLabel("Name").fill("Dark Mode Traders");
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Dark Mode Traders added", { exact: true })).toBeVisible();
    await checkPage("message after a save (dark)");
  });
});
