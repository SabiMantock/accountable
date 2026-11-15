// Helpers for the pipeline tests.
import type { Locator, Page } from "@playwright/test";

export const lane = (page: Page, stage: string) => page.getByRole("list", { name: `${stage} deals` });
export const laneRegion = (page: Page, stage: string) => page.getByRole("region", { name: stage, exact: true });
export const card = (page: Page, name: string) => page.locator("li[data-card-id]").filter({ has: page.getByRole("link", { name, exact: true }) });

/** The deal names in a lane, top to bottom, once the board has loaded. */
export async function laneNames(page: Page, stage: string): Promise<string[]> {
  // allTextContents doesn't wait, so wait for the lane first: it appears with the data.
  await lane(page, stage).waitFor();
  return lane(page, stage).locator(":scope > li > a").allTextContents();
}

/** Drags a card with the mouse to just above or below another card, or into a lane. */
export async function drag(page: Page, source: Locator, target: Locator, where: "above" | "below" | "into" = "into") {
  await source.scrollIntoViewIfNeeded();
  const from = (await source.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y + 40, { steps: 5 });
  await target.scrollIntoViewIfNeeded();
  const to = (await target.boundingBox())!;
  const y = where === "above" ? to.y + to.height * 0.25 : where === "below" ? to.y + to.height * 0.75 : to.y + to.height / 2;
  await page.mouse.move(to.x + to.width / 2, y, { steps: 12 });
  await page.mouse.move(to.x + to.width / 2, y + 1, { steps: 2 });
  await page.mouse.up();
}
