// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, test, vi } from "vitest";
import { formatDate, todayIso } from "../../lib/format";
import { contactRow, deal, dealRow, organizationRow } from "../../test/data";
import { renderUi } from "../../test/render";
import { serve, status, type Routes } from "../../test/server";
import { DealFormDialog } from "./DealForm";

const LISTS: Routes = {
  "GET /organizations": [organizationRow(), organizationRow({ id: 2, name: "Halden Freight" })],
  "GET /contacts": [
    contactRow({ id: 2, name: "Elena Novak", organization_id: 2, organization_name: "Halden Freight" }),
    contactRow({ id: 3, name: "Mira Solis", organization_id: null, organization_name: null }),
    contactRow(),
  ],
};

function openForm(props: Partial<ComponentProps<typeof DealFormDialog>> = {}, routes: Routes = {}) {
  const server = serve({ ...LISTS, ...routes });
  const onOpenChange = vi.fn();
  const onSaved = vi.fn();
  const { user } = renderUi(<DealFormDialog open onOpenChange={onOpenChange} onSaved={onSaved} {...props} />);
  return { user, server, onOpenChange, onSaved };
}

const name = () => screen.getByLabelText<HTMLInputElement>(/^Name/);
const stage = () => screen.getByLabelText<HTMLSelectElement>(/^Stage/);
const value = () => screen.getByLabelText<HTMLInputElement>(/^Value/);
const probability = () => screen.getByLabelText<HTMLInputElement>("Probability of close");
const closeDate = () => screen.getByRole("button", { name: /^Close date/ });
const organization = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Organization" });
const contact = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Main contact" });
const save = () => screen.getByRole<HTMLButtonElement>("button", { name: "Save" });
const expected = () => screen.getByText("Expected revenue").nextElementSibling!.textContent;

type User = ReturnType<typeof openForm>["user"];

async function retype(user: User, input: HTMLInputElement, text: string) {
  await user.clear(input);
  await user.type(input, text);
}

async function contactOptions(user: User) {
  await user.click(screen.getByRole("button", { name: "Show contacts" }));
  const list = screen.getByRole("listbox", { name: "Main contact" });
  return within(list)
    .getAllByRole("option")
    .map((option) => option.firstElementChild!.textContent);
}

async function pick(user: User, list: string, option: RegExp) {
  await user.click(await within(screen.getByRole("listbox", { name: list })).findByRole("option", { name: option }));
}

