// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { activity, contact } from "../../test/data";
import { renderApp } from "../../test/render";
import { serve, status, type Routes } from "../../test/server";
import type { TimelineEntry } from "../activities/api";

const DEAL = {
  id: 7,
  name: "Warehouse scanners",
  stage: "won" as const,
  value: 32000,
  probability: 100,
  close_date: "2026-11-02",
  organization_name: "Northwind Traders",
};
const BECAME_CUSTOMER: TimelineEntry = {
  key: "customer-1",
  kind: "became_customer",
  at: "2026-11-02T16:00:00Z",
  id: 1,
  deal_id: 7,
  deal_name: "Warehouse scanners",
};
const CALL: TimelineEntry = {
  ...activity(),
  key: "activity-1",
  kind: "activity",
  at: "2026-11-02T15:30:00Z",
  deal: { id: 7, name: "Warehouse scanners" },
};

function open(routes: Routes = {}) {
  const server = serve({
    "GET /contacts": [],
    "GET /contacts/1": contact({ deals: [DEAL] }),
    "GET /contacts/1/timeline": [BECAME_CUSTOMER, CALL],
    "GET /organizations": [],
    ...routes,
  });
  return { server, ...renderApp("/contacts/1") };
}

const header = () => screen.findByRole("region", { name: "Ana Ruiz" });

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
  open({ "GET /contacts/1": contact({ ...BY_JORDAN, email: null }) });
  expect(await lastFact()).toEqual(["Added by", "Jordan Ellis on 3 Feb 2026"]);
  expect(within(await header()).queryByText(/@/)).toBeNull();
});

test("shows the contact's facts, with organization, mailto and tel links", async () => {
  open();
  expect(await facts()).toEqual({
    "Job title": "Head of Purchasing",
    Organization: "Northwind Traders",
    Email: "ana.ruiz@northwind.example",
    Phone: "212-555-0110",
    "Added by": "Ana Ruiz on 14 Nov 2026",
  });
  const top = within(await header());
  const link = (name: string) => top.getByRole("link", { name }).getAttribute("href");
  expect(link("Northwind Traders")).toBe("/organizations/1");
  expect(link("ana.ruiz@northwind.example")).toBe("mailto:ana.ruiz@northwind.example");
  expect(link("212-555-0110")).toBe("tel:2125550110");
  expect(top.getByText("Customer")).toBeTruthy();
  expect(document.title).toBe("Ana Ruiz · Accountable");
});

test("lists the deals they're the main contact for", async () => {
  open();
  await header();
  const deals = within(screen.getByRole("region", { name: "Deals" }));
  expect(deals.getByText("1 deal where they're the main contact")).toBeTruthy();
  expect(deals.getByRole("link", { name: "Warehouse scanners" }).getAttribute("href")).toBe("/deals/7");
  expect(deals.getByText("$32,000")).toBeTruthy();
});

test("the timeline shows their activities and their deals' moves, with links to the deals", async () => {
  open();
  await header();
  const [customer, call] = within(screen.getByRole("region", { name: "Timeline" })).getAllByRole("listitem");
  expect(within(customer).getByText("Became a customer")).toBeTruthy();
  expect(within(call).getByText("Intro call with Ana")).toBeTruthy();
  for (const entry of [customer, call]) {
    expect(within(entry).getByRole("link", { name: "Warehouse scanners" }).getAttribute("href")).toBe("/deals/7");
  }
});

test("says what isn't given", async () => {
  open({
    "GET /contacts/1": contact({
      email: null,
      phone: null,
      job_title: null,
      organization_id: null,
      organization: null,
    }),
    "GET /contacts/1/timeline": [],
  });
  expect(await facts()).toEqual({
    "Job title": "Not given",
    Organization: "No organization",
    Email: "Not given",
    Phone: "Not given",
    "Added by": "Ana Ruiz on 14 Nov 2026",
  });
  expect(screen.getByText("0 deals where they're the main contact")).toBeTruthy();
  expect(screen.getByText("No deals yet.")).toBeTruthy();
  expect(screen.getByText("Nothing logged yet.")).toBeTruthy();
});

test("an activity is logged on this contact", async () => {
  const { user, server } = open({ "POST /activities": {} });
  await header();
  await user.type(screen.getByLabelText(/^Description/), "Left a message");
  await user.click(screen.getByRole("button", { name: "Log activity" }));
  await waitFor(() => expect(server.writes()[0]?.body).toMatchObject({ contact_id: 1, description: "Left a message" }));
});

test("Edit saves the contact and shows the change", async () => {
  const promoted = contact({ job_title: "Chief Buyer" });
  const { user, server } = open({ "PATCH /contacts/1": promoted });
  await user.click(within(await header()).getByRole("button", { name: "Edit" }));
  const dialog = within(screen.getByRole("dialog", { name: "Edit Ana Ruiz" }));
  await user.clear(dialog.getByLabelText("Job title"));
  await user.type(dialog.getByLabelText("Job title"), "Chief Buyer");
  server.use({ "GET /contacts/1": promoted });
  await user.click(dialog.getByRole("button", { name: "Save" }));
  expect(await screen.findByText("Ana Ruiz saved")).toBeTruthy();
  expect(await screen.findByText("Chief Buyer")).toBeTruthy();
  expect(server.writes()).toEqual([{ method: "PATCH", path: "/contacts/1", body: { job_title: "Chief Buyer" } }]);
});

test("Delete asks first, then goes back to the table without asking for the contact again (DEL-7)", async () => {
  const { user, server, router } = open({
    "GET /contacts/1/delete-impact": { deals: 1, activities: 0 },
    "DELETE /contacts/1": () => {
      server.use({ "GET /contacts/1": status(404), "GET /contacts/1/timeline": status(404) });
    },
  });
  await user.click(within(await header()).getByRole("button", { name: "Delete" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Delete Ana Ruiz?" });
  expect(within(dialog).getByText("1 deal will be kept without a contact.")).toBeTruthy();
  await user.click(within(dialog).getByRole("button", { name: "Delete" }));

  expect(await screen.findByText("Ana Ruiz deleted")).toBeTruthy();
  expect(router.state.location.pathname).toBe("/contacts");
  expect(await screen.findByText("No contacts yet.")).toBeTruthy();
  const deleted = server.calls.findIndex((c) => c.method === "DELETE");
  expect(server.calls.slice(deleted + 1).map((c) => c.path)).toEqual(["/contacts"]);
});

test("a contact that doesn't exist says so and links back to the table (UI-7)", async () => {
  open({ "GET /contacts/1": status(404), "GET /contacts/1/timeline": status(404) });
  expect(await screen.findByText("This contact doesn't exist. It may have been deleted.")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Back to contacts" }).getAttribute("href")).toBe("/contacts");
});

test("an address that isn't a contact's number says the same without asking the server", () => {
  const server = serve({});
  renderApp("/contacts/ana");
  expect(screen.getByText("This contact doesn't exist. It may have been deleted.")).toBeTruthy();
  expect(server.calls).toEqual([]);
});
