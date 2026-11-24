// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, test, vi } from "vitest";
import { contact, contactRow, organizationRow } from "../../test/data";
import { renderUi } from "../../test/render";
import { serve, status, type Routes } from "../../test/server";
import { ContactFormDialog } from "./ContactForm";

function openForm(props: Partial<ComponentProps<typeof ContactFormDialog>> = {}, routes: Routes = {}) {
  const server = serve({
    "GET /organizations": [organizationRow(), organizationRow({ id: 2, name: "Halden Freight" })],
    ...routes,
  });
  const onOpenChange = vi.fn();
  const onSaved = vi.fn();
  const { user } = renderUi(<ContactFormDialog open onOpenChange={onOpenChange} onSaved={onSaved} {...props} />);
  return { user, server, onOpenChange, onSaved };
}

const name = () => screen.getByLabelText<HTMLInputElement>(/^Name/);
const email = () => screen.getByLabelText<HTMLInputElement>("Email");
const phone = () => screen.getByLabelText<HTMLInputElement>("Phone");
const jobTitle = () => screen.getByLabelText<HTMLInputElement>("Job title");
const organization = () => screen.getByRole<HTMLInputElement>("combobox", { name: "Organization" });
const contactStatus = () => screen.getByLabelText<HTMLSelectElement>("Status");
const save = () => screen.getByRole<HTMLButtonElement>("button", { name: "Save" });

type User = ReturnType<typeof openForm>["user"];

async function pickOrganization(user: User, option: string) {
  await user.click(organization());
  const list = within(screen.getByRole("listbox", { name: "Organization" }));
  await user.click(await list.findByRole("option", { name: option }));
}

describe("a new contact", () => {
  test("starts as a Lead, and Save sends the name trimmed and blank fields as nothing", async () => {
    const saved = contact({ id: 9, name: "Wren Castellano" });
    const { user, server, onOpenChange, onSaved } = openForm({}, { "POST /contacts": saved });
    expect(contactStatus().value).toBe("lead");
    await user.type(name(), " Wren Castellano  ");
    await user.type(phone(), "   ");
    await user.click(save());

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(saved, true));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(server.writes()).toEqual([
      {
        method: "POST",
        path: "/contacts",
        body: {
          name: "Wren Castellano",
          email: null,
          phone: null,
          job_title: null,
          organization_id: null,
          status: "lead",
        },
      },
    ]);
  });

  test("every field filled in is sent", async () => {
    const { user, server } = openForm({}, { "POST /contacts": contact() });
    await user.type(name(), "Tom Becker");
    await user.type(email(), "tom@halden.example ");
    await user.type(phone(), "312-555-0199");
    await user.type(jobTitle(), "Fleet Manager");
    await pickOrganization(user, "Halden Freight");
    await user.selectOptions(contactStatus(), "qualified");
    await user.click(save());
    await waitFor(() => expect(server.writes()).toHaveLength(1));
    expect(server.writes()[0].body).toEqual({
      name: "Tom Becker",
      email: "tom@halden.example",
      phone: "312-555-0199",
      job_title: "Fleet Manager",
      organization_id: 2,
      status: "qualified",
    });
  });

  test("starts with the organization it's opened from", async () => {
    const { user, server } = openForm({ organizationId: 1 }, { "POST /contacts": contact() });
    await waitFor(() => expect(organization().value).toBe("Northwind Traders"));
    await user.type(name(), "Liam Porter");
    await user.click(save());
    await waitFor(() => expect(server.writes()[0]?.body).toMatchObject({ organization_id: 1 }));
  });

  test("errors show under their fields with focus on the first, and nothing is sent (UI-5)", async () => {
    const { user, server } = openForm();
    await user.type(email(), "wren at home");
    await user.click(phone());
    await user.paste("1".repeat(201));
    await user.click(jobTitle());
    await user.paste("x".repeat(201));
    await user.click(save());

    await screen.findByText("Enter a name");
    expect(screen.getByText("Enter an email address like name@example.com")).toBeTruthy();
    expect(screen.getAllByText("Use 200 characters or fewer")).toHaveLength(2);
    expect(document.activeElement).toBe(name());
    expect(name().getAttribute("aria-invalid")).toBe("true");
    expect(server.writes()).toEqual([]);

    await user.type(name(), "Wren");
    await waitFor(() => expect(screen.queryByText("Enter a name")).toBeNull());
  });

  test("Cancel closes the form without saving", async () => {
    const { user, server, onOpenChange } = openForm();
    await user.type(name(), "Never mind");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(server.writes()).toEqual([]);
  });

  test("Save can't be pressed again while the contact is being saved", async () => {
    let answer: (saved: unknown) => void = () => {};
    const pending = new Promise((resolve) => (answer = resolve));
    const { user, server, onSaved } = openForm({}, { "POST /contacts": () => pending });
    await user.type(name(), "Slow Save");
    await user.click(save());
    await waitFor(() => expect(save().disabled).toBe(true));
    await user.click(save());
    answer(contact());
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(server.writes()).toHaveLength(1);
  });
});