describe("a new deal", () => {
  test("starts at New with its probability, and Save sends the values trimmed", async () => {
    const saved = deal({ id: 9, name: "Harbor sensors" });
    const { user, server, onOpenChange, onSaved } = openForm({}, { "POST /deals": saved });
    expect([stage().value, probability().value, closeDate().textContent]).toEqual(["new", "5", "No close date"]);

    await user.type(name(), "  Harbor sensors ");
    await user.type(value(), "$25,000");
    await user.click(save());

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved, true));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(server.writes()).toEqual([
      {
        method: "POST",
        path: "/deals",
        body: {
          name: "Harbor sensors",
          stage: "new",
          value: 25000,
          probability: 5,
          close_date: null,
          organization_id: null,
          contact_id: null,
        },
      },
    ]);
  });

  test("starts from the stage, organization and contact it's opened with", async () => {
    openForm({ defaults: { stage: "won", organization_id: 2, contact_id: 3 } });
    expect([stage().value, probability().value]).toEqual(["won", "100"]);
    expect(closeDate().textContent).toBe(formatDate(todayIso()));
    await waitFor(() => expect(organization().value).toBe("Halden Freight"));
    await waitFor(() => expect(contact().value).toBe("Mira Solis"));
  });

  test("choosing a stage fills its probability, and today's date for Won and Lost (STAGE-3)", async () => {
    const { user } = openForm();
    await user.selectOptions(stage(), "negotiation");
    expect([probability().value, closeDate().textContent]).toEqual(["70", "No close date"]);

    await user.selectOptions(stage(), "lost");
    expect([probability().value, closeDate().textContent]).toEqual(["0", formatDate(todayIso())]);

    // Back to an open stage, the close date stays (STAGE-5).
    await user.selectOptions(stage(), "qualified");
    expect([probability().value, closeDate().textContent]).toEqual(["20", formatDate(todayIso())]);
  });

  test("the expected revenue follows the value and probability as they're typed", async () => {
    const { user } = openForm();
    expect(expected()).toBe("$0");
    await user.type(value(), "25,000");
    expect(expected()).toBe("$1,250");
    await retype(user, probability(), "40");
    expect(expected()).toBe("$10,000");
    await retype(user, probability(), "150");
    expect(expected()).toBe("$0");
    await user.selectOptions(stage(), "won");
    expect(expected()).toBe("$25,000");
    await retype(user, value(), "a lot");
    expect(expected()).toBe("$0");
  });

  test("errors show under their fields with focus on the first, and nothing is sent (UI-5)", async () => {
    const { user, server } = openForm();
    await user.click(save());
    await screen.findByText("Enter a name");
    expect(screen.getByText("Enter a value")).toBeTruthy();
    expect(document.activeElement).toBe(name());
    expect(name().getAttribute("aria-invalid")).toBe("true");

    await user.type(name(), "Negative");
    await user.type(value(), "-1");
    await retype(user, probability(), "150");
    await user.click(save());
    await screen.findByText("Enter a value of $0 or more");
    expect(screen.getByText("Enter a whole number from 0 to 100")).toBeTruthy();
    expect(screen.queryByText("Enter a name")).toBeNull();
    expect(document.activeElement).toBe(value());

    // The stage's own probability is a good one, so its message goes.
    await user.selectOptions(stage(), "proposal");
    await waitFor(() => expect(screen.queryByText("Enter a whole number from 0 to 100")).toBeNull());
    expect(server.writes()).toEqual([]);
  });

  test("Save can't be pressed again while the deal is being saved", async () => {
    let answer: (saved: unknown) => void = () => {};
    const pending = new Promise((resolve) => (answer = resolve));
    const { user, server, onSaved } = openForm({}, { "POST /deals": () => pending });
    await user.type(name(), "Slow save");
    await user.type(value(), "100");
    await user.click(save());
    await waitFor(() => expect(save().disabled).toBe(true));
    await user.click(save());
    answer(deal());
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(server.writes()).toHaveLength(1);
  });

  test("Cancel closes the form without saving", async () => {
    const { user, server, onOpenChange } = openForm();
    await user.type(name(), "Never mind");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(server.writes()).toEqual([]);
  });
});

describe("the organization and contact pickers", () => {
  test("picking a contact fills an empty organization with theirs, and both are sent", async () => {
    const { user, server } = openForm({}, { "POST /deals": deal() });
    await user.type(name(), "Through the contact");
    await user.type(value(), "1000");
    await user.type(contact(), "elena");
    await pick(user, "Main contact", /Elena Novak/);
    expect(organization().value).toBe("Halden Freight");
    await user.click(save());
    await waitFor(() => expect(server.writes()[0]?.body).toMatchObject({ contact_id: 2, organization_id: 2 }));
  });

  test("picking a contact leaves an organization that's already chosen", async () => {
    const { user } = openForm({ defaults: { organization_id: 1 } });
    await waitFor(() => expect(organization().value).toBe("Northwind Traders"));
    await user.type(contact(), "elena");
    await pick(user, "Main contact", /Elena Novak/);
    expect([contact().value, organization().value]).toEqual(["Elena Novak", "Northwind Traders"]);
  });

  test("a contact without an organization leaves it empty", async () => {
    const { user } = openForm();
    await user.type(contact(), "mira");
    await pick(user, "Main contact", /Mira Solis/);
    expect([contact().value, organization().value]).toEqual(["Mira Solis", ""]);
  });

  test("the chosen organization's contacts come first", async () => {
    const { user } = openForm();
    expect(await contactOptions(user)).toEqual(["None", "Elena Novak", "Mira Solis", "Ana Ruiz"]);
    await user.keyboard("{Escape}");

    await user.type(organization(), "northwind");
    await pick(user, "Organization", /Northwind/);
    expect(await contactOptions(user)).toEqual(["None", "Ana Ruiz", "Elena Novak", "Mira Solis"]);
  });
});

