// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { contact, contactRow } from "../../test/data";
import { renderApp } from "../../test/render";
import { serve, status, type Routes } from "../../test/server";

const ANA = contactRow();
const LIAM = contactRow({ id: 2, name: "Liam Porter", email: "liam@northwind.example", status: "lead" });
const MIRA = contactRow({
  id: 3,
  name: "Mira Solis",
  email: null,
  phone: null,
  job_title: null,
  organization_id: null,
  organization_name: null,
  status: "lead",
});

function open(path = "/contacts", routes: Routes = {}) {
  const server = serve({ "GET /contacts": [ANA, LIAM, MIRA], "GET /organizations": [], ...routes });
  return { server, ...renderApp(path) };
}

const row = (name: string) => screen.findByRole("row", { name: new RegExp(name) });
const cells = (tr: HTMLElement) =>
  within(tr)
    .getAllByRole("cell")
    .slice(0, -1)
    .map((td) => td.textContent);
const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((tr) => within(tr).getAllByRole("cell")[0].textContent);
const filters = () => within(screen.getByRole("group", { name: "Show contacts by status" })).getAllByRole("button");
const filter = (name: string) => filters().find((b) => b.textContent!.startsWith(name))!;
const counts = () => filters().map((b) => b.textContent);
const pressed = () => filters().filter((b) => b.getAttribute("aria-pressed") === "true");

test("a row shows the contact's facts, with links to it and its organization", async () => {
  open();
  const ana = await row("Ana Ruiz");
  expect(cells(ana)).toEqual([
    "Ana Ruiz",
    "Customer",
    "Northwind Traders",
    "Head of Purchasing",
    "ana.ruiz@northwind.example",
    "212-555-0110",
  ]);
  expect(within(ana).getByRole("link", { name: "Ana Ruiz" }).getAttribute("href")).toBe("/contacts/1");
  expect(within(ana).getByRole("link", { name: "Northwind Traders" }).getAttribute("href")).toBe("/organizations/1");
  expect(cells(await row("Mira Solis"))).toEqual(["Mira Solis", "Lead", "No organization", "", "", ""]);
  expect(document.title).toBe("Contacts · Accountable");
});

test("the status filter is kept in the address, and All clears it", async () => {
  const { user, router } = open();
  await row("Ana Ruiz");
  expect(counts()).toEqual(["All3", "Lead2", "Qualified0", "Customer1"]);
  expect(pressed()).toEqual([filter("All")]);

  await user.click(filter("Lead"));
  expect(router.state.location.search).toBe("?status=lead");
  expect(pressed()).toEqual([filter("Lead")]);
  expect(names()).toEqual(["Liam Porter", "Mira Solis"]);

  await user.click(filter("Qualified"));
  expect(screen.getByText("No contacts with the Qualified status.")).toBeTruthy();

  await user.click(filter("All"));
  expect(router.state.location.search).toBe("");
  expect(names()).toEqual(["Ana Ruiz", "Liam Porter", "Mira Solis"]);
});

test("opens with the status in the address", async () => {
  open("/contacts?status=customer");
  await row("Ana Ruiz");
  expect(names()).toEqual(["Ana Ruiz"]);
  expect(pressed()).toEqual([filter("Customer")]);
});

test("a status that doesn't exist shows everyone", async () => {
  open("/contacts?status=nonsense");
  await row("Ana Ruiz");
  expect(names()).toHaveLength(3);
  expect(pressed()).toEqual([filter("All")]);
});

test("the counts follow the search, and the filter still applies", async () => {
  const { user } = open("/contacts?status=lead");
  await row("Liam Porter");
  await user.type(screen.getByLabelText("Search contacts"), "NORTHWIND");
  expect(counts()).toEqual(["All2", "Lead1", "Qualified0", "Customer1"]);
  expect(names()).toEqual(["Liam Porter"]);
});

test("search looks in name, email, phone, job title and organization", async () => {
  const { user } = open("/contacts", {
    "GET /contacts": [ANA, { ...LIAM, phone: "999", job_title: "Plant Manager" }, MIRA],
  });
  await row("Ana Ruiz");
  const search = screen.getByLabelText("Search contacts");
  for (const [text, found] of [
    ["mira", ["Mira Solis"]],
    ["liam@", ["Liam Porter"]],
    ["212-555", ["Ana Ruiz"]],
    ["plant man", ["Liam Porter"]],
    ["northwind traders", ["Ana Ruiz", "Liam Porter"]],
  ] as const) {
    await user.clear(search);
    await user.type(search, text);
    expect(names()).toEqual(found);
  }
  await user.clear(search);
  await user.type(search, "zzz");
  expect(screen.getByText('No contacts match "zzz"')).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Clear search" }));
  expect(names()).toHaveLength(3);
});

