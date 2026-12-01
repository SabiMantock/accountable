import { expect, test } from "./fixtures";
import { findByName } from "./api";

const SECTIONS = ["Dashboard", "Organizations", "Contacts", "Deals", "Pipeline"];

test("the skip link is the first tab stop and moves focus to the page", async ({ page }) => {
  await page.goto("/organizations");
  const skip = page.getByRole("link", { name: "Skip to main content" });
  // React draws the page after the load event that goto waits for; on a slow machine a Tab
  // pressed straight away finds nothing to focus.
  await expect(skip).toBeAttached();
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await expect(skip).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
});

test("the five sections are in order and the current one is marked", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link")).toHaveText(SECTIONS);
  await expect(nav.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("link", { name: "Contacts" }).click();
  await expect(page).toHaveURL(/\/contacts$/);
  await expect(nav.getByRole("link", { name: "Contacts" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Dashboard" })).not.toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "New deal" }).first()).toBeVisible();
});

test("every route has a title, and passes axe", async ({ page, request, checkPage }) => {
  const org = await findByName(request, "organizations", "Northwind Traders");
  const contact = await findByName(request, "contacts", "Ana Ruiz");
  const deal = await findByName(request, "deals", "Booking engine");
  const routes: [string, string, string][] = [
    ["/", "Dashboard · Accountable", "Dashboard"],
    ["/organizations", "Organizations · Accountable", "Organizations"],
    [`/organizations/${org.id}`, "Northwind Traders · Accountable", "Organizations"],
    ["/contacts", "Contacts · Accountable", "Contacts"],
    [`/contacts/${contact.id}`, "Ana Ruiz · Accountable", "Contacts"],
    ["/deals", "Deals · Accountable", "Deals"],
    [`/deals/${deal.id}`, "Booking engine · Accountable", "Deals"],
    ["/pipeline", "Pipeline · Accountable", "Pipeline"],
  ];
  for (const [path, title, section] of routes) {
    await page.goto(path);
    await expect(page, path).toHaveTitle(title);
    await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: section })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await checkPage(path);
  }
});

test("an unknown address says the page doesn't exist", async ({ page, checkPage }) => {
  await page.goto("/nowhere");
  await expect(page.getByRole("heading", { name: "This page doesn't exist." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to the dashboard" })).toBeVisible();
  await checkPage();
});

test('"New deal" in the top bar opens the form, and the new deal is announced', async ({ page }) => {
  await page.goto("/");
  await page.getByRole("banner").getByRole("button", { name: "New deal" }).click();
  const dialog = page.getByRole("dialog", { name: "New deal" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Name")).toBeVisible();
  await dialog.getByLabel("Name").fill("From the top bar");
  await dialog.getByLabel("Value").fill("5000");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("status").filter({ hasText: "From the top bar added" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});
