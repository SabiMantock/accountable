import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { createActivity, createContact, findByName, get, type Row } from "./api";
import { day, money, todayIso } from "./helpers";

const OPEN = ["new", "qualified", "proposal", "negotiation"];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function monthKey(offset: number): string {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

async function figure(page: Page, label: string) {
  return page
    .getByRole("region", { name: "Headline figures" })
    .locator("dl > div")
    .filter({ has: page.getByText(label, { exact: true }) });
}

async function tableRows(page: Page, caption: string): Promise<string[][]> {
  const table = page.locator("table").filter({ has: page.locator("caption", { hasText: caption }) });
  return table
    .locator("tbody tr")
    .evaluateAll((rows) => rows.map((r) => [...r.children].map((c) => c.textContent ?? "")));
}

test("the four figures and every chart's table match the data", async ({ page, request, checkPage }) => {
  const deals = await get<Row[]>(request, "/deals");
  const dashboard = await get(request, "/dashboard");
  const today = todayIso();
  const open = deals.filter((d) => OPEN.includes(d.stage));
  const late = open.filter((d) => d.close_date && d.close_date < today);
  const thisMonth = deals.filter((d) => d.stage === "won" && d.close_date?.startsWith(monthKey(0)));
  const lastMonth = deals.filter((d) => d.stage === "won" && d.close_date?.startsWith(monthKey(-1)));
  const sum = (list: Row[], f: (d: Row) => number) => list.reduce((a, d) => a + f(d), 0);

  await page.goto("/");
  await expect(await figure(page, "Open pipeline")).toContainText(money(sum(open, (d) => d.value)));
  await expect(await figure(page, "Open pipeline")).toContainText(`${open.length} open deals, ${late.length} late`);
  await expect(await figure(page, "Expected revenue")).toContainText(
    money(sum(open, (d) => (d.value * d.probability) / 100)),
  );
  await expect(await figure(page, "Won this month")).toContainText(money(sum(thisMonth, (d) => d.value)));
  const lastMonthName = MONTH_NAMES[Number(monthKey(-1).slice(5)) - 1];
  await expect(await figure(page, "Won this month")).toContainText(
    `against ${money(sum(lastMonth, (d) => d.value))} in ${lastMonthName}`,
  );
  const counts = dashboard.follow_up_counts;
  await expect(await figure(page, "Follow-ups")).toContainText(`${counts.overdue}overdue`);
  await expect(await figure(page, "Follow-ups")).toContainText(
    `${counts.today} due today, ${counts.upcoming} upcoming`,
  );

  // The line and bar charts' tables, worked out from the deals.
  const revenue = await tableRows(page, "Revenue won by month");
  const bars = await tableRows(page, "Deals won and lost by month");
  expect(revenue).toHaveLength(12);
  for (let i = 0; i < 12; i++) {
    const key = monthKey(i - 11);
    const won = deals.filter((d) => d.stage === "won" && d.close_date?.startsWith(key));
    const lost = deals.filter((d) => d.stage === "lost" && d.close_date?.startsWith(key));
    const name = `${MONTH_NAMES[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`;
    expect(revenue[i]).toEqual([name, money(sum(won, (d) => d.value)), String(won.length)]);
    expect(bars[i]).toEqual([name, String(won.length), String(lost.length)]);
  }
  const total = sum(
    deals.filter((d) => d.stage === "won" && d.close_date >= `${monthKey(-11)}-01`),
    (d) => d.value,
  );
  await expect(page.getByRole("figure", { name: "Revenue won by month" })).toContainText(
    `${money(total)}won in 12 months`,
  );

  // The funnel's table, against the API's funnel.
  const funnel = await tableRows(page, "Sales funnel");
  expect(funnel.map((r) => r[0])).toEqual(["New", "Qualified", "Proposal", "Negotiation", "Won"]);
  dashboard.funnel.forEach((row: { count: number; value: number; carried_on: number | null }, i: number) => {
    expect(funnel[i].slice(1)).toEqual([
      String(row.count),
      money(row.value),
      row.carried_on === null ? "" : `${row.carried_on}%`,
    ]);
  });
  expect(funnel[0][1]).toBe(String(deals.length));
  await checkPage();
});

test("winning a deal shows in Won this month and the charts when the dashboard is opened again", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const before = (await get(request, "/dashboard")).won_this_month;
  await page.goto("/pipeline");
  const deal = await findByName(request, "deals", "Fraud alerts module");
  await page
    .locator(`li[data-card-id="${deal.id}"]`)
    .getByRole("button", { name: "Actions for Fraud alerts module" })
    .click();
  await page.getByRole("menuitem", { name: "Won" }).click();
  await expect.poll(async () => (await findByName(request, "deals", "Fraud alerts module")).stage).toBe("won");

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dashboard" }).click();
  await expect(await figure(page, "Won this month")).toContainText(money(before.value + deal.value));
  await expect(await figure(page, "Won this month")).toContainText(`${before.count + 1} deals`);
  const revenue = await tableRows(page, "Revenue won by month");
  expect(revenue[11][1]).toBe(money(before.value + deal.value));
  await expect(page.getByRole("region", { name: "Recent activity" }).getByRole("listitem").first()).toContainText(
    "Moved from Negotiation to Won",
  );
});

