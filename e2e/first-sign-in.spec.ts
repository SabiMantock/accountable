// A person's first sign-in asks their name, once (USER-1), and their records carry it (USER-4).
import { day } from "./helpers";
import { expect, test } from "./fixtures";

test.use({ localUser: "unnamed" });

test("the name screen comes first, and the name is kept and shown on what they add", async ({ page, checkPage }) => {
  await page.goto("/organizations");
  await expect(page.getByRole("heading", { level: 1, name: "What's your name?" })).toBeVisible();
  await expect(page).toHaveTitle("Your name · Accountable");
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await checkPage("the name screen");

  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Enter your name")).toBeVisible();
  await page.getByRole("textbox", { name: /^Name/ }).fill("  Priya Natarajan ");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/organizations");

  await page.getByRole("button", { name: "New organization" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Named First Ltd");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("table").getByRole("link", { name: "Named First Ltd" }).click();
  const added = page.getByRole("term").filter({ hasText: "Added by" }).locator("+ dd");
  await expect(added).toHaveText(`Priya Natarajan on ${day(new Date())}`);

  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Named First Ltd" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What's your name?" })).toHaveCount(0);
});
