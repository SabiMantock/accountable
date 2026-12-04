// Signing in and out of local mode in Chrome (AUTH-1, AUTH-3, AUTH-4, AUTH-5, AUTH-7).
// Most tests start signed in through the fixture; these are the ones that go through the screen.
import type { Page } from "@playwright/test";
import { API_URL } from "../playwright.config";
import { get, type Row } from "./api";
import { expect, test } from "./fixtures";

const PAGES = ["/", "/organizations", "/contacts", "/deals", "/pipeline", "/deals/1", "/nowhere"];

/** Marks the page if the sign-in screen or the top bar is ever drawn, from the first frame on. */
async function watchFirstFrames(page: Page) {
  await page.addInitScript(() => {
    new MutationObserver(() => {
      const root = document.documentElement;
      if (document.querySelector("h1")?.textContent === "Sign in") root.dataset.sawSignIn = "yes";
      if (document.querySelector('nav[aria-label="Main"]')) root.dataset.sawTopBar = "yes";
    }).observe(document, { subtree: true, childList: true });
  });
}
const saw = (page: Page, what: "sawSignIn" | "sawTopBar") =>
  page.evaluate((key) => document.documentElement.dataset[key] ?? null, what);

test.describe("signed out", () => {
  test.use({ signedIn: false });

  test("every page shows the sign-in screen at its own address", async ({ page }) => {
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name: "Sign in" }), path).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
      await expect(page).toHaveTitle("Sign in · Accountable");
      expect(new URL(page.url()).pathname).toBe(path);
    }
  });

  test("every API route in the OpenAPI list refuses without the token, and changes nothing", async ({
    playwright,
    request,
  }) => {
    const before = await get<Row[]>(request, "/organizations");
    const signedOut = await playwright.request.newContext();
    const spec = (await (await signedOut.get(`${API_URL}/openapi.json`)).json()) as {
      paths: Record<string, Record<string, unknown>>;
    };
    const open = new Set(["GET /api/health", "GET /api/config"]);
    let checked = 0;
    for (const [template, operations] of Object.entries(spec.paths)) {
      const path = template.replace(/\{\w+\}/g, String(before[0]!.id));
      for (const method of Object.keys(operations).map((m) => m.toUpperCase())) {
        if (open.has(`${method} ${path}`)) continue;
        const response = await signedOut.fetch(`${API_URL}${path}`, {
          method,
          data: method === "GET" ? undefined : {},
        });
        expect(response.status(), `${method} ${path}`).toBe(401);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(20);
    expect(await get<Row[]>(request, "/organizations")).toEqual(before);
    await signedOut.dispose();
  });

  test("Sign in as local user opens the page asked for, and lasts through a reload and a new tab", async ({
    page,
    context,
  }) => {
    await page.goto("/pipeline");
    await page.getByRole("button", { name: "Sign in as local user" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Pipeline" })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/pipeline");

    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Pipeline" })).toBeVisible();
    const tab = await context.newPage();
    await tab.goto("/organizations");
    await expect(tab.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();
  });

  test("the first frame never shows the top bar to someone signed out", async ({ page }) => {
    await watchFirstFrames(page);
    await page.goto("/deals");
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    expect(await saw(page, "sawTopBar")).toBeNull();
    expect(await saw(page, "sawSignIn"), "the watcher sees what is drawn").toBe("yes");
  });

  test("axe passes on the sign-in screen", async ({ page, checkPage }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
    await checkPage("the sign-in screen");
  });
});

test("the first frame never shows the sign-in screen to someone signed in", async ({ page }) => {
  await watchFirstFrames(page);
  await page.goto("/organizations");
  await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();
  expect(await saw(page, "sawSignIn")).toBeNull();
  expect(await saw(page, "sawTopBar"), "the watcher sees what is drawn").toBe("yes");
});

test("a refused request shows that the sign-in has ended, then the same page after signing in", async ({
  page,
  consoleGuard,
}) => {
  // The local sign-in never ends by itself, so the API's refusal is put in its place.
  consoleGuard.allow(/401/);
  await page.goto("/organizations");
  await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();
  await page.route("**/api/deals", (route) => route.fulfill({ status: 401, json: { detail: "Sign in to continue" } }), {
    times: 1,
  });
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Deals" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("alert")).toHaveText("Your sign-in has ended. Sign in again.");
  expect(new URL(page.url()).pathname).toBe("/deals");

  await page.getByRole("button", { name: "Sign in as local user" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Deals" })).toBeVisible();
});
