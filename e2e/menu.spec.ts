// The menu under the initials: its contents, changing your name, and signing out
// (USER-5, USER-6, AUTH-6).
import type { Page } from "@playwright/test";
import { createOrganization } from "./api";
import { day } from "./helpers";
import { expect, test } from "./fixtures";

const menuButton = (page: Page) => page.getByRole("banner").getByRole("button", { name: /, menu for / });
const addedBy = (page: Page) => page.getByRole("term").filter({ hasText: "Added by" }).locator("+ dd");

async function changeName(page: Page, name: string) {
  await menuButton(page).click();
  await page.getByRole("menuitem", { name: "Change name" }).click();
  const dialog = page.getByRole("dialog", { name: "Change your name" });
  await dialog.getByRole("textbox", { name: /^Name/ }).fill(name);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
}

test("the menu holds the name, Change name, the themes and Sign out, and works from the keyboard (USER-5)", async ({
  page,
}) => {
  await page.goto("/");
  const button = page.getByRole("banner").getByRole("button", { name: "LU, menu for Local user" });
  await expect(button).toHaveText("LU");
  await button.focus();
  await expect(page.getByRole("tooltip")).toHaveText("Local user");
  await page.keyboard.press("Enter");

  const menu = page.getByRole("menu", { name: "LU, menu for Local user", exact: true });
  await expect(menu.getByRole("menuitem", { name: "Change name" })).toBeFocused();
  await expect(menu.locator('[role="menuitem"], [role="menuitemradio"]')).toHaveText([
    "Change name",
    "Light",
    "Dark",
    "System",
    "Sign out",
  ]);
  await expect(menu.getByText("Local user", { exact: true })).toBeVisible();
  await expect(menu.getByText("Theme", { exact: true })).toBeVisible();
  await expect(menu.getByRole("menuitemradio", { checked: true })).toHaveText("System");

  for (const name of ["Light", "Dark", "System", "Sign out"]) {
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole(name === "Sign out" ? "menuitem" : "menuitemradio", { name })).toBeFocused();
  }
  // Radix moves focus a moment after each key, so each key waits for it, as a person would.
  await page.keyboard.press("ArrowUp");
  await expect(menu.getByRole("menuitemradio", { name: "System" })).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(menu.getByRole("menuitemradio", { name: "Dark" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu).toBeHidden();
  expect(await page.locator("html").getAttribute("data-theme")).toBe("dark");
  await expect(button).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
});

test("choosing from the menu, or closing Change name, gives focus back without opening the tooltip", async ({
  page,
}) => {
  await page.goto("/");
  const button = menuButton(page);
  const tooltip = page.getByRole("tooltip");
  // The tooltip opens within a frame of its button taking focus, so two frames on it would show.
  const twoFrames = () =>
    page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

  await button.click();
  await page.getByRole("menuitemradio", { name: "Light" }).click();
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(button).toBeFocused();
  await twoFrames();
  await expect(tooltip).toHaveCount(0);

  await button.click();
  await page.getByRole("menuitem", { name: "Change name" }).click();
  const dialog = page.getByRole("dialog", { name: "Change your name" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
  await twoFrames();
  await expect(tooltip).toHaveCount(0);

  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await expect(tooltip).toHaveText("Local user");
});

test("a changed name shows in the message, the initials, the menu and the records (USER-6)", async ({
  page,
  request,
}) => {
  const org = await createOrganization(request, { name: "Renamed By Ltd" });
  await page.goto(`/organizations/${org.id}`);
  await expect(addedBy(page)).toHaveText(`Local user on ${day(new Date())}`);

  await changeName(page, "  Ana Ruiz ");
  await expect(page.getByText("Name changed to Ana Ruiz", { exact: true })).toBeVisible();
  const button = page.getByRole("banner").getByRole("button", { name: "AR, menu for Ana Ruiz" });
  await expect(button).toHaveText("AR");
  await expect(button).toBeFocused();
  await expect(addedBy(page)).toHaveText(`Ana Ruiz on ${day(new Date())}`);
  await button.click();
  await expect(page.getByRole("menu").getByText("Ana Ruiz", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");

  await page.reload();
  await expect(page.getByRole("banner").getByRole("button", { name: "AR, menu for Ana Ruiz" })).toBeVisible();
});

test("a blank name isn't saved, and Cancel changes nothing", async ({ page }) => {
  await page.goto("/");
  await menuButton(page).click();
  await page.getByRole("menuitem", { name: "Change name" }).click();
  const dialog = page.getByRole("dialog", { name: "Change your name" });
  const field = dialog.getByRole("textbox", { name: /^Name/ });
  await expect(field).toHaveValue("Local user");
  await field.fill("   ");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByText("Enter your name")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(menuButton(page)).toHaveAccessibleName("LU, menu for Local user");
});

test("Sign out shows the sign-in screen at once, and neither Back nor a reload brings the data back (AUTH-6)", async ({
  page,
}) => {
  await page.goto("/deals");
  await page.goto("/organizations");
  await expect(page.getByRole("link", { name: "Northwind Traders" })).toBeVisible();
  await menuButton(page).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible({ timeout: 1000 });
  await expect(page.getByRole("banner")).toHaveCount(0);
  await expect(page.getByText("Northwind Traders")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("accountable-session"))).toBeNull();

  await page.goBack();
  await expect(page).toHaveURL(/\/deals$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Depot cameras")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expect(page.getByText("Depot cameras")).toHaveCount(0);
});

test("axe passes on the open menu and on the Change name dialog", async ({ page, checkPage }) => {
  await page.goto("/");
  await menuButton(page).click();
  await expect(page.getByRole("menu")).toBeVisible();
  await checkPage("the menu under the initials");
  await page.getByRole("menuitem", { name: "Change name" }).click();
  await expect(page.getByRole("dialog", { name: "Change your name" })).toBeVisible();
  await checkPage("the Change name dialog");
});

test.describe("from the very start", () => {
  test.use({ signedIn: false, localUser: "unnamed" });

  test("the whole journey: a first sign-in, a new record, a change of name, then signing out", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Sign in as local user" }).click();
    await page.getByRole("textbox", { name: /^Name/ }).fill("Priya Natarajan");
    await page.getByRole("button", { name: "Continue" }).click();
    await expect(page.getByRole("banner").getByRole("button", { name: "PN, menu for Priya Natarajan" })).toHaveText(
      "PN",
    );

    await page.goto("/organizations");
    await page.getByRole("button", { name: "New organization" }).click();
    await page.getByRole("dialog").getByRole("textbox", { name: /^Name/ }).fill("Journey Ltd");
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await page.getByRole("table").getByRole("link", { name: "Journey Ltd" }).click();
    await expect(addedBy(page)).toHaveText(`Priya Natarajan on ${day(new Date())}`);

    await changeName(page, "Priya Rao");
    await expect(addedBy(page)).toHaveText(`Priya Rao on ${day(new Date())}`);

    await menuButton(page).click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    await page.getByRole("button", { name: "Sign in as local user" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Journey Ltd" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "What's your name?" })).toHaveCount(0);
  });
});
