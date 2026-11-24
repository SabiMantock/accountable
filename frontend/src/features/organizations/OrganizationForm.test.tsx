// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { organization, organizationRow } from "../../test/data";
import { renderUi } from "../../test/render";
import { serve, status, type Routes } from "../../test/server";
import type { OrganizationRow } from "./api";
import { OrganizationFormDialog } from "./OrganizationForm";

function open(routes: Routes = {}, editing?: OrganizationRow) {
  const server = serve({ "GET /organizations": [], ...routes });
  const onSaved = vi.fn();
  const onOpenChange = vi.fn();
  const { user } = renderUi(
    <OrganizationFormDialog open onOpenChange={onOpenChange} organization={editing} onSaved={onSaved} />,
  );
  const dialog = within(screen.getByRole("dialog", { name: editing ? `Edit ${editing.name}` : "New organization" }));
  const field = (name: RegExp) => dialog.getByRole<HTMLInputElement>("textbox", { name });
  const save = () => user.click(dialog.getByRole("button", { name: "Save" }));
  return { server, onSaved, onOpenChange, user, dialog, field, save };
}

const NAME = /^Name/;
const WEBSITE = /^Website/;
const NOTES = /^Notes/;

describe("a new organization", () => {
  it("sends the trimmed fields, with blank ones as null", async () => {
    const saved = organization({ id: 9, name: "Quillfeather Studio" });
    const { server, onSaved, onOpenChange, user, field, save } = open({ "POST /organizations": saved });
    await user.type(field(NAME), "  Quillfeather Studio ");
    await user.type(field(WEBSITE), "quillfeather.example");
    await user.type(field(NOTES), "   ");
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved, true));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(server.writes()).toEqual([
      {
        method: "POST",
        path: "/organizations",
        body: { name: "Quillfeather Studio", website: "quillfeather.example", industry: null, notes: null },
      },
    ]);
  });

  it("checks every field before sending anything", async () => {
    const { server, onSaved, user, dialog, field, save } = open();
    await user.type(field(WEBSITE), "not a website");
    await user.click(dialog.getByRole("combobox", { name: /^Industry/ }));
    await user.paste("i".repeat(201));
    await user.click(field(NOTES));
    await user.paste("n".repeat(5001));
    await save();

    await dialog.findByText("Enter a name");
    expect(document.activeElement).toBe(field(NAME));
    expect(dialog.getByRole("textbox", { name: NAME, description: "Enter a name" })).toBeTruthy();
    expect(dialog.getByRole("textbox", { description: "Enter a website like northwind.com" })).toBe(field(WEBSITE));
    expect(dialog.getByRole("combobox", { description: "Use 200 characters or fewer" })).toBeTruthy();
    expect(dialog.getByRole("textbox", { description: "Use 5,000 characters or fewer" })).toBe(field(NOTES));
    expect(field(WEBSITE).getAttribute("aria-invalid")).toBe("true");
    expect(server.writes()).toEqual([]);
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("puts the server's 422 messages under their fields and focuses the first", async () => {
    const { onOpenChange, user, dialog, field, save } = open({
      "POST /organizations": status(422, {
        errors: { notes: "The server refused notes", website: "The server refused website" },
      }),
    });
    await user.type(field(NAME), "Errors Ltd");
    await save();

    await dialog.findByText("The server refused website");
    expect(dialog.getByRole("textbox", { description: "The server refused notes" })).toBe(field(NOTES));
    await waitFor(() => expect(document.activeElement).toBe(field(WEBSITE)));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("stays open with one message when the save fails, and the next try can succeed", async () => {
    const { server, onSaved, user, dialog, field, save } = open({ "POST /organizations": status(500) });
    await user.type(field(NAME), "Errors Ltd");
    await save();
    expect((await dialog.findByRole("alert")).textContent).toBe("Something went wrong on the server (500). Try again.");
    expect(field(NAME).value).toBe("Errors Ltd");

    server.use({ "POST /organizations": organization() });
    await save();
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(dialog.queryByRole("alert")).toBeNull();
  });

  it("suggests the industries already in use, once each", async () => {
    const { dialog } = open({
      "GET /organizations": [
        organizationRow({ id: 1, industry: "Retail" }),
        organizationRow({ id: 2, industry: "Banking" }),
        organizationRow({ id: 3, industry: "Retail" }),
        organizationRow({ id: 4, industry: null }),
      ],
    });
    const industry = dialog.getByRole<HTMLInputElement>("combobox", { name: /^Industry/ });
    await waitFor(() => expect([...industry.list!.options].map((o) => o.value)).toEqual(["Banking", "Retail"]));
  });

  it("closes without saving on Cancel", async () => {
    const { server, onOpenChange, user, dialog, field } = open();
    await user.type(field(NAME), "Never mind");
    await user.click(dialog.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(server.writes()).toEqual([]);
  });
});

describe("editing an organization", () => {
  it("starts with its fields and sends only the ones that changed", async () => {
    const saved = organization({ website: null, industry: "Wholesale" });
    const { server, onSaved, user, dialog, field, save } = open({ "PATCH /organizations/1": saved }, organizationRow());
    expect(field(NAME).value).toBe("Northwind Traders");
    expect(field(NOTES).value).toBe("Buys through a central team.");
    const industry = dialog.getByRole<HTMLInputElement>("combobox", { name: /^Industry/ });
    expect(industry.value).toBe("Retail");

    await user.clear(industry);
    await user.type(industry, "Wholesale");
    await user.clear(field(WEBSITE));
    await save();

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved, false));
    expect(server.writes()).toEqual([
      { method: "PATCH", path: "/organizations/1", body: { website: null, industry: "Wholesale" } },
    ]);
  });

  it("starts with empty fields where the organization has none", () => {
    const { field } = open({}, organizationRow({ website: null, industry: null, notes: null }));
    expect(field(WEBSITE).value).toBe("");
    expect(field(NOTES).value).toBe("");
  });
});
