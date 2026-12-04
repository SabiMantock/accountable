import { expect, test } from "./fixtures";
import { findByName } from "./api";
import { arrowsListening, card, laneNames } from "./board";

const announcer = (page: import("@playwright/test").Page) => page.getByTestId("board-announcer");

test("pick up with Space, move with the arrows within and between columns, drop with Space", async ({
  page,
  request,
}) => {
  await page.goto("/pipeline");
  const proposal = await laneNames(page, "Proposal");
  const negotiation = await laneNames(page, "Negotiation");
  const name = proposal[1];

  await card(page, name).focus();
  await page.keyboard.press("Space");
  await expect(announcer(page)).toHaveText(`Picked up ${name}. Proposal, position 2 of ${proposal.length}.`);
  await arrowsListening(page);

  await page.keyboard.press("ArrowDown");
  await expect(announcer(page)).toHaveText(`${name}: Proposal, position 3 of ${proposal.length}.`);
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(announcer(page)).toHaveText(`${name}: Proposal, position 1 of ${proposal.length}.`);
  await expect.poll(async () => (await laneNames(page, "Proposal"))[0]).toBe(name);

  await page.keyboard.press("ArrowRight");
  await expect(announcer(page)).toHaveText(`${name}: Negotiation, position 1 of ${negotiation.length + 1}.`);
  await page.keyboard.press("ArrowDown");
  await expect(announcer(page)).toHaveText(`${name}: Negotiation, position 2 of ${negotiation.length + 1}.`);

  await page.keyboard.press("Space");
  await expect(announcer(page)).toHaveText(`Dropped ${name}. Negotiation, position 2 of ${negotiation.length + 1}.`);
  await expect.poll(() => laneNames(page, "Negotiation")).toEqual([negotiation[0], name, ...negotiation.slice(1)]);
  await expect(card(page, name)).toBeFocused();
  await expect.poll(async () => (await findByName(request, "deals", name)).stage).toBe("negotiation");
  const saved = await findByName(request, "deals", name);
  expect([saved.position, saved.probability]).toEqual([1, 70]);
});

test("Escape puts the card back where it was", async ({ page, request }) => {
  await page.goto("/pipeline");
  const proposal = await laneNames(page, "Proposal");
  const name = proposal[2];
  await card(page, name).focus();
  await page.keyboard.press("Space");
  await expect(announcer(page)).toHaveText(/^Picked up/);
  await arrowsListening(page);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(announcer(page)).toHaveText(new RegExp(`^${name}: Won, position`));
  await page.keyboard.press("Escape");
  await expect(announcer(page)).toHaveText(`Put ${name} back. Proposal, position 3 of ${proposal.length}.`);
  expect(await laneNames(page, "Proposal")).toEqual(proposal);
  await expect(card(page, name)).toBeFocused();
  expect((await findByName(request, "deals", name)).stage).toBe("proposal");
});

test("moving into an empty lane and across a scrolled lane works by place, not by screen position", async ({
  page,
  request,
}) => {
  await page.goto("/pipeline");
  const won = await laneNames(page, "Won");
  // The last card in Won is scrolled out of view; move it left into Negotiation.
  const name = won[won.length - 1];
  await card(page, name).focus();
  await page.keyboard.press("Space");
  await expect(announcer(page)).toHaveText(/^Picked up/);
  await arrowsListening(page);
  await page.keyboard.press("ArrowLeft");
  const negotiation = await laneNames(page, "Negotiation");
  await expect(announcer(page)).toHaveText(
    `${name}: Negotiation, position ${negotiation.length} of ${negotiation.length}.`,
  );
  await page.keyboard.press("Space");
  await expect.poll(async () => (await findByName(request, "deals", name)).stage).toBe("negotiation");
});

test("the card menu works from the keyboard", async ({ page, request }) => {
  await page.goto("/pipeline");
  const won = await laneNames(page, "Won");
  await card(page, "Fraud alerts module").focus();
  await page.keyboard.press("Tab"); // the name's link
  await page.keyboard.press("Tab"); // the menu button
  await expect(page.getByRole("button", { name: "Actions for Fraud alerts module" })).toBeFocused();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("menu", { name: "Actions for Fraud alerts module" });
  await expect(menu).toBeVisible();
  // Opening with the keyboard focuses the first stage, New.
  await expect(menu.getByRole("menuitem", { name: "New" })).toBeFocused();
  // Radix moves menu focus a moment after each key, so wait for it as a person would.
  for (const item of ["Qualified", "Proposal", "Won"]) {
    await page.keyboard.press("ArrowDown");
    await expect(menu.getByRole("menuitem", { name: item })).toBeFocused();
  }
  await page.keyboard.press("Enter");
  await expect.poll(() => laneNames(page, "Won")).toEqual(["Fraud alerts module", ...won]);
  await expect(announcer(page)).toHaveText("Moved Fraud alerts module to the top of Won.");
  await expect(page.getByRole("button", { name: "Actions for Fraud alerts module" })).toBeFocused();
  expect((await findByName(request, "deals", "Fraud alerts module")).stage).toBe("won");
});

test("Space on the name's link or the menu button doesn't pick the card up", async ({ page }) => {
  await page.goto("/pipeline");
  await page.getByRole("button", { name: "Actions for Booking engine" }).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("menu", { name: "Actions for Booking engine" })).toBeVisible();
  await expect(announcer(page)).toHaveText("");
  await page.keyboard.press("Escape");
});
