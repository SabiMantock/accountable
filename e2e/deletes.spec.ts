import { expect, test } from "./fixtures";
import { createActivity, createContact, createDeal, createOrganization, get, type Row } from "./api";

const table = (page: import("@playwright/test").Page) => page.getByRole("table");

test("deleting an organization: the counted message, Cancel focused, and the links kept", async ({
  page,
  request,
  checkPage,
}) => {
  const org = await createOrganization(request, { name: "Larchmont Mills" });
  for (const name of ["Ivo Brandt", "Jun Park", "Kemi Ade"])
    await createContact(request, { name, organization_id: org.id });
  for (const name of ["Mill audit", "Mill sensors"]) await createDeal(request, { name, organization_id: org.id });

  await page.goto("/organizations");
  await page.getByRole("button", { name: "Delete Larchmont Mills" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete Larchmont Mills?" });
  await expect(dialog).toContainText("3 contacts and 2 deals will be kept without an organization.");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await checkPage("delete organization dialog");

  // Cancel and Escape change nothing.
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "Delete Larchmont Mills" }).click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(table(page).getByRole("link", { name: "Larchmont Mills" })).toBeVisible();

  await page.getByRole("button", { name: "Delete Larchmont Mills" }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Larchmont Mills deleted", { exact: true })).toBeVisible();
  await expect(table(page).getByRole("link", { name: "Larchmont Mills" })).toHaveCount(0);

  await page.goto("/contacts");
  await page.getByLabel("Search contacts").fill("Ivo Brandt");
  await expect(table(page).getByRole("row", { name: /Ivo Brandt/ })).toContainText("No organization");
  await page.goto("/deals");
  await page.getByLabel("Search deals").fill("Mill audit");
  await expect(table(page).getByRole("row", { name: /Mill audit/ })).toContainText("No organization");
});

test("deleting a contact: deals kept without a contact, their activities counted", async ({ page, request }) => {
  const contact = await createContact(request, { name: "Lotte Brink" });
  for (const name of ["Brink deal one", "Brink deal two"]) await createDeal(request, { name, contact_id: contact.id });
  for (let i = 0; i < 5; i++) await createActivity(request, { contact_id: contact.id, description: `Note ${i}` });

  await page.goto("/contacts");
  await page.getByLabel("Search contacts").fill("Lotte");
  await page.getByRole("button", { name: "Delete Lotte Brink" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete Lotte Brink?" });
  await expect(dialog).toContainText(
    "2 deals will be kept without a contact. 5 activities logged on this contact will be deleted.",
  );
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText('No contacts match "Lotte"')).toBeVisible();

  await page.goto("/deals");
  await page.getByLabel("Search deals").fill("Brink deal");
  await expect(table(page).getByText("No contact")).toHaveCount(2);
});

test("deleting a deal: its activities counted, and one and none worded right", async ({ page, request }) => {
  const deal = await createDeal(request, { name: "Fjord pilot" });
  await createActivity(request, { deal_id: deal.id, description: "Only one" });
  await createDeal(request, { name: "Bare deal" });

  await page.goto("/deals");
  await page.getByLabel("Search deals").fill("Fjord");
  await page.getByRole("button", { name: "Delete Fjord pilot" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText("Delete Fjord pilot?");
  await expect(dialog).toContainText("1 activity logged on this deal will be deleted.");
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(dialog).toBeHidden();

  await page.getByLabel("Search deals").fill("Bare deal");
  await page.getByRole("button", { name: "Delete Bare deal" }).click();
  await expect(dialog).toContainText("Nothing else is linked to it.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  const deals = await get<Row[]>(request, "/deals");
  expect(deals.map((d) => d.name)).toContain("Bare deal");
  expect(deals.map((d) => d.name)).not.toContain("Fjord pilot");
});

for (const [kind, name, table] of [
  ["organization", "Northwind Traders", "/organizations"],
  ["contact", "Ana Ruiz", "/contacts"],
  ["deal", "Booking engine", "/deals"],
] as const) {
  test(`deleting from the ${kind} page goes back to its table`, async ({ page, request }) => {
    const rows = await get<Row[]>(request, table);
    const record = rows.find((r) => r.name === name)!;
    await page.goto(`${table}/${record.id}`);
    await page.getByRole("region", { name }).getByRole("button", { name: "Delete" }).click();
    const dialog = page.getByRole("alertdialog", { name: `Delete ${name}?` });
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expect(page).toHaveURL(new RegExp(`${table}$`));
    await expect(page.getByText(`${name} deleted`, { exact: true })).toBeVisible();
    await expect(page.getByRole("table").getByRole("link", { name, exact: true })).toHaveCount(0);
  });
}

test("linked records show No organization and No contact on their pages", async ({ page, request }) => {
  const org = await createOrganization(request, { name: "Ephemeral Ltd" });
  const contact = await createContact(request, { name: "Vera Ephemeral", organization_id: org.id });
  const deal = await createDeal(request, { name: "Ephemeral deal", organization_id: org.id, contact_id: contact.id });
  await request.delete(`http://127.0.0.1:8100/api/organizations/${org.id}`);
  await request.delete(`http://127.0.0.1:8100/api/contacts/${contact.id}`);
  await page.goto(`/deals/${deal.id}`);
  const header = page.getByRole("region", { name: "Ephemeral deal" });
  await expect(header).toContainText("No organization");
  await expect(header).toContainText("No contact");
});
