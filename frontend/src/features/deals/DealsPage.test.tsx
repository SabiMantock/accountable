// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { deal, dealRow } from "../../test/data";
import { renderApp } from "../../test/render";
import { serve, status, type Routes } from "../../test/server";

const DEPOT = dealRow({
  id: 1,
  name: "Depot cameras",
  stage: "proposal",
  value: 48000,
  probability: 45,
  close_date: "2020-03-09",
});
const KIOSKS = dealRow({
  id: 2,
  name: "Branch kiosks",
  stage: "qualified",
  value: 60000,
  probability: 25,
  organization_id: 2,
  organization_name: "Tidewater Bank",
  contact_id: null,
  contact_name: null,
});
const PILOT = dealRow({
  id: 3,
  name: "Fjord pilot",
  stage: "won",
  value: 9000,
  probability: 100,
  close_date: null,
  organization_id: null,
  organization_name: null,
});

function open(routes: Routes = {}) {
  const server = serve({
    "GET /deals": [DEPOT, KIOSKS, PILOT],
    "GET /organizations": [],
    "GET /contacts": [],
    ...routes,
  });
  return { server, ...renderApp("/deals") };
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

test("a row shows the deal's facts, with links to it and its records, and Late when it's overdue", async () => {
  open();
  const depot = await row("Depot cameras");
  expect(cells(depot)).toEqual([
    "Depot cameras",
    "Proposal",
    "$48,000",
    "45%",
    "$21,600",
    "9 Mar 2020Late",
    "Northwind Traders",
    "Ana Ruiz",
  ]);
  const link = (name: string) => within(depot).getByRole("link", { name }).getAttribute("href");
  expect([link("Depot cameras"), link("Northwind Traders"), link("Ana Ruiz")]).toEqual([
    "/deals/1",
    "/organizations/1",
    "/contacts/1",
  ]);

  expect(cells(await row("Branch kiosks")).slice(5)).toEqual(["15 Jan 2099", "Tidewater Bank", "No contact"]);
  expect(cells(await row("Fjord pilot")).slice(5)).toEqual(["", "No organization", "Ana Ruiz"]);
  expect(document.title).toBe("Deals · Accountable");
});

test("sorts by name at first, by a stage's place in the pipeline, and by expected revenue", async () => {
  const { user } = open();
  await row("Depot cameras");
  expect(names()).toEqual(["Branch kiosks", "Depot cameras", "Fjord pilot"]);
  await user.click(screen.getByRole("button", { name: "Stage" }));
  expect(names()).toEqual(["Branch kiosks", "Depot cameras", "Fjord pilot"]);
  await user.click(screen.getByRole("button", { name: "Stage" }));
  expect(names()).toEqual(["Fjord pilot", "Depot cameras", "Branch kiosks"]);
  await user.click(screen.getByRole("button", { name: "Expected revenue" }));
  expect(names()).toEqual(["Fjord pilot", "Branch kiosks", "Depot cameras"]);
  // A deal without a close date goes last.
  await user.click(screen.getByRole("button", { name: "Close date" }));
  expect(names()).toEqual(["Depot cameras", "Branch kiosks", "Fjord pilot"]);
});

test("search looks in name, organization and main contact", async () => {
  const { user } = open();
  await row("Depot cameras");
  const search = screen.getByLabelText("Search deals");
  await user.type(search, "FJORD");
  expect(names()).toEqual(["Fjord pilot"]);
  await user.clear(search);
  await user.type(search, "tidewater");
  expect(names()).toEqual(["Branch kiosks"]);
  await user.clear(search);
  await user.type(search, "ana ruiz");
  expect(names()).toEqual(["Depot cameras", "Fjord pilot"]);
  await user.clear(search);
  await user.type(search, "zzz");
  expect(screen.getByText('No deals match "zzz"')).toBeTruthy();
});

test("New deal adds a row and links to it", async () => {
  const { user, server } = open({ "POST /deals": deal({ id: 9, name: "Harbor sensors" }) });
  await row("Depot cameras");
  await user.click(within(screen.getByRole("main")).getByRole("button", { name: "New deal" }));
  const dialog = within(screen.getByRole("dialog", { name: "New deal" }));
  await user.type(dialog.getByLabelText(/^Name/), "Harbor sensors");
  await user.type(dialog.getByLabelText(/^Value/), "25000");
  server.use({ "GET /deals": [DEPOT, KIOSKS, PILOT, dealRow({ id: 9, name: "Harbor sensors" })] });
  await user.click(dialog.getByRole("button", { name: "Save" }));

  expect(await screen.findByText("Harbor sensors added")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Open Harbor sensors" }).getAttribute("href")).toBe("/deals/9");
  await row("Harbor sensors");
});

test("Edit saves the row's deal and shows the change", async () => {
  const { user, server } = open({ "PATCH /deals/2": deal({ id: 2, name: "Branch kiosks" }) });
  await user.click(await screen.findByRole("button", { name: "Edit Branch kiosks" }));
  const dialog = within(screen.getByRole("dialog", { name: "Edit Branch kiosks" }));
  await user.clear(dialog.getByLabelText(/^Value/));
  await user.type(dialog.getByLabelText(/^Value/), "$61,000");
  server.use({ "GET /deals": [DEPOT, { ...KIOSKS, value: 61000 }, PILOT] });
  await user.click(dialog.getByRole("button", { name: "Save" }));

  expect(await screen.findByText("Branch kiosks saved")).toBeTruthy();
  expect(server.writes()).toEqual([{ method: "PATCH", path: "/deals/2", body: { value: 61000 } }]);
  await waitFor(async () => expect(cells(await row("Branch kiosks"))[2]).toBe("$61,000"));
});

test("Delete asks first with what goes with it, and Cancel keeps the deal", async () => {
  const { user, server } = open({ "GET /deals/3/delete-impact": { activities: 2 }, "DELETE /deals/3": undefined });
  await user.click(await screen.findByRole("button", { name: "Delete Fjord pilot" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Delete Fjord pilot?" });
  expect(within(dialog).getByText("2 activities logged on this deal will be deleted.")).toBeTruthy();
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(server.writes()).toEqual([]);

  await user.click(screen.getByRole("button", { name: "Delete Fjord pilot" }));
  await screen.findByRole("alertdialog", { name: "Delete Fjord pilot?" });
  server.use({ "GET /deals": [DEPOT, KIOSKS] });
  await user.click(screen.getByRole("button", { name: "Delete" }));
  expect(await screen.findByText("Fjord pilot deleted")).toBeTruthy();
  expect(server.writes()).toEqual([{ method: "DELETE", path: "/deals/3", body: undefined }]);
  await waitFor(() => expect(names()).toEqual(["Branch kiosks", "Depot cameras"]));
});

test("with no deals it says so and offers a new one", async () => {
  const { user } = open({ "GET /deals": [] });
  expect(await screen.findByText("No deals yet.")).toBeTruthy();
  await user.click(within(screen.getByRole("region", { name: "Deals table" })).getByRole("button"));
  expect(screen.getByRole("dialog", { name: "New deal" })).toBeTruthy();
});

test("when the server is down, trying again shows the deals (UI-6)", async () => {
  const { user, server } = open({ "GET /deals": status(503) });
  const tryAgain = await screen.findByRole("button", { name: "Try again" });
  server.use({ "GET /deals": [DEPOT] });
  await user.click(tryAgain);
  await row("Depot cameras");
});
