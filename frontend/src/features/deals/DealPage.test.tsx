// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { activityEntry, deal } from "../../test/data";
import { renderApp } from "../../test/render";
import { serve, status, type Routes } from "../../test/server";
import type { TimelineEntry } from "../activities/api";

const MOVED: TimelineEntry = {
  key: "stage-1",
  kind: "stage_change",
  id: 1,
  at: "2026-11-03T10:00:00Z",
  from_stage: "new",
  to_stage: "qualified",
  deal: null,
};

function open(routes: Routes = {}) {
  const server = serve({
    "GET /deals": [],
    "GET /deals/1": deal(),
    "GET /deals/1/timeline": [
      MOVED,
      activityEntry({ contact_id: null, deal_id: 1, description: "Quoted the scanners" }),
    ],
    "GET /organizations": [],
    "GET /contacts": [],
    ...routes,
  });
  return { server, ...renderApp("/deals/1") };
}

const header = () => screen.findByRole("region", { name: "Warehouse scanners" });

async function facts() {
  const terms = within(await header()).getAllByRole("term");
  return Object.fromEntries(terms.map((dt) => [dt.textContent, dt.nextElementSibling!.textContent]));
}

/** Someone other than the signed-in person, at 9:00 on 3 Feb 2026 local time. */
const BY_JORDAN = {
  created_by: { id: 7, name: "Jordan Ellis" },
  created_at: new Date(2026, 1, 3, 9, 0).toISOString(),
};

async function lastFact() {
  const terms = within(await header()).getAllByRole("term");
  const last = terms[terms.length - 1]!;
  return [last.textContent, last.nextElementSibling!.textContent];
}

test("names who added it, by name, as the last key fact (USER-4)", async () => {
  open({ "GET /deals/1": deal(BY_JORDAN) });
  expect(await lastFact()).toEqual(["Added by", "Jordan Ellis on 3 Feb 2026"]);
  expect(within(await header()).queryByText(/@/)).toBeNull();
});

const stageButton = (name: string) =>
  within(screen.getByRole("group", { name: "Stage" })).getByRole("button", { name });

test("shows the deal's facts, with links to its organization and contact (DEAL-1)", async () => {
  open();
  expect(await facts()).toEqual({
    Value: "$32,000",
    "Probability of close": "20%",
    "Expected revenue": "$6,400",
    "Close date": "15 Jan 2099",
    Organization: "Northwind Traders",
    "Main contact": "Ana Ruiz",
    "Added by": "Ana Ruiz on 14 Nov 2026",
  });
  const top = within(await header());
  expect(top.getByRole("heading", { level: 1, name: "Warehouse scanners" })).toBeTruthy();
  expect(top.getByRole("link", { name: "Northwind Traders" }).getAttribute("href")).toBe("/organizations/1");
  expect(top.getByRole("link", { name: "Ana Ruiz" }).getAttribute("href")).toBe("/contacts/1");
  // The stage is on its badge and its button.
  expect(top.getAllByText("Qualified")).toHaveLength(2);
  expect(top.queryByText("Late")).toBeNull();
  expect(document.title).toBe("Warehouse scanners · Accountable");

  const panel = within(screen.getByRole("region", { name: "Main contact" }));
  expect(panel.getByRole("link", { name: "ana.ruiz@northwind.example" }).getAttribute("href")).toBe(
    "mailto:ana.ruiz@northwind.example",
  );
  expect(panel.getByText("212-555-0110")).toBeTruthy();
  expect(panel.getByText("Customer")).toBeTruthy();
});

test("an open deal past its close date is Late", async () => {
  open({ "GET /deals/1": deal({ close_date: "2020-03-09" }) });
  const top = within(await header());
  expect(top.getByText("Late")).toBeTruthy();
  expect(top.getByText("9 Mar 2020")).toBeTruthy();
});

test("says what isn't set", async () => {
  open({
    "GET /deals/1": deal({
      close_date: null,
      organization_id: null,
      organization: null,
      contact_id: null,
      contact: null,
    }),
    "GET /deals/1/timeline": [],
  });
  expect(await facts()).toMatchObject({
    "Close date": "No close date",
    Organization: "No organization",
    "Main contact": "No contact",
  });
  expect(within(screen.getByRole("region", { name: "Organization" })).getByText("No organization")).toBeTruthy();
  expect(within(screen.getByRole("region", { name: "Main contact" })).getByText("No contact")).toBeTruthy();
  expect(screen.getByText("Nothing logged yet.")).toBeTruthy();
});

