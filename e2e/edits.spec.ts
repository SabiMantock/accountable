// What an edit form shows when Save is pressed is what's saved, in every edit form.
// Edits send only the fields that changed, so the risky moves are a value changed and
// then set back, or a field the form fills in by itself: each case does some of those,
// saves, opens the form again and expects to see exactly what it saw before saving.
import type { Locator, Page } from "@playwright/test";
import { createActivity, createContact, createDeal, createOrganization } from "./api";
import { expect, test } from "./fixtures";
import { day, todayIso } from "./helpers";

/** A day of the current month, so the calendar shows it without paging. */
const thisMonth = (n: number) => `${todayIso().slice(0, 8)}${String(n).padStart(2, "0")}`;

async function pickDay(page: Page, button: Locator, iso: string) {
  await button.click();
  await page.getByRole("button", { name: new RegExp(`, ${day(iso)}(, selected)?$`) }).click();
}

async function clearDay(page: Page, button: Locator) {
  await button.click();
  await page.getByRole("button", { name: "Clear date" }).click();
}

async function pick(page: Page, form: Locator, picker: string, option: string) {
  await form.getByRole("combobox", { name: picker }).click();
  await page.getByRole("listbox", { name: picker }).getByRole("option", { name: option, exact: true }).click();
}

async function readDeal(dialog: Locator) {
  return {
    name: await dialog.getByLabel("Name").inputValue(),
    stage: await dialog.getByLabel("Stage").inputValue(),
    value: (await dialog.getByLabel("Value").inputValue()).replace(/\D/g, ""),
    probability: await dialog.getByLabel("Probability of close").inputValue(),
    closeDate: await dialog.getByRole("button", { name: /Close date/ }).innerText(),
    organization: await dialog.getByRole("combobox", { name: "Organization" }).inputValue(),
    contact: await dialog.getByRole("combobox", { name: "Main contact" }).inputValue(),
  };
}

/** Opens the deal's page and its Edit form, runs the steps, saves, and checks the form reopens the same. */
async function editDeal(page: Page, id: number, steps: (dialog: Locator) => Promise<unknown>) {
  await page.goto(`/deals/${id}`);
  const name = await page.getByRole("heading", { level: 1 }).innerText();
  const dialog = page.getByRole("dialog", { name: `Edit ${name}` });
  await page.getByRole("main").getByRole("button", { name: "Edit", exact: true }).click();
  await steps(dialog);
  const shown = await readDeal(dialog);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("main").getByRole("button", { name: "Edit", exact: true }).click();
  expect(await readDeal(page.getByRole("dialog", { name: /^Edit / }))).toEqual(shown);
  return shown;
}

test.describe("the deal form", () => {
  test("a stage chosen and then put back", async ({ page, request }) => {
    const deal = await createDeal(request, {
      name: "Round trip",
      stage: "proposal",
      probability: 55,
      close_date: thisMonth(1),
    });
    const shown = await editDeal(page, deal.id, async (dialog) => {
      await dialog.getByLabel("Stage").selectOption("won");
      await dialog.getByLabel("Stage").selectOption("proposal");
    });
    expect([shown.stage, shown.probability, shown.closeDate]).toEqual(["proposal", "40", day(new Date())]);
  });

  test("Lost, with the close date it filled in cleared", async ({ page, request }) => {
    const deal = await createDeal(request, { name: "Lost undated", stage: "negotiation" });
    const shown = await editDeal(page, deal.id, async (dialog) => {
      await dialog.getByLabel("Stage").selectOption("lost");
      await clearDay(page, dialog.getByRole("button", { name: /Close date/ }));
    });
    expect([shown.stage, shown.probability, shown.closeDate]).toEqual(["lost", "0", "No close date"]);
  });

  test("a hand-set probability is kept when only the name changes (STAGE-4)", async ({ page, request }) => {
    const deal = await createDeal(request, { name: "Hand set", stage: "qualified", probability: 35 });
    const shown = await editDeal(page, deal.id, (dialog) => dialog.getByLabel("Name").fill("Hand set, renamed"));
    expect(shown.probability).toBe("35");
  });

  test("Won back to an open stage keeps the close date (STAGE-5)", async ({ page, request }) => {
    const deal = await createDeal(request, { name: "Reopened", stage: "won", close_date: thisMonth(2) });
    const shown = await editDeal(page, deal.id, (dialog) => dialog.getByLabel("Stage").selectOption("qualified"));
    expect([shown.stage, shown.probability, shown.closeDate]).toEqual(["qualified", "20", day(thisMonth(2))]);
  });

  test("an organization filled in from the contact, then set back to None", async ({ page, request }) => {
    const org = await createOrganization(request, { name: "Filled Org" });
    await createContact(request, { name: "Filler Person", organization_id: org.id });
    const deal = await createDeal(request, { name: "No links yet" });
    const shown = await editDeal(page, deal.id, async (dialog) => {
      await pick(page, dialog, "Main contact", "Filler Person Filled Org");
      await expect(dialog.getByRole("combobox", { name: "Organization" })).toHaveValue("Filled Org");
      await pick(page, dialog, "Organization", "None");
    });
    expect([shown.contact, shown.organization]).toEqual(["Filler Person", ""]);
  });
});

