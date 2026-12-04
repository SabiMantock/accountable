import { expect, test } from "./fixtures";
import { createActivity, createContact, createDeal, findByName, get, post } from "./api";
import { day, todayIso } from "./helpers";

type Page = import("@playwright/test").Page;

async function logActivity(page: Page, type: "Note" | "Call" | "Email", description: string, followUp?: boolean) {
  const form = page.getByRole("form", { name: "Log activity" });
  await form.getByRole("radio", { name: type }).check();
  await form.getByLabel("Description").fill(description);
  if (followUp) {
    await form.getByRole("button", { name: /Follow-up date/ }).click();
    // Pick the 20th of next month in the calendar.
    await page.getByRole("button", { name: /Next Month/i }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /, 20 [A-Z][a-z]{2} \d{4}/ })
      .click();
  }
  await form.getByRole("button", { name: "Log activity" }).click();
  await expect(form.getByLabel("Description")).toHaveValue("");
}

const entries = (page: Page) => page.getByRole("region", { name: "Timeline" }).getByRole("listitem");

for (const kind of ["contact", "deal"] as const) {
  test(`log a note, a call and an email on a ${kind}, newest first`, async ({ page, request, checkPage }) => {
    const record =
      kind === "contact"
        ? await createContact(request, { name: "Odile Ferrant" })
        : await createDeal(request, { name: "Ferrant renewal" });
    await page.goto(`/${kind}s/${record.id}`);
    await expect(page.getByText("Nothing logged yet.")).toBeVisible();
    await logActivity(page, "Note", "First, a note");
    await logActivity(page, "Call", "Then a call");
    await logActivity(page, "Email", "Then an email");
    await expect(
      entries(page)
        .locator("p")
        .filter({ hasText: /^(First|Then)/ }),
    ).toHaveText(["Then an email", "Then a call", "First, a note"]);
    await expect(entries(page).first()).toContainText("Email");
    await expect(entries(page).first()).toContainText(day(new Date()));
    await checkPage(`${kind} page with a timeline`);
  });
}

test("a follow-up chip with its Done checkbox, and unticking brings it back to the dashboard", async ({
  page,
  request,
}) => {
  const contact = await createContact(request, { name: "Pia Lundqvist" });
  await page.goto(`/contacts/${contact.id}`);
  await logActivity(page, "Call", "Call Pia about the pilot", true);
  const entry = entries(page).filter({ hasText: "Call Pia about the pilot" });
  await expect(entry.getByText(/^Follow up \d+ \w{3} \d{4}/)).toBeVisible();

  const followUps = async () =>
    (await get(request, "/dashboard")).follow_ups.map((f: { description: string }) => f.description);
  expect(await followUps()).toContain("Call Pia about the pilot");

  const done = entry.getByRole("checkbox", { name: "Done: Call Pia about the pilot" });
  await done.click();
  await expect(done).toHaveAttribute("aria-checked", "true");
  await expect.poll(followUps).not.toContain("Call Pia about the pilot");

  await done.click();
  await expect(done).toHaveAttribute("aria-checked", "false");
  await expect.poll(followUps).toContain("Call Pia about the pilot");
});

test("an overdue follow-up uses the alert style", async ({ page, request }) => {
  const contact = await createContact(request, { name: "Quentin Abara" });
  await createActivity(request, { contact_id: contact.id, description: "Overdue thing", follow_up_date: "2020-01-02" });
  await page.goto(`/contacts/${contact.id}`);
  const chip = entries(page).filter({ hasText: "Overdue thing" }).getByText("Follow up 2 Jan 2020");
  await expect(chip).toContainText("overdue");
  const background = await chip.locator("..").evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(background).toBe("rgb(217, 19, 66)"); // --raspberry-strong
});

