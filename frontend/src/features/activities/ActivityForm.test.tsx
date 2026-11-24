// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { addMonths, format, setDate } from "date-fns";
import { describe, expect, it, vi } from "vitest";
import { formatDate, formatLongDate, isoDay } from "../../lib/format";
import { activity } from "../../test/data";
import { renderUi } from "../../test/render";
import { serve, status, type Routes } from "../../test/server";
import { ActivityForm } from "./ActivityForm";
import type { Activity } from "./api";

function openForm(
  routes: Routes,
  props: { target?: { contact_id: number } | { deal_id: number }; activity?: Activity } = { target: { contact_id: 7 } },
) {
  const server = serve(routes);
  const onDone = vi.fn();
  const onCancel = vi.fn();
  const { user } = renderUi(<ActivityForm {...props} onDone={onDone} onCancel={onCancel} />);
  const form = within(screen.getByRole("form", { name: props.activity ? "Edit activity" : "Log activity" }));
  return {
    server,
    onDone,
    onCancel,
    user,
    form,
    description: form.getByRole<HTMLTextAreaElement>("textbox", { name: /^Description/ }),
    time: form.getByRole<HTMLInputElement>("textbox", { name: "When, time (24-hour)" }),
    log: () => user.click(form.getByRole("button", { name: "Log activity" })),
    save: () => user.click(form.getByRole("button", { name: "Save" })),
  };
}

