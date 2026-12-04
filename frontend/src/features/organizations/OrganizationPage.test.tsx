// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { contact, deal, organization, organizationRow } from "../../test/data";
import { renderApp } from "../../test/render";
import { serve, status } from "../../test/server";
import type { Organization } from "./api";

const contacts: Organization["contacts"] = [
  { id: 1, name: "Ana Ruiz", status: "customer", job_title: "Head of Purchasing", email: "ana@northwind.example" },
  { id: 2, name: "Tom Becker", status: "lead", job_title: null, email: null },
];
const deals: Organization["deals"] = [
  { id: 4, name: "Warehouse scanners", stage: "qualified", value: 32000, probability: 20, close_date: "2020-01-15" },
  { id: 5, name: "Till rollout", stage: "won", value: 8000, probability: 100, close_date: "2020-02-01" },
];

/** A fact from the record's header, such as "Industry". */
const fact = (label: string) => screen.getByText(label, { selector: "dt" }).nextElementSibling!.textContent;

async function open(record: Organization, more: Record<string, unknown> = {}) {
  const server = serve({
    "GET /organizations/1": record,
    "GET /organizations": [organizationRow()],
    "GET /contacts": [],
    ...more,
  });
  const app = renderApp("/organizations/1");
  await screen.findByRole("heading", { level: 1, name: record.name });
  return { server, ...app };
}

describe("an organization's page", () => {
  it("names who added it, by name, as the last key fact (USER-4)", async () => {
    await open(
      organization({
        created_by: { id: 7, name: "Jordan Ellis" },
        created_at: new Date(2026, 1, 3, 9, 0).toISOString(),
      }),
    );
    const terms = within(screen.getByRole("region", { name: "Northwind Traders" })).getAllByRole("term");
    const last = terms[terms.length - 1]!;
    expect([last.textContent, last.nextElementSibling!.textContent]).toEqual([
      "Added by",
      "Jordan Ellis on 3 Feb 2026",
    ]);
  });

  it("shows its facts and notes, with its website in a new tab", async () => {
    await open(organization());
    expect(document.title).toBe("Northwind Traders · Accountable");
    expect(["Industry", "Contacts", "Open deals", "Open value"].map(fact)).toEqual(["Retail", "2", "1", "$32,000"]);
    const website = screen.getByRole("link", { name: /^northwind\.example ?\(opens in a new tab\)$/ });
    expect(website.getAttribute("href")).toBe("https://northwind.example");
    expect(website.getAttribute("target")).toBe("_blank");
    expect(screen.getByText("Buys through a central team.")).toBeTruthy();
  });

  it("says what isn't filled in and that there's nothing linked", async () => {
    await open(
      organization({
        website: null,
        industry: null,
        notes: null,
        contact_count: 0,
        open_deal_count: 0,
        open_value: 0,
      }),
    );
    expect(["Industry", "Website"].map(fact)).toEqual(["Not given", "Not given"]);
    expect(screen.getByText("No notes")).toBeTruthy();
    expect(screen.getByText("No contacts yet.")).toBeTruthy();
    expect(screen.getByText("No deals yet.")).toBeTruthy();
    expect(screen.getByText("0 open deals, $0")).toBeTruthy();
  });

  it("lists its contacts, and its deals with the open count and value", async () => {
    await open(organization({ contacts, deals }));
    const people = within(screen.getByRole("region", { name: "Contacts" }));
    expect(people.getByText("2 contacts")).toBeTruthy();
    const [ana, tom] = people.getAllByRole("listitem");
    expect(within(ana).getByRole("link", { name: "Ana Ruiz" }).getAttribute("href")).toBe("/contacts/1");
    expect(ana.textContent).toContain("Head of Purchasing · ana@northwind.example");
    expect(ana.textContent).toContain("Customer");
    expect(tom.textContent).toContain("No job title or email");

    const list = within(screen.getByRole("region", { name: "Deals" }));
    expect(list.getByText("1 open deal, $32,000")).toBeTruthy();
    const [scanners, tills] = list.getAllByRole("listitem");
    expect(within(scanners).getByRole("link", { name: "Warehouse scanners" }).getAttribute("href")).toBe("/deals/4");
    expect(scanners.textContent).toContain("$32,000");
    expect(scanners.textContent).toContain("Late");
    expect(tills.textContent).not.toContain("Late");
  });

  it("says when it doesn't exist, without asking the server about an address that isn't a number", async () => {
    serve({ "GET /organizations/99": status(404) });
    const first = renderApp("/organizations/99");
    await screen.findByRole("heading", { name: "This organization doesn't exist. It may have been deleted." });
    expect(screen.getByRole("link", { name: "Back to organizations" }).getAttribute("href")).toBe("/organizations");
    first.unmount();

    const server = serve({});
    renderApp("/organizations/northwind");
    await screen.findByRole("heading", { name: "This organization doesn't exist. It may have been deleted." });
    expect(server.calls).toEqual([]);
  });
});

