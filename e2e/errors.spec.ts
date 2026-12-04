import { expect, test } from "./fixtures";
import { createContact } from "./api";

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
  await expect(page.getByText("1–12 of 12")).toBeVisible();
});

test("a record that doesn't exist says so, with a link back (UI-7)", async ({
  page,
  request,
  consoleGuard,
  checkPage,
}) => {
  consoleGuard.allow("Failed to load resource: the server responded with a status of 404");
  await page.goto("/deals/99999");
  await expect(page.getByRole("heading", { name: "This deal doesn't exist. It may have been deleted." })).toBeVisible();
  await checkPage();
  await page.getByRole("link", { name: "Back to deals" }).click();
  await expect(page).toHaveURL(/\/deals$/);

  const contact = await createContact(request, { name: "Gone Soon" });
  await request.delete(`http://127.0.0.1:8100/api/contacts/${contact.id}`);
  await page.goto(`/contacts/${contact.id}`);
  await expect(
    page.getByRole("heading", { name: "This contact doesn't exist. It may have been deleted." }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to contacts" })).toHaveAttribute("href", "/contacts");

  await page.goto("/organizations/abc");
  await expect(
    page.getByRole("heading", { name: "This organization doesn't exist. It may have been deleted." }),
  ).toBeVisible();

  // An id too big for the database: it used to show "Something went wrong on the server (500)".
  await page.goto("/deals/99999999999999999999");
  await expect(page.getByRole("heading", { name: "This deal doesn't exist. It may have been deleted." })).toBeVisible();
});
