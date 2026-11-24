// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { organization, organizationRow } from "../../test/data";
import { renderApp } from "../../test/render";
import { serve, status } from "../../test/server";

const northwind = organizationRow();
const tidewater = organizationRow({
  id: 2,
  name: "Tidewater Bank",
  website: null,
  industry: "Banking",
  contact_count: 12,
  open_deal_count: 3,
  open_value: 9500,
});

const names = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[0].textContent);

describe("the organizations table", () => {
  it("lists each organization with its figures, its page and its website in a new tab", async () => {
    serve({ "GET /organizations": [tidewater, northwind] });
    renderApp("/organizations");
    const row = await screen.findByRole("row", { name: /Northwind Traders/ });
    expect(document.title).toBe("Organizations · Accountable");
    expect(names()).toEqual(["Northwind Traders", "Tidewater Bank"]);

    expect(within(row).getByRole("link", { name: "Northwind Traders" }).getAttribute("href")).toBe("/organizations/1");
    const website = within(row).getByRole("link", { name: /^northwind\.example ?\(opens in a new tab\)$/ });
    expect(website.getAttribute("href")).toBe("https://northwind.example");
    expect(website.getAttribute("target")).toBe("_blank");

    const cells = within(screen.getByRole("row", { name: /Tidewater Bank/ })).getAllByRole("cell");
    expect(cells.slice(0, 6).map((c) => c.textContent)).toEqual(["Tidewater Bank", "Banking", "", "12", "3", "$9,500"]);
  });

  it("sorts money by size and searches name, industry and website", async () => {
    serve({ "GET /organizations": [tidewater, northwind] });
    const { user } = renderApp("/organizations");
    await user.click(await screen.findByRole("button", { name: "Open value" }));
    expect(names()).toEqual(["Tidewater Bank", "Northwind Traders"]);

    const search = screen.getByRole("searchbox", { name: "Search organizations" });
    await user.type(search, "BANKING");
    expect(names()).toEqual(["Tidewater Bank"]);
    await user.clear(search);
    await user.type(search, "northwind.example");
    expect(names()).toEqual(["Northwind Traders"]);
    await user.clear(search);
    await user.type(search, "zzz");
    expect(screen.getByText('No organizations match "zzz"')).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(names()).toHaveLength(2);
  });

  it("offers the New button when there are none", async () => {
    serve({ "GET /organizations": [] });
    renderApp("/organizations");
    await screen.findByText("No organizations yet.");
    expect(screen.getAllByRole("button", { name: "New organization" })).toHaveLength(2);
  });

  it("says when the server isn't responding, and tries again", async () => {
    const server = serve({ "GET /organizations": status(502) });
    const { user } = renderApp("/organizations");
    const retry = await screen.findByRole("button", { name: "Try again" });
    server.use({ "GET /organizations": [northwind] });
    await user.click(retry);
    expect(await screen.findByRole("link", { name: "Northwind Traders" })).toBeTruthy();
  });
});

describe("changing organizations from the table", () => {
  it("adds one, with a toast that opens it", async () => {
    const rows = [northwind];
    serve({
      "GET /organizations": () => rows,
      "POST /organizations": () => {
        rows.push(organizationRow({ id: 7, name: "Quillfeather Studio" }));
        return organization({ id: 7, name: "Quillfeather Studio" });
      },
      "GET /organizations/7": organization({ id: 7, name: "Quillfeather Studio" }),
    });
    const { user, router } = renderApp("/organizations");
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "New organization" }));
    await user.type(screen.getByRole("textbox", { name: /^Name/ }), "Quillfeather Studio");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await screen.findByText("Quillfeather Studio added");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(await screen.findByRole("link", { name: "Quillfeather Studio" })).toBeTruthy();
    await user.click(screen.getByRole("link", { name: "Open Quillfeather Studio" }));
    await screen.findByRole("heading", { level: 1, name: "Quillfeather Studio" });
    expect(router.state.location.pathname).toBe("/organizations/7");
  });

  it("edits a row", async () => {
    const server = serve({
      "GET /organizations": [northwind, tidewater],
      "PATCH /organizations/2": organization({ id: 2, name: "Tidewater Group" }),
    });
    const { user } = renderApp("/organizations");
    await user.click(await screen.findByRole("button", { name: "Edit Tidewater Bank" }));
    const dialog = within(screen.getByRole("dialog", { name: "Edit Tidewater Bank" }));
    const name = dialog.getByRole("textbox", { name: /^Name/ });
    await user.clear(name);
    await user.type(name, "Tidewater Group");
    await user.click(dialog.getByRole("button", { name: "Save" }));

    await screen.findByText("Tidewater Group saved");
    expect(screen.queryByRole("link", { name: "Open Tidewater Group" })).toBeNull();
    expect(server.writes()).toEqual([{ method: "PATCH", path: "/organizations/2", body: { name: "Tidewater Group" } }]);
  });

  it("asks before deleting, with what it's linked to", async () => {
    let rows = [northwind, tidewater];
    const server = serve({
      "GET /organizations": () => rows,
      "GET /organizations/1/delete-impact": { contacts: 2, deals: 1 },
      "DELETE /organizations/1": () => {
        rows = [tidewater];
      },
    });
    const { user } = renderApp("/organizations");
    const ask = async () => {
      await user.click(await screen.findByRole("button", { name: "Delete Northwind Traders" }));
      return within(await screen.findByRole("alertdialog", { name: "Delete Northwind Traders?" }));
    };
    let dialog = await ask();
    expect(dialog.getByText("2 contacts and 1 deal will be kept without an organization.")).toBeTruthy();
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(server.writes()).toEqual([]);

    dialog = await ask();
    await user.click(dialog.getByRole("button", { name: "Delete" }));
    await screen.findByText("Northwind Traders deleted");
    expect(server.writes()).toEqual([{ method: "DELETE", path: "/organizations/1", body: undefined }]);
    await waitFor(() => expect(names()).toEqual(["Tidewater Bank"]));
  });
});