describe("working from an organization's page", () => {
  it("edits it", async () => {
    const { server, user } = await open(organization(), { "PATCH /organizations/1": organization({ notes: "New" }) });
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const notes = within(screen.getByRole("dialog", { name: "Edit Northwind Traders" })).getByRole("textbox", {
      name: /^Notes/,
    });
    await user.clear(notes);
    await user.type(notes, "New");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Northwind Traders saved");
    expect(server.writes()).toEqual([{ method: "PATCH", path: "/organizations/1", body: { notes: "New" } }]);
  });

  it("adds a contact with the organization filled in", async () => {
    const { server, user } = await open(organization(), {
      "POST /contacts": contact({ id: 8, name: "Pia Lundqvist" }),
    });
    await user.click(screen.getByRole("button", { name: "New contact" }));
    const dialog = within(screen.getByRole("dialog", { name: "New contact" }));
    await waitFor(() =>
      expect(dialog.getByRole<HTMLInputElement>("combobox", { name: "Organization" }).value).toBe("Northwind Traders"),
    );
    await user.type(dialog.getByRole("textbox", { name: /^Name/ }), "Pia Lundqvist");
    await user.click(dialog.getByRole("button", { name: "Save" }));
    await screen.findByText("Pia Lundqvist added");
    expect(screen.getByRole("link", { name: "Open Pia Lundqvist" }).getAttribute("href")).toBe("/contacts/8");
    expect(server.writes()[0]).toMatchObject({
      method: "POST",
      path: "/contacts",
      body: { name: "Pia Lundqvist", organization_id: 1 },
    });
  });

  it("adds a deal with the organization filled in", async () => {
    const { server, user } = await open(organization(), { "POST /deals": deal({ id: 9, name: "Till rollout" }) });
    // Not the top bar's New deal.
    await user.click(within(screen.getByRole("main")).getByRole("button", { name: "New deal" }));
    const dialog = within(screen.getByRole("dialog", { name: "New deal" }));
    await waitFor(() =>
      expect(dialog.getByRole<HTMLInputElement>("combobox", { name: "Organization" }).value).toBe("Northwind Traders"),
    );
    await user.type(dialog.getByRole("textbox", { name: /^Name/ }), "Till rollout");
    await user.type(dialog.getByRole("textbox", { name: /^Value/ }), "8000");
    await user.click(dialog.getByRole("button", { name: "Save" }));
    await screen.findByText("Till rollout added");
    expect(server.writes()[0]).toMatchObject({
      method: "POST",
      path: "/deals",
      body: { name: "Till rollout", value: 8000, organization_id: 1, contact_id: null },
    });
  });

  it("deletes it after asking, and goes back to the table without fetching it again", async () => {
    const { server, user, router } = await open(organization(), {
      "GET /organizations/1/delete-impact": { contacts: 2, deals: 0 },
      "DELETE /organizations/1": undefined,
      "GET /organizations": [],
    });
    await user.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = within(await screen.findByRole("alertdialog", { name: "Delete Northwind Traders?" }));
    expect(dialog.getByText("2 contacts will be kept without an organization.")).toBeTruthy();
    await user.click(dialog.getByRole("button", { name: "Delete" }));

    await screen.findByText("Northwind Traders deleted");
    expect(router.state.location.pathname).toBe("/organizations");
    await screen.findByText("No organizations yet.");
    expect(server.writes()).toEqual([{ method: "DELETE", path: "/organizations/1", body: undefined }]);
    expect(server.calls.filter((c) => c.path === "/organizations/1" && c.method === "GET")).toHaveLength(1);
  });

  it("says why a delete failed and stays on the page", async () => {
    const { user, router } = await open(organization(), {
      "GET /organizations/1/delete-impact": { contacts: 0, deals: 0 },
      "DELETE /organizations/1": status(500),
    });
    await user.click(screen.getByRole("button", { name: "Delete" }));
    const dialog = within(await screen.findByRole("alertdialog", { name: "Delete Northwind Traders?" }));
    expect(dialog.getByText("Nothing else is linked to it.")).toBeTruthy();
    await user.click(dialog.getByRole("button", { name: "Delete" }));
    expect((await dialog.findByRole("alert")).textContent).toContain("Something went wrong on the server (500)");
    expect(router.state.location.pathname).toBe("/organizations/1");
  });
});