describe("an edit", () => {
  const existing = dealRow({ value: 1250000, probability: 35 });

  test("starts with the saved values and sends only what changed", async () => {
    const { user, server, onSaved } = openForm({ deal: existing }, { "PATCH /deals/1": deal() });
    screen.getByRole("dialog", { name: "Edit Warehouse scanners" });
    expect([name().value, stage().value, value().value, probability().value, closeDate().textContent]).toEqual([
      "Warehouse scanners",
      "qualified",
      "1,250,000",
      "35",
      "15 Jan 2099",
    ]);
    await waitFor(() => expect(contact().value).toBe("Ana Ruiz"));

    // A hand-set probability stays when only the name changes (STAGE-4).
    await retype(user, name(), "Dock scanners");
    await user.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(deal(), false));
    expect(server.writes()).toEqual([{ method: "PATCH", path: "/deals/1", body: { name: "Dock scanners" } }]);
  });

  test("after a change of stage, the probability and close date shown are sent too (STAGE-3)", async () => {
    const { user, server } = openForm({ deal: existing }, { "PATCH /deals/1": deal() });
    await user.selectOptions(stage(), "negotiation");
    await retype(user, probability(), "35");
    await user.click(save());
    await waitFor(() => expect(server.writes()).toHaveLength(1));
    expect(server.writes()[0].body).toEqual({ stage: "negotiation", probability: 35, close_date: "2099-01-15" });
  });

  test("the close date can be changed and cleared", async () => {
    const { user, server } = openForm({ deal: existing }, { "PATCH /deals/1": deal() });
    await user.click(closeDate());
    await user.click(await screen.findByRole("button", { name: "Tuesday, 20 Jan 2099" }));
    expect(closeDate().textContent).toBe("20 Jan 2099");
    await user.click(closeDate());
    await user.click(await screen.findByRole("button", { name: "Clear date" }));
    expect(closeDate().textContent).toBe("No close date");
    await user.click(save());
    await waitFor(() => expect(server.writes()).toHaveLength(1));
    expect(server.writes()[0].body).toEqual({ close_date: null });
  });

  test("an organization and contact can be set back to None", async () => {
    const { user, server } = openForm({ deal: existing }, { "PATCH /deals/1": deal() });
    await waitFor(() => expect(contact().value).toBe("Ana Ruiz"));
    for (const picker of ["Organization", "Main contact"]) {
      await user.click(screen.getByRole("combobox", { name: picker }));
      await pick(user, picker, /^None$/);
    }
    await user.click(save());
    await waitFor(() => expect(server.writes()).toHaveLength(1));
    expect(server.writes()[0].body).toEqual({ organization_id: null, contact_id: null });
  });
});

describe("errors from the server", () => {
  const FIELDS: [string, () => HTMLElement][] = [
    ["name", name],
    ["stage", stage],
    ["value", value],
    ["probability", probability],
    ["close_date", closeDate],
    ["organization_id", organization],
    ["contact_id", contact],
  ];

  async function refused(routes: Routes) {
    const form = openForm({}, routes);
    await form.user.type(name(), "Errors deal");
    await form.user.type(value(), "1000");
    await form.user.click(save());
    return form;
  }

  test.each(FIELDS)("one on %s shows under it, describes it and takes focus", async (field, control) => {
    const message = `The server refused ${field}`;
    const { onOpenChange } = await refused({ "POST /deals": status(422, { errors: { [field]: message } }) });
    const shown = await screen.findByText(message);
    await waitFor(() => expect(document.activeElement).toBe(control()));
    expect(control().getAttribute("aria-invalid")).toBe("true");
    expect(control().getAttribute("aria-describedby")).toBe(shown.id);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  test("one the form has no field for shows at the top, and goes on the next save", async () => {
    const { user, server, onSaved } = await refused({
      "POST /deals": status(422, { errors: { position: "Enter a position" } }),
    });
    expect((await screen.findByRole("alert")).textContent).toBe("Enter a position");
    server.use({ "POST /deals": deal() });
    await user.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("when the server is down the form says so and keeps what was typed (UI-6)", async () => {
    const { onSaved } = await refused({ "POST /deals": status(503) });
    expect((await screen.findByRole("alert")).textContent).toMatch(/server isn't responding/);
    expect([name().value, value().value]).toEqual(["Errors deal", "1000"]);
    expect(onSaved).not.toHaveBeenCalled();
  });
});