test("the organization form: a website changed and set back, an industry changed, notes cleared", async ({
  page,
  request,
}) => {
  const org = await createOrganization(request, {
    name: "Edited Org",
    website: "https://edited.example",
    industry: "Retail",
    notes: "Old notes",
  });
  await page.goto(`/organizations/${org.id}`);
  const dialog = page.getByRole("dialog", { name: "Edit Edited Org" });
  const read = async () => ({
    name: await dialog.getByLabel("Name").inputValue(),
    website: await dialog.getByLabel("Website").inputValue(),
    industry: await dialog.getByLabel("Industry").inputValue(),
    notes: await dialog.getByLabel("Notes").inputValue(),
  });
  await page.getByRole("main").getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByLabel("Website").fill("https://elsewhere.example");
  await dialog.getByLabel("Website").fill("https://edited.example");
  await dialog.getByLabel("Industry").fill("Logistics");
  await dialog.getByLabel("Notes").fill("");
  const shown = await read();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("main").getByRole("button", { name: "Edit", exact: true }).click();
  expect(await read()).toEqual(shown);
});

test("the contact form: an email changed and set back, the organization set to None, the status changed", async ({
  page,
  request,
}) => {
  const org = await createOrganization(request, { name: "Contact Org" });
  const contact = await createContact(request, {
    name: "Edited Person",
    email: "edited@person.example",
    organization_id: org.id,
  });
  await page.goto(`/contacts/${contact.id}`);
  const dialog = page.getByRole("dialog", { name: "Edit Edited Person" });
  const read = async () => ({
    email: await dialog.getByLabel("Email").inputValue(),
    phone: await dialog.getByLabel("Phone").inputValue(),
    organization: await dialog.getByRole("combobox", { name: "Organization" }).inputValue(),
    status: await dialog.getByLabel("Status").inputValue(),
  });
  await page.getByRole("main").getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByLabel("Email").fill("other@person.example");
  await dialog.getByLabel("Email").fill("edited@person.example");
  await pick(page, dialog, "Organization", "None");
  await dialog.getByLabel("Status").selectOption("qualified");
  const shown = await read();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("main").getByRole("button", { name: "Edit", exact: true }).click();
  expect(await read()).toEqual(shown);
  expect(shown).toEqual({ email: "edited@person.example", phone: "", organization: "", status: "qualified" });
});

test("the activity form: the type changed, the time changed and set back, a follow-up added and cleared", async ({
  page,
  request,
}) => {
  const contact = await createContact(request, { name: "Timeline Person" });
  await createActivity(request, {
    contact_id: contact.id,
    type: "note",
    description: "Edit me",
    occurred_at: new Date(`${thisMonth(3)}T09:15:00`).toISOString(),
  });
  await page.goto(`/contacts/${contact.id}`);
  const form = page.getByRole("form", { name: "Edit activity" });
  const read = async () => ({
    type: await form.getByRole("radio", { checked: true }).getAttribute("value"),
    description: await form.getByLabel("Description").inputValue(),
    date: await form.getByRole("button", { name: /When, date/ }).innerText(),
    time: await form.getByLabel("When, time (24-hour)").inputValue(),
    followUp: await form.getByRole("button", { name: /Follow-up date/ }).innerText(),
  });
  await page.getByRole("button", { name: `Edit note from ${day(thisMonth(3))}` }).click();
  await form.getByRole("radio", { name: "Call" }).check();
  await form.getByLabel("Description").fill("Edited, then saved");
  await form.getByLabel("When, time (24-hour)").fill("10:00");
  await form.getByLabel("When, time (24-hour)").fill("09:15");
  await pickDay(page, form.getByRole("button", { name: /Follow-up date/ }), thisMonth(20));
  await clearDay(page, form.getByRole("button", { name: /Follow-up date/ }));
  const shown = await read();
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeHidden();
  await page.getByRole("button", { name: `Edit call from ${day(thisMonth(3))}` }).click();
  expect(await read()).toEqual(shown);
  expect(shown).toMatchObject({ type: "call", time: "09:15", followUp: "No follow-up" });
});
