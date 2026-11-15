import { expect, test } from "./fixtures";

test("the app loads with no console errors and passes axe", async ({ page, checkPage }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await checkPage();
});

test("the backend answers through the Vite proxy", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBe(true);
});
