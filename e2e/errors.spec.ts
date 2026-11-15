import { expect, test } from "./fixtures";

const SERVER_DOWN = "Accountable's server isn't responding.";

test("with the API unreachable, the server-down message shows (UI-6)", async ({ page, consoleGuard, checkPage }) => {
  consoleGuard.allow("Failed to load resource");
  await page.route("**/api/**", (route) => route.abort("connectionrefused"));
  for (const path of ["/", "/organizations", "/contacts", "/deals", "/pipeline"]) {
    await page.goto(path);
    const alert = page.getByRole("alert");
    await expect(alert, path).toContainText(SERVER_DOWN);
    await expect(alert).toContainText("Check that npm run dev is still running, then try again.");
  }
  await checkPage();
});

test("a 502 from the Vite proxy shows it too, and Try again recovers", async ({ page, consoleGuard }) => {
  consoleGuard.allow("Failed to load resource");
  await page.route("**/api/organizations", (route) => route.fulfill({ status: 502, body: "" }));
  await page.goto("/organizations");
  await expect(page.getByRole("alert")).toContainText(SERVER_DOWN);

  await page.unroute("**/api/organizations");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByText("12 organizations")).toBeVisible();
});
