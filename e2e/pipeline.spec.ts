import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createContact, createDeal, findByName, get, type Row } from "./api";
import { card, drag, hover, lane, laneNames, laneRegion, lift, tintedLanes, watchMoves } from "./board";
import { day, money, todayIso } from "./helpers";

const STAGES = ["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"];
const OPEN = ["new", "qualified", "proposal", "negotiation"];

test("six columns with the right figures, and the open totals above", async ({ page, request, checkPage }) => {
  const deals = await get<Row[]>(request, "/deals");
  await page.goto("/pipeline");
  for (const stage of STAGES) {
    const inStage = deals.filter((d) => d.stage === stage.toLowerCase());
    const region = laneRegion(page, stage);
    await expect(region.getByLabel(`${inStage.length} deals`)).toBeVisible();
    await expect(region).toContainText(money(inStage.reduce((a, d) => a + d.value, 0)));
    await expect(region).toContainText(
      `${money(inStage.reduce((a, d) => a + (d.value * d.probability) / 100, 0))} expected`,
    );
    await expect(lane(page, stage).locator(":scope > li")).toHaveCount(inStage.length);
  }
  const open = deals.filter((d) => OPEN.includes(d.stage));
  const header = page.locator("header", { has: page.getByRole("heading", { name: "Pipeline" }) });
  await expect(header).toContainText(`${open.length} open deals`);
  await expect(header).toContainText(`${money(open.reduce((a, d) => a + d.value, 0))} total value`);
  await expect(header).toContainText(
    `${money(open.reduce((a, d) => a + (d.value * d.probability) / 100, 0))} expected revenue`,
  );
  await expect(page.getByRole("img", { name: /^Open value by stage: New \$/ })).toBeVisible();
  await checkPage();
});

