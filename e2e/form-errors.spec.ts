// UI-5 for errors the server finds, in every form: each field the backend can refuse
// shows the message under itself, is described by it for screen readers, and takes
// focus. Each save is answered with a 422 that names one field, as the backend
// answers, so every field is checked on its own.
import type { APIRequestContext, Locator, Page } from "@playwright/test";
import { createContact } from "./api";
import { expect, test } from "./fixtures";

type Form = {
  name: string;
  /** The save request to answer with a 422. */
  url: string;
  method: "POST" | "PATCH";
  /** Opens the form with its required fields filled in. */
  open: (page: Page, request: APIRequestContext) => Promise<Locator>;
  save: string;
  /** Each field the backend can name, and the control that takes focus for it. */
  fields: Record<string, (form: Locator) => Locator>;
};

async function openDialog(page: Page, path: string, button: string, required: Record<string, string>) {
  await page.goto(path);
  await page.getByRole("main").getByRole("button", { name: button }).first().click();
  const dialog = page.getByRole("dialog", { name: button });
  for (const [label, value] of Object.entries(required)) await dialog.getByLabel(label).fill(value);
  return dialog;
}

const label = (text: string) => (form: Locator) => form.getByLabel(text);
const picker = (name: string) => (form: Locator) => form.getByRole("combobox", { name });
const dateButton = (name: RegExp) => (form: Locator) => form.getByRole("button", { name });

const FORMS: Form[] = [
  {
    name: "New organization",
    url: "**/api/organizations",
    method: "POST",
    open: (page) => openDialog(page, "/organizations", "New organization", { Name: "Errors Ltd" }),
    save: "Save",
    fields: { name: label("Name"), website: label("Website"), industry: label("Industry"), notes: label("Notes") },
  },
  {
    name: "New contact",
    url: "**/api/contacts",
    method: "POST",
    open: (page) => openDialog(page, "/contacts", "New contact", { Name: "Errol Errors" }),
    save: "Save",
    fields: {
      name: label("Name"),
      email: label("Email"),
      phone: label("Phone"),
      job_title: label("Job title"),
      organization_id: picker("Organization"),
      status: label("Status"),
    },
  },
  {
    name: "New deal",
    url: "**/api/deals",
    method: "POST",
    open: (page) => openDialog(page, "/deals", "New deal", { Name: "Errors deal", Value: "1000" }),
    save: "Save",
    fields: {
      name: label("Name"),
      stage: label("Stage"),
      value: label("Value"),
      probability: label("Probability of close"),
      close_date: dateButton(/Close date/),
      organization_id: picker("Organization"),
      contact_id: picker("Main contact"),
    },
  },
  {
    name: "Log activity",
    url: "**/api/activities",
    method: "POST",
    open: async (page, request) => {
      const contact = await createContact(request, { name: "Errol Errors" });
      await page.goto(`/contacts/${contact.id}`);
      const form = page.getByRole("form", { name: "Log activity" });
      await form.getByLabel("Description").fill("Called about the quote");
      return form;
    },
    save: "Log activity",
    fields: {
      type: (form) => form.getByRole("radio", { name: "Note" }),
      description: label("Description"),
      occurred_at: label("When, time (24-hour)"),
      follow_up_date: dateButton(/Follow-up date/),
    },
  },
];

function answerWith(page: Page, form: Form, errors: Record<string, string>) {
  return page.route(form.url, (route) =>
    route.request().method() === form.method
      ? route.fulfill({ status: 422, json: { detail: "Check the fields marked in the form", errors } })
      : route.continue(),
  );
}

for (const form of FORMS) {
  test.describe(form.name, () => {
    for (const [field, control] of Object.entries(form.fields)) {
      test(`an error on ${field} shows under it, describes it and takes focus`, async ({
        page,
        request,
        consoleGuard,
      }) => {
        consoleGuard.allow("Failed to load resource: the server responded with a status of 422");
        const opened = await form.open(page, request);
        const message = `The server refused ${field}`;
        await answerWith(page, form, { [field]: message });
        await opened.getByRole("button", { name: form.save, exact: true }).click();
        await expect(opened.getByText(message)).toBeVisible();
        await expect(control(opened)).toBeFocused();
        // An error on the type marks its group of choices; any other marks its own field.
        const marked = field === "type" ? opened.getByRole("radiogroup", { name: "Type" }) : control(opened);
        await expect(marked).toHaveAttribute("aria-invalid", "true");
        await expect(marked).toHaveAccessibleDescription(new RegExp(message));
      });
    }
  });
}

test("an error the form has no field for shows at the top of the form", async ({ page, request, consoleGuard }) => {
  consoleGuard.allow("Failed to load resource: the server responded with a status of 422");
  const form = FORMS.find((f) => f.name === "Log activity")!;
  const opened = await form.open(page, request);
  await answerWith(page, form, { relates_to: "Log the activity on one contact or one deal" });
  await opened.getByRole("button", { name: "Log activity", exact: true }).click();
  await expect(opened.getByText("Log the activity on one contact or one deal")).toBeVisible();
});