test("edit in place, and delete asks first", async ({ page, request, checkPage }) => {
  const deal = await createDeal(request, { name: "Gorse hedge contract" });
  await createActivity(request, {
    deal_id: deal.id,
    type: "call",
    description: "Original words",
    occurred_at: new Date(2026, 10, 2, 14, 5).toISOString(),
  });
  await page.goto(`/deals/${deal.id}`);
  const entry = entries(page).filter({ hasText: "Original words" });
  await entry.getByRole("button", { name: "Edit call from 2 Nov 2026" }).click();
  const form = page.getByRole("form", { name: "Edit activity" });
  await expect(form.getByLabel("Description")).toHaveValue("Original words");
  await checkPage("activity edited in place");
  await form.getByLabel("Description").fill("Better words");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeHidden();
  const edited = entries(page).filter({ hasText: "Better words" });
  await expect(edited).toBeVisible();
  await expect(edited).toContainText("2 Nov 2026, 14:05");

  await edited.getByRole("button", { name: "Delete call from 2 Nov 2026" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete this call from 2 Nov 2026?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(edited).toBeVisible();
  await edited.getByRole("button", { name: "Delete call from 2 Nov 2026" }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Better words")).toHaveCount(0);
});

test("stage changes appear by themselves, and a contact's timeline shows their deals' entries and Became a customer", async ({
  page,
  request,
}) => {
  const contact = await createContact(request, { name: "Rafe Okonkwo" });
  const deal = await createDeal(request, { name: "Okonkwo fit-out", stage: "negotiation", contact_id: contact.id });
  await createActivity(request, { deal_id: deal.id, description: "Deal call with Rafe" });

  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("group", { name: "Stage" }).getByRole("button", { name: "Won" }).click();
  await expect(entries(page).first()).toContainText("Moved from Negotiation to Won");

  await page.goto(`/contacts/${contact.id}`);
  await expect(page.getByRole("region", { name: "Timeline" })).toBeVisible();
  const items = entries(page);
  await expect(items.nth(0)).toContainText("Became a customer");
  await expect(items.nth(0).getByRole("link", { name: "Okonkwo fit-out" })).toBeVisible();
  await expect(items.nth(1)).toContainText("Moved from Negotiation to Won");
  await expect(items.nth(1)).toContainText("Deal: Okonkwo fit-out");
  await expect(items.nth(2)).toContainText("Deal call with Rafe");
  await expect(items.nth(2).getByRole("link", { name: "Okonkwo fit-out" })).toHaveAttribute(
    "href",
    `/deals/${deal.id}`,
  );
  await expect(page.getByRole("heading", { level: 1 }).locator("..")).toContainText("Customer");
});

test("a contact's timeline follows a change of main contact", async ({ page, request }) => {
  const first = await createContact(request, { name: "Sana First" });
  const second = await createContact(request, { name: "Theo Second" });
  const deal = await createDeal(request, { name: "Handover deal", contact_id: first.id });
  await createActivity(request, { deal_id: deal.id, description: "Moves with the deal" });
  await post(request, `/deals/${deal.id}/move`, { stage: "proposal", index: 0 });
  await request.patch(`http://127.0.0.1:8100/api/deals/${deal.id}`, { data: { contact_id: second.id } });

  await page.goto(`/contacts/${first.id}`);
  await expect(page.getByText("Nothing logged yet.")).toBeVisible();
  await page.goto(`/contacts/${second.id}`);
  await expect(entries(page).filter({ hasText: "Moves with the deal" })).toContainText("Deal: Handover deal");
  await expect(entries(page).filter({ hasText: "Moved from New to Proposal" })).toBeVisible();
});

test("the log form starts at now, and the type starts as Note", async ({ page, request }) => {
  const contact = await findByName(request, "contacts", "Ana Ruiz");
  await page.goto(`/contacts/${contact.id}`);
  const form = page.getByRole("form", { name: "Log activity" });
  await expect(form.getByRole("radio", { name: "Note" })).toBeChecked();
  await expect(form.getByRole("button", { name: /When, date/ })).toContainText(day(todayIso()));
  await expect(form.getByLabel("When, time (24-hour)")).toHaveValue(/^\d{2}:\d{2}$/);
});
