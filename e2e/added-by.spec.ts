// Every record shows who added it, by name (USER-3, USER-4).
import type { APIRequestContext, Page } from "@playwright/test";
import { findByName, get, type Row } from "./api";
import { day } from "./helpers";
import { expect, test } from "./fixtures";

const TEAMMATES = ["Jordan Ellis", "Nina Castro", "Theo Marchetti"];

const addedBy = (page: Page) => page.getByRole("term").filter({ hasText: "Added by" }).locator("+ dd");

async function expectTeammate(page: Page, request: APIRequestContext, kind: string, record: Row) {
  const full = await get<Row>(request, `/${kind}/${record.id}`);
  expect(TEAMMATES).toContain(full.created_by.name);
  await page.goto(`/${kind}/${record.id}`);
  await expect(addedBy(page)).toHaveText(`${full.created_by.name} on ${day(new Date(full.created_at))}`);
}

test("the sample data's pages and timelines name the teammates who added them", async ({ page, request }) => {
  await expectTeammate(page, request, "organizations", await findByName(request, "organizations", "Northwind Traders"));
  await expectTeammate(page, request, "contacts", await findByName(request, "contacts", "Tom Becker"));
  const deal = await findByName(request, "deals", "Depot cameras");
  await expectTeammate(page, request, "deals", deal);

  const timeline = await get<Row[]>(request, `/deals/${deal.id}/timeline`);
  const activities = timeline.filter((entry) => entry.kind === "activity");
  expect(activities.length).toBeGreaterThan(0);
  // Each activity's first line, "Call · 25 Oct 2026, 17:40 · Jordan Ellis", in the timeline's order.
  const items = page.getByRole("region", { name: "Timeline" }).getByRole("listitem");
  await expect(items.filter({ hasText: activities[0]!.description }).first()).toBeVisible();
  const firstLine = new RegExp(`(?:Note|Call|Email) · [^·]+ · (${TEAMMATES.join("|")})`);
  const texts = await items.evaluateAll((elements) => elements.map((element) => element.textContent ?? ""));
  const shown = texts.map((text) => firstLine.exec(text)?.[1]).filter((name) => name !== undefined);
  expect(shown).toEqual(activities.map((activity) => activity.created_by.name));
});

test("an activity logged now names the local user", async ({ page, request }) => {
  const contact = await findByName(request, "contacts", "Tom Becker");
  await page.goto(`/contacts/${contact.id}`);
  const form = page.getByRole("form", { name: "Log activity" });
  await form.getByLabel("Description").fill("Called about the renewal date");
  await form.getByRole("button", { name: "Log activity" }).click();
  const entry = page.getByRole("listitem").filter({ hasText: "Called about the renewal date" });
  await expect(entry).toContainText("· Local user");
});