test("a new follow-up shows in the right group, and Mark done removes it", async ({ page, request }) => {
  const contact = await createContact(request, { name: "Yara Followup" });
  const inThreeDays = new Date();
  inThreeDays.setDate(inThreeDays.getDate() + 3);
  const iso = `${inThreeDays.getFullYear()}-${String(inThreeDays.getMonth() + 1).padStart(2, "0")}-${String(inThreeDays.getDate()).padStart(2, "0")}`;
  await createActivity(request, { contact_id: contact.id, description: "Send Yara the contract", follow_up_date: iso });
  await createActivity(request, {
    contact_id: contact.id,
    description: "Overdue for Yara",
    follow_up_date: "2020-01-01",
  });

  await page.goto("/");
  const panel = page.getByRole("region", { name: "Follow-ups" });
  const next7 = panel
    .locator("div")
    .filter({ has: page.getByRole("heading", { name: "Next 7 days" }) })
    .last();
  await expect(next7.getByText("Send Yara the contract")).toBeVisible();
  await expect(next7.getByRole("link", { name: "Yara Followup" })).toHaveAttribute("href", `/contacts/${contact.id}`);
  const overdue = panel
    .locator("div")
    .filter({ has: page.getByRole("heading", { name: "Overdue" }) })
    .last();
  await expect(overdue.getByText("Overdue for Yara")).toBeVisible();
  await expect(overdue).toContainText("days overdue");

  await panel.getByRole("checkbox", { name: "Mark done: Send Yara the contract" }).click();
  await expect(panel.getByText("Send Yara the contract")).toHaveCount(0);

  // Unticking it on the timeline brings it back.
  await page.goto(`/contacts/${contact.id}`);
  const done = page.getByRole("checkbox", { name: "Done: Send Yara the contract" });
  await expect(done).toHaveAttribute("aria-checked", "true");
  await done.click();
  await expect(done).toHaveAttribute("aria-checked", "false");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByRole("region", { name: "Follow-ups" }).getByText("Send Yara the contract")).toBeVisible();
});

test("recent activity is the latest ten, newest first, with links", async ({ page, request }) => {
  const dashboard = await get(request, "/dashboard");
  await page.goto("/");
  const items = page.getByRole("region", { name: "Recent activity" }).getByRole("listitem");
  await expect(items).toHaveCount(10);
  const whens = await items.locator("div > div:first-child").allTextContents();
  const times = dashboard.recent.map((r: { at: string }) => new Date(r.at).getTime());
  expect([...times].sort((a, b) => b - a)).toEqual(times);
  expect(whens[0]).toMatch(/^\d{1,2} \w{3} \d{4}, \d{2}:\d{2}$/);
  const first = dashboard.recent[0];
  const link = first.deal ?? first.contact;
  await expect(items.first().getByRole("link", { name: link.name })).toBeVisible();
});

test.describe("with no data", () => {
  test.use({ data: "empty" });

  test("every figure is $0 or 0 and each panel says there's nothing yet", async ({ page, checkPage }) => {
    await page.goto("/");
    await expect(await figure(page, "Open pipeline")).toContainText("$0");
    await expect(await figure(page, "Open pipeline")).toContainText("0 open deals, 0 late");
    await expect(await figure(page, "Expected revenue")).toContainText("$0");
    await expect(await figure(page, "Won this month")).toContainText("$0");
    await expect(await figure(page, "Follow-ups")).toContainText("0overdue");
    await expect(await figure(page, "Follow-ups")).toContainText("0 due today, 0 upcoming");
    await expect(page.getByText("No deals won yet", { exact: true })).toBeVisible();
    await expect(page.getByText("No deals won or lost yet", { exact: true })).toBeVisible();
    await expect(page.getByText("No deals yet", { exact: true })).toBeVisible();
    await expect(page.getByText("No follow-ups yet", { exact: true })).toBeVisible();
    await expect(page.getByText("Nothing has happened yet", { exact: true })).toBeVisible();
    await checkPage();
  });
});

test("the greeting and today's date", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Good (morning|afternoon|evening)$/);
  await expect(page.getByRole("region", { name: "Headline figures" })).toContainText(day(new Date()));
});