describe("an edit", () => {
  test("starts with the saved values and sends only what changed", async () => {
    const { user, server, onSaved } = openForm({ contact: contactRow() }, { "PATCH /contacts/1": contact() });
    screen.getByRole("dialog", { name: "Edit Ana Ruiz" });
    expect([name().value, email().value, phone().value, jobTitle().value, contactStatus().value]).toEqual([
      "Ana Ruiz",
      "ana.ruiz@northwind.example",
      "212-555-0110",
      "Head of Purchasing",
      "customer",
    ]);
    await waitFor(() => expect(organization().value).toBe("Northwind Traders"));

    await user.clear(jobTitle());
    await user.type(jobTitle(), "Buyer");
    await user.type(email(), "x{Backspace}");
    await user.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(contact(), false));
    expect(server.writes()).toEqual([{ method: "PATCH", path: "/contacts/1", body: { job_title: "Buyer" } }]);
  });

  test("cleared fields are sent as nothing", async () => {
    const { user, server } = openForm({ contact: contactRow() }, { "PATCH /contacts/1": contact() });
    await waitFor(() => expect(organization().value).toBe("Northwind Traders"));
    await user.clear(email());
    await pickOrganization(user, "None");
    await user.click(save());
    await waitFor(() => expect(server.writes()).toHaveLength(1));
    expect(server.writes()[0].body).toEqual({ email: null, organization_id: null });
  });

  test("a contact with nothing but a name shows empty fields", () => {
    openForm({ contact: contactRow({ email: null, phone: null, job_title: null, organization_id: null }) });
    expect([email().value, phone().value, jobTitle().value, organization().value]).toEqual(["", "", "", ""]);
  });
});

describe("errors from the server", () => {
  const FIELDS: [string, () => HTMLElement][] = [
    ["name", name],
    ["email", email],
    ["phone", phone],
    ["job_title", jobTitle],
    ["organization_id", organization],
    ["status", contactStatus],
  ];

  async function refused(routes: Routes) {
    const form = openForm({}, routes);
    await form.user.type(name(), "Errol Errors");
    await form.user.click(save());
    return form;
  }

  test.each(FIELDS)("one on %s shows under it, describes it and takes focus", async (field, control) => {
    const message = `The server refused ${field}`;
    const { onOpenChange } = await refused({ "POST /contacts": status(422, { errors: { [field]: message } }) });
    const shown = await screen.findByText(message);
    await waitFor(() => expect(document.activeElement).toBe(control()));
    expect(control().getAttribute("aria-invalid")).toBe("true");
    expect(control().getAttribute("aria-describedby")).toBe(shown.id);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  test("when the server is down the form says so and keeps what was typed (UI-6)", async () => {
    const { user, server, onSaved } = await refused({ "POST /contacts": status(503) });
    expect((await screen.findByRole("alert")).textContent).toMatch(/server isn't responding/);
    expect(name().value).toBe("Errol Errors");

    server.use({ "POST /contacts": contact() });
    await user.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