describe("logging an activity", () => {
  it("starts as a note, now, with no follow-up", () => {
    const before = new Date();
    const { form, description, time } = openForm({});
    expect(form.getByRole<HTMLInputElement>("radio", { name: "Note" }).checked).toBe(true);
    expect(description.value).toBe("");
    expect(form.getByRole("button", { name: `When, date ${formatDate(before)}` })).toBeTruthy();
    expect([format(before, "HH:mm"), format(new Date(), "HH:mm")]).toContain(time.value);
    expect(form.getByRole("button", { name: "Follow-up date No follow-up" })).toBeTruthy();
  });

  it("logs a call on a contact, with its time and follow-up, then starts again", async () => {
    const { server, onDone, user, form, description, time, log } = openForm({ "POST /activities": activity() });
    await user.click(form.getByRole("radio", { name: "Call" }));
    await user.type(description, "  Call Pia about the pilot ");
    await user.clear(time);
    await user.type(time, "09:05");
    await user.click(form.getByRole("button", { name: /^Follow-up date/ }));
    const calendar = within(screen.getByRole("dialog"));
    await user.click(calendar.getByRole("button", { name: /next month/i }));
    const due = setDate(addMonths(new Date(), 1), 20);
    await user.click(calendar.getByRole("button", { name: formatLongDate(due) }));
    await form.findByRole("button", { name: `Follow-up date ${formatDate(due)}` });
    await log();

    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(server.writes()).toEqual([
      {
        method: "POST",
        path: "/activities",
        body: {
          contact_id: 7,
          type: "call",
          description: "Call Pia about the pilot",
          occurred_at: new Date(`${isoDay(new Date())}T09:05:00`).toISOString(),
          follow_up_date: isoDay(due),
        },
      },
    ]);
    expect(description.value).toBe("");
    expect(form.getByRole<HTMLInputElement>("radio", { name: "Note" }).checked).toBe(true);
    expect(form.getByRole("button", { name: "Follow-up date No follow-up" })).toBeTruthy();
  });

  it("logs a note on a deal", async () => {
    const { server, onDone, user, description, log } = openForm(
      { "POST /activities": activity() },
      { target: { deal_id: 3 } },
    );
    await user.type(description, "Budget confirmed");
    await log();
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    const body = server.writes()[0].body;
    expect(body).toMatchObject({ deal_id: 3, type: "note", description: "Budget confirmed", follow_up_date: null });
    expect(body).not.toHaveProperty("contact_id");
  });

  it("checks the description and the time before sending anything", async () => {
    const { server, onDone, user, form, description, time, log } = openForm({});
    await user.type(description, "   ");
    await user.clear(time);
    await user.type(time, "25:00");
    await log();
    await form.findByText("Enter a description");
    expect(form.getByRole("textbox", { description: "Enter a description" })).toBe(description);
    expect(form.getByRole("textbox", { description: "Enter a time like 15:30" })).toBe(time);
    expect(document.activeElement).toBe(description);
    expect(server.writes()).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("shows the server's message on the type, for the choices as a whole", async () => {
    const { user, form, description, log } = openForm({
      "POST /activities": status(422, { errors: { type: "Choose note, call or email" } }),
    });
    await user.type(description, "Called about the quote");
    await log();
    const group = await form.findByRole("radiogroup", { name: "Type", description: "Choose note, call or email" });
    expect(group.getAttribute("aria-invalid")).toBe("true");
    await waitFor(() => expect(document.activeElement).toBe(form.getByRole("radio", { name: "Note" })));
    expect(description.value).toBe("Called about the quote");
  });

  it("shows the server's message on occurred_at under the time, and on the follow-up date under its own", async () => {
    const { user, form, description, time, log } = openForm({
      "POST /activities": status(422, {
        errors: { occurred_at: "The server refused the time", follow_up_date: "The server refused the follow-up" },
      }),
    });
    await user.type(description, "Called about the quote");
    await log();
    await form.findByText("The server refused the time");
    expect(form.getByRole("textbox", { description: "The server refused the time" })).toBe(time);
    expect(form.getByRole("button", { description: "The server refused the follow-up" })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(time));
  });

  it("keeps what was typed when the server isn't responding, and clears the message on the next try", async () => {
    const { server, onDone, user, form, description, log } = openForm({ "POST /activities": status(502) });
    await user.type(description, "Called about the quote");
    await log();
    expect((await form.findByRole("alert")).textContent).toContain("server isn't responding");
    expect(description.value).toBe("Called about the quote");
    server.use({ "POST /activities": activity() });
    await log();
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(form.queryByRole("alert")).toBeNull();
  });
});

describe("editing an activity", () => {
  const saved = activity({
    id: 12,
    type: "email",
    description: "Sent the quote",
    occurred_at: new Date(2026, 10, 2, 14, 5).toISOString(),
    follow_up_date: "2026-11-18",
  });

  it("starts with its fields and sends only a new description", async () => {
    const { server, onDone, user, form, description, time, save } = openForm(
      { "PATCH /activities/12": saved },
      { activity: saved },
    );
    expect(form.getByRole<HTMLInputElement>("radio", { name: "Email" }).checked).toBe(true);
    expect(description.value).toBe("Sent the quote");
    expect(form.getByRole("button", { name: "When, date 2 Nov 2026" })).toBeTruthy();
    expect(time.value).toBe("14:05");
    expect(form.getByRole("button", { name: "Follow-up date 18 Nov 2026" })).toBeTruthy();

    await user.clear(description);
    await user.type(description, "Sent the second quote");
    await save();
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(server.writes()).toEqual([
      { method: "PATCH", path: "/activities/12", body: { description: "Sent the second quote" } },
    ]);
  });

  it("sends when it happened after a change of time", async () => {
    const { server, onDone, user, time, save } = openForm({ "PATCH /activities/12": saved }, { activity: saved });
    await user.clear(time);
    await user.type(time, "16:30");
    await save();
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(server.writes()[0].body).toEqual({ occurred_at: new Date(2026, 10, 2, 16, 30).toISOString() });
  });

  it("sends a new date and a cleared follow-up", async () => {
    const { server, onDone, user, form, save } = openForm({ "PATCH /activities/12": saved }, { activity: saved });
    await user.click(form.getByRole("button", { name: "When, date 2 Nov 2026" }));
    await user.click(screen.getByRole("button", { name: "Thursday, 5 Nov 2026" }));
    await form.findByRole("button", { name: "When, date 5 Nov 2026" });
    await user.click(form.getByRole("button", { name: /^Follow-up date/ }));
    await user.click(screen.getByRole("button", { name: "Clear date" }));
    await save();
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(server.writes()[0].body).toEqual({
      occurred_at: new Date(2026, 10, 5, 14, 5).toISOString(),
      follow_up_date: null,
    });
  });

  it("closes without saving on Cancel", async () => {
    const { server, onCancel, user, form, description } = openForm({}, { activity: saved });
    await user.type(description, " and more");
    await user.click(form.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(server.writes()).toEqual([]);
  });
});