test("a card shows its facts, and its name and its menu open the deal", async ({ page, request }) => {
  const deal = await findByName(request, "deals", "Booking engine");
  await page.goto("/pipeline");
  const booking = card(page, "Booking engine");
  await expect(booking).toContainText("Copperleaf Hotels");
  await expect(booking).toContainText(money(deal.value));
  await expect(booking).toContainText(`${deal.probability}%`);
  await expect(booking).toContainText(day(deal.close_date));
  await expect(booking.getByText("Late", { exact: true })).toBeVisible();
  await expect(card(page, "Website redesign enquiry")).toContainText("No organization");
  await expect(card(page, "Website redesign enquiry")).toContainText("No close date");

  await booking.getByRole("link", { name: "Booking engine" }).click();
  await expect(page).toHaveURL(`/deals/${deal.id}`);
  await page.goBack();
  await card(page, "Booking engine").getByRole("button", { name: "Actions for Booking engine" }).click();
  await page.getByRole("menuitem", { name: "Open deal" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Booking engine" })).toBeVisible();
});

test("late cards stand out", async ({ page, request }) => {
  const deals = await get<Row[]>(request, "/deals");
  const late = deals.filter((d) => OPEN.includes(d.stage) && d.close_date && d.close_date < todayIso());
  await page.goto("/pipeline");
  await expect(page.locator("li[data-card-id]").getByText("Late", { exact: true })).toHaveCount(late.length);
  for (const d of late) await expect(card(page, d.name).getByText("Late", { exact: true })).toBeVisible();
});

test("drag to the middle of another column: stage and probability change, and the place survives a reload", async ({
  page,
  request,
}) => {
  await page.goto("/pipeline");
  const before = await laneNames(page, "Negotiation");
  await drag(page, card(page, "Library system"), card(page, before[0]), "below");
  await expect.poll(() => laneNames(page, "Negotiation")).toEqual([before[0], "Library system", ...before.slice(1)]);
  await expect(card(page, "Library system")).toContainText("70%");
  await expect.poll(async () => (await findByName(request, "deals", "Library system")).stage).toBe("negotiation");
  const saved = await findByName(request, "deals", "Library system");
  expect([saved.probability, saved.position]).toEqual([70, 1]);

  await page.reload();
  expect(await laneNames(page, "Negotiation")).toEqual([before[0], "Library system", ...before.slice(1)]);
});

test.describe("every way a mouse drag can end", () => {
  /** After a reload, so a move sent at the drop would have been seen. */
  async function expectNothingSaved(page: Page, moves: string[], lanes: Record<string, string[]>) {
    await page.reload();
    for (const [stage, names] of Object.entries(lanes)) expect(await laneNames(page, stage)).toEqual(names);
    expect(moves).toEqual([]);
  }

  test("let go off the board: the card goes back, and nothing is saved", async ({ page }) => {
    await page.goto("/pipeline");
    const moves = watchMoves(page);
    const proposal = await laneNames(page, "Proposal");
    const won = await laneNames(page, "Won");
    await lift(page, card(page, proposal[0]));
    await hover(page, card(page, won[0]));
    // While it's over Won, the board shows it there, and Won is tinted...
    await expect.poll(() => laneNames(page, "Won")).toContain(proposal[0]);
    expect(await tintedLanes(page)).toEqual(["Won"]);
    // ...but off the board, over the page heading, it shows back in its own place with
    // no lane tinted, since that's where letting go puts it.
    await hover(page, page.getByRole("heading", { level: 1, name: "Pipeline" }));
    await expect.poll(() => laneNames(page, "Proposal")).toEqual(proposal);
    expect(await laneNames(page, "Won")).toEqual(won);
    expect(await tintedLanes(page)).toEqual([]);
    await page.mouse.up();
    await expect.poll(() => laneNames(page, "Proposal")).toEqual(proposal);
    await expectNothingSaved(page, moves, { Proposal: proposal, Won: won });
  });

  test("off the board and back on: the card lands where the board shows it", async ({ page, request }) => {
    await page.goto("/pipeline");
    const proposal = await laneNames(page, "Proposal");
    const won = await laneNames(page, "Won");
    await lift(page, card(page, proposal[0]));
    await hover(page, page.getByRole("heading", { level: 1, name: "Pipeline" }));
    await expect.poll(() => tintedLanes(page)).toEqual([]);
    await hover(page, card(page, won[0]));
    await expect.poll(() => laneNames(page, "Won")).toContain(proposal[0]);
    expect(await tintedLanes(page)).toEqual(["Won"]);
    const shown = await laneNames(page, "Won");
    await page.mouse.up();
    await expect.poll(async () => (await findByName(request, "deals", proposal[0])).stage).toBe("won");
    await page.reload();
    expect(await laneNames(page, "Won")).toEqual(shown);
  });

  test("Escape: the card goes back, and nothing is saved", async ({ page }) => {
    await page.goto("/pipeline");
    const moves = watchMoves(page);
    const proposal = await laneNames(page, "Proposal");
    const won = await laneNames(page, "Won");
    await lift(page, card(page, proposal[0]));
    await hover(page, card(page, won[0]));
    await expect.poll(() => laneNames(page, "Won")).toContain(proposal[0]);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await expect.poll(() => laneNames(page, "Proposal")).toEqual(proposal);
    await expectNothingSaved(page, moves, { Proposal: proposal, Won: won });
  });

  test("let go on itself: nothing is saved", async ({ page }) => {
    await page.goto("/pipeline");
    const moves = watchMoves(page);
    const proposal = await laneNames(page, "Proposal");
    await lift(page, card(page, proposal[1]));
    await page.mouse.up();
    await expectNothingSaved(page, moves, { Proposal: proposal });
  });

  test("let go in the gap between lanes: the card lands where the board showed it", async ({ page, request }) => {
    await page.goto("/pipeline");
    const moves = watchMoves(page);
    const proposal = await laneNames(page, "Proposal");
    const negotiation = await laneNames(page, "Negotiation");
    await lift(page, card(page, proposal[0]));
    await hover(page, card(page, negotiation[1]));
    await expect.poll(() => laneNames(page, "Negotiation")).toContain(proposal[0]);
    // Into the 12 pixels between Negotiation and Won, level with where it is.
    const left = (await laneRegion(page, "Negotiation").boundingBox())!;
    const right = (await laneRegion(page, "Won").boundingBox())!;
    const y = (await card(page, negotiation[1]).boundingBox())!.y + 10;
    expect(right.x - (left.x + left.width)).toBeGreaterThan(4);
    await page.mouse.move((left.x + left.width + right.x) / 2, y, { steps: 6 });
    const shown = await laneNames(page, "Negotiation");
    await page.mouse.up();
    await expect.poll(() => moves.length).toBe(1);
    await expect.poll(async () => (await findByName(request, "deals", proposal[0])).stage).toBe("negotiation");
    await page.reload();
    expect(await laneNames(page, "Negotiation")).toEqual(shown);
  });

  test("let go in the gap between two cards: the card lands between them", async ({ page, request }) => {
    await page.goto("/pipeline");
    const proposal = await laneNames(page, "Proposal");
    const won = await laneNames(page, "Won");
    const upper = (await card(page, won[1]).boundingBox())!;
    const lower = (await card(page, won[2]).boundingBox())!;
    await lift(page, card(page, proposal[0]));
    // Into the 8 pixels between Won's 2nd and 3rd cards, then a pixel further, still in the gap.
    const x = upper.x + upper.width / 2;
    const y = (upper.y + upper.height + lower.y) / 2;
    await page.mouse.move(x, y, { steps: 12 });
    await page.mouse.move(x, y + 1, { steps: 1 });
    const expected = [won[0], won[1], proposal[0], ...won.slice(2)];
    await expect.poll(() => laneNames(page, "Won")).toEqual(expected);
    await page.mouse.up();
    await expect
      .poll(async () => {
        const saved = await findByName(request, "deals", proposal[0]);
        return [saved.stage, saved.position];
      })
      .toEqual(["won", 2]);
    await page.reload();
    expect(await laneNames(page, "Won")).toEqual(expected);
  });

  test("let go on a lane's heading: the card lands at the top of the lane", async ({ page, request }) => {
    await page.goto("/pipeline");
    const proposal = await laneNames(page, "Proposal");
    const won = await laneNames(page, "Won");
    await lift(page, card(page, proposal[0]));
    await hover(page, laneRegion(page, "Won").getByRole("heading", { name: "Won" }));
    const expected = [proposal[0], ...won];
    await expect.poll(() => laneNames(page, "Won")).toEqual(expected);
    expect(await tintedLanes(page)).toEqual(["Won"]);
    await page.mouse.up();
    await expect
      .poll(async () => {
        const saved = await findByName(request, "deals", proposal[0]);
        return [saved.stage, saved.position];
      })
      .toEqual(["won", 0]);
    await page.reload();
    expect(await laneNames(page, "Won")).toEqual(expected);
  });

  test("let go on the heading of a lane scrolled down: the card lands above the first card in view", async ({
    page,
    request,
  }) => {
    await page.goto("/pipeline");
    const proposal = await laneNames(page, "Proposal");
    const won = await laneNames(page, "Won");
    // Scroll Won so that its first three cards are out of view.
    const hidden = await lane(page, "Won").evaluate((list) => {
      const cards = [...list.querySelectorAll<HTMLElement>(":scope > li")];
      list.scrollTop = cards[3].offsetTop - cards[0].offsetTop;
      const top = list.getBoundingClientRect().top;
      return cards.filter((li) => li.getBoundingClientRect().bottom <= top).length;
    });
    expect(hidden).toBe(3);
    await lift(page, card(page, proposal[0]));
    await hover(page, laneRegion(page, "Won").getByRole("heading", { name: "Won" }));
    const expected = [...won.slice(0, 3), proposal[0], ...won.slice(3)];
    await expect.poll(() => laneNames(page, "Won")).toEqual(expected);
    // The gap where it will land is in view. (During a drag the card's own text is hidden,
    // so it's found by its id.)
    const moving = await findByName(request, "deals", proposal[0]);
    await expect(page.locator(`li[data-card-id="${moving.id}"]`)).toBeInViewport();
    await page.mouse.up();
    await expect
      .poll(async () => {
        const saved = await findByName(request, "deals", proposal[0]);
        return [saved.stage, saved.position];
      })
      .toEqual(["won", 3]);
  });
});

test("drag within a column changes the card's place", async ({ page, request }) => {
  await page.goto("/pipeline");
  const before = await laneNames(page, "Proposal");
  await drag(page, card(page, before[0]), card(page, before[2]), "below");
  const expected = [before[1], before[2], before[0], ...before.slice(3)];
  await expect.poll(() => laneNames(page, "Proposal")).toEqual(expected);
  await expect.poll(async () => (await findByName(request, "deals", before[0])).position).toBe(2);
  await page.reload();
  expect(await laneNames(page, "Proposal")).toEqual(expected);
});

test.describe("with an empty column", () => {
  test.use({ data: "empty" });

  test("a card dropped on an empty column lands there", async ({ page, request }) => {
    await createDeal(request, { name: "Lonely card", stage: "new" });
    await page.goto("/pipeline");
    await expect(lane(page, "Qualified").locator(":scope > li")).toHaveCount(0);
    await drag(page, card(page, "Lonely card"), laneRegion(page, "Qualified"));
    await expect.poll(() => laneNames(page, "Qualified")).toEqual(["Lonely card"]);
    await expect.poll(async () => (await findByName(request, "deals", "Lonely card")).stage).toBe("qualified");
  });
});

test("the figures change before the server replies", async ({ page }) => {
  await page.goto("/pipeline");
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/deals/*/move", async (route) => {
    await held;
    await route.continue();
  });
  const header = page.locator("header", { has: page.getByRole("heading", { name: "Pipeline" }) });
  await expect(header).toContainText("21 open deals");
  await expect(laneRegion(page, "Won").getByLabel("13 deals")).toBeVisible();

  await card(page, "Telehealth licences").getByRole("button", { name: "Actions for Telehealth licences" }).click();
  await page.getByRole("menuitem", { name: "Won" }).click();
  // The reply is still held back, and the figures have already moved.
  await expect(header).toContainText("20 open deals");
  await expect(laneRegion(page, "Won").getByLabel("14 deals")).toBeVisible();
  await expect(laneRegion(page, "Negotiation").getByLabel("3 deals")).toBeVisible();
  release();
  await expect(card(page, "Telehealth licences")).toContainText("100%");
});

test("a failed save puts the card back and says so", async ({ page, request, consoleGuard }) => {
  consoleGuard.allow("Failed to load resource: the server responded with a status of 500");
  await page.goto("/pipeline");
  const before = await laneNames(page, "Proposal");
  await page.route("**/api/deals/*/move", (route) => route.fulfill({ status: 500, body: "" }));
  await drag(page, card(page, before[1]), laneRegion(page, "Won"));
  await expect(page.getByText(`${before[1]} wasn't moved.`, { exact: false }).first()).toBeVisible();
  await expect.poll(() => laneNames(page, "Proposal")).toEqual(before);
  expect((await findByName(request, "deals", before[1])).stage).toBe("proposal");
});

test('"Move to" from the menu puts the card at the top of the new column', async ({ page, request }) => {
  await page.goto("/pipeline");
  const negotiation = await laneNames(page, "Negotiation");
  await card(page, "Branch kiosks").getByRole("button", { name: "Actions for Branch kiosks" }).click();
  const menu = page.getByRole("menu", { name: "Actions for Branch kiosks" });
  await expect(menu.getByRole("menuitem")).toHaveText(["New", "Proposal", "Negotiation", "Won", "Lost", "Open deal"]);
  await menu.getByRole("menuitem", { name: "Negotiation" }).click();
  await expect.poll(() => laneNames(page, "Negotiation")).toEqual(["Branch kiosks", ...negotiation]);
  const saved = await findByName(request, "deals", "Branch kiosks");
  expect([saved.stage, saved.probability, saved.position]).toEqual(["negotiation", 70, 0]);
});

test('"Add deal" in a column starts at that stage and lands at the top', async ({ page, checkPage }) => {
  await page.goto("/pipeline");
  await page.getByRole("button", { name: "Add deal to Proposal" }).click();
  const dialog = page.getByRole("dialog", { name: "New deal" });
  await expect(dialog.getByLabel("Stage")).toHaveValue("proposal");
  await expect(dialog.getByLabel("Probability of close")).toHaveValue("40");
  await checkPage("new deal from a lane");
  await dialog.getByLabel("Name").fill("Straight into Proposal");
  await dialog.getByLabel("Value").fill("12000");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect.poll(async () => (await laneNames(page, "Proposal"))[0]).toBe("Straight into Proposal");
});

test("moving to Won sets today's date and makes the contact a customer, shown in their timeline", async ({
  page,
  request,
}) => {
  const contact = await createContact(request, { name: "Xander Lead", status: "lead" });
  await createDeal(request, {
    name: "Xander's first order",
    stage: "negotiation",
    contact_id: contact.id,
    close_date: "2027-03-01",
  });
  await page.goto("/pipeline");
  await drag(page, card(page, "Xander's first order"), laneRegion(page, "Won"));
  await expect(card(page, "Xander's first order")).toContainText(day(new Date()));
  await expect.poll(async () => (await findByName(request, "contacts", "Xander Lead")).status).toBe("customer");
  await page.goto(`/contacts/${contact.id}`);
  const timeline = page.getByRole("region", { name: "Timeline" });
  await expect(timeline.getByRole("listitem").first()).toContainText("Became a customer");
});

test("each lane scrolls on its own, and the page doesn't", async ({ page }) => {
  await page.goto("/pipeline");
  const won = lane(page, "Won");
  const sizes = await won.evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }));
  expect(sizes.scroll).toBeGreaterThan(sizes.client);
  await won.evaluate((el) => (el.scrollTop = el.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
});

test("at 1440 pixels all six columns fit; at 1280 the board scrolls sideways and the page doesn't", async ({
  page,
}) => {
  const board = () => page.getByTestId("board");
  await page.goto("/pipeline");
  expect(await board().evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(() => board().evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight)).toBe(true);
});