test("sorts by status in its own order, and by organization with the empty one last", async () => {
  const { user } = open("/contacts", { "GET /contacts": [ANA, MIRA, { ...LIAM, status: "qualified" }] });
  await row("Ana Ruiz");
  await user.click(screen.getByRole("button", { name: "Status" }));
  expect(names()).toEqual(["Mira Solis", "Liam Porter", "Ana Ruiz"]);
  await user.click(screen.getByRole("button", { name: "Organization" }));
  expect(names()[2]).toBe("Mira Solis");
});

test("New contact adds a row and links to it", async () => {
  const { user, server } = open("/contacts", { "POST /contacts": contact({ id: 9, name: "Wren Castellano" }) });
  await row("Ana Ruiz");
  await user.click(screen.getByRole("button", { name: "New contact" }));
  const dialog = within(screen.getByRole("dialog", { name: "New contact" }));
  await user.type(dialog.getByLabelText(/^Name/), "Wren Castellano");
  server.use({ "GET /contacts": [ANA, LIAM, MIRA, contactRow({ id: 9, name: "Wren Castellano" })] });
  await user.click(dialog.getByRole("button", { name: "Save" }));

  expect(await screen.findByText("Wren Castellano added")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Open Wren Castellano" }).getAttribute("href")).toBe("/contacts/9");
  await row("Wren Castellano");
  await waitFor(() => expect(counts()[0]).toBe("All4"));
});

test("Edit saves the row's contact, and New contact starts empty afterwards", async () => {
  const { user, server } = open("/contacts", { "PATCH /contacts/2": contact({ id: 2, name: "Liam Porter" }) });
  await user.click(await screen.findByRole("button", { name: "Edit Liam Porter" }));
  const dialog = within(screen.getByRole("dialog", { name: "Edit Liam Porter" }));
  await user.selectOptions(dialog.getByLabelText("Status"), "qualified");
  server.use({ "GET /contacts": [ANA, { ...LIAM, status: "qualified" }, MIRA] });
  await user.click(dialog.getByRole("button", { name: "Save" }));

  expect(await screen.findByText("Liam Porter saved")).toBeTruthy();
  expect(server.writes()).toEqual([{ method: "PATCH", path: "/contacts/2", body: { status: "qualified" } }]);
  await waitFor(async () => expect(cells(await row("Liam Porter"))[1]).toBe("Qualified"));

  await user.click(screen.getByRole("button", { name: "New contact" }));
  const fresh = within(screen.getByRole("dialog", { name: "New contact" }));
  expect(fresh.getByLabelText<HTMLInputElement>(/^Name/).value).toBe("");
});

test("Delete asks first with what goes with it, and Cancel keeps the contact", async () => {
  const { user, server } = open("/contacts", {
    "GET /contacts/2/delete-impact": { deals: 2, activities: 5 },
    "DELETE /contacts/2": undefined,
  });
  await user.click(await screen.findByRole("button", { name: "Delete Liam Porter" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Delete Liam Porter?" });
  expect(dialog.textContent).toContain(
    "2 deals will be kept without a contact. 5 activities logged on this contact will be deleted.",
  );
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(server.writes()).toEqual([]);

  await user.click(screen.getByRole("button", { name: "Delete Liam Porter" }));
  await screen.findByRole("alertdialog", { name: "Delete Liam Porter?" });
  server.use({ "GET /contacts": [ANA, MIRA] });
  await user.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Liam Porter deleted")).toBeTruthy();
  expect(server.writes()).toEqual([{ method: "DELETE", path: "/contacts/2", body: undefined }]);
  await waitFor(() => expect(names()).toEqual(["Ana Ruiz", "Mira Solis"]));
});

test("a delete that fails keeps the contact and says why", async () => {
  const { user } = open("/contacts", {
    "GET /contacts/2/delete-impact": { deals: 0, activities: 0 },
    "DELETE /contacts/2": status(500),
  });
  await user.click(await screen.findByRole("button", { name: "Delete Liam Porter" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Delete Liam Porter?" });
  await user.click(within(dialog).getByRole("button", { name: "Delete" }));
  expect((await within(dialog).findByRole("alert")).textContent).toBe(
    "Something went wrong on the server (500). Try again.",
  );
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
  await row("Liam Porter");
});

test("with no contacts it says so", async () => {
  open("/contacts", { "GET /contacts": [] });
  expect(await screen.findByText("No contacts yet.")).toBeTruthy();
  expect(counts()).toEqual(["All0", "Lead0", "Qualified0", "Customer0"]);
});

test("when the server is down, trying again shows the contacts (UI-6)", async () => {
  const { user, server } = open("/contacts", { "GET /contacts": status(503) });
  const tryAgain = await screen.findByRole("button", { name: "Try again" });
  server.use({ "GET /contacts": [ANA] });
  await user.click(tryAgain);
  await row("Ana Ruiz");
});