test("the contact's panel leaves out an email and phone it doesn't have", async () => {
  open({ "GET /deals/1": deal({ contact: { id: 1, name: "Ana Ruiz", status: "lead", email: null, phone: null } }) });
  await header();
  const panel = within(screen.getByRole("region", { name: "Main contact" }));
  expect(panel.getAllByRole("link").map((a) => a.textContent)).toEqual(["Ana Ruiz"]);
  expect(panel.getByText("Lead")).toBeTruthy();
});

test("the timeline shows activities and stage changes", async () => {
  open();
  await header();
  const [first, second] = within(screen.getByRole("region", { name: "Timeline" })).getAllByRole("listitem");
  expect(within(first).getByText("Moved from New to Qualified")).toBeTruthy();
  expect(within(second).getByText("Quoted the scanners")).toBeTruthy();
});

test("an activity is logged on this deal", async () => {
  const { user, server } = open({ "POST /activities": {} });
  await header();
  await user.type(screen.getByLabelText(/^Description/), "Called about the quote");
  await user.click(screen.getByRole("button", { name: "Log activity" }));
  await waitFor(() =>
    expect(server.writes()[0]?.body).toMatchObject({ deal_id: 1, description: "Called about the quote" }),
  );
});

test("the stage control changes the stage and the page shows what the server saved (DEAL-2)", async () => {
  const { user, server } = open({ "PATCH /deals/1": deal({ stage: "won" }) });
  await header();
  server.use({ "GET /deals/1": deal({ stage: "won", probability: 100, close_date: "2026-11-24" }) });
  await user.click(stageButton("Won"));
  await waitFor(() => expect(stageButton("Won").getAttribute("aria-pressed")).toBe("true"));
  expect(stageButton("Qualified").getAttribute("aria-pressed")).toBe("false");
  expect(server.writes()).toEqual([{ method: "PATCH", path: "/deals/1", body: { stage: "won" } }]);
  expect(await facts()).toMatchObject({ "Probability of close": "100%", "Close date": "24 Nov 2026" });
  expect(screen.getByText("Warehouse scanners moved to Won")).toBeTruthy();
});

test("Edit saves the deal and shows the new name", async () => {
  const renamed = deal({ name: "Dock scanners" });
  const { user, server } = open({ "PATCH /deals/1": renamed });
  await user.click(within(await header()).getByRole("button", { name: "Edit" }));
  const dialog = within(screen.getByRole("dialog", { name: "Edit Warehouse scanners" }));
  await user.clear(dialog.getByLabelText(/^Name/));
  await user.type(dialog.getByLabelText(/^Name/), "Dock scanners");
  server.use({ "GET /deals/1": renamed });
  await user.click(dialog.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Dock scanners saved")).toBeTruthy();
  expect(await screen.findByRole("heading", { level: 1, name: "Dock scanners" })).toBeTruthy();
  expect(server.writes()).toEqual([{ method: "PATCH", path: "/deals/1", body: { name: "Dock scanners" } }]);
});

test("Delete asks first, then goes back to the table without asking for the deal again (DEL-7)", async () => {
  const { user, server, router } = open({
    "GET /deals/1/delete-impact": { activities: 1 },
    "DELETE /deals/1": () => {
      server.use({ "GET /deals/1": status(404), "GET /deals/1/timeline": status(404) });
    },
  });
  await user.click(within(await header()).getByRole("button", { name: "Delete" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Delete Warehouse scanners?" });
  expect(within(dialog).getByText("1 activity logged on this deal will be deleted.")).toBeTruthy();
  await user.click(within(dialog).getByRole("button", { name: "Delete" }));

  expect(await screen.findByText("Warehouse scanners deleted")).toBeTruthy();
  expect(router.state.location.pathname).toBe("/deals");
  expect(await screen.findByText("No deals yet.")).toBeTruthy();
  const deleted = server.calls.findIndex((c) => c.method === "DELETE");
  expect(server.calls.slice(deleted + 1).map((c) => c.path)).toEqual(["/deals"]);
});

test("a deal that doesn't exist says so and links back to the table (UI-7)", async () => {
  open({ "GET /deals/1": status(404), "GET /deals/1/timeline": status(404) });
  expect(await screen.findByText("This deal doesn't exist. It may have been deleted.")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Back to deals" }).getAttribute("href")).toBe("/deals");
});

test("an address that isn't a deal's number says the same without asking the server", () => {
  const server = serve({});
  renderApp("/deals/abc");
  expect(screen.getByText("This deal doesn't exist. It may have been deleted.")).toBeTruthy();
  expect(server.calls).toEqual([]);
});
